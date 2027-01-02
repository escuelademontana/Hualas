export function shouldChargeAdultSocialFee({
  active,
  hasOtherActivity,
  hasSummerChild,
  hasOwnPayment,
}: {
  active: boolean;
  hasOtherActivity: boolean;
  hasSummerChild: boolean;
  hasOwnPayment: boolean;
}) {
  return hasOtherActivity || (active && (!hasSummerChild || hasOwnPayment));
}

export function shouldChargeChildSocialFee({
  active,
  hasOtherActivity,
  hasSummerActivity,
}: {
  active: boolean;
  hasOtherActivity: boolean;
  hasSummerActivity: boolean;
}) {
  return hasOtherActivity || (active && !hasSummerActivity);
}
