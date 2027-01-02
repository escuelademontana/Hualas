import {
  araucanaRequest,
  AraucanaApiError,
  normalizeAraucanaDocumentType,
} from '../araucana';
import {
  decryptAraucanaWebhookSecret,
  encryptAraucanaWebhookSecret,
} from '../araucana-secrets';

describe('Araucana integration helpers', () => {
  const originalNextAuthSecret = process.env.NEXTAUTH_SECRET;
  const originalFetch = global.fetch;

  afterEach(() => {
    if (originalNextAuthSecret === undefined)
      delete process.env.NEXTAUTH_SECRET;
    else process.env.NEXTAUTH_SECRET = originalNextAuthSecret;
    delete process.env.ARAUCANA_TOKEN;
    if (originalFetch === undefined)
      delete (global as { fetch?: typeof fetch }).fetch;
    else global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('normalizes the child document types accepted by Araucana', () => {
    expect(normalizeAraucanaDocumentType('DNI')).toBe('DNI');
    expect(normalizeAraucanaDocumentType('PASAPORTE')).toBe('PAS');
    expect(normalizeAraucanaDocumentType('OTRO')).toBe('OTRO');
    expect(normalizeAraucanaDocumentType(null)).toBeNull();
  });

  it('encrypts and decrypts the one-time webhook secret', () => {
    process.env.NEXTAUTH_SECRET = 'test-server-secret-with-enough-entropy';
    const encrypted = encryptAraucanaWebhookSecret('webhook-signature-secret');
    expect(encrypted).not.toContain('webhook-signature-secret');
    expect(decryptAraucanaWebhookSecret(encrypted)).toBe(
      'webhook-signature-secret'
    );
  });

  it('rejects encrypted secrets after the server key changes', () => {
    process.env.NEXTAUTH_SECRET = 'first-server-secret';
    const encrypted = encryptAraucanaWebhookSecret('secret');
    process.env.NEXTAUTH_SECRET = 'second-server-secret';
    expect(() => decryptAraucanaWebhookSecret(encrypted)).toThrow();
  });

  it('keeps API authentication server-side and reports an absent token', async () => {
    await expect(araucanaRequest('/viajes-especiales')).rejects.toMatchObject({
      status: 503,
      code: undefined,
    } satisfies Partial<AraucanaApiError>);

    process.env.ARAUCANA_TOKEN = 'server-only-test-token';
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ ok: true }),
    } as Response);
    Object.defineProperty(global, 'fetch', {
      configurable: true,
      writable: true,
      value: fetchMock,
    });
    await expect(araucanaRequest('/viajes-especiales')).resolves.toEqual({
      ok: true,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://araucana.vercel.app/api/v1/agencias/viajes-especiales',
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer server-only-test-token',
        }),
      })
    );
  });
});
