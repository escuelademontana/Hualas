import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import JoinEnrollmentPanel from './join-enrollment-panel';
import { formatAmount } from '@/lib/accounting';
import { isSummerMountainActivity } from '@/lib/summer-mountain-packages';
import SummerMountainPrices from '@/components/activities/summer-mountain-prices';

interface ActivityJoinPageProps {
  params: { id: string };
}

function formatDateRange(startDate: Date, endDate: Date) {
  const start = startDate.toLocaleDateString('es-AR', {
    day: 'numeric',
    month: 'long',
  });
  const end = endDate.toLocaleDateString('es-AR', {
    day: 'numeric',
    month: 'long',
  });

  return start === end ? start : `${start} al ${end}`;
}

export default async function ActivityJoinPage({
  params,
}: ActivityJoinPageProps) {
  // Fetch all activity data and session in parallel — avoids two sequential DB round-trips.
  const [activityData, session] = await Promise.all([
    prisma.activity.findUnique({
      where: { id: params.id },
      select: {
        id: true,
        name: true,
        date: true,
        endDate: true,
        activityType: true,
        frequency: true,
        image: true,
        description: true,
        price: true,
        createdAt: true,
        _count: {
          select: {
            participants: { where: { status: 'ACTIVE' } },
          },
        },
        media: {
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          select: { id: true, type: true, fileName: true },
        },
        groups: {
          select: {
            id: true,
            name: true,
            capacity: true,
            minAge: true,
            maxAge: true,
            professors: {
              select: { user: { select: { name: true, lastName: true } } },
            },
          },
          orderBy: { name: 'asc' },
        },
        days: {
          where: { cancelled: false },
          select: {
            id: true,
            date: true,
            schedule: true,
            description: true,
            activityGroupId: true,
            sportIcon: true,
          },
          orderBy: { date: 'asc' },
        },
      },
    }),
    getServerSession(authOptions),
  ]);

  if (!activityData) {
    notFound();
  }

  const userId = session?.user ? ((session.user as any).id as string) : null;
  const userProfile = userId
    ? await prisma.user.findUnique({
        where: { id: userId },
        select: {
          name: true,
          lastName: true,
          dni: true,
          birthDate: true,
          address: true,
          phone: true,
        },
      })
    : null;

  const professorsByGroup: Record<string, string[]> = {};
  for (const group of activityData.groups) {
    professorsByGroup[group.id] = [];
    for (const { user } of group.professors) {
      const fullName = [user.name, user.lastName].filter(Boolean).join(' ');
      if (!professorsByGroup[group.id].includes(fullName)) {
        professorsByGroup[group.id].push(fullName);
      }
    }
  }

  const participantCount = activityData._count.participants;
  const groups = activityData.groups;
  const capacity =
    groups.length === 0 || groups.some((g) => g.capacity == null)
      ? null
      : groups.reduce((sum, g) => sum + (g.capacity as number), 0);
  const hasCapacity = capacity != null;
  const remainingSpots = hasCapacity
    ? Math.max(capacity - participantCount, 0)
    : null;
  const isFull = hasCapacity && remainingSpots === 0;
  const activityDateRange = formatDateRange(
    activityData.date,
    activityData.endDate
  );

  return (
    <main className="pb-12">
      {activityData.image ? (
        <div className="relative h-56 w-full overflow-hidden">
          <Image
            src={`/api/activities/${activityData.id}/image`}
            alt={activityData.name}
            fill
            unoptimized
            className="object-cover"
            priority
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/45 to-transparent" />
        </div>
      ) : (
        <div
          className="h-56 w-full"
          style={{
            background: 'linear-gradient(135deg, #1C2117 0%, #49BDA6 100%)',
          }}
        />
      )}

      <div className="mx-auto max-w-5xl space-y-8 px-4 py-8">
        <section className="space-y-6">
          <nav className="flex items-center gap-2 text-xs text-muted-foreground font-body">
            <Link
              href="/"
              prefetch={true}
              className="hover:text-primary transition-colors"
            >
              Inicio
            </Link>
            <span>→</span>
            <span className="text-foreground">{activityData.name}</span>
          </nav>

          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
                {activityDateRange}
              </span>
            </div>

            <div className="space-y-3">
              <h1 className="font-heading text-3xl font-semibold leading-tight sm:text-4xl">
                {activityData.name}
              </h1>
              {activityData.description && (
                <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground font-body">
                  {activityData.description}
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <div className="rounded-lg border bg-card p-4">
              <p className="mb-1 text-xs uppercase tracking-wide text-muted-foreground font-body">
                Precio
              </p>
              <p className="font-heading text-lg font-semibold">
                {isSummerMountainActivity(activityData.name)
                  ? 'Según período'
                  : formatAmount(activityData.price)}
              </p>
            </div>

            <div className="rounded-lg border bg-card p-4">
              <div className="grid grid-cols-3 gap-3">
                {[
                  {
                    label: 'Inscriptos',
                    value: `${participantCount} personas`,
                  },
                  {
                    label: 'Cupo',
                    value: hasCapacity ? `${capacity} lugares` : 'Ilimitado',
                  },
                  {
                    label: 'Disponibles',
                    value: hasCapacity
                      ? isFull
                        ? 'Sin lugares'
                        : `${remainingSpots} lugares`
                      : 'No aplica',
                  },
                ].map((item) => (
                  <div key={item.label} className="min-w-0">
                    <p className="mb-1 text-xs uppercase tracking-wide text-muted-foreground font-body">
                      {item.label}
                    </p>
                    <p className="break-words font-heading text-lg font-semibold">
                      {item.value}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {isSummerMountainActivity(activityData.name) && (
          <>
            <SummerMountainPrices />
            <Link
              href="/escuela-de-montana/vincular"
              className="inline-flex rounded-lg border border-primary px-4 py-2 font-medium text-primary"
            >
              Ya estoy inscripto/a
            </Link>
          </>
        )}

        <JoinEnrollmentPanel
          activity={{
            id: activityData.id,
            name: activityData.name,
            price: activityData.price,
            activityType: activityData.activityType,
          }}
          groups={groups.map((g) => ({
            ...g,
            professors: professorsByGroup[g.id] ?? [],
          }))}
          sessions={activityData.days.map((day) => ({
            id: day.id,
            date: day.date.toISOString(),
            schedule: day.schedule,
            description: day.description,
            activityGroupId: day.activityGroupId,
            sportIcon: day.sportIcon ?? null,
          }))}
          isFull={isFull}
          hasCapacity={hasCapacity}
          remainingSpots={remainingSpots}
          userBirthDate={userProfile?.birthDate?.toISOString() ?? null}
          userPhone={userProfile?.phone ?? null}
          selfMissingFields={
            userProfile
              ? [
                  !userProfile.name?.trim() ? 'nombre' : null,
                  !userProfile.lastName?.trim() ? 'apellido' : null,
                  !userProfile.dni?.trim() ? 'DNI' : null,
                  !userProfile.birthDate ? 'fecha de nacimiento' : null,
                  !userProfile.address?.trim() ? 'dirección' : null,
                  !userProfile.phone?.trim() ? 'teléfono' : null,
                ].filter((f): f is string => f !== null)
              : []
          }
          activityStartDate={activityData.date.toISOString()}
        />

        {activityData.media.length > 0 && (
          <section className="space-y-4 rounded-xl border bg-card p-4 shadow-sm">
            <div>
              <h2 className="font-heading text-xl font-semibold">
                Fotos y videos
              </h2>
              <p className="text-sm text-muted-foreground font-body">
                Conocé la actividad con más fotos y videos antes de anotarte.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {activityData.media.map((item) => {
                const mediaUrl = `/api/activities/${activityData.id}/media/${item.id}`;
                return (
                  <div
                    key={item.id}
                    className="overflow-hidden rounded-lg border bg-muted/30"
                  >
                    <div className="relative aspect-video">
                      {item.type === 'IMAGE' ? (
                        <Image
                          src={mediaUrl}
                          alt={item.fileName ?? activityData.name}
                          fill
                          unoptimized
                          className="object-cover"
                        />
                      ) : (
                        <video
                          src={mediaUrl}
                          controls
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
