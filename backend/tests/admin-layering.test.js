'use strict';

const fs = require('node:fs');
const path = require('node:path');

const src = (...parts) => path.join(__dirname, '..', 'src', ...parts);

describe('two-role application structure', () => {
  it('has no platform administrator layers or routes', () => {
    expect(fs.existsSync(src('routes', 'adminRoutes.js'))).toBe(false);
    expect(fs.existsSync(src('controllers', 'adminController.js'))).toBe(false);
    expect(fs.existsSync(src('services', 'adminService.js'))).toBe(false);
    expect(fs.existsSync(src('repositories', 'adminRepository.js'))).toBe(false);
    expect(fs.existsSync(src('validators', 'adminValidators.js'))).toBe(false);
  });

  it('declares exactly ORGANIZER and PARTICIPANT in the Prisma schema', () => {
    const schema = fs.readFileSync(
      path.join(__dirname, '..', 'prisma', 'schema.prisma'),
      'utf8',
    );
    const block = schema.match(/enum Role \{([\s\S]*?)\}/)?.[1] || '';
    const roles = block.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).sort();
    expect(roles).toEqual(['ORGANIZER', 'PARTICIPANT']);
  });

  it('keeps all organizer authorization on the shared role helper', () => {
    const middleware = fs.readFileSync(src('middleware', 'roleMiddleware.js'), 'utf8');
    expect(middleware).toContain('accepted.has(req.user?.role)');
    expect(middleware).not.toMatch(/ADMIN|SUPER_ADMIN/);
  });
});
