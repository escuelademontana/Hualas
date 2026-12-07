/** @jest-environment node */

import { POST } from '../route';

describe('POST /api/transporte/register', () => {
  it('sends families to the standard Hualas registration flow', async () => {
    const response = await POST();

    expect(response.status).toBe(410);
    await expect(response.json()).resolves.toEqual({
      error: 'transport_registration_retired',
      next: '/register?returnTo=%2Ftransporte',
    });
  });
});
