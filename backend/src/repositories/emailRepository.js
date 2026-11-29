'use strict';

const { prisma } = require('../config/prisma');

function enqueue(client, data) {
  return client.emailOutbox.create({ data: { ...data, status: 'PENDING' } });
}

// Row-level locking prevents multiple worker processes from sending the same
// queued email. SKIP LOCKED lets other workers take different rows instead of
// waiting on this transaction.
function claimPending(limit = 20) {
  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw`
      SELECT id FROM email_outbox
      WHERE status = 'PENDING' AND attempts < 5
      ORDER BY created_at ASC
      LIMIT ${limit}
      FOR UPDATE SKIP LOCKED
    `;
    const ids = locked.map((row) => String(row.id));
    if (!ids.length) return [];
    await tx.emailOutbox.updateMany({
      where: { id: { in: ids } },
      data: { attempts: { increment: 1 } },
    });
    return tx.emailOutbox.findMany({ where: { id: { in: ids } }, orderBy: { createdAt: 'asc' } });
  });
}

function markSent(id) {
  return prisma.emailOutbox.update({ where: { id }, data: { status: 'SENT', sentAt: new Date(), lastError: null } });
}

function markFailed(id, error) {
  return prisma.emailOutbox.update({
    where: { id },
    data: { status: 'FAILED', lastError: String(error || 'Delivery failed').slice(0, 500) },
  });
}

module.exports = { enqueue, claimPending, markSent, markFailed };
