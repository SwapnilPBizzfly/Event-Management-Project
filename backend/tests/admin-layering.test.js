'use strict';

const fs = require('node:fs');
const path = require('node:path');
const controller = require('../src/controllers/adminController');
const service = require('../src/services/adminService');
const repository = require('../src/repositories/adminRepository');
const validators = require('../src/validators/adminValidators');

const expectedHandlers = [
  'stats',
  'analytics',
  'listUsers',
  'listOrganizers',
  'listPendingOrganizers',
  'approveOrganizer',
  'rejectOrganizer',
  'listParticipants',
  'getUser',
  'updateUser',
  'setUserStatus',
  'deleteUser',
  'listEvents',
  'updateEvent',
  'approveEvent',
  'publishEvent',
  'rejectEvent',
  'deleteEvent',
  'listRegistrations',
  'listCategories',
  'createCategory',
  'updateCategory',
  'deleteCategory',
  'activityLogs',
  'reports',
  'profile',
  'getPlatformSettings',
  'updatePlatformSettings',
  'updateProfile',
  'changePassword',
];

describe('legacy admin layering', () => {
  it('keeps every legacy admin route backed by a controller handler', () => {
    expect(Object.keys(controller).sort()).toEqual([...expectedHandlers].sort());
  });

  it('keeps Prisma access out of the controller and admin payload validation in the validator layer', () => {
    const source = fs.readFileSync(
      path.join(__dirname, '..', 'src', 'controllers', 'adminController.js'),
      'utf8',
    );
    expect(source).not.toMatch(/config\/prisma|prisma\./);
    expect(validators.parseId('6b3a1a8e-1c5f-4f8b-9e1d-2a7b6c4d5e6f')).toBe('6b3a1a8e-1c5f-4f8b-9e1d-2a7b6c4d5e6f');
    expect(() => validators.parseId('not-a-uuid')).toThrow();
  });

  it('exposes the admin service and repository layers without direct Prisma construction', () => {
    expect(service.stats).toBeTypeOf('function');
    expect(service.reports).toBeTypeOf('function');
    expect(repository.analytics).toBeTypeOf('function');
    expect(repository.reportData).toBeTypeOf('function');
    const source = fs.readFileSync(
      path.join(__dirname, '..', 'src', 'repositories', 'adminRepository.js'),
      'utf8',
    );
    expect(source).not.toMatch(/new PrismaClient/);
  });
});
