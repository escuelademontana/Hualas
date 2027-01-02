'use client';

import { useEffect, useMemo, useState } from 'react';
import { Download, FileDown, Loader2, RefreshCw } from 'lucide-react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Button } from '@/components/ui/button';
import {
  centsToPesos,
  formatAccountingDate,
  formatAmount,
} from '@/lib/accounting';
import {
  buildAccountingCashboxTotals,
  buildAccountingCategoryTotals,
} from '@/lib/accounting-summary';

type ExportSource =
  | 'movements'
  | 'manualPayments'
  | 'mpPayments'
  | 'professorPayments'
  | 'additionalIncome';
type ChartMode = 'month' | 'year';
type SourceFilter = '' | ExportSource;

type TimelineBucket = {
  key: string;
  label: string;
  income: number;
  expense: number;
};

type ReportData = {
  activities: Array<{ id: string; name: string }>;
  totalIncome: number;
  totalExpense: number;
  netBalance: number;
  totalManualPayments: number;
  totalMp: number;
  byCategory: Record<string, { income: number; expense: number }>;
  byCashbox: Record<string, { name: string; income: number; expense: number }>;
  movements: Array<{
    id: string;
    date: string;
    amount: number;
    type: 'INCOME' | 'EXPENSE';
    category: string;
    description: string;
    receiptNumber: string | null;
    receiptImage: string | null;
  }>;
  manualPayments: Array<{
    id: string;
    paidAt: string | null;
    amount: number;
    customerName: string;
    activities: string[];
    receiptUrl: string | null;
  }>;
  mpPayments: Array<{
    id: string;
    receiptDate: string | null;
    receipt: string | null;
    activityName: string;
    amount: number;
    participantName: string;
    cashboxId: string;
    cashboxName: string;
  }>;
  entries: Array<{
    id: string;
    date: string;
    source: string;
    type: 'INCOME' | 'EXPENSE';
    category: string;
    description: string;
    amount: number;
    reference: string | null;
    cashboxId: string;
    cashboxName: string;
  }>;
};

const today = new Date();
const defaultFrom = new Date(today.getFullYear(), today.getMonth(), 1)
  .toISOString()
  .slice(0, 10);
const defaultTo = new Date(today.getFullYear(), today.getMonth() + 1, 0)
  .toISOString()
  .slice(0, 10);

const MONTH_LABELS = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
] as const;

function buildTimelineBuckets(entries: ReportData['entries'], mode: ChartMode) {
  const buckets = new Map<string, TimelineBucket>();

  for (const entry of entries) {
    const key =
      mode === 'year' ? entry.date.slice(0, 4) : entry.date.slice(0, 7);
    const bucket =
      buckets.get(key) ??
      ({
        key,
        label:
          mode === 'year'
            ? key
            : (() => {
                const year = Number(key.slice(0, 4));
                const month = Number(key.slice(5, 7));
                return `${MONTH_LABELS[month - 1]} ${year}`;
              })(),
        income: 0,
        expense: 0,
      } satisfies TimelineBucket);

    if (entry.type === 'INCOME') {
      bucket.income += entry.amount;
    } else {
      bucket.expense += entry.amount;
    }

    buckets.set(key, bucket);
  }

  return [...buckets.values()].sort((a, b) => a.key.localeCompare(b.key));
}

function formatTimelineValue(value: number) {
  return formatAmount(value);
}

function ReportsTimelineChart({
  buckets,
  mode,
  onModeChange,
}: {
  buckets: TimelineBucket[];
  mode: ChartMode;
  onModeChange: (mode: ChartMode) => void;
}) {
  const maxValue = Math.max(
    0,
    ...buckets.map((bucket) => Math.max(bucket.income, bucket.expense))
  );
  const totalIncome = buckets.reduce((sum, bucket) => sum + bucket.income, 0);
  const totalExpense = buckets.reduce((sum, bucket) => sum + bucket.expense, 0);
  const periodLabel =
    buckets.length === 1
      ? mode === 'month'
        ? 'mes'
        : 'año'
      : mode === 'month'
        ? 'meses'
        : 'años';

  return (
    <article className="rounded-2xl border bg-card p-5 shadow-sm">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1">
          <h3 className="text-lg font-semibold tracking-tight">
            Gráficas de reportes
          </h3>
          <p className="text-sm text-muted-foreground">
            Compará ingresos y egresos agrupados por mes o por año.
          </p>
        </div>

        <div className="inline-flex rounded-full border bg-muted/30 p-1">
          <Button
            type="button"
            variant={mode === 'month' ? 'primary' : 'ghost'}
            className="h-9 px-4"
            onClick={() => onModeChange('month')}
          >
            Por mes
          </Button>
          <Button
            type="button"
            variant={mode === 'year' ? 'primary' : 'ghost'}
            className="h-9 px-4"
            onClick={() => onModeChange('year')}
          >
            Por año
          </Button>
        </div>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="overflow-x-auto rounded-2xl border bg-background/70 p-4">
          {buckets.length === 0 ? (
            <p className="py-16 text-center text-sm text-muted-foreground">
              No hay datos para mostrar en esta vista.
            </p>
          ) : (
            <div className="min-w-[640px]">
              <div className="mb-3 flex items-center justify-between text-xs text-muted-foreground">
                <span>{formatTimelineValue(0)}</span>
                <span>{formatTimelineValue(maxValue)}</span>
              </div>

              <div className="flex items-end gap-3">
                {buckets.map((bucket) => {
                  const incomeHeight =
                    maxValue === 0
                      ? 0
                      : (Math.max(bucket.income, 0) / maxValue) * 100;
                  const expenseHeight =
                    maxValue === 0
                      ? 0
                      : (Math.max(bucket.expense, 0) / maxValue) * 100;

                  return (
                    <div
                      key={bucket.key}
                      className="flex w-20 shrink-0 flex-col items-center gap-2"
                    >
                      <div
                        className="flex h-56 w-full items-end gap-2 rounded-2xl bg-muted/30 px-3 pb-3 pt-4"
                        aria-label={`${bucket.label}: ingresos ${formatTimelineValue(
                          bucket.income
                        )}, egresos ${formatTimelineValue(bucket.expense)}`}
                      >
                        <div className="flex h-full flex-1 items-end">
                          <div
                            className="w-full rounded-t-lg bg-emerald-500"
                            style={{ height: `${incomeHeight}%` }}
                            title={`${bucket.label} - Ingresos ${formatTimelineValue(
                              bucket.income
                            )}`}
                          />
                        </div>
                        <div className="flex h-full flex-1 items-end">
                          <div
                            className="w-full rounded-t-lg bg-rose-500"
                            style={{ height: `${expenseHeight}%` }}
                            title={`${bucket.label} - Egresos ${formatTimelineValue(
                              bucket.expense
                            )}`}
                          />
                        </div>
                      </div>

                      <div className="text-center">
                        <p className="text-xs font-medium leading-tight">
                          {bucket.label}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {formatTimelineValue(bucket.income - bucket.expense)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="space-y-3">
          <div className="rounded-2xl border bg-muted/20 p-4">
            <p className="text-sm font-medium">Leyenda</p>
            <div className="mt-3 space-y-2 text-sm">
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full bg-emerald-500" />
                <span>Ingresos</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full bg-rose-500" />
                <span>Egresos</span>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border bg-card p-4">
            <p className="text-sm text-muted-foreground">Vista actual</p>
            <p className="mt-2 text-2xl font-bold tracking-tight">
              {buckets.length} {periodLabel}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Ingresos {formatTimelineValue(totalIncome)}
            </p>
            <p className="text-xs text-muted-foreground">
              Egresos {formatTimelineValue(totalExpense)}
            </p>
            <p className="mt-2 text-sm font-medium">
              Balance {formatTimelineValue(totalIncome - totalExpense)}
            </p>
          </div>
        </div>
      </div>
    </article>
  );
}

export default function ReportsClient({
  initialFrom,
  initialTo,
  initialType,
  initialSource,
}: {
  initialFrom?: string;
  initialTo?: string;
  initialType?: string;
  initialSource?: string;
}) {
  const [from, setFrom] = useState(initialFrom || defaultFrom);
  const [to, setTo] = useState(initialTo || defaultTo);
  const [activityId, setActivityId] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'INCOME' | 'EXPENSE'>(
    initialType === 'INCOME' || initialType === 'EXPENSE' ? initialType : 'all'
  );
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>(
    initialSource === 'movements' ||
      initialSource === 'manualPayments' ||
      initialSource === 'mpPayments' ||
      initialSource === 'professorPayments' ||
      initialSource === 'additionalIncome'
      ? initialSource
      : ''
  );
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [chartMode, setChartMode] = useState<ChartMode>('month');
  const [exportSources, setExportSources] = useState<
    Record<ExportSource, boolean>
  >({
    movements: true,
    manualPayments: true,
    mpPayments: true,
    professorPayments: true,
    additionalIncome: true,
  });

  useEffect(() => {
    setFrom(initialFrom || defaultFrom);
    setTo(initialTo || defaultTo);
    setTypeFilter(
      initialType === 'INCOME' || initialType === 'EXPENSE'
        ? initialType
        : 'all'
    );
    setSourceFilter(
      initialSource === 'movements' ||
        initialSource === 'manualPayments' ||
        initialSource === 'mpPayments' ||
        initialSource === 'professorPayments' ||
        initialSource === 'additionalIncome'
        ? initialSource
        : ''
    );
  }, [initialFrom, initialTo, initialType, initialSource]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams({ from, to });
        if (activityId) params.set('activityId', activityId);
        const res = await fetch(`/api/accounting/reports?${params.toString()}`);
        if (!res.ok) throw new Error('No se pudo cargar el reporte');
        const json = (await res.json()) as ReportData;
        if (!cancelled) setData(json);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'No se pudo cargar');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [from, to, activityId]);

  const selectedActivity = data?.activities.find(
    (activity) => activity.id === activityId
  );

  const reportEntries = useMemo(() => {
    if (!data) return [];

    return data.entries.filter((entry) => {
      if (typeFilter !== 'all' && entry.type !== typeFilter) return false;

      switch (sourceFilter) {
        case 'movements':
          return entry.source === 'Movimiento manual';
        case 'manualPayments':
          return entry.source === 'Cobro por transferencia';
        case 'mpPayments':
          return entry.source === 'Cobro Mercado Pago';
        case 'professorPayments':
          return entry.source === 'Pago a profesor';
        case 'additionalIncome':
          return ![
            'Movimiento manual',
            'Cobro por transferencia',
            'Cobro Mercado Pago',
            'Pago a profesor',
          ].includes(entry.source);
        default:
          return true;
      }
    });
  }, [data, sourceFilter, typeFilter]);

  const reportSummary = useMemo(
    () =>
      reportEntries.reduce(
        (totals, entry) => {
          if (entry.type === 'INCOME') totals.totalIncome += entry.amount;
          else totals.totalExpense += entry.amount;
          if (entry.source === 'Cobro por transferencia') {
            totals.totalManualPayments += entry.amount;
          }
          if (entry.source === 'Cobro Mercado Pago') {
            totals.totalMp += entry.amount;
          }
          return totals;
        },
        { totalIncome: 0, totalExpense: 0, totalManualPayments: 0, totalMp: 0 }
      ),
    [reportEntries]
  );

  const categoryRows = useMemo(
    () =>
      Object.entries(buildAccountingCategoryTotals(reportEntries)).sort(
        ([a], [b]) => a.localeCompare(b)
      ),
    [reportEntries]
  );

  const cashboxRows = useMemo(() => {
    return Object.entries(buildAccountingCashboxTotals(reportEntries)).sort(
      ([, left], [, right]) => left.name.localeCompare(right.name)
    );
  }, [reportEntries]);

  const chartBuckets = useMemo(() => {
    return buildTimelineBuckets(reportEntries, chartMode);
  }, [reportEntries, chartMode]);

  const selectedExportEntries = useMemo(() => {
    if (!data) return [];

    return reportEntries.filter((entry) => {
      switch (entry.source) {
        case 'Movimiento manual':
          return exportSources.movements;
        case 'Cobro por transferencia':
          return exportSources.manualPayments;
        case 'Cobro Mercado Pago':
          return exportSources.mpPayments;
        case 'Pago a profesor':
          return exportSources.professorPayments;
        default:
          return exportSources.additionalIncome;
      }
    });
  }, [reportEntries, exportSources]);

  const selectedExportCategoryRows = useMemo(() => {
    return Object.entries(
      buildAccountingCategoryTotals(selectedExportEntries)
    ).sort(([a], [b]) => a.localeCompare(b));
  }, [selectedExportEntries]);

  const selectedExportCashboxRows = useMemo(
    () =>
      Object.entries(buildAccountingCashboxTotals(selectedExportEntries)).sort(
        ([, left], [, right]) => left.name.localeCompare(right.name)
      ),
    [selectedExportEntries]
  );

  const selectedExportSummary = useMemo(
    () =>
      selectedExportEntries.reduce(
        (acc, entry) => {
          if (entry.type === 'INCOME') {
            acc.totalIncome += entry.amount;
          } else {
            acc.totalExpense += entry.amount;
          }

          if (entry.source === 'Cobro por transferencia') {
            acc.totalManualPayments += entry.amount;
          }

          if (entry.source === 'Cobro Mercado Pago') {
            acc.totalMp += entry.amount;
          }

          return acc;
        },
        {
          totalIncome: 0,
          totalExpense: 0,
          totalManualPayments: 0,
          totalMp: 0,
        }
      ),
    [selectedExportEntries]
  );

  const canExport = selectedExportEntries.length > 0;

  const downloadCsv = () => {
    if (!data || !canExport) return;
    const formatCsvAmount = (value: number) => String(centsToPesos(value));
    const lines = [
      [
        'Origen',
        'Caja',
        'Tipo',
        'Fecha',
        'Categoría',
        'Descripción',
        'Monto',
        'Referencia',
      ].join(','),
      ...selectedExportEntries.map((entry) =>
        [
          entry.source,
          entry.cashboxName,
          entry.type,
          entry.date,
          entry.category,
          entry.description,
          formatCsvAmount(entry.amount),
          entry.reference ?? '',
        ]
          .map((field) => `"${String(field).replaceAll('"', '""')}"`)
          .join(',')
      ),
    ];

    const blob = new Blob([lines.join('\n')], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `reporte-contable-${from}-a-${to}${activityId ? '-actividad' : ''}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const downloadPdf = async () => {
    if (!data || !canExport) return;

    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text('Reporte contable', 14, 18);
    doc.setFontSize(10);
    doc.text(`Período: ${from} a ${to}`, 14, 25);
    if (selectedActivity) {
      doc.text(`Caja de actividad: ${selectedActivity.name}`, 14, 31);
    }

    autoTable(doc, {
      startY: selectedActivity ? 38 : 32,
      head: [
        [
          'Ingresos',
          'Egresos',
          'Balance',
          'Cobros por transferencia',
          'Cobros por Mercado Pago',
        ],
      ],
      body: [
        [
          formatAmount(selectedExportSummary.totalIncome),
          formatAmount(selectedExportSummary.totalExpense),
          formatAmount(
            selectedExportSummary.totalIncome -
              selectedExportSummary.totalExpense
          ),
          formatAmount(selectedExportSummary.totalManualPayments),
          formatAmount(selectedExportSummary.totalMp),
        ],
      ],
    });

    autoTable(doc, {
      startY: (doc as any).lastAutoTable.finalY + 10,
      head: [['Caja', 'Ingresos', 'Egresos', 'Balance']],
      body: selectedExportCashboxRows.map(([, totals]) => [
        totals.name,
        formatAmount(totals.income),
        formatAmount(totals.expense),
        formatAmount(totals.income - totals.expense),
      ]),
    });

    autoTable(doc, {
      startY: (doc as any).lastAutoTable.finalY + 10,
      head: [['Categoría', 'Ingresos', 'Egresos']],
      body: selectedExportCategoryRows.map(([category, totals]) => [
        category,
        formatAmount(totals.income),
        formatAmount(totals.expense),
      ]),
    });

    autoTable(doc, {
      startY: (doc as any).lastAutoTable.finalY + 10,
      head: [['Caja', 'Origen', 'Fecha', 'Descripción', 'Monto', 'Referencia']],
      body: selectedExportEntries.map((entry) => [
        entry.cashboxName,
        entry.source,
        formatAccountingDate(entry.date),
        `${entry.category} - ${entry.description}`,
        formatAmount(entry.amount),
        entry.reference ?? '',
      ]),
    });

    doc.save(
      `reporte-contable-${from}-a-${to}${activityId ? '-actividad' : ''}.pdf`
    );
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border bg-card p-5 shadow-sm">
        <div className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <label className="space-y-1 text-sm">
              <span className="font-medium">Desde</span>
              <input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className="w-full rounded-md border bg-background px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium">Caja</span>
              <select
                value={activityId}
                onChange={(event) => setActivityId(event.target.value)}
                className="w-full rounded-md border bg-background px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="">Todas las cajas · General</option>
                {data?.activities.map((activity) => (
                  <option key={activity.id} value={activity.id}>
                    {activity.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium">Tipo de movimiento</span>
              <select
                value={typeFilter}
                onChange={(event) =>
                  setTypeFilter(
                    event.target.value as 'all' | 'INCOME' | 'EXPENSE'
                  )
                }
                className="w-full rounded-md border bg-background px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="all">Ingresos y egresos</option>
                <option value="INCOME">Solo ingresos</option>
                <option value="EXPENSE">Solo egresos</option>
              </select>
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium">Origen del movimiento</span>
              <select
                value={sourceFilter}
                onChange={(event) =>
                  setSourceFilter(event.target.value as SourceFilter)
                }
                className="w-full rounded-md border bg-background px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="">Todos los orígenes</option>
                <option value="movements">Movimientos manuales</option>
                <option value="manualPayments">Cobros por transferencia</option>
                <option value="mpPayments">Cobros Mercado Pago</option>
                <option value="professorPayments">Pagos a profesores</option>
                <option value="additionalIncome">
                  Cuotas y otros ingresos
                </option>
              </select>
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium">Hasta</span>
              <input
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="w-full rounded-md border bg-background px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                setExportSources({
                  movements: true,
                  manualPayments: true,
                  mpPayments: true,
                  professorPayments: true,
                  additionalIncome: true,
                })
              }
            >
              Seleccionar todo
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                setExportSources({
                  movements: false,
                  manualPayments: false,
                  mpPayments: false,
                  professorPayments: false,
                  additionalIncome: false,
                })
              }
            >
              Limpiar
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => window.location.reload()}
            >
              <RefreshCw className="mr-2 h-4 w-4" />
              Actualizar
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={downloadCsv}
              disabled={!data || !canExport}
            >
              <Download className="mr-2 h-4 w-4" />
              CSV
            </Button>
            <Button
              type="button"
              onClick={downloadPdf}
              disabled={!data || !canExport}
            >
              <FileDown className="mr-2 h-4 w-4" />
              PDF
            </Button>
          </div>
        </div>
        {selectedActivity ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Mostrando únicamente los movimientos asignados a la caja de{' '}
            <span className="font-medium text-foreground">
              {selectedActivity.name}
            </span>
            . Los importes sociales o sin asignar permanecen fuera de esta caja.
          </p>
        ) : null}
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t pt-4">
          <span className="text-sm font-medium">Exportar:</span>
          {(
            [
              { key: 'movements', label: 'Movimientos' },
              {
                key: 'manualPayments',
                label: 'Cobros por transferencia',
              },
              { key: 'mpPayments', label: 'Cobros Mercado Pago' },
              { key: 'professorPayments', label: 'Pagos a profesores' },
              { key: 'additionalIncome', label: 'Cuotas y otros ingresos' },
            ] as const
          ).map((option) => (
            <label
              key={option.key}
              className="inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm"
            >
              <input
                type="checkbox"
                checked={exportSources[option.key]}
                onChange={() =>
                  setExportSources((current) => ({
                    ...current,
                    [option.key]: !current[option.key],
                  }))
                }
              />
              {option.label}
            </label>
          ))}
          <span className="text-xs text-muted-foreground">
            {selectedExportEntries.length} registro
            {selectedExportEntries.length === 1 ? '' : 's'} seleccionado
            {selectedExportEntries.length === 1 ? '' : 's'} para exportar
          </span>
        </div>
      </div>

      {loading && (
        <div className="flex items-center gap-2 rounded-2xl border bg-card p-5 text-sm text-muted-foreground shadow-sm">
          <Loader2 className="h-4 w-4 animate-spin" />
          Cargando reporte...
        </div>
      )}
      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
          {error}
        </div>
      )}

      {data && (
        <>
          <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
            {[
              {
                label: 'Ingresos',
                value: formatAmount(reportSummary.totalIncome),
              },
              {
                label: 'Egresos',
                value: formatAmount(reportSummary.totalExpense),
              },
              {
                label: 'Balance',
                value: formatAmount(
                  reportSummary.totalIncome - reportSummary.totalExpense
                ),
              },
              {
                label: 'Cobros por transferencia aprobados',
                value: formatAmount(reportSummary.totalManualPayments),
              },
              {
                label: 'Cobros por Mercado Pago',
                value: formatAmount(reportSummary.totalMp),
              },
            ].map((card) => (
              <article
                key={card.label}
                className="rounded-2xl border bg-card p-5 shadow-sm"
              >
                <p className="text-sm text-muted-foreground">{card.label}</p>
                <p className="mt-2 text-3xl font-bold tracking-tight">
                  {card.value}
                </p>
              </article>
            ))}
          </section>

          <ReportsTimelineChart
            buckets={chartBuckets}
            mode={chartMode}
            onModeChange={setChartMode}
          />

          <section className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
            <article className="rounded-2xl border bg-card p-5 shadow-sm">
              <h3 className="text-lg font-semibold tracking-tight">
                Resumen por categoría
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Los cobros se separan por concepto, como cuotas sociales,
                actividades y ajustes.
              </p>
              <div className="mt-4 overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="border-b text-left text-muted-foreground">
                    <tr>
                      <th className="py-2 pr-4 font-medium">Categoría</th>
                      <th className="py-2 pr-4 font-medium">Ingresos</th>
                      <th className="py-2 pr-4 font-medium">Egresos</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {categoryRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={3}
                          className="py-8 text-center text-muted-foreground"
                        >
                          Sin movimientos para el período seleccionado.
                        </td>
                      </tr>
                    ) : (
                      categoryRows.map(([category, totals]) => (
                        <tr key={category}>
                          <td className="py-3 pr-4">{category}</td>
                          <td className="py-3 pr-4">
                            {formatAmount(totals.income)}
                          </td>
                          <td className="py-3 pr-4">
                            {formatAmount(totals.expense)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </article>

            <article className="rounded-2xl border bg-card p-5 shadow-sm">
              <h3 className="text-lg font-semibold tracking-tight">
                Resumen por caja
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Cada ingreso y egreso se muestra en la caja que le corresponde;
                las diferencias sin asignación quedan identificadas.
              </p>
              <div className="mt-4 overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="border-b text-left text-muted-foreground">
                    <tr>
                      <th className="py-2 pr-4 font-medium">Caja</th>
                      <th className="py-2 pr-4 font-medium">Ingresos</th>
                      <th className="py-2 pr-4 font-medium">Egresos</th>
                      <th className="py-2 pr-4 font-medium">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {cashboxRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={4}
                          className="py-8 text-center text-muted-foreground"
                        >
                          Sin movimientos para el período seleccionado.
                        </td>
                      </tr>
                    ) : (
                      cashboxRows.map(([cashboxId, totals]) => (
                        <tr key={cashboxId}>
                          <td className="py-3 pr-4 font-medium">
                            {totals.name}
                          </td>
                          <td className="py-3 pr-4">
                            {formatAmount(totals.income)}
                          </td>
                          <td className="py-3 pr-4">
                            {formatAmount(totals.expense)}
                          </td>
                          <td className="py-3 pr-4 font-semibold">
                            {formatAmount(totals.income - totals.expense)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </article>

            {(sourceFilter === '' || sourceFilter === 'mpPayments') &&
            typeFilter !== 'EXPENSE' ? (
              <article className="rounded-2xl border bg-card p-5 shadow-sm">
                <h3 className="text-lg font-semibold tracking-tight">
                  Cobros por Mercado Pago del período
                </h3>
                <div className="mt-4 space-y-3">
                  {data.mpPayments.length === 0 ? (
                    <p className="py-8 text-center text-sm text-muted-foreground">
                      No hay cobros por Mercado Pago para exportar.
                    </p>
                  ) : (
                    data.mpPayments.slice(0, 6).map((payment) => (
                      <div
                        key={payment.id}
                        className="rounded-xl border bg-muted/20 p-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1">
                            <p className="font-medium">
                              {payment.participantName}
                            </p>
                            <p className="text-sm text-muted-foreground">
                              {payment.activityName}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Caja: {payment.cashboxName}
                            </p>
                          </div>
                          <p className="font-semibold">
                            {formatAmount(payment.amount)}
                          </p>
                        </div>
                        <p className="mt-2 text-xs text-muted-foreground">
                          {payment.receiptDate
                            ? formatAccountingDate(payment.receiptDate)
                            : 'Sin fecha'}
                          {payment.receipt ? ' · Con recibo' : ''}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </article>
            ) : null}
          </section>

          <section className="rounded-2xl border bg-card p-5 shadow-sm">
            <h3 className="text-lg font-semibold tracking-tight">
              Detalle de movimientos
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Incluye cuotas sociales, cobros de actividades, ajustes,
              movimientos y pagos a profesores asociados a una caja.
            </p>
            <div className="mt-4 overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="border-b bg-muted/20 text-left text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">Fecha</th>
                    <th className="px-3 py-2 font-medium">Caja</th>
                    <th className="px-3 py-2 font-medium">Tipo</th>
                    <th className="px-3 py-2 font-medium">Origen</th>
                    <th className="px-3 py-2 font-medium">Categoría</th>
                    <th className="px-3 py-2 font-medium">Detalle</th>
                    <th className="px-3 py-2 font-medium">Referencia</th>
                    <th className="px-3 py-2 text-right font-medium">Monto</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {reportEntries.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-3 py-10 text-center text-muted-foreground"
                      >
                        Sin movimientos para el período seleccionado.
                      </td>
                    </tr>
                  ) : (
                    reportEntries.map((entry) => (
                      <tr key={entry.id} className="align-top">
                        <td className="px-3 py-3">
                          {formatAccountingDate(entry.date)}
                        </td>
                        <td className="px-3 py-3 font-medium">
                          {entry.cashboxName}
                        </td>
                        <td className="px-3 py-3">
                          {entry.type === 'INCOME' ? 'Ingreso' : 'Egreso'}
                        </td>
                        <td className="px-3 py-3">{entry.source}</td>
                        <td className="px-3 py-3">{entry.category}</td>
                        <td className="px-3 py-3">{entry.description}</td>
                        <td className="px-3 py-3">{entry.reference ?? '—'}</td>
                        <td className="px-3 py-3 text-right font-semibold">
                          {formatAmount(entry.amount)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
