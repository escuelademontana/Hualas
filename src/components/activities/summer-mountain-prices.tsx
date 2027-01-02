import { SUMMER_MOUNTAIN_PACKAGES } from '@/lib/summer-mountain-packages';
import { formatAmount } from '@/lib/accounting';

export default function SummerMountainPrices() {
  return (
    <section className="space-y-3 rounded-xl border bg-card p-5">
      <h2 className="text-lg font-semibold">Precios de la actividad</h2>
      <ul className="divide-y">
        {Object.values(SUMMER_MOUNTAIN_PACKAGES).map((option) => (
          <li
            key={option.label}
            className="flex flex-wrap justify-between gap-2 py-2 text-sm"
          >
            <span>{option.label}</span>
            <span className="font-semibold">{formatAmount(option.amount)}</span>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted-foreground">
        La cuota social está incluida. Hay un 10% de descuento en la actividad
        al pagar dos o más hermanos juntos.
      </p>
      <div className="space-y-2 border-t pt-3 text-sm">
        <h3 className="font-semibold">Reserva y pagos</h3>
        <p>La reserva mínima es de $100.000 y se descuenta del total.</p>
        <p>El saldo puede abonarse en hasta dos cuotas.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Solo enero: hasta el 10 de diciembre y el 10 de enero.</li>
          <li>Enero y febrero: hasta el 10 de enero y el 10 de febrero.</li>
        </ul>
      </div>
    </section>
  );
}
