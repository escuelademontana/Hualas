/** @jest-environment node */

import { getServerSession } from 'next-auth';
import { GET, PUT } from '../route';
import { PUT as PUTChild } from '../[id]/route';
import { prisma } from '@/lib/prisma';
import { getAccessibleChildrenWhere } from '@/lib/family-access';

jest.mock('next-auth', () => ({ getServerSession: jest.fn() }));
jest.mock('@vercel/blob', () => ({ del: jest.fn() }));
jest.mock('@/lib/auth', () => ({ authOptions: {} }));
jest.mock('@/lib/prisma', () => ({
  prisma: {
    child: { findMany: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
  },
}));
jest.mock('@/lib/family-access', () => ({
  getAccessibleChildrenWhere: jest.fn(),
  getAccessibleChildOwnerIds: jest.fn(),
}));

const getSessionMock = getServerSession as jest.Mock;
const childFindManyMock = prisma.child.findMany as jest.Mock;
const childFindFirstMock = prisma.child.findFirst as jest.Mock;
const childUpdateMock = prisma.child.update as jest.Mock;
const childrenWhereMock = getAccessibleChildrenWhere as jest.Mock;
const { getAccessibleChildOwnerIds } = jest.requireMock('@/lib/family-access');
const childOwnerIdsMock = getAccessibleChildOwnerIds as jest.Mock;

const validChildPayload = {
  name: 'Ben',
  lastName: 'Family',
  documentType: 'DNI',
  documentNumber: '12345678',
  documentFrontPhoto: 'front-url',
  documentBackPhoto: 'back-url',
  birthDate: '2015-01-01',
  address: 'Calle 1',
  gender: 'UNDISCLOSED',
  nationality: 'Argentina',
  maritalStatus: 'N/A',
  allergies: 'Ninguna',
  regularMedication: 'Ninguna',
  relevantDiseases: 'Ninguna',
  previousInjuries: 'Ninguna',
  physicalRestrictions: 'Ninguna',
  bloodGroup: 'O+',
  primaryDoctor: 'Dra. Ejemplo',
  doctorPhone: '123456',
  observations: 'Sin observaciones',
};

describe('GET /api/children', () => {
  beforeEach(() => {
    getSessionMock.mockReset();
    childFindManyMock.mockReset();
    childFindFirstMock.mockReset();
    childUpdateMock.mockReset();
    childrenWhereMock.mockReset();
    childOwnerIdsMock.mockReset();
  });

  it('rejects visitors before querying private child records', async () => {
    getSessionMock.mockResolvedValue(null);

    const response = await GET();

    expect(response.status).toBe(401);
    expect(childFindManyMock).not.toHaveBeenCalled();
  });

  it('returns only the signed-in family’s authorized, non-archived children', async () => {
    getSessionMock.mockResolvedValue({ user: { id: 'parent-a' } });
    childrenWhereMock.mockResolvedValue({
      userId: { in: ['parent-a', 'parent-b'] },
      archivedAt: null,
    });
    childFindManyMock.mockImplementation(({ where }) =>
      Promise.resolve(
        [
          { id: 'child-a', name: 'Ada', userId: 'parent-a', archivedAt: null },
          { id: 'child-b', name: 'Ben', userId: 'parent-b', archivedAt: null },
          { id: 'child-c', name: 'Cid', userId: 'parent-c', archivedAt: null },
          {
            id: 'child-archived',
            name: 'Archived',
            userId: 'parent-a',
            archivedAt: new Date(),
          },
        ]
          .filter(
            (child) =>
              where.userId.in.includes(child.userId) && !child.archivedAt
          )
          .map(({ id, name }) => ({ id, name }))
      )
    );

    const response = await GET();

    expect(response.status).toBe(200);
    expect(childrenWhereMock).toHaveBeenCalledWith('parent-a');
    expect(childFindManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId: { in: ['parent-a', 'parent-b'] },
          archivedAt: null,
        },
      })
    );
    expect(await response.json()).toEqual([
      { id: 'child-a', name: 'Ada' },
      { id: 'child-b', name: 'Ben' },
    ]);
  });
});

describe('PUT /api/children/[id]', () => {
  beforeEach(() => {
    getSessionMock.mockReset();
    childFindFirstMock.mockReset();
    childUpdateMock.mockReset();
    childOwnerIdsMock.mockReset();
  });

  it('allows a family member to update an authorized child', async () => {
    getSessionMock.mockResolvedValue({ user: { id: 'parent-a' } });
    childOwnerIdsMock.mockResolvedValue(['parent-a', 'parent-b']);
    childFindFirstMock.mockResolvedValue({ userId: 'parent-b' });
    childUpdateMock.mockResolvedValue({ id: 'child-b', name: 'Ben' });

    const response = await PUTChild(
      new Request('http://localhost/api/children/child-b', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(validChildPayload),
      }),
      { params: { id: 'child-b' } }
    );

    expect(response.status).toBe(200);
    expect(childFindFirstMock).toHaveBeenCalledWith({
      where: {
        id: 'child-b',
        userId: { in: ['parent-a', 'parent-b'] },
        archivedAt: null,
      },
      select: {
        userId: true,
        birthDate: true,
        cycle2027Group: true,
        cycle2027GroupManual: true,
      },
    });
    expect(childUpdateMock).toHaveBeenCalled();
  });

  it('does not update a child belonging to another family', async () => {
    getSessionMock.mockResolvedValue({ user: { id: 'parent-a' } });
    childOwnerIdsMock.mockResolvedValue(['parent-a', 'parent-b']);
    childFindFirstMock.mockResolvedValue(null);

    const response = await PUTChild(
      new Request('http://localhost/api/children/child-c', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(validChildPayload),
      }),
      { params: { id: 'child-c' } }
    );

    expect(response.status).toBe(404);
    expect(childUpdateMock).not.toHaveBeenCalled();
  });
});
