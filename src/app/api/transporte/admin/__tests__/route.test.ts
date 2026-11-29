/** @jest-environment node */

import { GET, POST } from '../route';
import { prisma } from '@/lib/prisma';
import {
  getTransportUser,
  getTransportPermissions,
} from '@/lib/transport/access';

jest.mock('@/lib/prisma', () => ({
  prisma: {
    transportWeek: { findMany: jest.fn() },
    transportReservationLeg: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
    },
    transportPayment: { create: jest.fn() },
  },
  basePrisma: { $transaction: jest.fn() },
}));
jest.mock('@/lib/transport/access', () => ({
  getTransportUser: jest.fn(),
  getTransportPermissions: jest.fn(),
  canAccessTransportPanel: (permissions: Record<string, boolean>) =>
    Object.values(permissions).some(Boolean),
}));
jest.mock('@/lib/roles', () => ({
  hasAdminCapability: () => false,
  isActiveAdmin: () => false,
}));

describe('/api/transporte/admin scoped access', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getTransportUser as jest.Mock).mockResolvedValue({
      session: { user: { id: 'professor-1', activeRole: 'PROFESSOR' } },
      user: { id: 'professor-1' },
    });
    (getTransportPermissions as jest.Mock).mockResolvedValue({
      manageSchedule: false,
      manageDestinations: false,
      manageAttendance: true,
      managePayments: true,
    });
  });

  it('returns passenger and payment details required by granted teachers without guardian contact data', async () => {
    (prisma.transportWeek.findMany as jest.Mock).mockResolvedValue([
      {
        id: 'week-1',
        name: 'Semana 1',
        capacity: 15,
        days: [{ id: 'day-1', trips: [] }],
        destinations: [],
      },
    ]);

    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      weeks: [
        {
          id: 'week-1',
          name: 'Semana 1',
          capacity: 15,
          days: [{ id: 'day-1', trips: [] }],
          destinations: [],
        },
      ],
      permissions: {
        manageSchedule: false,
        manageDestinations: false,
        manageAttendance: true,
        managePayments: true,
      },
    });
    const query = JSON.stringify(
      (prisma.transportWeek.findMany as jest.Mock).mock.calls[0][0]
    );
    expect(query).toContain('trips');
    expect(query).toContain('paymentParts');
    expect(query).toContain('boardedAt');
    expect(query).toContain('reservation');
    expect(query).not.toContain('user');
    expect(query).not.toContain('email');
    expect(query).not.toContain('phone');
  });

  it('rejects week configuration for teachers with attendance and payment permissions only', async () => {
    const response = await POST(
      new Request('http://localhost/api/transporte/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'saveWeek',
        }),
      })
    );

    expect(response.status).toBe(403);
  });

  it('allows an authorized teacher to mark attendance', async () => {
    (prisma.transportReservationLeg.findFirst as jest.Mock).mockResolvedValue({
      id: 'leg-1',
    });
    (prisma.transportReservationLeg.update as jest.Mock).mockResolvedValue({});

    const response = await POST(
      new Request('http://localhost/api/transporte/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'attendance',
          legId: 'leg-1',
          boarded: true,
        }),
      })
    );

    expect(response.status).toBe(200);
    expect(prisma.transportReservationLeg.update).toHaveBeenCalledWith({
      where: { id: 'leg-1' },
      data: { boardedAt: expect.any(Date) },
    });
  });

  it('allows an authorized teacher to record a payment', async () => {
    (prisma.transportReservationLeg.findMany as jest.Mock)
      .mockResolvedValueOnce([{ id: 'leg-1' }])
      .mockResolvedValueOnce([{ id: 'leg-1', price: 4000, paymentParts: [] }]);
    (prisma.transportPayment.create as jest.Mock).mockResolvedValue({});

    const response = await POST(
      new Request('http://localhost/api/transporte/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'payment',
          legIds: ['leg-1'],
          amount: 4000,
          method: 'CASH',
        }),
      })
    );

    expect(response.status).toBe(201);
    expect(prisma.transportPayment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          recordedById: 'professor-1',
          amount: 4000,
        }),
      })
    );
  });

  it('does not return transport configuration to a visitor without a session', async () => {
    (getTransportUser as jest.Mock).mockResolvedValue(null);

    const response = await GET();

    expect(response.status).toBe(401);
    expect(prisma.transportWeek.findMany).not.toHaveBeenCalled();
  });
});
