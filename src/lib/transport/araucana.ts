const ARAUCANA_API = 'https://araucana.vercel.app/api/v1/agencias';

export class AraucanaApiError extends Error {
  status: number;
  code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = 'AraucanaApiError';
    this.status = status;
    this.code = code;
  }
}

export function hasAraucanaToken() {
  return Boolean(process.env.ARAUCANA_TOKEN?.trim());
}

export async function araucanaRequest<T>(
  path: string,
  options: { method?: string; body?: unknown } = {}
): Promise<T> {
  const token = process.env.ARAUCANA_TOKEN?.trim();
  if (!token) throw new AraucanaApiError(503, 'araucana_not_configured');

  const response = await fetch(`${ARAUCANA_API}${path}`, {
    method: options.method ?? 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
    cache: 'no-store',
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new AraucanaApiError(
      response.status,
      typeof payload?.error === 'string'
        ? payload.error
        : 'araucana_request_failed',
      typeof payload?.code === 'string' ? payload.code : undefined
    );
  }
  return payload as T;
}

export function araucanaReference(serviceDayId: string) {
  return `HUA-${serviceDayId}`;
}

export function normalizeAraucanaDocumentType(
  value: string | null | undefined
) {
  const normalized =
    value
      ?.trim()
      .toUpperCase()
      .replace(/[^A-Z]/g, '') ?? '';
  if (normalized === 'PASAPORTE') return 'PAS';
  return ['DNI', 'PAS', 'CI', 'LC', 'LE'].includes(normalized)
    ? normalized
    : normalized
      ? 'OTRO'
      : null;
}
