import { mergeAccountingIncomeSources } from '../accounting-income';

describe('merge accounting income sources', () => {
  it('counts approved transactions once and uses unmatched domain rows as fallback income', () => {
    const entries = mergeAccountingIncomeSources({
      payments: [
        {
          id: 'payment-manual-1',
          providerPaymentId: null,
          provider: 'MANUAL_TRANSFER',
          status: 'APPROVED',
          amount: 30000,
          paidAt: '2026-06-05T12:00:00.000Z',
          updatedAt: null,
          createdAt: '2026-06-01T12:00:00.000Z',
          payerName: 'Familia Ejemplo',
          receiptUrl: null,
          responsibleName: 'Familia Ejemplo',
          orderTotal: 30000,
          items: [
            {
              description: 'Cuota social',
              conceptCode: 'SOCIAL_FEE',
              total: 10000,
              activityId: null,
              activityName: null,
            },
            {
              description: 'Trekking',
              conceptCode: 'ACTIVITY_FEE',
              total: 20000,
              activityId: 'activity-trekking',
              activityName: 'Trekking',
            },
          ],
        },
        {
          id: 'payment-pending-1',
          providerPaymentId: 'pending-ref',
          provider: 'MERCADO_PAGO',
          status: 'PENDING',
          amount: 50000,
          paidAt: null,
          updatedAt: null,
          createdAt: '2026-06-06T12:00:00.000Z',
          payerName: null,
          receiptUrl: null,
          responsibleName: 'Pendiente',
          orderTotal: 50000,
          items: [],
        },
      ],
      socialFeePayments: [
        {
          id: 'fee-1',
          paymentReference: 'payment-manual-1',
          amount: 10000,
          createdAt: '2026-06-05T12:00:00.000Z',
          participantName: 'Socio con pago manual',
        },
        {
          id: 'fee-2',
          paymentReference: 'legacy-fee-ref',
          amount: 8000,
          createdAt: '2026-06-07T12:00:00.000Z',
          participantName: 'Socio con registro legado',
        },
      ],
      activityPayments: [
        {
          id: 'activity-payment-1',
          paymentReference: 'payment-manual-1',
          amount: 20000,
          paidAt: '2026-06-05T12:00:00.000Z',
          participantName: 'Participante',
          activityName: 'Trekking',
        },
        {
          id: 'activity-payment-2',
          paymentReference: 'legacy-activity-ref',
          amount: 12000,
          paidAt: '2026-06-08T12:00:00.000Z',
          participantName: 'Otro participante',
          activityName: 'Escalada',
        },
      ],
      legacyActivityReceipts: [
        {
          id: 'legacy-receipt-1',
          receipt: 'legacy-activity-ref',
          amount: 12000,
          receiptDate: '2026-06-08T12:00:00.000Z',
          createdAt: '2026-06-08T12:00:00.000Z',
          participantName: 'Otro participante',
          activityName: 'Escalada',
        },
        {
          id: 'legacy-receipt-2',
          receipt: 'legacy-receipt-only',
          amount: 9000,
          receiptDate: '2026-06-09T12:00:00.000Z',
          createdAt: '2026-06-09T12:00:00.000Z',
          participantName: 'Registro antiguo',
          activityName: 'Kayak',
        },
      ],
      from: new Date('2026-06-01T00:00:00.000Z'),
      to: new Date('2026-06-30T23:59:59.999Z'),
    });

    expect(entries.map((entry) => entry.id)).toEqual([
      'activity-receipt:legacy-receipt-2',
      'activity-payment:activity-payment-2',
      'social-fee:fee-2',
      'payment:payment-manual-1:item:0',
      'payment:payment-manual-1:item:1',
    ]);
    expect(entries.reduce((sum, entry) => sum + entry.amount, 0)).toBe(59000);
    expect(entries.slice(-2)).toMatchObject([
      {
        category: 'Cuotas sociales',
        cashboxId: 'club',
        cashboxName: 'Caja social / club',
        amount: 10000,
      },
      {
        category: 'Cobros de actividades',
        cashboxId: 'activity-trekking',
        cashboxName: 'Trekking',
        amount: 20000,
      },
    ]);
  });

  it('uses payment update and creation timestamps when paidAt is absent', () => {
    const entries = mergeAccountingIncomeSources({
      payments: [
        {
          id: 'payment-fallback-date',
          providerPaymentId: null,
          provider: 'CASH',
          status: 'APPROVED',
          amount: 0,
          paidAt: null,
          updatedAt: '2026-06-10T12:00:00.000Z',
          createdAt: '2026-06-01T12:00:00.000Z',
          payerName: null,
          receiptUrl: null,
          responsibleName: 'Caja',
          orderTotal: 4500,
          items: [],
        },
      ],
      socialFeePayments: [],
      activityPayments: [],
      legacyActivityReceipts: [],
      from: new Date('2026-06-01T00:00:00.000Z'),
      to: new Date('2026-06-30T23:59:59.999Z'),
    });

    expect(entries[0]).toMatchObject({
      amount: 4500,
      date: new Date('2026-06-10T12:00:00.000Z'),
      provider: 'CASH',
    });
  });

  it('keeps payment amounts that exceed item details visible as unassigned differences', () => {
    const entries = mergeAccountingIncomeSources({
      payments: [
        {
          id: 'payment-with-adjustment',
          providerPaymentId: 'mp-1',
          provider: 'MERCADO_PAGO',
          status: 'APPROVED',
          amount: 1250,
          paidAt: '2026-06-10T12:00:00.000Z',
          updatedAt: null,
          createdAt: '2026-06-10T12:00:00.000Z',
          payerName: 'Familia Ejemplo',
          receiptUrl: null,
          responsibleName: 'Familia Ejemplo',
          orderTotal: 1250,
          items: [
            {
              description: 'Cuota social',
              conceptCode: 'SOCIAL_FEE',
              total: 1000,
              activityId: null,
              activityName: null,
            },
          ],
        },
      ],
      socialFeePayments: [],
      activityPayments: [],
      legacyActivityReceipts: [],
    });

    expect(entries).toMatchObject([
      {
        amount: 1000,
        cashboxId: 'club',
        category: 'Cuotas sociales',
      },
      {
        amount: 250,
        cashboxId: 'unassigned',
        category: 'Diferencia de conciliación',
      },
    ]);
    expect(entries.reduce((sum, entry) => sum + entry.amount, 0)).toBe(1250);
  });
});
