'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';

type TransportGrantPermissions = {
  canManageSchedule: boolean;
  canManageDestinations: boolean;
  canManageAttendance: boolean;
  canManagePayments: boolean;
};

type PermissionKey = keyof TransportGrantPermissions;

const DEFAULT_PERMISSIONS: TransportGrantPermissions = {
  canManageSchedule: false,
  canManageDestinations: false,
  canManageAttendance: true,
  canManagePayments: true,
};

const PERMISSION_LABELS: Array<[PermissionKey, string]> = [
  ['canManageSchedule', 'Programar semanas y tarifas'],
  ['canManageDestinations', 'Definir destinos por grupo'],
  ['canManageAttendance', 'Pasar asistencia'],
  ['canManagePayments', 'Registrar pagos'],
];

export default function TransportAdminGrants() {
  const [email, setEmail] = useState('');
  const [user, setUser] = useState<any>(null);
  const [grants, setGrants] = useState<any[]>([]);
  const [grantPermissions, setGrantPermissions] =
    useState<TransportGrantPermissions>(DEFAULT_PERMISSIONS);
  const [edits, setEdits] = useState<Record<string, TransportGrantPermissions>>(
    {}
  );
  const [message, setMessage] = useState('');

  const refresh = async () => {
    const response = await fetch('/api/admin/transport-admins');
    const data = await response.json();
    const nextGrants = data.grants ?? [];
    setGrants(nextGrants);
    setEdits(
      Object.fromEntries(
        nextGrants.map((grant: any) => [
          grant.user.id,
          {
            canManageSchedule: grant.canManageSchedule,
            canManageDestinations: grant.canManageDestinations,
            canManageAttendance: grant.canManageAttendance,
            canManagePayments: grant.canManagePayments,
          },
        ])
      )
    );
  };

  useEffect(() => {
    void refresh();
  }, []);

  const lookup = async () => {
    setMessage('');
    setUser(null);
    setGrantPermissions(DEFAULT_PERMISSIONS);
    const response = await fetch(
      `/api/admin/transport-admins?email=${encodeURIComponent(email)}`
    );
    const data = await response.json();
    if (!data.user)
      setMessage('No encontramos una cuenta de profesor con ese email.');
    else setUser(data.user);
  };

  const change = async (
    userId: string,
    method: 'POST' | 'PATCH' | 'DELETE',
    permissions?: TransportGrantPermissions
  ) => {
    const response = await fetch('/api/admin/transport-admins', {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId,
        ...(permissions ? { permissions } : {}),
      }),
    });
    const data = await response.json().catch(() => ({}));
    setMessage(
      response.ok
        ? 'Permiso actualizado y registrado.'
        : data.error === 'already_granted'
          ? 'Ese profesor ya tiene permisos vigentes. Podés editarlos en la lista.'
          : 'No se pudo actualizar el permiso.'
    );
    if (response.ok) {
      setUser(null);
      await refresh();
    }
  };

  const setGrantPermission = (key: PermissionKey, checked: boolean) =>
    setGrantPermissions((current) => ({ ...current, [key]: checked }));

  const setEditPermission = (
    userId: string,
    key: PermissionKey,
    checked: boolean
  ) =>
    setEdits((current) => ({
      ...current,
      [userId]: { ...current[userId], [key]: checked },
    }));

  return (
    <div className="mt-8 space-y-8">
      <section className="rounded-xl border p-5">
        <h2 className="text-xl font-semibold">Dar permisos a un profesor</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Buscá por email y elegí qué tareas podrá realizar. Por defecto quedan
          marcadas asistencia y pagos; la programación de semanas y destinos la
          cargás desde tu perfil ADMIN.
        </p>
        <div className="mt-3 flex gap-2">
          <input
            type="email"
            className="flex-1 rounded border p-2"
            placeholder="Email de la cuenta del profesor"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Button onClick={lookup}>Buscar</Button>
        </div>
        {user && (
          <div className="mt-4 rounded-lg bg-muted/40 p-4">
            <p className="font-medium">
              {user.name} {user.lastName} · {user.email}
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {PERMISSION_LABELS.map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={grantPermissions[key]}
                    onChange={(event) =>
                      setGrantPermission(key, event.target.checked)
                    }
                  />
                  {label}
                </label>
              ))}
            </div>
            <Button
              className="mt-4"
              disabled={!Object.values(grantPermissions).some(Boolean)}
              onClick={() => change(user.id, 'POST', grantPermissions)}
            >
              Guardar permisos
            </Button>
          </div>
        )}
        {message && (
          <p role="status" className="mt-3 text-sm">
            {message}
          </p>
        )}
      </section>

      <section className="rounded-xl border p-5">
        <h2 className="text-xl font-semibold">Permisos vigentes</h2>
        {grants.length ? (
          <ul className="mt-3 space-y-5">
            {grants.map((grant) => {
              const permissions = edits[grant.user.id] ?? DEFAULT_PERMISSIONS;
              return (
                <li key={grant.id} className="border-t pt-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <span>
                      {grant.user.name} {grant.user.lastName} ·{' '}
                      {grant.user.email}
                      <span className="block text-xs text-muted-foreground">
                        Designó {grant.grantedBy.email} ·{' '}
                        {new Date(grant.grantedAt).toLocaleDateString('es-AR')}
                      </span>
                    </span>
                    <Button
                      variant="outline"
                      onClick={() => change(grant.user.id, 'DELETE')}
                    >
                      Revocar
                    </Button>
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {PERMISSION_LABELS.map(([key, label]) => (
                      <label
                        key={key}
                        className="flex items-center gap-2 text-sm"
                      >
                        <input
                          type="checkbox"
                          checked={permissions[key]}
                          onChange={(event) =>
                            setEditPermission(
                              grant.user.id,
                              key,
                              event.target.checked
                            )
                          }
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                  <Button
                    className="mt-3"
                    variant="outline"
                    disabled={!Object.values(permissions).some(Boolean)}
                    onClick={() => change(grant.user.id, 'PATCH', permissions)}
                  >
                    Guardar cambios
                  </Button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">
            Todavía no hay permisos asignados.
          </p>
        )}
      </section>
    </div>
  );
}
