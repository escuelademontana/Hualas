'use client';

import { useMemo, useState } from 'react';
import {
  getSummerMountainPackageDays,
  isValidSummerMountainSelection,
  mondayKey,
  SUMMER_MOUNTAIN_PACKAGES,
  type SummerMountainPackage,
} from '@/lib/summer-mountain-packages';

type Session = {
  id: string;
  date: string;
  schedule: string;
  description?: string | null;
  activityGroupId: string | null;
  sportIcon: string | null;
};

type Group = {
  id: string;
  name: string;
  minAge: number | null;
  maxAge: number | null;
  professors: string[];
};

type PackageSelection = {
  packageType: SummerMountainPackage;
  dayIds: string[];
  month?: number;
  weekStarts: string[];
  groupId: string;
  label: string;
};

export default function SummerPackagePicker({
  sessions,
  groups,
  onSelection,
  onDraftChange,
}: {
  sessions: Session[];
  groups: Group[];
  onSelection: (value: PackageSelection) => void;
  onDraftChange: () => void;
}) {
  const [packageType, setPackageType] = useState<SummerMountainPackage | ''>(
    ''
  );
  const [month, setMonth] = useState(0);
  const [weekStarts, setWeekStarts] = useState<string[]>([]);
  const [dayId, setDayId] = useState('');
  const [groupId, setGroupId] = useState('');

  const groupSessions = sessions.filter(
    (day) => !day.activityGroupId || day.activityGroupId === groupId
  );
  const regularSessionIds = new Set(
    getSummerMountainPackageDays({
      packageType: 'TWO_MONTHS',
      activityDays: groupSessions,
    })
  );
  const regularGroupSessions = groupSessions.filter((day) =>
    regularSessionIds.has(day.id)
  );
  const weeks = useMemo(
    () =>
      [
        ...new Set(
          regularGroupSessions.map((day) => mondayKey(new Date(day.date)))
        ),
      ].sort(),
    [regularGroupSessions]
  );
  const days = packageType
    ? getSummerMountainPackageDays({
        packageType,
        activityDays: regularGroupSessions,
        month,
        weekStarts,
        selectedDayId: dayId,
      })
    : [];

  const validWeekCount =
    packageType === 'ONE_AND_HALF_MONTHS' || packageType === 'TWO_WEEKS'
      ? 2
      : packageType === 'ONE_WEEK'
        ? 1
        : 0;
  const weekChoices = weeks.filter((start) => {
    if (!month) return false;
    const date = new Date(`${start}T00:00:00Z`);
    if (packageType === 'ONE_AND_HALF_MONTHS') {
      return date.getUTCMonth() + 1 !== month;
    }
    if (packageType === 'ONE_WEEK' || packageType === 'TWO_WEEKS') {
      return date.getUTCMonth() + 1 === month;
    }
    return true;
  });
  const packageLabel = packageType
    ? SUMMER_MOUNTAIN_PACKAGES[packageType].label
    : '';
  const canContinue =
    Boolean(packageType) &&
    Boolean(groupId) &&
    (packageType
      ? isValidSummerMountainSelection({
          packageType,
          activityDays: regularGroupSessions,
          month,
          weekStarts,
          selectedDayId: dayId,
        })
      : false) &&
    (!['ONE_MONTH', 'ONE_AND_HALF_MONTHS', 'ONE_WEEK', 'TWO_WEEKS'].includes(
      packageType
    ) ||
      Boolean(month)) &&
    days.length > 0 &&
    (validWeekCount === 0 || weekStarts.length === validWeekCount) &&
    (packageType !== 'ONE_DAY' || Boolean(dayId));
  const hasMonthChoice = [
    'ONE_MONTH',
    'ONE_AND_HALF_MONTHS',
    'ONE_WEEK',
    'TWO_WEEKS',
  ].includes(packageType);

  const changePackage = (value: SummerMountainPackage) => {
    onDraftChange();
    setPackageType(value);
    setMonth(0);
    setWeekStarts([]);
    setDayId('');
  };

  const toggleWeek = (start: string) => {
    onDraftChange();
    setWeekStarts((current) =>
      current.includes(start)
        ? current.filter((entry) => entry !== start)
        : [...current, start].sort()
    );
  };

  return (
    <div className="space-y-4 rounded-xl border bg-card p-5">
      <label className="block space-y-1 text-sm">
        <span className="font-medium">Período de participación</span>
        <select
          className="h-10 w-full rounded-md border bg-background px-3"
          value={packageType}
          onChange={(event) =>
            changePackage(event.target.value as SummerMountainPackage)
          }
        >
          <option value="" disabled>
            Elegí un período
          </option>
          {Object.entries(SUMMER_MOUNTAIN_PACKAGES).map(([key, option]) => (
            <option key={key} value={key}>
              {option.label} · ${(option.amount / 100).toLocaleString('es-AR')}
            </option>
          ))}
        </select>
      </label>

      {packageType && (
        <label className="block space-y-1 text-sm">
          <span className="font-medium">Grupo</span>
          <select
            className="h-10 w-full rounded-md border bg-background px-3"
            value={groupId}
            onChange={(event) => {
              onDraftChange();
              setGroupId(event.target.value);
              setWeekStarts([]);
              setDayId('');
            }}
          >
            <option value="">Elegí un grupo</option>
            {groups.map((group) => (
              <option key={group.id} value={group.id}>
                {group.name}
              </option>
            ))}
          </select>
        </label>
      )}

      {groupId && hasMonthChoice && (
        <label className="block space-y-1 text-sm">
          <span className="font-medium">
            {packageType === 'ONE_MONTH' ||
            packageType === 'ONE_AND_HALF_MONTHS'
              ? 'Mes completo'
              : 'Mes de las semanas'}
          </span>
          <select
            className="h-10 w-full rounded-md border bg-background px-3"
            value={month}
            onChange={(event) => {
              onDraftChange();
              setMonth(Number(event.target.value));
              setWeekStarts([]);
            }}
          >
            <option value={0} disabled>
              Elegí un mes
            </option>
            <option value={1}>Enero</option>
            <option value={2}>Febrero</option>
          </select>
        </label>
      )}

      {groupId && packageType === 'ONE_DAY' && (
        <label className="block space-y-1 text-sm">
          <span className="font-medium">Fecha de clase</span>
          <select
            className="h-10 w-full rounded-md border bg-background px-3"
            value={dayId}
            onChange={(event) => {
              onDraftChange();
              setDayId(event.target.value);
            }}
          >
            <option value="">Elegí una fecha</option>
            {regularGroupSessions.map((day) => (
              <option key={day.id} value={day.id}>
                {new Date(day.date).toLocaleDateString('es-AR', {
                  timeZone: 'UTC',
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                })}
              </option>
            ))}
          </select>
        </label>
      )}

      {groupId && validWeekCount > 0 && month > 0 && (
        <fieldset className="space-y-2 text-sm">
          <legend className="font-medium">
            {packageType === 'ONE_AND_HALF_MONTHS'
              ? 'Elegí dos semanas del otro mes'
              : packageType === 'TWO_WEEKS'
                ? 'Elegí dos semanas consecutivas'
                : 'Elegí una semana'}
          </legend>
          {weekChoices.map((start) => {
            const selected = weekStarts.includes(start);
            const weekIndex = weekChoices.indexOf(start);
            const selectedWeekIndex = weekChoices.indexOf(weekStarts[0]);
            const consecutive =
              packageType !== 'TWO_WEEKS' ||
              weekStarts.length === 0 ||
              selected ||
              Math.abs(weekIndex - selectedWeekIndex) === 1;

            return (
              <label key={start} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={selected}
                  disabled={
                    !selected &&
                    (!consecutive || weekStarts.length >= validWeekCount)
                  }
                  onChange={() => toggleWeek(start)}
                />
                Semana del{' '}
                {new Date(`${start}T00:00:00Z`).toLocaleDateString('es-AR', {
                  timeZone: 'UTC',
                  day: 'numeric',
                  month: 'long',
                })}
              </label>
            );
          })}
        </fieldset>
      )}

      {groupId && month > 0 && packageType === 'ONE_AND_HALF_MONTHS' && (
        <p className="text-xs text-muted-foreground">
          Incluye todo {month === 1 ? 'enero' : 'febrero'} y dos semanas que
          elegís en el otro mes.
        </p>
      )}
      {packageType === 'TWO_MONTHS' && (
        <p className="text-xs text-muted-foreground">
          Incluye todas las clases de enero y febrero.
        </p>
      )}

      <div className="border-t pt-3 text-sm">
        {canContinue && packageType ? (
          <button
            type="button"
            className="rounded-full bg-primary px-4 py-2 font-medium text-primary-foreground"
            onClick={() =>
              onSelection({
                packageType,
                dayIds: days,
                month: hasMonthChoice ? month : undefined,
                weekStarts,
                groupId,
                label: packageLabel,
              })
            }
          >
            Agregar paquete · $
            {(
              SUMMER_MOUNTAIN_PACKAGES[packageType].amount / 100
            ).toLocaleString('es-AR')}
          </button>
        ) : (
          <span className="text-muted-foreground">
            Completá la selección del período para continuar.
          </span>
        )}
      </div>
    </div>
  );
}
