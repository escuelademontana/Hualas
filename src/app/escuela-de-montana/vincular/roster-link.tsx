'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';

type Row = {
  id: string;
  name: string;
  lastName: string;
  reportedPackage: string | null;
  linkedAt: string | null;
  group: { name: string };
};

async function request(body: object) {
  const response = await fetch('/api/activities/mountain-roster', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok)
    throw new Error(data.error || 'No se pudo completar la operación.');
  return data;
}

export default function MountainRosterLink({ token }: { token: string }) {
  const { update } = useSession();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!token) return;
    let active = true;
    setBusy(true);
    request({ action: 'preview', token })
      .then((data) => {
        if (active) setRows(data.rows);
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  async function send() {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await request({ action: 'send' });
      setMessage(
        'Te enviamos un enlace de verificación a tu correo. Abrilo dentro de los próximos 30 minutos.'
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo enviar el correo.'
      );
    } finally {
      setBusy(false);
    }
  }
  async function link() {
    setBusy(true);
    setError('');
    try {
      await request({ action: 'link', token, ids: selected });
      await update().catch(() => undefined);
      setRows(
        (current) =>
          current?.map((row) =>
            selected.includes(row.id)
              ? { ...row, linkedAt: new Date().toISOString() }
              : row
          ) ?? null
      );
      setSelected([]);
      setMessage('Las inscripciones seleccionadas se vincularon a tu cuenta.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo vincular.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-4 rounded-xl border bg-card p-5">
      {!token && (
        <button
          type="button"
          disabled={busy}
          onClick={send}
          className="rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground disabled:opacity-60"
        >
          Enviar enlace a mi correo
        </button>
      )}
      {busy && <p className="text-sm text-muted-foreground">Procesando…</p>}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="text-sm text-primary">
          {message}
        </p>
      )}
      {rows?.length === 0 && (
        <p>
          No encontramos inscripciones vinculables a este correo. Si necesitás
          ayuda, contactá al club.
        </p>
      )}
      {rows && rows.length > 0 && (
        <>
          <h2 className="font-semibold">Inscripciones de tu familia</h2>
          {rows.map((row) => (
            <label
              key={row.id}
              className="flex items-start gap-3 rounded-lg border p-3"
            >
              <input
                type="checkbox"
                disabled={!!row.linkedAt || busy}
                checked={!!row.linkedAt || selected.includes(row.id)}
                onChange={(event) =>
                  setSelected((current) =>
                    event.target.checked
                      ? [...current, row.id]
                      : current.filter((id) => id !== row.id)
                  )
                }
              />
              <span>
                <span className="block font-medium">
                  {row.name} {row.lastName}
                </span>
                <span className="block text-sm text-muted-foreground">
                  {row.group.name}
                  {row.reportedPackage ? ' · ' + row.reportedPackage : ''}
                </span>
                {row.linkedAt && (
                  <span className="text-xs text-primary">Vinculada</span>
                )}
              </span>
            </label>
          ))}
          <button
            type="button"
            onClick={link}
            disabled={busy || !selected.length}
            className="rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground disabled:opacity-60"
          >
            Vincular selección
          </button>
        </>
      )}
      {token && (
        <Link
          href="/escuela-de-montana/vincular"
          className="block text-sm text-primary underline"
        >
          Volver a solicitar un enlace
        </Link>
      )}
    </section>
  );
}
