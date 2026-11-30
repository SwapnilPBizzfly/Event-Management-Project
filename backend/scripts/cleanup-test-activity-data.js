'use strict';

/*
 * Safe cleanup of activity-log rows created by tests, probes and walkthroughs.
 *
 * Dry-run by default; pass --apply to delete. Pass --include-legacy to also
 * consider old orphaned rows that match an explicit known marker. No other
 * model is touched, and rows are only selected by an isTestData flag or by a
 * precise orphan marker — never by a bare event or ticket name.
 *
 * Usage:
 *   npm run db:cleanup:test-activity
 *   npm run db:cleanup:test-activity -- --apply
 *   npm run db:cleanup:test-activity -- --apply --include-legacy
 */

const { config } = require('../src/config/env');
const { prisma } = require('../src/config/prisma');

const APPLY = '--apply';
const INCLUDE_LEGACY = '--include-legacy';

// Suffixes used by the integration suites: Date.now() plus a short random id.
const SUFFIX_SOURCE = '\\d{10,}-[a-z0-9]+';

const TEST_EVENT_TITLES = [
  'TEST EVENT 01 - Product Design Meetup',
  'TEST EVENT 02 - Community Coffee Morning',
  'TEST EVENT 03 - React Workshop',
  'TEST EVENT 04 - Startup Pitch Night',
  'TEST EVENT 05 - Urban Photography Walk',
  'TEST EVENT 06 - Community Garden Day',
  'TEST EVENT 07 - Accessible Product Design',
  'TEST EVENT 08 - Local Makers Market',
  'TEST EVENT 09 - Winter Music Social',
  'TEST EVENT 10 - Volunteer Appreciation',
];

const LEGACY_NEEDLES = [
  'Live Probe',
  'Probe free',
  'Probe venue',
  'Alias ticket',
  'Ticket management',
  'DEMO: Eventora Registration Walkthrough',
  ...TEST_EVENT_TITLES,
];

const probePattern = new RegExp(`\\bProbe (?:free|venue)\\s+${SUFFIX_SOURCE}\\b`, 'i');
const aliasPattern = new RegExp(`\\bAlias ticket\\s+${SUFFIX_SOURCE}\\b`, 'i');
const ticketManagementPattern = new RegExp(`\\bTicket management\\s+${SUFFIX_SOURCE}\\b`, 'i');

function matchesLegacyMarker(description) {
  const text = String(description || '');
  if (!text) return false;
  if (/\bLive Probe\b/i.test(text)) return true;
  if (probePattern.test(text)) return true;
  if (aliasPattern.test(text)) return true;
  if (ticketManagementPattern.test(text)) return true;
  if (text.includes('DEMO: Eventora Registration Walkthrough')) return true;
  return TEST_EVENT_TITLES.some((title) => text.includes(title));
}

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes(APPLY);
  const includeLegacy = args.includes(INCLUDE_LEGACY);
  const unknown = args.filter((arg) => arg !== APPLY && arg !== INCLUDE_LEGACY);
  if (unknown.length) {
    throw new Error(`Unknown option(s): ${unknown.join(', ')}. Use --apply and/or --include-legacy.`);
  }

  if (config.nodeEnv === 'production'
    && String(process.env.ALLOW_TEST_DATA_CLEANUP || '').toLowerCase() !== 'true') {
    throw new Error('Refusing to run activity cleanup in production. Set ALLOW_TEST_DATA_CLEANUP=true to override.');
  }

  const flaggedRows = await prisma.activityLog.findMany({
    where: { isTestData: true },
    select: { id: true, description: true },
  });

  let legacyRows = [];
  if (includeLegacy) {
    const candidates = await prisma.activityLog.findMany({
      where: {
        adminId: null,
        OR: LEGACY_NEEDLES.map((description) => ({ description: { contains: description, mode: 'insensitive' } })),
      },
      select: { id: true, description: true },
    });
    legacyRows = candidates.filter((row) => matchesLegacyMarker(row.description));
  }

  const byId = new Map([...flaggedRows, ...legacyRows].map((row) => [row.id, row]));
  const ids = [...byId.keys()];
  let deletedCount = 0;

  if (apply) {
    for (let index = 0; index < ids.length; index += 500) {
      const result = await prisma.activityLog.deleteMany({ where: { id: { in: ids.slice(index, index + 500) } } });
      deletedCount += result.count;
    }
  }

  console.log(`Matched ${ids.length} activity-log row(s): ${flaggedRows.length} marked isTestData, ${legacyRows.length} legacy orphan marker match(es).`);
  console.log(`Deleted ${deletedCount} activity-log row(s).`);
  if (!apply) console.log(`Dry run: no rows were deleted. Pass ${APPLY} to delete ${ids.length} matched row(s).`);
}

main()
  .catch((error) => {
    console.error(`Activity cleanup failed: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
