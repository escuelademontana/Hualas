'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { signIn, useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { priceSelectedDays } from '@/lib/transport/pricing';
import Cycle2027GroupField from '@/components/cycle-2027-group-field';
import {
  getCycle2027GroupLabel,
  suggestCycle2027Group,
} from '@/lib/cycle-2027-groups';

type Child = {
  id: string;
  name: string;
  lastName: string | null;
  transportGroup: string | null;
  cycle2027Group?: string | null;
  cycle2027GroupManual?: boolean;
  birthDate?: string | null;
};
type ServiceDay = {
  id: string;
  weekId: string;
  weekName: string;
  date: string;
  dailyPrice: number | null;
  fourDayPrice: number;
  hasService: boolean;
  departureHour: number;
  reservationDeadline: string;
  reservationOpen: boolean;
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
  const [showChildForm, setShowChildForm] = useState(false);
  const [editingChildId, setEditingChildId] = useState<string | null>(null);
  const [editingContact, setEditingContact] = useState(false);
  const [savedPhone, setSavedPhone] = useState('');
  const [account, setAccount] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
  });
  const [newChild, setNewChild] = useState({
    name: '',
    lastName: '',
    birthDate: '',
    group: '',
    groupConfirmed: false,
  });
  const [groups, setGroups] = useState<Record<string, string>>({});
  const [groupConfirmations, setGroupConfirmations] = useState<
    Record<string, boolean>
  >({});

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
      if (data.adult) {
        const phone = data.adult.phone ?? '';
        setSavedPhone(phone);
        setEditingContact(phone.trim().length < 6);
      }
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
              weekName: week.name,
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
      const data = await response.json().catch(() => ({}));
      setMessage(
        data.error === 'group_confirmation_required'
          ? 'Confirmá el grupo elegido antes de guardar los datos.'
          : 'No pudimos guardar al chico.'
      );
      return;
    }
    setNewChild({
      name: '',
      lastName: '',
      birthDate: '',
      group: '',
      groupConfirmed: false,
    });
    setShowChildForm(false);
    setMessage('');
    await refresh();
  };

  const saveChildGroup = async (child: Child) => {
    const response = await fetch(`/api/transporte/children/${child.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        group:
          groups[child.id] ??
          child.cycle2027Group ??
          child.transportGroup ??
          suggestCycle2027Group(child.birthDate) ??
          '',
        confirmation: groupConfirmations[child.id] ?? false,
      }),
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      setMessage(
        data.error === 'group_confirmation_required'
          ? 'Confirmá el grupo elegido para guardar la excepción.'
          : 'No pudimos guardar el grupo.'
      );
      return;
    }
    setGroups((current) => {
      const next = { ...current };
      delete next[child.id];
      return next;
    });
    setGroupConfirmations((current) => {
      const next = { ...current };
      delete next[child.id];
      return next;
    });
    setMessage('Grupo actualizado.');
    setEditingChildId(null);
    await refresh();
  };

  const savePhone = async () => {
    const response = await fetch('/api/transporte/contact', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: account.phone }),
    });
    if (response.ok) {
      setSavedPhone(account.phone);
      setEditingContact(false);
      setMessage('Teléfono de contacto guardado.');
    } else {
      setMessage('Ingresá un teléfono de contacto válido.');
    }
  };

  const setTripDirections = (
    childId: string,
    dayId: string,
    directions: string[]
  ) => {
    const key = `${childId}:${dayId}`;
    setSelected((current) => {
      const next = { ...current };
      if (directions.length) next[key] = new Set(directions);
      else delete next[key];
      return next;
    });
  };

  const toggleWholeWeek = (childId: string, weekId: string) => {
    const weekDays = days.filter((day) => day.weekId === weekId);
    if (weekDays.length !== 4 || weekDays.some((day) => !day.reservationOpen)) {
      setMessage(
        'La semana completa solo se puede reservar si los cuatro días siguen abiertos.'
      );
      return;
    }
    const isSelected = weekDays.every(
      (day) => selected[`${childId}:${day.id}`]?.size === 2
    );
    setSelected((current) => {
      const next = { ...current };
      for (const day of weekDays) {
        const key = `${childId}:${day.id}`;
        if (isSelected) delete next[key];
        else next[key] = new Set(['OUTBOUND', 'RETURN']);
      }
      return next;
    });
    setMessage('');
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
        : data.error === 'child_group_required'
          ? 'Elegí uno de los grupos del ciclo 2027 para cada chico antes de reservar.'
          : data.error === 'capacity_full'
            ? 'Ese tramo ya completó su capacidad.'
            : data.error === 'leg_exists'
              ? 'Ese tramo ya está reservado para este chico.'
              : data.error === 'reservation_closed'
                ? 'El plazo para reservar ese día ya cerró.'
                : data.error === 'service_unavailable'
                  ? 'Ese día ya no tiene un servicio disponible.'
                  : data.error === 'reservation_temporarily_unavailable'
                    ? 'El sistema tardó demasiado en guardar. Esperá unos segundos y volvé a confirmar.'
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
  const selectedRoundTrips = Object.values(selected).filter(
    (directions) => directions.has('OUTBOUND') && directions.has('RETURN')
  ).length;
  const selectedOutbounds = Object.values(selected).filter((directions) =>
    directions.has('OUTBOUND')
  ).length;
  const selectedReturns = Object.values(selected).filter((directions) =>
    directions.has('RETURN')
  ).length;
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

  const serviceWeeks = Array.from(new Set(days.map((day) => day.weekId))).map(
    (weekId) => ({
      id: weekId,
      name: days.find((day) => day.weekId === weekId)?.weekName ?? 'Semana',
      days: days.filter((day) => day.weekId === weekId),
    })
  );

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
            Lunes a jueves · salida 9:00 · vuelta 13:40.
            <br />
            Valor: $8.000 por día · $25.000 por semana.
          </p>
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
        <div className="mt-2 space-y-1 text-sm text-muted-foreground">
          <p>{account.name || 'Adulto responsable'}</p>
          <p>{account.email}</p>
          {savedPhone && !editingContact && <p>Teléfono: {savedPhone}</p>}
        </div>
        {editingContact ? (
          <div className="mt-3 grid w-full gap-2 sm:max-w-xl sm:grid-cols-[minmax(0,1fr)_auto_auto]">
            <input
              className="w-full min-w-0 rounded border p-2"
              type="tel"
              aria-label="Teléfono de contacto"
              placeholder="Teléfono de contacto"
              value={account.phone}
              onChange={(e) =>
                setAccount({ ...account, phone: e.target.value })
              }
            />
            <Button className="w-full sm:w-auto" onClick={savePhone}>
              Guardar teléfono
            </Button>
            {savedPhone && (
              <Button
                className="w-full sm:w-auto"
                variant="outline"
                onClick={() => {
                  setAccount({ ...account, phone: savedPhone });
                  setEditingContact(false);
                }}
              >
                Cancelar
              </Button>
            )}
          </div>
        ) : (
          <Button
            className="mt-3"
            variant="outline"
            onClick={() => setEditingContact(true)}
          >
            Editar info
          </Button>
        )}
      </section>
      <section className="mt-8 rounded-xl border p-5">
        <h2 className="text-xl font-semibold">Hijas/os</h2>
        {children.length ? (
          <ul className="mt-3 space-y-2">
            {children.map((child) => (
              <li key={child.id} className="rounded border p-3">
                <p className="font-medium">
                  {child.name} {child.lastName} ·{' '}
                  {getCycle2027GroupLabel(
                    child.cycle2027Group ??
                      child.transportGroup ??
                      suggestCycle2027Group(child.birthDate) ??
                      ''
                  ) || 'Grupo pendiente'}
                </p>
                {editingChildId === child.id ? (
                  <div className="mt-3 grid gap-2 sm:max-w-xl">
                    <Cycle2027GroupField
                      birthDate={child.birthDate?.slice(0, 10) ?? ''}
                      value={
                        groups[child.id] ??
                        child.cycle2027Group ??
                        child.transportGroup ??
                        suggestCycle2027Group(child.birthDate)
                      }
                      manual={child.cycle2027GroupManual ?? false}
                      onChange={(group, _manual, confirmed) => {
                        setGroups((current) => ({
                          ...current,
                          [child.id]: group ?? '',
                        }));
                        setGroupConfirmations((current) => ({
                          ...current,
                          [child.id]: confirmed,
                        }));
                      }}
                    />
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="outline"
                        disabled={
                          !(
                            groups[child.id] ??
                            child.cycle2027Group ??
                            child.transportGroup ??
                            suggestCycle2027Group(child.birthDate)
                          )
                        }
                        onClick={() => saveChildGroup(child)}
                      >
                        Guardar info
                      </Button>
                      <Button
                        variant="ghost"
                        onClick={() => {
                          setEditingChildId(null);
                          setGroups((current) => {
                            const next = { ...current };
                            delete next[child.id];
                            return next;
                          });
                          setGroupConfirmations((current) => {
                            const next = { ...current };
                            delete next[child.id];
                            return next;
                          });
                        }}
                      >
                        Cancelar
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Button
                    className="mt-2 h-auto p-0 text-sm underline"
                    variant="ghost"
                    onClick={() => setEditingChildId(child.id)}
                  >
                    Editar info
                  </Button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">
            Todavía no hay chicos cargados en esta cuenta.
          </p>
        )}
        {showChildForm ? (
          <form onSubmit={addChild} className="mt-4 grid gap-2 sm:grid-cols-2">
            <input
              className="rounded border p-2"
              placeholder="Nombre"
              value={newChild.name}
              onChange={(e) =>
                setNewChild({ ...newChild, name: e.target.value })
              }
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
            <label className="grid gap-1 text-sm sm:col-span-2">
              Fecha de nacimiento
              <input
                className="rounded border p-2"
                type="date"
                value={newChild.birthDate}
                onChange={(event) =>
                  setNewChild({
                    ...newChild,
                    birthDate: event.target.value,
                    group: '',
                    groupConfirmed: false,
                  })
                }
                required
              />
              <span className="text-xs text-muted-foreground">
                Se usa para sugerir el grupo del ciclo 2027.
              </span>
            </label>
            <div className="sm:col-span-2">
              <Cycle2027GroupField
                birthDate={newChild.birthDate}
                value={newChild.group || null}
                manual={newChild.groupConfirmed}
                onChange={(group, _manual, confirmed) =>
                  setNewChild((current) => ({
                    ...current,
                    group: group ?? '',
                    groupConfirmed: confirmed,
                  }))
                }
              />
            </div>
            <div className="flex flex-col gap-2 sm:col-span-2 sm:flex-row">
              <Button disabled={!newChild.birthDate || !newChild.group}>
                Guardar hija/o
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setShowChildForm(false);
                  setMessage('');
                }}
              >
                Cancelar
              </Button>
            </div>
          </form>
        ) : (
          <Button
            className="mt-4"
            variant="outline"
            onClick={() => setShowChildForm(true)}
          >
            Agregar hija/o
          </Button>
        )}
      </section>
      <section className="mt-8">
        <h2 className="text-xl font-semibold">Elegí los días</h2>
        {!children.length && (
          <p className="mt-2 text-sm text-muted-foreground">
            Agregá o cargá un chico en tu cuenta para continuar.
          </p>
        )}
        <div className="mt-4 space-y-5">
          {serviceWeeks.map((week) => (
            <section key={week.id} className="rounded-xl border p-4">
              <h3 className="text-lg font-semibold">{week.name}</h3>
              <div className="mt-3 flex flex-wrap gap-2">
                {children.map((child) => {
                  const isWholeWeekSelected = week.days.every(
                    (day) => selected[`${child.id}:${day.id}`]?.size === 2
                  );
                  return (
                    <Button
                      key={child.id}
                      variant="outline"
                      className="text-sm"
                      disabled={
                        week.days.length !== 4 ||
                        week.days.some((day) => !day.reservationOpen)
                      }
                      onClick={() => toggleWholeWeek(child.id, week.id)}
                    >
                      {isWholeWeekSelected ? 'Quitar' : 'Reservar'} toda la
                      semana · {child.name}
                    </Button>
                  );
                })}
              </div>
              {week.days.map((day) => (
                <article key={day.id} className="rounded-xl border p-4">
                  <div className="font-medium">
                    {new Date(`${day.date}T12:00:00`).toLocaleDateString(
                      'es-AR',
                      {
                        weekday: 'long',
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                      }
                    )}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {day.reservationOpen
                      ? `Reservas hasta ${new Intl.DateTimeFormat('es-AR', {
                          timeZone: 'America/Argentina/Buenos_Aires',
                          weekday: 'long',
                          day: 'numeric',
                          month: 'long',
                          hour: '2-digit',
                          minute: '2-digit',
                        }).format(
                          new Date(day.reservationDeadline)
                        )} (12 horas antes).`
                      : 'El plazo para reservar este día ya cerró.'}
                  </p>
                  <div className="mt-2 space-y-0.5">
                    {Array.from(
                      new Set(
                        children
                          .map(
                            (child) =>
                              child.cycle2027Group ??
                              child.transportGroup ??
                              suggestCycle2027Group(child.birthDate)
                          )
                          .filter((group): group is string => Boolean(group))
                      )
                    ).map((group) => {
                      const destination = day.destinations.find(
                        (item) => item.groupName === group
                      );
                      return (
                        <p
                          key={group}
                          className="text-xs text-muted-foreground"
                        >
                          {getCycle2027GroupLabel(group)}:{' '}
                          {destination?.destination ?? 'Destino pendiente'}
                        </p>
                      );
                    })}
                  </div>
                  {children.map((child) => (
                    <div
                      key={child.id}
                      className="mt-3 grid min-w-0 gap-2 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
                    >
                      <div className="min-w-0">
                        <p className="font-medium">
                          {child.name} {child.lastName}
                        </p>
                      </div>
                      <div
                        role="group"
                        aria-label={`Viaje de ${child.name}`}
                        className="inline-grid w-full grid-cols-3 overflow-hidden rounded-md border sm:w-auto"
                      >
                        {[
                          {
                            label: 'Ida y vuelta',
                            directions: ['OUTBOUND', 'RETURN'],
                          },
                          { label: 'Solo ida', directions: ['OUTBOUND'] },
                          { label: 'Solo vuelta', directions: ['RETURN'] },
                        ].map((option, index) => {
                          const current = selected[`${child.id}:${day.id}`];
                          const active =
                            current?.size === option.directions.length &&
                            option.directions.every((direction) =>
                              current.has(direction)
                            );
                          return (
                            <button
                              key={option.label}
                              type="button"
                              aria-pressed={active}
                              disabled={!day.reservationOpen}
                              className={`px-2 py-1.5 text-[11px] leading-tight transition-colors sm:text-xs ${
                                index > 0 ? 'border-l' : ''
                              } ${
                                active
                                  ? 'bg-primary text-primary-foreground'
                                  : 'bg-background hover:bg-muted'
                              } disabled:cursor-not-allowed disabled:opacity-50`}
                              onClick={() =>
                                setTripDirections(
                                  child.id,
                                  day.id,
                                  active ? [] : option.directions
                                )
                              }
                            >
                              {option.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </article>
              ))}
            </section>
          ))}
        </div>
        {!!children.length && !!days.length && (
          <div className="mt-5 rounded-xl border p-4">
            <h3 className="font-semibold">Revisá tu reserva</h3>
            <p className="mt-1 text-sm">
              {selectedRoundTrips} ida y vuelta ·{' '}
              {selectedOutbounds - selectedRoundTrips} solo ida ·{' '}
              {selectedReturns - selectedRoundTrips} solo vuelta · total
              estimado ${estimatedTotal.toLocaleString('es-AR')}
            </p>
            <p className="mb-3 mt-1 text-xs text-muted-foreground">
              Cada día cuesta $8.000 por chico, ya sea solo ida, solo vuelta o
              ida y vuelta. Si reservás los cuatro días, el total semanal es
              $25.000. El pago se hace en el lugar.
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
