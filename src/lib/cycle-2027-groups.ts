export const CYCLE_2027_GROUPS = [
  {
    name: 'Sala de 3 — Monitos del monte',
    label: 'Monitos del monte',
    from: '2023-07-01',
    to: '2024-06-30',
  },
  {
    name: 'Sala de 4 — Cáchañas',
    label: 'Cáchañas',
    from: '2022-07-01',
    to: '2023-06-30',
  },
  {
    name: 'Sala de 5 — Gatitos huiña',
    label: 'Gatitos huiña',
    from: '2021-07-01',
    to: '2022-06-30',
  },
  {
    name: '1.º grado — Huillín',
    label: 'Huillín',
    from: '2020-07-01',
    to: '2021-06-30',
  },
  {
    name: '2.º grado — Zorro',
    label: 'Zorro',
    from: '2019-07-01',
    to: '2020-06-30',
  },
  {
    name: '3.º grado — Huemul',
    label: 'Huemul',
    from: '2018-07-01',
    to: '2019-06-30',
  },
  {
    name: '4.º grado — Águila mora',
    label: 'Águila mora',
    from: '2017-07-01',
    to: '2018-06-30',
  },
  {
    name: '5.º grado — Pumas',
    label: 'Pumas',
    from: '2016-07-01',
    to: '2017-06-30',
  },
  {
    name: '6.º grado — Choique',
    label: 'Choique',
    from: '2015-07-01',
    to: '2016-06-30',
  },
  {
    name: '7.º grado — Cóndor',
    label: 'Cóndor',
    from: '2014-07-01',
    to: '2015-06-30',
  },
  {
    name: '1.º año de secundaria — Lanin',
    label: 'Lanin',
    from: '2013-07-01',
    to: '2014-06-30',
  },
  {
    name: '2.º año de secundaria — Lanin',
    label: 'Lanin',
    from: '2012-07-01',
    to: '2013-06-30',
  },
] as const;

export type Cycle2027Group = (typeof CYCLE_2027_GROUPS)[number]['name'];

const LEGACY_GROUP_NAMES: Record<string, Cycle2027Group> = {
  '6.º grado — Caballito del diablo': '6.º grado — Choique',
  'Caballito del diablo': '6.º grado — Choique',
};

export function normalizeCycle2027GroupName(
  groupName: string | null | undefined
) {
  if (!groupName) return groupName;
  return LEGACY_GROUP_NAMES[groupName] ?? groupName;
}

export function getCycle2027GroupLabel(groupName: string | null | undefined) {
  if (!groupName) return null;
  const normalized = normalizeCycle2027GroupName(groupName);
  return (
    CYCLE_2027_GROUPS.find(({ name }) => name === normalized)?.label ??
    groupName
  );
}

export function suggestCycle2027Group(
  birthDate: string | Date | null | undefined
): Cycle2027Group | null {
  if (!birthDate) return null;
  const date =
    birthDate instanceof Date
      ? birthDate.toISOString().slice(0, 10)
      : birthDate.slice(0, 10);
  return (
    CYCLE_2027_GROUPS.find(({ from, to }) => date >= from && date <= to)
      ?.name ?? null
  );
}

export function resolveCycle2027Group(input: {
  birthDate: string | Date | null | undefined;
  selectedGroup?: string | null;
  confirmation?: boolean;
  currentGroup?: string | null;
  currentManual?: boolean;
  currentBirthDate?: string | Date | null;
}): { group: Cycle2027Group | null; manual: boolean } | null {
  const suggested = suggestCycle2027Group(input.birthDate);
  const currentDate =
    input.currentBirthDate instanceof Date
      ? input.currentBirthDate.toISOString().slice(0, 10)
      : (input.currentBirthDate?.slice(0, 10) ?? null);
  const nextDate =
    input.birthDate instanceof Date
      ? input.birthDate.toISOString().slice(0, 10)
      : (input.birthDate?.slice(0, 10) ?? null);
  const birthDateChanged =
    input.currentBirthDate !== undefined && currentDate !== nextDate;
  const selected = normalizeCycle2027GroupName(input.selectedGroup) || null;
  const currentGroup = normalizeCycle2027GroupName(input.currentGroup);
  if (selected && !CYCLE_2027_GROUPS.some(({ name }) => name === selected))
    return null;
  if (birthDateChanged) {
    if (
      suggested &&
      (!selected || selected === suggested || !input.confirmation)
    )
      return { group: suggested, manual: false };
    if (!suggested && (!selected || !input.confirmation)) return null;
    if (selected) return { group: selected as Cycle2027Group, manual: true };
  }
  if (!selected && suggested) return { group: suggested, manual: false };
  if (!suggested && !selected) return null;
  if (selected === suggested) return { group: suggested, manual: false };
  if (selected === currentGroup && selected)
    return {
      group: selected as Cycle2027Group,
      manual: Boolean(input.currentManual),
    };
  if (!input.confirmation || !selected) return null;
  return { group: selected as Cycle2027Group, manual: true };
}
