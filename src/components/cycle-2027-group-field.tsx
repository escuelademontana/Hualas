'use client';

import { useEffect, useRef, useState } from 'react';
import {
  CYCLE_2027_GROUPS,
  getCycle2027GroupLabel,
  suggestCycle2027Group,
  type Cycle2027Group,
} from '@/lib/cycle-2027-groups';

export default function Cycle2027GroupField({
  birthDate,
  value,
  manual,
  onChange,
}: {
  birthDate: string;
  value: string | null;
  manual: boolean;
  onChange: (group: string | null, manual: boolean, confirmed: boolean) => void;
}) {
  const suggested = suggestCycle2027Group(birthDate);
  const initialDate = useRef(birthDate);
  const [pending, setPending] = useState<Cycle2027Group | null>(null);

  useEffect(() => {
    if (initialDate.current === birthDate) return;
    initialDate.current = birthDate;
    setPending(null);
    onChange(suggested, false, false);
  }, [birthDate, onChange, suggested]);

  const requestChange = (next: string) => {
    const selected = next || null;
    if (selected === value) return;
    if (!selected) {
      onChange(null, false, false);
      return;
    }
    setPending(selected as Cycle2027Group);
  };

  return (
    <div className="space-y-2">
      <label htmlFor="cycle-2027-group" className="block text-sm font-medium">
        Grupo ciclo 2027
      </label>
      <select
        id="cycle-2027-group"
        value={pending ? (value ?? '') : (value ?? suggested ?? '')}
        onChange={(event) => requestChange(event.target.value)}
        className="w-full rounded-md border bg-background px-3 py-2 text-sm"
      >
        <option value="">Elegir grupo</option>
        {CYCLE_2027_GROUPS.map(({ name, label }) => (
          <option key={name} value={name}>
            {label}
          </option>
        ))}
      </select>
      {suggested ? (
        <p className="text-sm text-muted-foreground">
          Sugerido por fecha de nacimiento: {getCycle2027GroupLabel(suggested)}
          {manual ? ' (cambio confirmado manualmente)' : ''}.
        </p>
      ) : (
        <p className="text-sm text-amber-700">
          La fecha no está en los rangos del ciclo 2027. Elegí un grupo y
          confirmá la elección.
        </p>
      )}
      {pending && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cycle-confirm-title"
          className="rounded-md border p-4 space-y-3"
        >
          <h3 id="cycle-confirm-title" className="font-semibold">
            Confirmar cambio de grupo
          </h3>
          <p className="text-sm">
            Grupo sugerido por fecha:{' '}
            {getCycle2027GroupLabel(suggested) ?? 'sin asignación automática'}.{' '}
            Grupo elegido: {getCycle2027GroupLabel(pending)}.
          </p>
          <p className="text-sm">¿Confirmás esta asignación?</p>
          <div className="flex gap-2">
            <button
              type="button"
              className="rounded border px-3 py-2"
              onClick={() => setPending(null)}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="rounded bg-primary px-3 py-2 text-primary-foreground"
              onClick={() => {
                onChange(pending, true, true);
                setPending(null);
              }}
            >
              Confirmar grupo
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
