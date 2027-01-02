import {
  shouldChargeAdultSocialFee,
  shouldChargeChildSocialFee,
} from '../social-fee-eligibility';

describe('social fee eligibility', () => {
  it('does not charge transport-only families', () => {
    expect(
      shouldChargeAdultSocialFee({
        active: false,
        hasOtherActivity: false,
        hasSummerChild: false,
        hasOwnPayment: false,
      })
    ).toBe(false);
    expect(
      shouldChargeChildSocialFee({
        active: false,
        hasOtherActivity: false,
        hasSummerActivity: false,
      })
    ).toBe(false);
  });

  it('keeps summer-only children covered by the package', () => {
    expect(
      shouldChargeChildSocialFee({
        active: true,
        hasOtherActivity: false,
        hasSummerActivity: true,
      })
    ).toBe(false);
    expect(
      shouldChargeAdultSocialFee({
        active: true,
        hasOtherActivity: false,
        hasSummerChild: true,
        hasOwnPayment: false,
      })
    ).toBe(false);
  });

  it('preserves explicit club membership and other activity obligations', () => {
    expect(
      shouldChargeAdultSocialFee({
        active: true,
        hasOtherActivity: false,
        hasSummerChild: true,
        hasOwnPayment: true,
      })
    ).toBe(true);
    expect(
      shouldChargeChildSocialFee({
        active: false,
        hasOtherActivity: true,
        hasSummerActivity: true,
      })
    ).toBe(true);
  });
});
