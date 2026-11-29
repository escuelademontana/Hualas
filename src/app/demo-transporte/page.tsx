'use client';

import { useState } from 'react';
import { CYCLE_2027_GROUPS } from '@/lib/cycle-2027-groups';

const passengers = [
  {
    name: 'Estudiante de ejemplo 1',
    group: CYCLE_2027_GROUPS[0].label,
    paid: true,
  },
  {
    name: 'Estudiante de ejemplo 2',
    group: CYCLE_2027_GROUPS[1].label,
    paid: false,
  },
  {
    name: 'Estudiante de ejemplo 3',
    group: CYCLE_2027_GROUPS[2].label,
    paid: false,
  },
];

export default function TransportDemoPage() {
  const [boarded, setBoarded] = useState([true, false, false]);

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8">
      <div className="mb-6 rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950">
        <strong>Demo de transporte</strong>
        <p className="mt-1 text-sm">
          Datos ficticios. Esta vista no guarda nada ni consulta la base de
          datos.
        </p>
      </div>
      <header className="mb-6">
        <p className="text-sm text-muted-foreground">Administración</p>
        <h1 className="text-3xl font-bold">Transporte semanal</h1>
      </header>
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border bg-card p-5 shadow-sm">
          <h2 className="text-xl font-semibold">Programar semana</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">
              Nombre
              <input
                className="rounded border p-2"
                value="Semana de ejemplo"
                readOnly
              />
            </label>
            <label className="grid gap-1 text-sm">
              Capacidad
              <select className="rounded border p-2" defaultValue="15">
                <option>15</option>
                <option>19</option>
              </select>
            </label>
            <label className="grid gap-1 text-sm">
              Desde
              <input
                className="rounded border p-2"
                type="date"
                defaultValue="2027-03-01"
              />
            </label>
            <label className="grid gap-1 text-sm">
              Hasta
              <input
                className="rounded border p-2"
                type="date"
                defaultValue="2027-03-04"
              />
            </label>
            <label className="grid gap-1 text-sm sm:col-span-2">
              Días de servicio
              <input
                className="rounded border p-2"
                value="01/03, 02/03, 03/03, 04/03"
                readOnly
              />
            </label>
            <label className="grid gap-1 text-sm">
              Precio diario
              <input className="rounded border p-2" value="$ 8.000" readOnly />
            </label>
            <label className="grid gap-1 text-sm">
              Precio semanal
              <input className="rounded border p-2" value="$ 25.000" readOnly />
            </label>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            Salida: 9:00 · Reserva hasta 12 horas antes
          </p>
          <button
            className="mt-4 rounded bg-primary px-4 py-2 text-primary-foreground"
            type="button"
          >
            Guardar semana (demo)
          </button>
        </div>
        <div className="rounded-xl border bg-card p-5 shadow-sm">
          <h2 className="text-xl font-semibold">Destino por grupo</h2>
          <div className="mt-4 grid gap-4">
            <label className="grid gap-1 text-sm">
              Semana
              <select className="rounded border p-2">
                <option>Semana de ejemplo</option>
              </select>
            </label>
            <label className="grid gap-1 text-sm">
              Grupo
              <select className="rounded border p-2">
                {CYCLE_2027_GROUPS.map((group) => (
                  <option key={group.name}>{group.label}</option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-sm">
              Día
              <select className="rounded border p-2">
                <option>Toda la semana</option>
                <option>Lunes</option>
                <option>Martes</option>
                <option>Miércoles</option>
                <option>Jueves</option>
              </select>
            </label>
            <label className="grid gap-1 text-sm">
              Destino
              <input
                className="rounded border p-2"
                placeholder="Ej.: Centro de montaña"
              />
            </label>
          </div>
          <button
            className="mt-4 rounded bg-primary px-4 py-2 text-primary-foreground"
            type="button"
          >
            Guardar destino (demo)
          </button>
        </div>
      </section>
      <section className="mt-6 rounded-xl border bg-card p-5 shadow-sm">
        <h2 className="text-xl font-semibold">
          Asistencia y pagos · Martes de ejemplo
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Vista de profesor con permisos de asistencia y pagos.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead>
              <tr className="border-b text-muted-foreground">
                <th className="p-3">Estudiante</th>
                <th className="p-3">Grupo</th>
                <th className="p-3">Subió</th>
                <th className="p-3">Pago</th>
              </tr>
            </thead>
            <tbody>
              {passengers.map((passenger, index) => (
                <tr className="border-b last:border-0" key={passenger.name}>
                  <td className="p-3 font-medium">{passenger.name}</td>
                  <td className="p-3">{passenger.group}</td>
                  <td className="p-3">
                    <input
                      aria-label={`Asistencia de ${passenger.name}`}
                      type="checkbox"
                      checked={boarded[index]}
                      onChange={() =>
                        setBoarded((current) =>
                          current.map((value, item) =>
                            item === index ? !value : value
                          )
                        )
                      }
                    />
                  </td>
                  <td className="p-3">
                    {passenger.paid ? 'Registrado' : 'Pendiente'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <input
            aria-label="Importe de pago de ejemplo"
            className="w-36 rounded border p-2"
            placeholder="Importe"
          />
          <select
            aria-label="Medio de pago de ejemplo"
            className="rounded border p-2"
          >
            <option>Efectivo</option>
            <option>Mercado Pago presencial</option>
          </select>
          <button className="rounded border px-4 py-2" type="button">
            Registrar pago (demo)
          </button>
        </div>
      </section>
    </main>
  );
}
