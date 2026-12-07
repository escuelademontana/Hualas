import { redirect } from 'next/navigation';
import { getTransportUser } from '@/lib/transport/access';
import { hasAdminCapability, isActiveAdmin } from '@/lib/roles';
import TransportReport from './transport-report';

export const dynamic = 'force-dynamic';

export default async function TransportReportPage() {
  const context = await getTransportUser();
  if (!context) redirect('/login?returnTo=%2Ftransporte%2Fadmin%2Finforme');
  if (!hasAdminCapability(context.session) || !isActiveAdmin(context.session))
    redirect('/transporte/admin');

  return <TransportReport />;
}
