/** @jest-environment node */

import { POST } from '../route';
import { basePrisma, prisma } from '@/lib/prisma';

jest.mock('@/lib/transport/access', () => ({
  getTransportUser: jest.fn(async () => ({
    user: { id: 'family-a', isActive: true, accessScope: 'TRANSPORT_ONLY' },
  })),
  transportRegistrationEnabled: () => true,
}));
jest.mock('@/lib/family-access', () => ({
  getAccessibleChildrenWhere: jest.fn(async (userId: string) => ({
    userId: { in: [userId, 'family-member-a'] },
  })),
}));
jest.mock('@/lib/prisma', () => ({
  prisma: { child: { findFirst: jest.fn(), create: jest.fn() } },
  basePrisma: { $transaction: jest.fn() },
}));

describe('POST /api/transporte/children', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (basePrisma.$transaction as jest.Mock).mockImplementation((callback) =>
      callback({
        child: {
          findFirst: prisma.child.findFirst,
          create: prisma.child.create,
        },
        dbAuditLog: { create: jest.fn() },
      })
    );
  });

  it('asks the family to choose an existing child instead of linking by a duplicate name', async () => {
    (prisma.child.findFirst as jest.Mock).mockResolvedValue({
      id: 'existing-child',
    });
    const response = await POST(
      new Request('http://localhost/api/transporte/children', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Ada',
          lastName: 'Family',
          group: 'Lanin',
        }),
      })
    );
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: 'child_already_exists' });
    expect(prisma.child.create).not.toHaveBeenCalled();
  });
});
