/** @jest-environment node */

import { NextRequest } from 'next/server';
import { middleware } from '@/middleware';

jest.mock('next-auth/jwt', () => ({ getToken: jest.fn() }));

import { getToken } from 'next-auth/jwt';

describe('middleware account-scope isolation', () => {
  beforeEach(() => jest.clearAllMocks());

  it.each([
    '/profile/children',
    '/admin/users',
    '/api/children',
    '/api/mobile/home',
  ])('blocks transport-only account from %s', async (path) => {
    (getToken as jest.Mock).mockResolvedValue({
      accessScope: 'TRANSPORT_ONLY',
    });
    const response = await middleware(
      new NextRequest(`http://localhost${path}`)
    );
    expect(response?.status).toBe(path.startsWith('/api/') ? 403 : 307);
    if (path.startsWith('/api/'))
      expect(await response?.json()).toEqual({ error: 'transport_scope_only' });
    else expect(response?.headers.get('location')).toContain('/transporte');
  });

  it('allows transport-only account to access its dedicated endpoints', async () => {
    (getToken as jest.Mock).mockResolvedValue({
      accessScope: 'TRANSPORT_ONLY',
    });
    const response = await middleware(
      new NextRequest('http://localhost/api/transporte/reservations')
    );
    expect(response?.status).toBe(200);
  });

  it('keeps the existing Hualas account path unchanged', async () => {
    (getToken as jest.Mock).mockResolvedValue({ accessScope: 'HUALAS' });
    const response = await middleware(
      new NextRequest('http://localhost/profile/children')
    );
    expect(response?.status).toBe(200);
  });
});
