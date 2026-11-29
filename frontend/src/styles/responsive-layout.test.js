// @vitest-environment node
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const readStyles = (file) => fs.readFileSync(fileURLToPath(new URL(file, import.meta.url)), 'utf8');

describe('unified account responsive safeguards', () => {
  const settings = readStyles('./profile-settings.css');
  const sidebar = readStyles('./sidebar.css');

  it('lets the settings grid collapse to one non-overflowing column on small screens', () => {
    expect(settings).toMatch(/\.settings-layout\s*\{[\s\S]*?grid-template-columns:\s*248px minmax\(0, 1fr\)/);
    expect(settings).toMatch(/@media \(max-width: 920px\)[\s\S]*?\.settings-layout\s*\{[\s\S]*?grid-template-columns:\s*minmax\(0, 1fr\)/);
  });

  it('keeps the navigation rail free of horizontal overflow and adapts on mobile', () => {
    expect(sidebar).toMatch(/\.app-sidebar\s*\{[\s\S]*?overflow-x:\s*hidden/);
    expect(sidebar).toMatch(/@media \(max-width: 760px\)/);
    expect(sidebar).toMatch(/@media \(max-width: 1100px\)/);
  });
});
