import { normalizeMercadoPagoMetadata } from '../mercadopago-metadata';
import { parseSocialFeePaymentLines } from '../social-fee';

jest.mock('@/lib/prisma', () => ({ prisma: {} }));

describe('Mercado Pago metadata', () => {
  const lines = [
    { userId: 'parent', childId: null, month: 12, year: 2026, amount: 1100000 },
  ];

  it('reads camelCase checkout metadata and preserves the requested period', () => {
    const metadata = normalizeMercadoPagoMetadata({
      userId: 'parent',
      socialFeePaymentLines: JSON.stringify(lines),
      chargedSocialFeePaymentLines: JSON.stringify(lines),
    });
    expect(metadata.userId).toBe('parent');
    expect(parseSocialFeePaymentLines(metadata.socialFeePaymentLines)).toEqual(
      lines
    );
    expect(
      parseSocialFeePaymentLines(metadata.chargedSocialFeePaymentLines)
    ).toEqual(lines);
  });

  it('accepts snake_case fields and array values', () => {
    const metadata = normalizeMercadoPagoMetadata({
      user_id: 'parent',
      social_fee_payment_lines: lines,
      charged_social_fee_payment_lines: [],
    });
    expect(metadata.userId).toBe('parent');
    expect(parseSocialFeePaymentLines(metadata.socialFeePaymentLines)).toEqual(
      lines
    );
    expect(metadata.chargedSocialFeePaymentLines).toBe('[]');
  });

  it('distinguishes missing charged lines from an empty list', () => {
    expect(
      normalizeMercadoPagoMetadata(null).chargedSocialFeePaymentLines
    ).toBeUndefined();
  });
});
