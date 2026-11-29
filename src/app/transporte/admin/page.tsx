import { redirect } from 'next/navigation';
import {
  getTransportUser,
  hasTransportPanelAccess,
} from '@/lib/transport/access';
import TransportAdminPanel from './transport-admin-panel';

export const dynamic = 'force-dynamic';

export default async function TransportAdminPage() {
  const context = await getTransportUser();
  if (!context) redirect('/login?returnTo=%2Ftransporte%2Fadmin');
  if (!(await hasTransportPanelAccess(context.user.id, context.session)))
    redirect('/transporte');
  return <TransportAdminPanel />;
}
