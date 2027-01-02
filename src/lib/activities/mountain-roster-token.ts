import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

type RosterToken = {
  userId: string;
  email: string;
  expiresAt: number;
  nonce: string;
};

function signature(payload: string) {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error('Falta configurar NEXTAUTH_SECRET');
  return createHmac('sha256', secret)
    .update('mountain-roster:' + payload)
    .digest('base64url');
}

export function createMountainRosterToken(userId: string, email: string) {
  const token: RosterToken = {
    userId,
    email: email.trim().toLowerCase(),
    expiresAt: Date.now() + 30 * 60 * 1000,
    nonce: randomBytes(16).toString('hex'),
  };
  const payload = Buffer.from(JSON.stringify(token)).toString('base64url');
  return payload + '.' + signature(payload);
}

export function verifyMountainRosterToken(
  value: unknown,
  userId: string,
  email: string
) {
  if (typeof value !== 'string' || value.length > 1500) return false;
  const [payload, supplied, extra] = value.split('.');
  if (!payload || !supplied || extra) return false;
  try {
    const expected = Buffer.from(signature(payload));
    const actual = Buffer.from(supplied);
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual))
      return false;
    const token = JSON.parse(
      Buffer.from(payload, 'base64url').toString()
    ) as RosterToken;
    return (
      token.userId === userId &&
      token.email === email.trim().toLowerCase() &&
      Number.isFinite(token.expiresAt) &&
      token.expiresAt > Date.now()
    );
  } catch {
    return false;
  }
}
