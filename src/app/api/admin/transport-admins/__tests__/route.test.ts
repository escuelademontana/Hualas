/** @jest-environment node */

import { getServerSession } from 'next-auth';
import { PATCH, POST } from '../route';
import { basePrisma, prisma } from '@/lib/prisma';

jest.mock('next-auth', () => ({ getServerSession: jest.fn() }));
jest.mock('@/lib/auth', () => ({ authOptions: {} }));
jest.mock('@/lib/roles', () => ({
  getActiveRole: () => 'ADMIN',
  hasAdminCapability: () => true,
}));

jest.mock('@/lib/prisma', () => ({
  prisma: {
    user: { findUnique: jest.fn() },
    transportAdminGrant: { findFirst: jest.fn(), findMany: jest.fn() },
  },
  basePrisma: { $transaction: jest.fn() },
}));

const permissions = {
  canManageSchedule: false,
  canManageDestinations: false,
  canManageAttendance: true,
  canManagePayments: true,
};

function request(method: 'POST' | 'PATCH', body: unknown) {
  return new Request('http://localhost/api/admin/transport-admins', {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('/api/admin/transport-admins scoped grants', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getServerSession as jest.Mock).mockResolvedValue({
      user: { id: 'admin-1', activeRole: 'ADMIN' },
    });
  });

  it('grants only the selected permissions to an active professor', async () => {
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({
      id: 'professor-1',
      role: 'MEMBER',
      isActive: true,
      roleAssignments: [{ id: 'professor-capability' }],
    });
    const tx = {
      transportAdminGrant: { create: jest.fn().mockResolvedValue({}) },
      dbAuditLog: { create: jest.fn().mockResolvedValue({}) },
    };
    (basePrisma.$transaction as jest.Mock).mockImplementation((callback) =>
      callback(tx)
    );

    const response = await POST(
      request('POST', { userId: 'professor-1', permissions })
    );

    expect(response.status).toBe(201);
    expect(tx.transportAdminGrant.create).toHaveBeenCalledWith({
      data: {
        userId: 'professor-1',
        grantedById: 'admin-1',
        ...permissions,
      },
    });
  });

  it('does not grant transport access to a non-professor account', async () => {
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({
      id: 'member-1',
      role: 'MEMBER',
      isActive: true,
      roleAssignments: [],
    });

    const response = await POST(
      request('POST', { userId: 'member-1', permissions })
    );

    expect(response.status).toBe(400);
    expect(basePrisma.$transaction).not.toHaveBeenCalled();
  });

  it('updates and audits changed permissions', async () => {
    const current = {
      id: 'grant-1',
      canManageSchedule: false,
      canManageDestinations: false,
      canManageAttendance: true,
      canManagePayments: false,
    };
    (prisma.transportAdminGrant.findFirst as jest.Mock).mockResolvedValue(
      current
    );
    const tx = {
      transportAdminGrant: { update: jest.fn().mockResolvedValue({}) },
      dbAuditLog: { create: jest.fn().mockResolvedValue({}) },
    };
    (basePrisma.$transaction as jest.Mock).mockImplementation((callback) =>
      callback(tx)
    );

    const response = await PATCH(
      request('PATCH', { userId: 'professor-1', permissions })
    );

    expect(response.status).toBe(200);
    expect(tx.transportAdminGrant.update).toHaveBeenCalledWith({
      where: { id: 'grant-1' },
      data: permissions,
    });
    expect(tx.dbAuditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'update_permissions' }),
      })
    );
  });
});
