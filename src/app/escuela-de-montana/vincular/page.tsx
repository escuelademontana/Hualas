import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import MountainRosterLink from './roster-link';

export const dynamic = 'force-dynamic';
export const metadata = {
  referrer: 'no-referrer',
  title: 'Vincular Escuela de Montaña',
};

export default async function MountainRosterPage({
  searchParams,
}: {
  searchParams: { token?: string };
}) {
  const token =
    typeof searchParams.token === 'string' ? searchParams.token : '';
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    const returnTo =
      '/escuela-de-montana/vincular' +
      (token ? '?token=' + encodeURIComponent(token) : '');
    redirect('/login?returnTo=' + encodeURIComponent(returnTo));
  }
  return (
    <main className="mx-auto max-w-xl space-y-4 px-4 py-10">
      <h1 className="text-2xl font-semibold">Ya estoy inscripto/a</h1>
      <p className="text-muted-foreground">
        Usá el mismo correo que informaste al inscribir a tu familia en Escuela
        de Montaña Verano.
      </p>
      <MountainRosterLink token={token} />
    </main>
  );
}
