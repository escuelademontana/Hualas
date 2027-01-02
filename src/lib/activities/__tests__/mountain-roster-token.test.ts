import {
  createMountainRosterToken,
  verifyMountainRosterToken,
} from '../mountain-roster-token';

describe('mountain roster email verification', () => {
  const originalSecret = process.env.NEXTAUTH_SECRET;
  beforeEach(() => {
    process.env.NEXTAUTH_SECRET = 'test-secret';
    jest.useFakeTimers().setSystemTime(new Date('2027-01-01T12:00:00Z'));
  });
  afterEach(() => {
    jest.useRealTimers();
    if (originalSecret === undefined) delete process.env.NEXTAUTH_SECRET;
    else process.env.NEXTAUTH_SECRET = originalSecret;
  });

  it('binds the token to the verified account and email', () => {
    const token = createMountainRosterToken('user-1', 'family@example.com');
    expect(
      verifyMountainRosterToken(token, 'user-1', 'FAMILY@example.com')
    ).toBe(true);
    expect(
      verifyMountainRosterToken(token, 'user-2', 'family@example.com')
    ).toBe(false);
    expect(
      verifyMountainRosterToken(token, 'user-1', 'other@example.com')
    ).toBe(false);
    expect(
      verifyMountainRosterToken(token + 'x', 'user-1', 'family@example.com')
    ).toBe(false);
  });

  it('rejects expired links', () => {
    const token = createMountainRosterToken('user-1', 'family@example.com');
    jest.advanceTimersByTime(31 * 60_000);
    expect(
      verifyMountainRosterToken(token, 'user-1', 'family@example.com')
    ).toBe(false);
  });
});
