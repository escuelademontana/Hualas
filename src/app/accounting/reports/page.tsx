import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { isAccountingRole } from '@/lib/accounting';
import ReportsClient from './reports-client';

type SearchParams = {
  from?: string;
  to?: string;
  type?: string;
  source?: string;
};

export default async function ReportsPage({
  searchParams,
}: {
  searchParams?: SearchParams;
}) {
  // Auth gating happens in the parent /accounting layout.
  await getServerSession(authOptions);

  return (
    <ReportsClient
      initialFrom={searchParams?.from}
      initialTo={searchParams?.to}
      initialType={searchParams?.type}
      initialSource={searchParams?.source}
    />
  );
}
