/** @jest-environment node */

import { GET, POST } from '../route';
import { basePrisma, prisma } from '@/lib/prisma';
import {
  getTransportUser,
  getTransportPermissions,
} from '@/lib/transport/access';

jest.mock('@/lib/prisma', () => ({
  prisma: {
    transportWeek: { findMany: jest.fn() },
    transportServiceDay: { findFirst: jest.fn(), findMany: jest.fn() },
    transportReservationLeg: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    transportPayment: { create: jest.fn(), findMany: jest.fn() },
    dbAuditLog: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
    },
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
    (prisma.dbAuditLog.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.dbAuditLog.findFirst as jest.Mock).mockResolvedValue(null);
    (prisma.transportServiceDay.findMany as jest.Mock).mockResolvedValue([]);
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
      isAdmin: false,
    });
    const query = JSON.stringify(
      (prisma.transportWeek.findMany as jest.Mock).mock.calls[0][0]
    );
    expect(query).toContain('trips');
    expect(query).toContain('paymentParts');
    expect(query).toContain('boardedAt');
    expect(query).toContain('reservation');
    expect(query).toContain('userId');
    expect(query).not.toContain('"user":');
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

  it('returns the latest saved trip manifest to attendance staff', async () => {
    const manifest = { serviceDayId: 'day-1', groups: [] };
    (prisma.transportWeek.findMany as jest.Mock).mockResolvedValue([
      {
        id: 'week-1',
        name: 'Semana 1',
        capacity: 15,
        days: [{ id: 'day-1', trips: [] }],
        destinations: [],
      },
    ]);
    (prisma.dbAuditLog.findMany as jest.Mock).mockResolvedValue([
      { recordId: 'day-1', after: manifest },
    ]);

    const response = await GET();
    const result = await response.json();

    expect(response.status).toBe(200);
    expect(result.weeks[0].days[0].closedTrip).toEqual(manifest);
    expect(prisma.dbAuditLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          model: 'TransportServiceDay',
          action: 'close_trip',
          recordId: { in: ['day-1'] },
        }),
        orderBy: { createdAt: 'desc' },
      })
    );
  });

  it('hides payment parts that were reversed from staff balances', async () => {
    (prisma.transportWeek.findMany as jest.Mock).mockResolvedValue([
      {
        id: 'week-1',
        name: 'Semana 1',
        capacity: 15,
        days: [
          {
            id: 'day-1',
            trips: [
              {
                id: 'leg-1',
                paymentParts: [
                  {
                    amount: 8000,
                    payment: { id: 'payment-1', amount: 8000, method: 'CASH' },
                  },
                ],
              },
            ],
          },
        ],
        destinations: [],
      },
    ]);
    (prisma.dbAuditLog.findMany as jest.Mock)
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ recordId: 'payment-1' }]);

    const response = await GET();
    const result = await response.json();

    expect(result.weeks[0].days[0].trips[0].paymentParts).toEqual([]);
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

  it('marks both travel directions with one attendance action', async () => {
    (prisma.transportReservationLeg.findMany as jest.Mock).mockResolvedValue([
      { id: 'outbound-1' },
      { id: 'return-1' },
    ]);
    (prisma.transportReservationLeg.updateMany as jest.Mock).mockResolvedValue({
      count: 2,
    });

    const response = await POST(
      new Request('http://localhost/api/transporte/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'attendanceMany',
          legIds: ['outbound-1', 'return-1'],
          boarded: true,
        }),
      })
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(prisma.transportReservationLeg.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['outbound-1', 'return-1'] } },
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

  it('records a full day payment for one child using the selected channel', async () => {
    (prisma.transportServiceDay.findFirst as jest.Mock).mockResolvedValue({
      id: 'day-1',
    });
    (prisma.transportReservationLeg.findMany as jest.Mock).mockResolvedValue([
      { id: 'leg-1', price: 4000, paymentParts: [] },
      { id: 'leg-2', price: 4000, paymentParts: [] },
    ]);
    (prisma.transportPayment.create as jest.Mock).mockResolvedValue({});

    const response = await POST(
      new Request('http://localhost/api/transporte/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'paymentForChild',
          childId: 'child-1',
          weekId: 'week-1',
          serviceDayId: 'day-1',
          method: 'EFT',
        }),
      })
    );

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ ok: true, amount: 8000 });
    expect(prisma.transportPayment.create).toHaveBeenCalledWith({
      data: {
        amount: 8000,
        method: 'EFT',
        recordedById: 'professor-1',
        parts: {
          create: [
            { legId: 'leg-1', amount: 4000 },
            { legId: 'leg-2', amount: 4000 },
          ],
        },
      },
    });
  });

  it('records a whole-week balance for the child without accepting a client amount', async () => {
    (prisma.transportReservationLeg.findMany as jest.Mock).mockResolvedValue([
      { id: 'leg-1', price: 12500, paymentParts: [] },
      { id: 'leg-2', price: 12500, paymentParts: [] },
    ]);
    (prisma.transportPayment.create as jest.Mock).mockResolvedValue({});

    const response = await POST(
      new Request('http://localhost/api/transporte/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'paymentForChild',
          childId: 'child-1',
          weekId: 'week-1',
          method: 'MERCADO_PAGO_IN_PERSON',
          amount: 1,
        }),
      })
    );

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ ok: true, amount: 25000 });
    expect(prisma.transportReservationLeg.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          reservation: { childId: 'child-1', status: 'ACTIVE' },
          serviceDay: { weekId: 'week-1', hasService: true },
        }),
      })
    );
    expect(prisma.transportPayment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ amount: 25000 }),
      })
    );
  });

  it('records one payment for all active trips belonging to a family account', async () => {
    (prisma.transportServiceDay.findFirst as jest.Mock).mockResolvedValue({
      id: 'day-1',
    });
    (prisma.transportReservationLeg.findMany as jest.Mock).mockResolvedValue([
      {
        id: 'leg-a',
        price: 8000,
        serviceDayId: 'day-1',
        reservation: { childId: 'child-a' },
        paymentParts: [],
      },
      {
        id: 'leg-b',
        price: 8000,
        serviceDayId: 'day-1',
        reservation: { childId: 'child-b' },
        paymentParts: [],
      },
    ]);
    (prisma.transportPayment.create as jest.Mock).mockResolvedValue({});

    const response = await POST(
      new Request('http://localhost/api/transporte/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'paymentForFamily',
          familyUserId: 'adult-1',
          weekId: 'week-1',
          serviceDayId: 'day-1',
          method: 'EFT',
        }),
      })
    );

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ ok: true, amount: 16000 });
    expect(prisma.transportReservationLeg.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          reservation: { userId: 'adult-1', status: 'ACTIVE' },
        }),
      })
    );
    expect(prisma.transportPayment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          amount: 16000,
          method: 'EFT',
          parts: {
            create: [
              { legId: 'leg-a', amount: 8000 },
              { legId: 'leg-b', amount: 8000 },
            ],
          },
        }),
      })
    );
  });

  it('allows a reversed family payment to be recorded again', async () => {
    (prisma.transportServiceDay.findFirst as jest.Mock).mockResolvedValue({
      id: 'day-1',
    });
    (prisma.transportReservationLeg.findMany as jest.Mock).mockResolvedValue([
      {
        id: 'leg-1',
        price: 8000,
        serviceDayId: 'day-1',
        reservation: { childId: 'child-1' },
        paymentParts: [{ paymentId: 'voided-payment', amount: 8000 }],
      },
    ]);
    (prisma.dbAuditLog.findMany as jest.Mock).mockResolvedValue([
      { recordId: 'voided-payment' },
    ]);
    (prisma.transportPayment.create as jest.Mock).mockResolvedValue({});

    const response = await POST(
      new Request('http://localhost/api/transporte/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'paymentForFamily',
          familyUserId: 'adult-1',
          weekId: 'week-1',
          serviceDayId: 'day-1',
          method: 'MERCADO_PAGO_IN_PERSON',
        }),
      })
    );

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ ok: true, amount: 8000 });
    expect(prisma.transportPayment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          parts: { create: [{ legId: 'leg-1', amount: 8000 }] },
        }),
      })
    );
  });

  it('records a weekly fare as one payment and excludes daily bookings', async () => {
    (prisma.transportServiceDay.findMany as jest.Mock).mockResolvedValue(
      ['mon', 'tue', 'wed', 'thu'].map((id) => ({ id }))
    );
    (prisma.transportReservationLeg.findMany as jest.Mock).mockResolvedValue([
      ...['mon', 'tue', 'wed', 'thu'].map((serviceDayId, index) => ({
        id: `weekly-${index}`,
        serviceDayId,
        price: 6250,
        reservation: { childId: 'weekly-child' },
        paymentParts: [],
      })),
      {
        id: 'daily-child-monday',
        serviceDayId: 'mon',
        price: 8000,
        reservation: { childId: 'daily-child' },
        paymentParts: [],
      },
    ]);
    (prisma.transportPayment.create as jest.Mock).mockResolvedValue({});

    const response = await POST(
      new Request('http://localhost/api/transporte/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'paymentForFamily',
          familyUserId: 'adult-1',
          weekId: 'week-1',
          method: 'CASH',
        }),
      })
    );

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ ok: true, amount: 25000 });
    expect(prisma.transportPayment.create).toHaveBeenCalledTimes(1);
    expect(prisma.transportPayment.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        amount: 25000,
        parts: {
          create: ['mon', 'tue', 'wed', 'thu'].map((_, index) => ({
            legId: `weekly-${index}`,
            amount: 6250,
          })),
        },
      }),
    });
  });

  it('reverses a mistaken family payment while retaining its audit record', async () => {
    (prisma.transportPayment.findMany as jest.Mock).mockResolvedValue([
      {
        id: 'payment-1',
        amount: 8000,
        method: 'CASH',
        createdAt: new Date('2026-12-01T12:00:00.000Z'),
        parts: [
          {
            legId: 'leg-1',
            amount: 8000,
            leg: { reservation: { userId: 'adult-1' } },
          },
        ],
      },
      {
        id: 'payment-2',
        amount: 8000,
        method: 'EFT',
        createdAt: new Date('2026-12-01T12:00:00.000Z'),
        parts: [
          {
            legId: 'leg-2',
            amount: 8000,
            leg: { reservation: { userId: 'adult-1' } },
          },
        ],
      },
    ]);
    (basePrisma.$transaction as jest.Mock).mockImplementation(
      (callback: (tx: any) => Promise<void>) =>
        callback({ dbAuditLog: { create: prisma.dbAuditLog.create } })
    );

    const response = await POST(
      new Request('http://localhost/api/transporte/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'undoPayment',
          paymentIds: ['payment-1', 'payment-2'],
        }),
      })
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(prisma.dbAuditLog.create).toHaveBeenCalledTimes(2);
    expect(prisma.dbAuditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          model: 'TransportPayment',
          action: 'void_payment',
          recordId: 'payment-1',
          userId: 'professor-1',
          before: expect.objectContaining({ amount: 8000, method: 'CASH' }),
          after: expect.objectContaining({ voidedAt: expect.any(String) }),
        }),
      })
    );
  });

  it('saves a closed trip manifest grouped by child group and destination', async () => {
    (prisma.transportServiceDay.findFirst as jest.Mock).mockResolvedValue({
      id: 'day-1',
      date: new Date('2027-01-04T00:00:00.000Z'),
      week: {
        destinations: [{ groupName: 'FOXES', destination: 'Base del cerro' }],
      },
      destinations: [],
      trips: [
        {
          direction: 'OUTBOUND',
          reservation: {
            child: {
              id: 'child-1',
              name: 'Ana',
              lastName: 'García',
              cycle2027Group: 'FOXES',
              transportGroup: null,
            },
          },
        },
      ],
    });
    (prisma.dbAuditLog.create as jest.Mock).mockResolvedValue({});

    const response = await POST(
      new Request('http://localhost/api/transporte/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'closeTrip', serviceDayId: 'day-1' }),
      })
    );

    expect(response.status).toBe(201);
    const { manifest } = await response.json();
    expect(manifest.groups).toEqual([
      {
        groupName: 'FOXES',
        destination: 'Base del cerro',
        participants: [
          { childId: 'child-1', name: 'Ana García', directions: ['OUTBOUND'] },
        ],
      },
    ]);
    expect(prisma.dbAuditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        model: 'TransportServiceDay',
        action: 'close_trip',
        recordId: 'day-1',
        userId: 'professor-1',
        after: manifest,
      }),
    });
  });

  it('blocks trip closure for staff without attendance permission', async () => {
    (getTransportPermissions as jest.Mock).mockResolvedValue({
      manageSchedule: false,
      manageDestinations: false,
      manageAttendance: false,
      managePayments: true,
    });

    const response = await POST(
      new Request('http://localhost/api/transporte/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'closeTrip', serviceDayId: 'day-1' }),
      })
    );

    expect(response.status).toBe(403);
    expect(prisma.transportServiceDay.findFirst).not.toHaveBeenCalled();
  });

  it('does not return transport configuration to a visitor without a session', async () => {
    (getTransportUser as jest.Mock).mockResolvedValue(null);

    const response = await GET();

    expect(response.status).toBe(401);
    expect(prisma.transportWeek.findMany).not.toHaveBeenCalled();
  });
});
