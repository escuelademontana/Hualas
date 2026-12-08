/** @jest-environment node */

import { getServerSession } from 'next-auth';
import { GET, POST } from '../route';
import { getAccessibleChildrenWhere } from '@/lib/family-access';
import { basePrisma, prisma } from '@/lib/prisma';

jest.mock('next-auth', () => ({ getServerSession: jest.fn() }));
jest.mock('@/lib/auth', () => ({ authOptions: {} }));
jest.mock('@/lib/family-access', () => ({
  getAccessibleChildrenWhere: jest.fn(async (userId: string) => ({
    userId: { in: [userId, 'family-member-a'] },
  })),
}));
jest.mock('@/lib/transport/access', () => ({
  getTransportUser: jest.fn(async () => ({
    session: { user: { id: 'family-a' } },
    user: { id: 'family-a', accessScope: 'TRANSPORT_ONLY' },
  })),
  transportRegistrationEnabled: () => true,
}));
jest.mock('@/lib/prisma', () => ({
  prisma: {
    $transaction: jest.fn(),
    transportReservation: { findMany: jest.fn() },
    dbAuditLog: { findMany: jest.fn() },
  },
  basePrisma: { $transaction: jest.fn() },
}));

describe('POST /api/transporte/reservations', () => {
  beforeEach(() => jest.clearAllMocks());

  it('rejects a child outside the signed-in account family scope', async () => {
    const tx = { child: { findMany: jest.fn().mockResolvedValue([]) } };
    (basePrisma.$transaction as jest.Mock).mockImplementation((callback) =>
      callback(tx)
    );
    (getServerSession as jest.Mock).mockResolvedValue({
      user: { id: 'family-a' },
    });

    const response = await POST(
      new Request('http://localhost/api/transporte/reservations', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          legs: [
            {
              childId: 'child-from-family-b',
              serviceDayId: 'day-1',
              direction: 'OUTBOUND',
            },
            {
              childId: 'child-from-family-b',
              serviceDayId: 'day-1',
              direction: 'RETURN',
            },
          ],
        }),
      })
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: 'child_forbidden' });
    expect(tx.child.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          AND: [
            {
              userId: { in: ['family-a', 'family-member-a'] },
            },
            { id: { in: ['child-from-family-b'] } },
          ],
        },
      })
    );
    expect(basePrisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it('allows a tutor to book an authorized family-group child under their own account', async () => {
    const tx = {
      child: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'child-of-responsible',
            transportGroup: 'Sala de 3 — Monitos del monte',
            cycle2027Group: null,
          },
        ]),
      },
      transportServiceDay: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'day-1',
            weekId: 'week-1',
            date: new Date('2027-01-04T00:00:00.000Z'),
            dailyPrice: null,
            capacity: null,
            week: { dailyPrice: 8000, fourDayPrice: 25000, capacity: 15 },
          },
        ]),
      },
      transportReservationLeg: {
        findFirst: jest.fn().mockResolvedValue(null),
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn().mockResolvedValue({ id: 'leg-1' }),
      },
      transportReservation: {
        upsert: jest.fn().mockResolvedValue({ id: 'reservation-1' }),
      },
      dbAuditLog: { create: jest.fn().mockResolvedValue({}) },
    };
    (basePrisma.$transaction as jest.Mock).mockImplementation((callback) =>
      callback(tx)
    );
    (getServerSession as jest.Mock).mockResolvedValue({
      user: { id: 'family-a' },
    });

    const response = await POST(
      new Request('http://localhost/api/transporte/reservations', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          legs: [
            {
              childId: 'child-of-responsible',
              serviceDayId: 'day-1',
              direction: 'OUTBOUND',
            },
            {
              childId: 'child-of-responsible',
              serviceDayId: 'day-1',
              direction: 'RETURN',
            },
          ],
        }),
      })
    );

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ added: 2 });
    expect(tx.transportReservation.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId_childId: {
            userId: 'family-a',
            childId: 'child-of-responsible',
          },
        },
      })
    );
    expect(basePrisma.$transaction).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({ maxWait: 10_000, timeout: 30_000 })
    );
    expect(
      (getAccessibleChildrenWhere as jest.Mock).mock.invocationCallOrder[0]
    ).toBeLessThan(
      (basePrisma.$transaction as jest.Mock).mock.invocationCallOrder[0]
    );
  });

  it('rejects malformed or duplicate child/day/trip selections', async () => {
    const duplicateLeg = {
      childId: 'child-a',
      serviceDayId: 'day-1',
      direction: 'RETURN',
    };
    const response = await POST(
      new Request('http://localhost/api/transporte/reservations', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ legs: [duplicateLeg, duplicateLeg] }),
      })
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'duplicate_leg' });
    expect(basePrisma.$transaction).not.toHaveBeenCalled();
  });

  it('allows booking a single direction for a child and day', async () => {
    const tx = {
      child: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'child-a',
            transportGroup: 'Sala de 3 — Monitos del monte',
            cycle2027Group: null,
          },
        ]),
      },
      transportServiceDay: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'day-1',
            weekId: 'week-1',
            date: new Date('2027-01-04T00:00:00.000Z'),
            dailyPrice: null,
            capacity: null,
            week: { dailyPrice: 8000, fourDayPrice: 25000, capacity: 15 },
          },
        ]),
      },
      transportReservationLeg: {
        findFirst: jest.fn().mockResolvedValue(null),
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn().mockResolvedValue({ id: 'leg-one-way' }),
      },
      transportReservation: {
        upsert: jest.fn().mockResolvedValue({ id: 'reservation-1' }),
      },
      dbAuditLog: { create: jest.fn().mockResolvedValue({}) },
    };
    (basePrisma.$transaction as jest.Mock).mockImplementation((callback) =>
      callback(tx)
    );
    (getServerSession as jest.Mock).mockResolvedValue({
      user: { id: 'family-a' },
    });

    const response = await POST(
      new Request('http://localhost/api/transporte/reservations', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          legs: [
            {
              childId: 'child-a',
              serviceDayId: 'day-1',
              direction: 'OUTBOUND',
            },
          ],
        }),
      })
    );

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ added: 1 });
    expect(tx.transportReservationLeg.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ direction: 'OUTBOUND', price: 8000 }),
      })
    );
  });

  it('returns a temporary-unavailable response when the transaction expires', async () => {
    (basePrisma.$transaction as jest.Mock).mockRejectedValue(
      Object.assign(new Error('Transaction already closed'), { code: 'P2028' })
    );

    const response = await POST(
      new Request('http://localhost/api/transporte/reservations', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          legs: [
            {
              childId: 'child-a',
              serviceDayId: 'day-1',
              direction: 'OUTBOUND',
            },
          ],
        }),
      })
    );

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: 'reservation_temporarily_unavailable',
    });
  });

  it('returns a temporary-unavailable response when the pool times out', async () => {
    (getAccessibleChildrenWhere as jest.Mock).mockRejectedValue(
      Object.assign(new Error('Timed out fetching a new connection'), {
        code: 'P2024',
      })
    );

    const response = await POST(
      new Request('http://localhost/api/transporte/reservations', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          legs: [
            {
              childId: 'child-a',
              serviceDayId: 'day-1',
              direction: 'OUTBOUND',
            },
          ],
        }),
      })
    );

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: 'reservation_temporarily_unavailable',
    });
    expect(basePrisma.$transaction).not.toHaveBeenCalled();
  });
});

describe('GET /api/transporte/reservations', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns past and upcoming reservations with week days and excludes voided payments', async () => {
    const voidedPayment = {
      paymentId: 'voided-payment',
      amount: 8000,
      payment: { amount: 8000, method: 'CASH', createdAt: new Date() },
    };
    const validPayment = {
      paymentId: 'valid-payment',
      amount: 8000,
      payment: { amount: 8000, method: 'CASH', createdAt: new Date() },
    };
    const reservation = {
      id: 'reservation-1',
      child: { id: 'child-a', name: 'Ana', lastName: 'Pérez' },
      legs: [
        {
          id: 'leg-1',
          serviceDayId: 'day-1',
          serviceDay: {
            id: 'day-1',
            weekId: 'week-1',
            date: new Date('2027-01-04T00:00:00.000Z'),
            week: {
              id: 'week-1',
              name: 'Semana 1',
              fourDayPrice: 25000,
              days: [{ id: 'day-1' }, { id: 'day-2' }],
            },
          },
          paymentParts: [voidedPayment, validPayment],
        },
      ],
    };
    (prisma.transportReservation.findMany as jest.Mock).mockResolvedValue([
      reservation,
    ]);
    (prisma.dbAuditLog.findMany as jest.Mock).mockResolvedValue([
      { recordId: 'voided-payment' },
    ]);

    const response = await GET();

    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.reservations[0].legs[0].serviceDay.week.days).toEqual([
      { id: 'day-1' },
      { id: 'day-2' },
    ]);
    expect(data.reservations[0].legs[0].paymentParts).toHaveLength(1);
    expect(data.reservations[0].legs[0].paymentParts[0]).toMatchObject({
      paymentId: 'valid-payment',
      amount: 8000,
    });
    expect(prisma.transportReservation.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 'family-a', status: 'ACTIVE' },
        include: expect.objectContaining({
          legs: expect.objectContaining({
            include: expect.objectContaining({
              serviceDay: expect.objectContaining({
                include: expect.objectContaining({
                  week: expect.objectContaining({
                    include: expect.objectContaining({
                      days: expect.objectContaining({
                        where: { hasService: true },
                      }),
                    }),
                  }),
                }),
              }),
            }),
          }),
        }),
      })
    );
  });
});
