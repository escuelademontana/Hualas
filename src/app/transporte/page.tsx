import { transportRegistrationEnabled } from '@/lib/transport/access';
import TransportBooking from './transport-booking';
import Link from 'next/link';
import { showFamilyActivities } from '@/lib/family-activity-visibility';

export const dynamic = 'force-dynamic';

export default function TransportPage() {
  if (!transportRegistrationEnabled()) {
    return (
      <section className="mx-auto max-w-3xl px-4 py-16">
        <h1 className="text-3xl font-bold">Transporte de verano</h1>
        <p className="mt-4 text-muted-foreground">
          Estamos preparando el acceso y verificando la seguridad de la base de
          datos. La inscripción y las reservas todavía no están habilitadas.
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          Las familias pueden organizar su llegada por cuenta propia.
        </p>
      </section>
    );
  }
  return (
    <>
      {showFamilyActivities && (
        <div className="mx-auto max-w-5xl px-4 pt-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
            <p className="text-sm">
              ¿Ya inscribiste a tu familia en Escuela de Montaña?
            </p>
            <Link
              href="/escuela-de-montana/vincular"
              className="rounded-lg border border-primary px-4 py-2 text-sm font-medium text-primary"
            >
              Vincular inscripción
            </Link>
          </div>
        </div>
      )}
      <TransportBooking />
    </>
  );
}
