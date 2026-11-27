/** @jest-environment node */

import { compare } from 'bcrypt';
import { POST } from '../route';

jest.mock('bcrypt', () => ({ compare: jest.fn() }));
jest.mock('@/lib/prisma', () => ({
  prisma: { user: { findUnique: jest.fn() } },
}));
jest.mock('@/lib/mobile-auth', () => ({
  createMobileSession: jest.fn(),
  getMobileAllowedRoles: jest.fn(),
}));
jest.mock('@/lib/validations/auth', () => ({
  loginSchema: {
    extend: () => ({
      safeParse: (body: unknown) => ({ success: true, data: body }),
    }),
  },
}));

import { prisma } from '@/lib/prisma';

describe('mobile login with transport-only scope', () => {
  it('rejects the account before issuing a bearer token', async () => {
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({
      id: 'transport-family',
      email: 'family@example.test',
      password: 'hash',
      isActive: true,
      accessScope: 'TRANSPORT_ONLY',
      roleAssignments: [],
    });
    const response = await POST(
      new Request('http://localhost/api/mobile/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: 'family@example.test',
          password: 'password',
        }),
      })
    );
    expect(response.status).toBe(401);
    expect(compare).not.toHaveBeenCalled();
  });
});
