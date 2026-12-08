import { redirect } from 'next/navigation';

export default function TransportAdminGrantsPage() {
  redirect('/transporte/admin?tab=permisos');
}
