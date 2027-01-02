import {
  buildAccountingCashboxTotals,
  buildAccountingCategoryTotals,
  buildAccountingReportEntries,
  filterAccountingReportEntriesByCashbox,
  summarizeAccounting,
} from '../accounting-summary';
import { getAccountingPaymentDate } from '../accounting';

describe('accounting summary helpers', () => {
  it('includes additional reconciled income sources in total income and balance', () => {
    const summary = summarizeAccounting({
      movements: [],
      manualPayments: [],
      mpPayments: [],
      additionalIncome: [
        {
          id: 'income-social-fee',
          date: '2026-05-03T12:00:00.000Z',
          source: 'Cuota social',
          category: 'Cuotas sociales',
          description: 'Socio · Cuota social',
          amount: 850000,
        },
      ],
    });

    expect(summary).toMatchObject({
      additionalIncome: 850000,
      totalIncome: 850000,
      totalExpense: 0,
      netBalance: 850000,
    });
  });

  it('counts manual payments and Mercado Pago as income and expenses only from movements', () => {
    const summary = summarizeAccounting({
      movements: [
        {
          id: 'm-1',
          date: '2026-05-01T12:00:00.000Z',
          amount: 1000,
          type: 'INCOME',
          category: 'Cuotas',
          description: 'Cuota mensual',
        },
        {
          id: 'm-2',
          date: '2026-05-02T12:00:00.000Z',
          amount: 250,
          type: 'EXPENSE',
          category: 'Salarios',
          description: 'Pago profesor',
        },
      ],
      manualPayments: [
        {
          id: 'p-1',
          paidAt: '2026-05-03T12:00:00.000Z',
          amount: 400,
          customerName: 'Socio Manual',
          activities: ['Actividad A'],
          receiptUrl: 'https://example.com/manual.pdf',
        },
      ],
      mpPayments: [
        {
          id: 'mp-1',
          receiptDate: '2026-05-04T12:00:00.000Z',
          amount: 600,
          participantName: 'Socio MP',
          activityName: 'Actividad B',
          receipt: 'MP-123',
        },
      ],
    });

    expect(summary).toEqual({
      movementIncome: 1000,
      movementExpense: 250,
      manualIncome: 400,
      mpIncome: 600,
      professorExpense: 0,
      additionalIncome: 0,
      totalIncome: 2000,
      totalExpense: 250,
      netBalance: 1750,
    });
  });

  it('builds a unified export list sorted by most recent first', () => {
    const entries = buildAccountingReportEntries({
      movements: [
        {
          id: 'm-1',
          date: '2026-05-01T12:00:00.000Z',
          amount: 1000,
          type: 'INCOME',
          category: 'Cuotas',
          description: 'Cuota mensual',
          receiptNumber: 'R-1',
        },
      ],
      manualPayments: [
        {
          id: 'p-1',
          paidAt: '2026-05-03T12:00:00.000Z',
          amount: 400,
          customerName: 'Socio Manual',
          activities: ['Actividad A'],
          receiptUrl: 'https://example.com/manual.pdf',
        },
      ],
      mpPayments: [
        {
          id: 'mp-1',
          receiptDate: '2026-05-04T12:00:00.000Z',
          amount: 600,
          participantName: 'Socio MP',
          activityName: 'Actividad B',
          receipt: 'MP-123',
        },
      ],
    });

    expect(entries).toHaveLength(3);
    expect(entries[0]).toMatchObject({
      id: 'mp:mp-1',
      source: 'Cobro Mercado Pago',
      type: 'INCOME',
      category: 'Cobros de Mercado Pago',
      amount: 600,
      reference: 'MP-123',
    });
    expect(entries[1]).toMatchObject({
      id: 'manual:p-1',
      source: 'Cobro por transferencia',
      type: 'INCOME',
      category: 'Transferencias recibidas',
      amount: 400,
    });
    expect(entries[2]).toMatchObject({
      id: 'movement:m-1',
      source: 'Movimiento manual',
      type: 'INCOME',
      category: 'Cuotas',
      amount: 1000,
      reference: 'R-1',
    });
  });

  it('builds category totals including manual payments and Mercado Pago', () => {
    const totals = buildAccountingCategoryTotals([
      {
        category: 'Cuotas',
        type: 'INCOME',
        amount: 1000,
      },
      {
        category: 'Transferencias recibidas',
        type: 'INCOME',
        amount: 400,
      },
      {
        category: 'Cobros de Mercado Pago',
        type: 'INCOME',
        amount: 600,
      },
      {
        category: 'Salarios',
        type: 'EXPENSE',
        amount: 250,
      },
    ]);

    expect(totals).toEqual({
      Cuotas: { income: 1000, expense: 0 },
      'Transferencias recibidas': { income: 400, expense: 0 },
      'Cobros de Mercado Pago': { income: 600, expense: 0 },
      Salarios: { income: 0, expense: 250 },
    });
  });

  it('groups income and expenses by their assigned cashbox', () => {
    const totals = buildAccountingCashboxTotals([
      {
        cashboxId: 'club',
        cashboxName: 'Caja social / club',
        type: 'INCOME',
        amount: 1000,
      },
      {
        cashboxId: 'activity-1',
        cashboxName: 'Trekking',
        type: 'INCOME',
        amount: 2000,
      },
      {
        cashboxId: 'activity-1',
        cashboxName: 'Trekking',
        type: 'EXPENSE',
        amount: 500,
      },
    ]);

    expect(totals).toEqual({
      club: { name: 'Caja social / club', income: 1000, expense: 0 },
      'activity-1': { name: 'Trekking', income: 2000, expense: 500 },
    });
  });

  it('filters report entries to one selected activity cashbox', () => {
    const entries = [
      {
        id: 'activity-income',
        date: '2026-05-01T12:00:00.000Z',
        source: 'Cobro de actividad',
        type: 'INCOME' as const,
        category: 'Actividades',
        description: 'Inscripción',
        amount: 2000,
        reference: null,
        cashboxId: 'activity-1',
        cashboxName: 'Trekking',
      },
      {
        id: 'club-income',
        date: '2026-05-01T12:00:00.000Z',
        source: 'Cuota social',
        type: 'INCOME' as const,
        category: 'Cuotas sociales',
        description: 'Cuota',
        amount: 1000,
        reference: null,
        cashboxId: 'club',
        cashboxName: 'Caja social / club',
      },
    ];

    expect(
      filterAccountingReportEntriesByCashbox(entries, 'activity-1')
    ).toEqual([entries[0]]);
    expect(filterAccountingReportEntriesByCashbox(entries)).toEqual(entries);
  });

  it('falls back to updatedAt or createdAt for manual payment dates', () => {
    expect(
      getAccountingPaymentDate({
        paidAt: null,
        updatedAt: '2026-05-03T12:00:00.000Z',
        createdAt: '2026-05-01T12:00:00.000Z',
      })?.toISOString()
    ).toBe('2026-05-03T12:00:00.000Z');

    expect(
      getAccountingPaymentDate({
        paidAt: null,
        updatedAt: null,
        createdAt: '2026-05-01T12:00:00.000Z',
      })?.toISOString()
    ).toBe('2026-05-01T12:00:00.000Z');
  });
});
