import { getUnmatchedActivityReceipts } from '../accounting-activity-income';

describe('getUnmatchedActivityReceipts', () => {
  it('keeps legacy receipts unless the same participant has a detailed payment with that reference', () => {
    const receipts = [
      { id: 'participant-1', receipt: 'payment-1' },
      { id: 'participant-2', receipt: 'legacy-receipt' },
      { id: 'participant-3', receipt: 'shared-payment' },
      { id: 'participant-4', receipt: null },
      { id: 'participant-5', receipt: '' },
    ];
    const payments = [
      {
        activityParticipantId: 'participant-1',
        paymentReference: 'payment-1',
      },
      {
        activityParticipantId: 'participant-3',
        paymentReference: 'different-reference',
      },
    ];

    expect(getUnmatchedActivityReceipts(receipts, payments)).toEqual([
      { id: 'participant-2', receipt: 'legacy-receipt' },
      { id: 'participant-3', receipt: 'shared-payment' },
    ]);
  });
});
