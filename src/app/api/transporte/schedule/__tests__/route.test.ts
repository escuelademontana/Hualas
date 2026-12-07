/** @jest-environment node */

import { GET } from '../route';
import { prisma } from '@/lib/prisma';
import {
  getTransportUser,
  transportRegistrationEnabled,
} from '@/lib/transport/access';
import { getAccessibleChildrenWhere } from '@/lib/family-access';

jest.mock('@/lib/prisma', () => ({
  prisma: {
    child: { findMany: jest.fn() },
    transportWeek: { findMany: jest.fn() },
  },
}));
jest.mock('@/lib/transport/access', () => ({
  getTransportUser: jest.fn(),
  transportRegistrationEnabled: jest.fn(),
}));
jest.mock('@/lib/family-access', () => ({
  getAccessibleChildrenWhere: jest.fn(),
}));

describe('/api/transporte/schedule family access', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (transportRegistrationEnabled as jest.Mock).mockReturnValue(true);
    (getTransportUser as jest.Mock).mockResolvedValue({
      user: { id: 'parent-1' },
    });
    (getAccessibleChildrenWhere as jest.Mock).mockResolvedValue({
      userId: { in: ['parent-1', 'other-parent-1'] },
    });
    (prisma.child.findMany as jest.Mock).mockResolvedValue([
      { transportGroup: 'FOXES', cycle2027Group: 'FOXES' },
    ]);
    (prisma.transportWeek.findMany as jest.Mock).mockResolvedValue([
      {
        id: 'week-1',
        name: 'Semana 1',
        destinations: [
          { groupName: 'FOXES', destination: 'Base del cerro' },
          { groupName: 'PENGUINS', destination: 'Otro destino' },
        ],
        days: [
          {
            id: 'day-1',
            date: new Date('2027-01-04T00:00:00.000Z'),
            destinations: [
              { groupName: 'FOXES', destination: 'Laguna' },
              { groupName: 'PENGUINS', destination: 'Otro destino del día' },
            ],
          },
        ],
      },
    ]);
  });

  it('returns destinations only for groups of children accessible to the family', async () => {
    const response = await GET();
    const result = await response.json();

    expect(response.status).toBe(200);
    expect(result.weeks[0].destinations).toEqual([
      { groupName: 'FOXES', destination: 'Base del cerro' },
    ]);
    expect(result.weeks[0].days[0].destinations).toEqual([
      { groupName: 'FOXES', destination: 'Laguna' },
    ]);
    expect(JSON.stringify(result)).not.toContain('PENGUINS');
    expect(prisma.child.findMany).toHaveBeenCalledWith({
      where: { userId: { in: ['parent-1', 'other-parent-1'] } },
      select: { transportGroup: true, cycle2027Group: true },
    });
  });
});
