/** @jest-environment node */

import { DELETE } from '../route';
import { basePrisma, prisma } from '@/lib/prisma';

jest.mock('@/lib/transport/access', () => ({
  getTransportUser: jest.fn(async () => ({
    session: { user: { id: 'family-a' } },
    user: { id: 'family-a', accessScope: 'TRANSPORT_ONLY' },
  })),
  transportRegistrationEnabled: () => true,
}));
jest.mock('@/lib/transport/schedule', () => ({
  isTransportReservationOpen: () => true,
}));
jest.mock('@/lib/prisma', () => ({
  prisma: { transportReservationLeg: { findFirst: jest.fn() } },
  basePrisma: { $transaction: jest.fn() },
}));

describe('DELETE /api/transporte/reservations/[legId]', () => {
  beforeEach(() => jest.clearAllMocks());

  it('removes just the selected unpaid leg of a one-way trip', async () => {
    (prisma.transportReservationLeg.findFirst as jest.Mock).mockResolvedValue({
      id: 'leg-outbound',
      reservationId: 'reservation-1',
      serviceDayId: 'day-1',
      direction: 'OUTBOUND',
      serviceDay: { date: new Date('2030-01-01T00:00:00.000Z') },
    });
    const tx = {
      transportReservationLeg: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'leg-outbound',
            direction: 'OUTBOUND',
            paymentParts: [],
          },
        ]),
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    (basePrisma.$transaction as jest.Mock).mockImplementation((callback) =>
      callback(tx)
    );

    const response = await DELETE(new Request('http://localhost'), {
      params: { legId: 'leg-outbound' },
    });

    expect(response.status).toBe(200);
    expect(tx.transportReservationLeg.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ['leg-outbound'] } },
    });
  });
});
