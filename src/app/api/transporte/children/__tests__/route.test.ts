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
    (prisma.child.findFirst as jest.Mock).mockResolvedValue(null);
    (prisma.child.create as jest.Mock).mockImplementation(async ({ data }) => ({
      id: 'new-child',
      ...data,
    }));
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
          birthDate: '2023-11-15',
        }),
      })
    );
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: 'child_already_exists' });
    expect(prisma.child.create).not.toHaveBeenCalled();
  });

  it('suggests the group from the child birth date', async () => {
    const response = await POST(
      new Request('http://localhost/api/transporte/children', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Ada',
          lastName: 'Family',
          birthDate: '2023-11-15',
        }),
      })
    );

    expect(response.status).toBe(201);
    expect(prisma.child.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 'family-a',
        birthDate: new Date('2023-11-15T00:00:00.000Z'),
        transportGroup: 'Sala de 3 — Monitos del monte',
        cycle2027Group: 'Sala de 3 — Monitos del monte',
        cycle2027GroupManual: false,
      }),
      select: expect.any(Object),
    });
  });

  it('requires an additional confirmation for a group exception', async () => {
    const response = await POST(
      new Request('http://localhost/api/transporte/children', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Ada',
          lastName: 'Family',
          birthDate: '2023-11-15',
          group: 'Sala de 4 — Cáchañas',
        }),
      })
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: 'group_confirmation_required',
    });
    expect(basePrisma.$transaction).not.toHaveBeenCalled();
  });

  it('saves an exception only after the confirmation is sent', async () => {
    const response = await POST(
      new Request('http://localhost/api/transporte/children', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Ada',
          lastName: 'Family',
          birthDate: '2023-11-15',
          group: 'Sala de 4 — Cáchañas',
          confirmation: true,
        }),
      })
    );

    expect(response.status).toBe(201);
    expect(prisma.child.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        transportGroup: 'Sala de 4 — Cáchañas',
        cycle2027Group: 'Sala de 4 — Cáchañas',
        cycle2027GroupManual: true,
      }),
      select: expect.any(Object),
    });
  });
});
