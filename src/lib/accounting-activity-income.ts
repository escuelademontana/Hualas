export type ActivityReceiptReference = {
  id: string;
  receipt: string | null;
};

export type ActivityPaymentReference = {
  activityParticipantId: string;
  paymentReference: string;
};

export function getUnmatchedActivityReceipts<
  TReceipt extends ActivityReceiptReference,
>(receipts: TReceipt[], payments: ActivityPaymentReference[]) {
  const referencesByParticipant = new Map<string, Set<string>>();

  for (const payment of payments) {
    const references =
      referencesByParticipant.get(payment.activityParticipantId) ?? new Set();
    references.add(payment.paymentReference);
    referencesByParticipant.set(payment.activityParticipantId, references);
  }

  return receipts.filter((receipt) => {
    if (!receipt.receipt) return false;
    return !referencesByParticipant.get(receipt.id)?.has(receipt.receipt);
  });
}
