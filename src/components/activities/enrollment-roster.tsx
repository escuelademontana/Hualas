import Link from 'next/link';
import { formatAmount } from '@/lib/accounting';

type RosterRow = {
  id: string;
  name: string;
  lastName: string;
  reviewReason: string | null;
  linkedAt: Date | null;
  reportedPackage: string | null;
  reportedAmount: number | null;
  group: { id: string; name: string };
};

export default function EnrollmentRoster({
  activityId,
  rows,
  singleGroup = false,
  showPaymentInfo = false,
}: {
  activityId: string;
  rows: RosterRow[];
  singleGroup?: boolean;
  showPaymentInfo?: boolean;
}) {
  if (!rows.length) return null;
  const groups = Array.from(
    new Map(rows.map((row) => [row.group.id, row.group])).values()
  ).sort((a, b) => a.name.localeCompare(b.name, 'es'));

  return (
    <section className="space-y-3 rounded-xl border bg-card p-5">
      <h2 className="text-xl font-semibold">Nómina de inscriptos</h2>
      <p className="text-sm text-muted-foreground">
        {rows.length} registros importados ·{' '}
        {rows.filter((row) => row.linkedAt).length} vinculados.
      </p>
      {groups.map((group) => {
        const members = rows.filter((row) => row.group.id === group.id);
        const list = (
          <ul className="divide-y rounded-lg border">
            {members.map((row) => (
              <li
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
              >
                <span>
                  {row.lastName}, {row.name}
                </span>
                {row.reviewReason && (
                  <span className="text-xs text-muted-foreground">
                    Revisar datos familiares
                  </span>
                )}
                {!row.linkedAt && !row.reviewReason && (
                  <span className="text-xs text-muted-foreground">
                    Pendiente de vinculación
                  </span>
                )}
                {row.linkedAt && (
                  <span className="text-xs text-primary">Vinculado</span>
                )}
                {showPaymentInfo && (
                  <span className="text-xs text-muted-foreground">
                    {row.reportedPackage || 'Período sin informar'} ·{' '}
                    {row.reportedAmount == null
                      ? 'Importe sin informar'
                      : 'Importe informado ' + formatAmount(row.reportedAmount)}
                  </span>
                )}
              </li>
            ))}
          </ul>
        );
        return singleGroup ? (
          <div key={group.id}>{list}</div>
        ) : (
          <details key={group.id} className="rounded-lg border p-3">
            <summary className="cursor-pointer font-medium">
              {group.name} · {members.length}
            </summary>
            <div className="mt-3 space-y-2">
              {list}
              <Link
                href={`/activities/${activityId}/groups/${group.id}`}
                className="text-sm text-primary underline"
              >
                Ver grupo
              </Link>
            </div>
          </details>
        );
      })}
    </section>
  );
}
