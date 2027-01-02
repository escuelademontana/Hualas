'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';

type IntegrationDay = {
  id: string;
  date: string;
  weekName: string;
  destinations: Array<{ groupName: string; destination: string }>;
  passengerCount: number;
  readyCount: number;
  missingCount: number;
  passengers: Array<{
    name: string;
    lastName: string | null;
    documentType: string | null;
    documentSuffix: string;
    ready: boolean;
  }>;
};

type IntegrationState = {
  configured: boolean;
  day: IntegrationDay;
  reference: string;
  external: {
    exists?: boolean;
    number?: string | number | null;
    status?: string | null;
    passengers?: number | null;
    closure?: unknown;
  } | null;
  externalError: string | null;
  webhook: { url: string | null; updatedAt: string } | null;
  events: Array<{ event: string; receivedAt: string }>;
};

type Props = {
  weeks: Array<{
    id: string;
    name: string;
    days: Array<{ id: string; date: string; hasService: boolean }>;
  }>;
};

function dateLabel(value: string) {
  return new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString(
    'es-AR',
    {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }
  );
}

function readableError(error: string) {
  const messages: Record<string, string> = {
    araucana_not_configured:
      'Falta configurar el token privado de Araucana en el servidor.',
    roster_incomplete_or_duplicate_documents:
      'Hay pasajeros sin apellido o documento, o existen documentos repetidos.',
    no_passengers: 'Este día todavía no tiene pasajeros reservados.',
    NAVE_ASIGNADA:
      'Araucana ya asignó una nave. Los cambios de recorrido requieren gestionarlo con su equipo.',
    CIERRE_EXISTENTE: 'El cierre ya se había enviado a Araucana.',
    REFERENCIA_LIBRE:
      'Todavía no existe una salida de Araucana con esta referencia.',
    public_https_url_required:
      'El webhook solo se puede registrar desde una dirección pública HTTPS.',
  };
  return (
    messages[error] ??
    'Araucana no pudo completar la operación. Revisá el estado e intentá de nuevo.'
  );
}

export default function AraucanaIntegration({ weeks }: Props) {
  const serviceDays = useMemo(
    () =>
      weeks.flatMap((week) =>
        week.days
          .filter((day) => day.hasService)
          .map((day) => ({ ...day, weekName: week.name }))
      ),
    [weeks]
  );
  const [serviceDayId, setServiceDayId] = useState('');
  const [data, setData] = useState<IntegrationState | null>(null);
  const [origin, setOrigin] = useState('Club Hualas');
  const [destination, setDestination] = useState('');
  const [comment, setComment] = useState('');
  const [confirmRoster, setConfirmRoster] = useState(false);
  const [confirmWebhookChange, setConfirmWebhookChange] = useState(false);
  const [passengerRequestKey, setPassengerRequestKey] = useState('');
  const [widgetUrl, setWidgetUrl] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState('');

  useEffect(() => {
    if (!serviceDayId && serviceDays.length) setServiceDayId(serviceDays[0].id);
  }, [serviceDayId, serviceDays]);

  const load = async (id = serviceDayId) => {
    if (!id) return;
    const response = await fetch(
      `/api/transporte/araucana?serviceDayId=${encodeURIComponent(id)}`
    );
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      setMessage(readableError(result.error ?? 'load_failed'));
      return;
    }
    setData(result);
    const configuredDestination = Array.from(
      new Set(
        result.day.destinations.map(
          (item: { destination: string }) => item.destination
        )
      )
    ).join(' · ');
    setDestination(configuredDestination);
    setConfirmRoster(false);
  };

  useEffect(() => {
    void load(serviceDayId);
    // Loading is tied to the selected service day.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serviceDayId]);

  const perform = async (
    action: string,
    extra: Record<string, unknown> = {}
  ) => {
    if (!serviceDayId) return;
    setBusy(action);
    setMessage('');
    try {
      const response = await fetch('/api/transporte/araucana', {
        method: action === 'revokeWebhook' ? 'DELETE' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body:
          action === 'revokeWebhook'
            ? undefined
            : JSON.stringify({ action, serviceDayId, ...extra }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(result.code ?? result.error ?? 'request_failed');

      if (action === 'widget') setWidgetUrl(result.url);
      if (action === 'registerWebhook') {
        setConfirmWebhookChange(false);
        setMessage('Webhook registrado y secreto guardado cifrado en Hualas.');
      } else if (action === 'create')
        setMessage('Salida creada o recuperada en Araucana.');
      else if (action === 'itinerary')
        setMessage('Recorrido actualizado en Araucana.');
      else if (action === 'passengers')
        setMessage('Pedido de actualización de pasajeros enviado.');
      else if (action === 'roster') setMessage('Nómina enviada a Araucana.');
      else if (action === 'close') setMessage('Cierre enviado a Araucana.');
      else if (action === 'revokeWebhook')
        setMessage('Webhook revocado en Araucana.');

      if (action === 'passengers') setPassengerRequestKey('');

      if (action !== 'widget') await load();
    } catch (error) {
      setMessage(
        readableError(error instanceof Error ? error.message : 'request_failed')
      );
    } finally {
      setBusy('');
    }
  };

  const selectedDay = serviceDays.find((day) => day.id === serviceDayId);

  return (
    <section className="mt-6 space-y-5 rounded-xl border p-5">
      <div>
        <h2 className="text-2xl font-semibold">
          Araucana · operación integrada
        </h2>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
          Hualas conserva reservas, grupos, asistencia y pagos. Araucana
          gestiona la asignación de flota. Las acciones de abajo sincronizan
          solo el día elegido.
        </p>
      </div>

      {!data?.configured && (
        <p role="status" className="rounded-md border bg-muted/30 p-3 text-sm">
          La integración está preparada, pero falta configurar{' '}
          <code>ARAUCANA_TOKEN</code> como variable privada del servidor. El
          token nunca se expone al navegador.
        </p>
      )}

      <label className="block max-w-xl text-sm font-medium">
        Día de servicio
        <select
          className="mt-1 block w-full rounded border p-2"
          value={serviceDayId}
          onChange={(event) => {
            setServiceDayId(event.target.value);
            setWidgetUrl('');
            setMessage('');
          }}
        >
          {serviceDays.map((day) => (
            <option key={day.id} value={day.id}>
              {dateLabel(day.date)} · {day.weekName}
            </option>
          ))}
        </select>
      </label>

      {serviceDays.length === 0 && (
        <p>No hay días de transporte configurados.</p>
      )}
      {data && selectedDay && (
        <>
          <div className="grid gap-3 rounded-lg bg-muted/30 p-4 text-sm sm:grid-cols-3">
            <p>
              <strong>Referencia Hualas:</strong> {data.reference}
            </p>
            <p>
              <strong>Pasajeros reservados:</strong> {data.day.passengerCount}
            </p>
            <p>
              <strong>Salida Araucana:</strong>{' '}
              {!data.configured
                ? 'token pendiente'
                : data.external?.exists
                  ? `N.º ${data.external.number ?? 'sin asignar'} · ${data.external.status ?? 'estado no informado'}`
                  : data.externalError
                    ? 'no disponible'
                    : 'todavía no creada'}
            </p>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <label className="text-sm">
              Origen de la salida
              <input
                className="mt-1 block w-full rounded border p-2"
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
              />
            </label>
            <label className="text-sm">
              Destino o recorrido
              <input
                className="mt-1 block w-full rounded border p-2"
                placeholder="Describí el destino o recorrido"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={!data.configured || !!busy || !data.day.passengerCount}
              onClick={() => perform('create', { origin, destination })}
            >
              {busy === 'create'
                ? 'Enviando…'
                : data.external?.exists
                  ? 'Recuperar salida'
                  : 'Crear salida en Araucana'}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!data.configured || !!busy || !data.external?.exists}
              onClick={() => {
                const key = passengerRequestKey || crypto.randomUUID();
                setPassengerRequestKey(key);
                void perform('passengers', { key });
              }}
            >
              Actualizar cantidad de pasajeros
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!data.configured || !!busy || !data.external?.exists}
              onClick={() => perform('itinerary', { origin, destination })}
            >
              Actualizar recorrido
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!data.configured || !!busy}
              onClick={() => perform('widget')}
            >
              Abrir widget oficial
            </Button>
          </div>

          {data.external?.exists && (
            <div className="space-y-3 rounded-lg border p-4">
              <h3 className="font-semibold">Nómina para Araucana</h3>
              <p className="text-sm text-muted-foreground">
                Se enviarán nombre, apellido, tipo y número de documento de cada
                pasajero. Revisá los datos; el número se muestra enmascarado
                aquí.
              </p>
              <p className="text-sm">
                Documentación completa: {data.day.readyCount} de{' '}
                {data.day.passengerCount} pasajeros.
              </p>
              <details>
                <summary className="cursor-pointer text-sm font-medium">
                  Revisar pasajeros
                </summary>
                <ul className="mt-2 space-y-1 text-sm">
                  {data.day.passengers.map((person, index) => (
                    <li key={`${person.name}-${index}`}>
                      {person.name} {person.lastName} ·{' '}
                      {person.documentType ?? 'sin tipo'} ·{' '}
                      {person.documentSuffix
                        ? `•••• ${person.documentSuffix}`
                        : 'sin documento'}
                      {!person.ready && (
                        <span className="font-medium"> · revisar ficha</span>
                      )}
                    </li>
                  ))}
                </ul>
              </details>
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={confirmRoster}
                  onChange={(event) => setConfirmRoster(event.target.checked)}
                />
                Confirmo que revisé la nómina y autorizo enviarla a Araucana
                para este viaje.
              </label>
              <Button
                type="button"
                variant="outline"
                disabled={
                  !data.configured ||
                  !confirmRoster ||
                  !!busy ||
                  data.day.missingCount > 0
                }
                onClick={() => perform('roster', { confirmed: true })}
              >
                {busy === 'roster'
                  ? 'Enviando nómina…'
                  : 'Enviar nómina a Araucana'}
              </Button>
            </div>
          )}

          <div className="flex flex-wrap items-end gap-2 rounded-lg border p-4">
            <label className="min-w-64 flex-1 text-sm">
              Comentario para el cierre (opcional)
              <input
                className="mt-1 block w-full rounded border p-2"
                maxLength={1000}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />
            </label>
            <Button
              type="button"
              variant="outline"
              disabled={
                !data.configured ||
                !data.external?.exists ||
                !!busy ||
                Boolean(data.external?.closure)
              }
              onClick={() => perform('close', { comment })}
            >
              Solicitar flota y cerrar inscripción
            </Button>
          </div>

          <div className="rounded-lg border p-4">
            <h3 className="font-semibold">Avisos de Araucana</h3>
            <p className="my-2 text-sm text-muted-foreground">
              Los avisos llegan firmados a Hualas para registrar cambios de
              viaje, asignación y nómina. El secreto se guarda cifrado en la
              base de datos y no se muestra.
            </p>
            {!data.webhook && (
              <>
                <p className="mb-2 text-sm">
                  Araucana admite un solo destino de webhook por agencia. Al
                  registrarlo desde aquí, podría reemplazarse el destino actual.
                </p>
                <label className="mb-3 flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={confirmWebhookChange}
                    onChange={(event) =>
                      setConfirmWebhookChange(event.target.checked)
                    }
                  />
                  Entiendo que el registro puede reemplazar la suscripción
                  actual.
                </label>
              </>
            )}
            <p className="mb-2 text-sm">
              {data.webhook ? 'Webhook registrado' : 'Webhook sin registrar'}
            </p>
            <Button
              type="button"
              variant="outline"
              disabled={
                !data.configured ||
                !!busy ||
                (!data.webhook && !confirmWebhookChange)
              }
              onClick={() =>
                perform(data.webhook ? 'revokeWebhook' : 'registerWebhook')
              }
            >
              {data.webhook ? 'Revocar webhook' : 'Registrar webhook de Hualas'}
            </Button>
            {data.events.length > 0 && (
              <ul className="mt-3 space-y-1 text-sm">
                {data.events.map((event) => (
                  <li key={`${event.event}-${event.receivedAt}`}>
                    {event.event} ·{' '}
                    {new Date(event.receivedAt).toLocaleString('es-AR')}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {widgetUrl && (
            <div className="space-y-2">
              <h3 className="font-semibold">Panel privado de Araucana</h3>
              <p className="text-sm text-muted-foreground">
                La sesión vence en dos minutos si no se abre; el panel opera
                durante treinta minutos.
              </p>
              <iframe
                title="Widget de viajes de Araucana"
                src={widgetUrl}
                className="h-[750px] w-full rounded-lg border"
              />
            </div>
          )}
        </>
      )}
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
    </section>
  );
}
