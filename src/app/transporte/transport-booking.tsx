'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { signIn, useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { priceSelectedDays } from '@/lib/transport/pricing';

type Child = {
  id: string;
  name: string;
  lastName: string | null;
  transportGroup: string | null;
};
type ServiceDay = {
  id: string;
  weekId: string;
  date: string;
  dailyPrice: number | null;
  fourDayPrice: number;
  hasService: boolean;
  destinations: Array<{ groupName: string; destination: string }>;
};

export default function TransportBooking() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [children, setChildren] = useState<Child[]>([]);
  const [days, setDays] = useState<ServiceDay[]>([]);
  const [selected, setSelected] = useState<Record<string, Set<string>>>({});
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [account, setAccount] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
  });
  const [newChild, setNewChild] = useState({
    name: '',
    lastName: '',
    group: '',
  });
  const [groups, setGroups] = useState<Record<string, string>>({});

  const refresh = async () => {
    const [familyRes, scheduleRes] = await Promise.all([
      fetch('/api/transporte/children'),
      fetch('/api/transporte/schedule'),
    ]);
    if (familyRes.ok) {
      const data = await familyRes.json();
      setChildren(data.children);
      if (data.adult)
        setAccount((current) => ({
          ...current,
          name: data.adult.name ?? '',
          email: data.adult.email ?? '',
          phone: data.adult.phone ?? '',
        }));
    }
    if (scheduleRes.ok) {
      const data = await scheduleRes.json();
      setDays(
        data.weeks.flatMap((week: any) =>
          week.days.map((day: any) => {
            const weekly = (week.destinations ?? []).filter(
              (item: any) => !item.serviceDayId
            );
            const specificGroups = new Set(
              day.destinations.map((item: any) => item.groupName)
            );
            return {
              ...day,
              date: day.date.slice(0, 10),
              dailyPrice: day.dailyPrice ?? week.dailyPrice,
              fourDayPrice: week.fourDayPrice,
              destinations: [
                ...weekly.filter(
                  (item: any) => !specificGroups.has(item.groupName)
                ),
                ...day.destinations,
              ],
            };
          })
        )
      );
    }
  };

  useEffect(() => {
    if (status === 'authenticated') void refresh();
  }, [status]);

  const createAccount = async (event: FormEvent) => {
    event.preventDefault();
    setMessage('');
    setLoading(true);
    const response = await fetch('/api/transporte/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(account),
    });
    if (response.status === 409) {
      setMessage(
        'Ya existe una cuenta con ese email. Iniciá sesión o recuperá la contraseña para continuar.'
      );
      setLoading(false);
      return;
    }
    if (!response.ok) {
      setMessage(
        'No pudimos crear la cuenta. Revisá los datos e intentá de nuevo.'
      );
      setLoading(false);
      return;
    }
    const result = await signIn('credentials', {
      email: account.email,
      password: account.password,
      redirect: false,
    });
    if (result?.error) {
      setMessage('La cuenta se creó. Iniciá sesión para continuar.');
      router.push('/login?returnTo=%2Ftransporte');
    } else window.location.assign('/transporte');
    setLoading(false);
  };

  const addChild = async (event: FormEvent) => {
    event.preventDefault();
    const response = await fetch('/api/transporte/children', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newChild),
    });
    if (response.status === 409) {
      setMessage(
        'Ya hay un chico con esos datos en la cuenta. Elegilo de la lista para evitar duplicarlo.'
      );
      return;
    }
    if (!response.ok) {
      setMessage('No pudimos guardar al chico.');
      return;
    }
    setNewChild({ name: '', lastName: '', group: '' });
    await refresh();
  };

  const saveChildGroup = async (child: Child) => {
    const response = await fetch(`/api/transporte/children/${child.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        group: groups[child.id] ?? child.transportGroup ?? '',
      }),
    });
    if (!response.ok) {
      setMessage('No pudimos guardar el grupo.');
      return;
    }
    setMessage('Grupo actualizado.');
    await refresh();
  };

  const savePhone = async () => {
    const response = await fetch('/api/transporte/contact', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: account.phone }),
    });
    setMessage(
      response.ok
        ? 'Teléfono de contacto guardado.'
        : 'Ingresá un teléfono de contacto válido.'
    );
  };

  const toggle = (childId: string, dayId: string, direction: string) => {
    const key = `${childId}:${dayId}`;
    setSelected((current) => {
      const next = new Set(current[key] ?? []);
      next.has(direction) ? next.delete(direction) : next.add(direction);
      return { ...current, [key]: next };
    });
  };

  const save = async () => {
    const legs = Object.entries(selected).flatMap(([key, directions]) => {
      const [childId, serviceDayId] = key.split(':');
      return Array.from(directions).map((direction) => ({
        childId,
        serviceDayId,
        direction,
      }));
    });
    if (!account.phone || account.phone.trim().length < 6) {
      setMessage('Guardá un teléfono de contacto válido antes de reservar.');
      return;
    }
    if (!legs.length) {
      setMessage('Elegí al menos un día y un tramo.');
      return;
    }
    setLoading(true);
    setMessage('');
    const response = await fetch('/api/transporte/reservations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ legs }),
    });
    const data = await response.json().catch(() => ({}));
    setMessage(
      response.ok
        ? 'La reserva quedó guardada.'
        : data.error === 'capacity_full'
          ? 'Ese tramo ya completó su capacidad.'
          : 'No se pudo confirmar. Revisá los datos y volvé a intentar.'
    );
    if (response.ok) setSelected({});
    setLoading(false);
  };

  const selectedLegs = Object.entries(selected).flatMap(([key, directions]) => {
    const [childId, serviceDayId] = key.split(':');
    return Array.from(directions).map((direction) => ({
      childId,
      serviceDayId,
      direction,
    }));
  });
  const estimatedTotal = children.reduce((total, child) => {
    const chosen = days.filter(
      (day) => selected[`${child.id}:${day.id}`]?.size
    );
    const directionCounts = new Map(
      chosen.map((day) => [
        day.id,
        selected[`${child.id}:${day.id}`]?.size ?? 0,
      ])
    );
    return (
      total +
      priceSelectedDays(
        chosen.map((day) => ({
          id: day.id,
          date: day.date,
          dailyPrice: day.dailyPrice ?? 8000,
          fourDayPrice: day.fourDayPrice,
          periodId: day.weekId,
        })),
        directionCounts
      ).reduce((sum, item) => sum + item.price, 0)
    );
  }, 0);

  if (status === 'loading')
    return <p className="mx-auto max-w-3xl px-4 py-12">Cargando…</p>;
  if (!session)
    return (
      <main className="mx-auto max-w-3xl px-4 py-12">
        <h1 className="text-3xl font-bold">Transporte de verano</h1>
        <p className="mt-3 text-muted-foreground">
          Registrarse es opcional. Cada familia puede llegar por sus propios
          medios.
        </p>
        <div className="mt-8 grid gap-8 md:grid-cols-2">
          <form
            onSubmit={createAccount}
            className="space-y-3 rounded-xl border p-5"
          >
            <h2 className="text-xl font-semibold">
              Crear cuenta para transporte
            </h2>
            <input
              className="w-full rounded border p-2"
              placeholder="Nombre del adulto responsable"
              value={account.name}
              onChange={(e) => setAccount({ ...account, name: e.target.value })}
              required
            />
            <input
              className="w-full rounded border p-2"
              type="email"
              placeholder="Email"
              value={account.email}
              onChange={(e) =>
                setAccount({ ...account, email: e.target.value })
              }
              required
            />
            <input
              className="w-full rounded border p-2"
              type="tel"
              placeholder="Teléfono de contacto"
              value={account.phone}
              onChange={(e) =>
                setAccount({ ...account, phone: e.target.value })
              }
              required
            />
            <input
              className="w-full rounded border p-2"
              type="password"
              minLength={8}
              placeholder="Contraseña (8 caracteres o más)"
              value={account.password}
              onChange={(e) =>
                setAccount({ ...account, password: e.target.value })
              }
              required
            />
            <Button disabled={loading} className="w-full">
              Crear cuenta
            </Button>
          </form>
          <div className="rounded-xl border p-5">
            <h2 className="text-xl font-semibold">Ya tenés cuenta Hualas</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Ingresá con tu cuenta actual. Si no recordás la clave, podés
              recuperarla.
            </p>
            <Button
              className="mt-4 w-full"
              onClick={() => router.push('/login?returnTo=%2Ftransporte')}
            >
              Iniciar sesión
            </Button>
            <Link
              className="mt-3 block text-sm underline"
              href="/forgot-password"
            >
              Recuperar contraseña
            </Link>
          </div>
        </div>
        {message && (
          <p role="status" className="mt-4 text-sm">
            {message}
          </p>
        )}
      </main>
    );

  return (
    <main className="mx-auto max-w-4xl px-4 py-12">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Transporte de verano</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Cuenta: {session.user?.email}
          </p>
        </div>
        <Link href="/transporte/mis-reservas" className="text-sm underline">
          Mis reservas
        </Link>
      </div>
      <section className="mt-8 rounded-xl border p-5">
        <h2 className="text-xl font-semibold">Adulto responsable</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {account.name} · {account.email}
        </p>
        <div className="mt-3 flex max-w-xl gap-2">
          <input
            className="flex-1 rounded border p-2"
            type="tel"
            aria-label="Teléfono de contacto"
            placeholder="Teléfono de contacto"
            value={account.phone}
            onChange={(e) => setAccount({ ...account, phone: e.target.value })}
          />
          <Button variant="outline" onClick={savePhone}>
            Guardar teléfono
          </Button>
        </div>
      </section>
      <section className="mt-8 rounded-xl border p-5">
        <h2 className="text-xl font-semibold">Chicos de tu cuenta</h2>
        {children.length ? (
          <ul className="mt-3 space-y-2">
            {children.map((child) => (
              <li
                key={child.id}
                className="flex flex-wrap items-center gap-2 text-sm"
              >
                <span>
                  {child.name} {child.lastName}
                </span>
                <input
                  className="rounded border p-1"
                  aria-label={`Grupo de ${child.name}`}
                  placeholder="Grupo (opcional)"
                  value={groups[child.id] ?? child.transportGroup ?? ''}
                  onChange={(event) =>
                    setGroups({ ...groups, [child.id]: event.target.value })
                  }
                />
                <Button variant="outline" onClick={() => saveChildGroup(child)}>
                  Guardar grupo
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">
            Todavía no hay chicos cargados en esta cuenta.
          </p>
        )}
        <form onSubmit={addChild} className="mt-4 grid gap-2 sm:grid-cols-4">
          <input
            className="rounded border p-2"
            placeholder="Nombre"
            value={newChild.name}
            onChange={(e) => setNewChild({ ...newChild, name: e.target.value })}
            required
          />
          <input
            className="rounded border p-2"
            placeholder="Apellido"
            value={newChild.lastName}
            onChange={(e) =>
              setNewChild({ ...newChild, lastName: e.target.value })
            }
            required
          />
          <input
            className="rounded border p-2"
            placeholder="Grupo (opcional)"
            value={newChild.group}
            onChange={(e) =>
              setNewChild({ ...newChild, group: e.target.value })
            }
          />
          <Button>Agregar chico</Button>
        </form>
      </section>
      <section className="mt-8">
        <h2 className="text-xl font-semibold">Elegí días y tramos</h2>
        {!children.length && (
          <p className="mt-2 text-sm text-muted-foreground">
            Agregá o cargá un chico en tu cuenta para continuar.
          </p>
        )}
        <div className="mt-4 space-y-3">
          {days.map((day) => (
            <article key={day.id} className="rounded-xl border p-4">
              <div className="font-medium">
                {new Date(`${day.date}T12:00:00`).toLocaleDateString('es-AR', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                })}{' '}
                · ${Number(day.dailyPrice ?? 8000).toLocaleString('es-AR')} por
                día
              </div>
              {day.destinations.map((destination) => (
                <p
                  key={destination.groupName}
                  className="text-xs text-muted-foreground"
                >
                  {destination.groupName}: {destination.destination}
                </p>
              ))}
              {children.map((child) => (
                <div
                  key={child.id}
                  className="mt-3 flex flex-wrap items-center gap-4 text-sm"
                >
                  <span className="min-w-36">
                    {child.name} {child.lastName}
                  </span>
                  {[
                    ['OUTBOUND', 'Ida'],
                    ['RETURN', 'Vuelta'],
                  ].map(([value, label]) => (
                    <label key={value} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={
                          selected[`${child.id}:${day.id}`]?.has(value) ?? false
                        }
                        onChange={() => toggle(child.id, day.id, value)}
                      />
                      {label}
                    </label>
                  ))}
                </div>
              ))}
            </article>
          ))}
        </div>
        {!!children.length && !!days.length && (
          <div className="mt-5 rounded-xl border p-4">
            <h3 className="font-semibold">Revisá tu reserva</h3>
            <p className="mt-1 text-sm">
              {selectedLegs.length} tramos seleccionados · total estimado $
              {estimatedTotal.toLocaleString('es-AR')}
            </p>
            <p className="mb-3 mt-1 text-xs text-muted-foreground">
              La tarifa diaria se cobra una vez por chico y día. Cuatro días
              consecutivos usan el precio configurado para ese paquete. El pago
              se hace en el lugar.
            </p>
            <Button
              disabled={
                loading ||
                !selectedLegs.length ||
                account.phone.trim().length < 6
              }
              onClick={save}
            >
              Confirmar viajes
            </Button>
          </div>
        )}
      </section>
      {message && (
        <p role="status" className="mt-4 text-sm">
          {message}
        </p>
      )}
      <p className="mt-8 text-xs text-muted-foreground">
        El pago se registra presencialmente con efectivo o Mercado Pago. No se
        realizan pagos en línea.
      </p>
    </main>
  );
}
