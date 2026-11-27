'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';

export default function TransportAdminGrants() {
  const [email, setEmail] = useState('');
  const [user, setUser] = useState<any>(null);
  const [grants, setGrants] = useState<any[]>([]);
  const [message, setMessage] = useState('');
  const refresh = () =>
    fetch('/api/admin/transport-admins')
      .then((response) => response.json())
      .then((data) => setGrants(data.grants ?? []));
  useEffect(() => {
    void refresh();
  }, []);
  const lookup = async () => {
    setMessage('');
    setUser(null);
    const response = await fetch(
      `/api/admin/transport-admins?email=${encodeURIComponent(email)}`
    );
    const data = await response.json();
    if (!data.user) setMessage('No encontramos una cuenta con ese email.');
    else setUser(data.user);
  };
  const change = async (userId: string, method: 'POST' | 'DELETE') => {
    const response = await fetch('/api/admin/transport-admins', {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    });
    setMessage(
      response.ok
        ? 'Permiso actualizado y registrado.'
        : 'No se pudo actualizar el permiso.'
    );
    if (response.ok) {
      setUser(null);
      await refresh();
    }
  };
  return (
    <div className="mt-8 space-y-8">
      <section className="rounded-xl border p-5">
        <h2 className="text-xl font-semibold">Asignar permiso de transporte</h2>
        <div className="mt-3 flex gap-2">
          <input
            type="email"
            className="flex-1 rounded border p-2"
            placeholder="Email de la cuenta Hualas"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Button onClick={lookup}>Buscar</Button>
        </div>
        {user && (
          <div className="mt-4 flex items-center justify-between gap-4">
            <p>
              {user.name} {user.lastName} · {user.email}
            </p>
            <Button onClick={() => change(user.id, 'POST')}>
              Designar administrador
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
        <ul className="mt-3 space-y-3">
          {grants.map((grant) => (
            <li
              key={grant.id}
              className="flex flex-wrap items-center justify-between gap-3 border-t pt-3"
            >
              <span>
                {grant.user.name} {grant.user.lastName} · {grant.user.email}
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
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
