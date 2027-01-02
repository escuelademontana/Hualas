export function normalizeMercadoPagoMetadata(value: unknown) {
  const source =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const field = (camel: string, snake: string) =>
    source[camel] ?? source[snake];
  const jsonField = (camel: string, snake: string) => {
    const item = field(camel, snake);
    return Array.isArray(item) ? JSON.stringify(item) : item;
  };
  return {
    userId: field('userId', 'user_id'),
    refs: source.refs,
    socialFeeAmount: field('socialFeeAmount', 'social_fee_amount'),
    socialFeeParticipants: jsonField(
      'socialFeeParticipants',
      'social_fee_participants'
    ),
    socialFeePaymentLines: jsonField(
      'socialFeePaymentLines',
      'social_fee_payment_lines'
    ),
    chargedSocialFeePaymentLines: jsonField(
      'chargedSocialFeePaymentLines',
      'charged_social_fee_payment_lines'
    ),
    shouldChargeSocialFee: field(
      'shouldChargeSocialFee',
      'should_charge_social_fee'
    ),
    activityMonthlyPaymentLines: jsonField(
      'activityMonthlyPaymentLines',
      'activity_monthly_payment_lines'
    ),
    familyDiscountAmount: field(
      'familyDiscountAmount',
      'family_discount_amount'
    ),
  };
}
