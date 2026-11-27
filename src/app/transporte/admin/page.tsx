import { redirect } from 'next/navigation';
import {
  getTransportUser,
  hasTransportAdminAccess,
} from '@/lib/transport/access';
import TransportAdminPanel from './transport-admin-panel';

export const dynamic = 'force-dynamic';

export default async function TransportAdminPage() {
  const context = await getTransportUser();
  if (!context) redirect('/login?returnTo=%2Ftransporte%2Fadmin');
  if (!(await hasTransportAdminAccess(context.user.id)))
    redirect('/transporte');
  return <TransportAdminPanel />;
}
