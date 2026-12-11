'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';

type Props =
  | {
      userId: string;
      childId: string | null;
      intimationId?: never;
      discharge?: false;
    }
  | {
      intimationId: string;
      discharge: true;
      communicationAddress: string;
      userId?: never;
      childId?: never;
    };

export default function SocialFeeIntimationActions(props: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [method, setMethod] = useState('');
  const [evidence, setEvidence] = useState('');
  const today = new Date().toISOString().slice(0, 10);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const formData = new FormData(event.currentTarget);
    const response = props.discharge
      ? await fetch(
          `/api/accounting/social-fee/intimations/${props.intimationId}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              communicatedAt: formData.get('communicatedAt'),
              communicationAddress: formData.get('communicationAddress'),
              decisionReference: formData.get('decisionReference'),
              communicationNote: formData.get('communicationNote'),
            }),
          }
        )
      : await fetch('/api/accounting/social-fee/intimations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: props.userId,
            childId: props.childId,
            deliveredAt: formData.get('deliveredAt'),
            deliveryMethod: formData.get('deliveryMethod'),
            deliveryEvidence: formData.get('deliveryEvidence'),
          }),
        });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(result.error ?? 'No se pudo guardar el registro.');
      setBusy(false);
      return;
    }
    router.refresh();
  }

  return (
    <form
      onSubmit={submit}
      className="w-full max-w-xl space-y-3 rounded-lg border bg-muted/20 p-4"
    >
      <p className="text-sm font-semibold">
        {props.discharge
          ? 'Registrar baja y comunicación'
          : 'Registrar intimación ya entregada'}
      </p>
      {props.discharge ? (
        <>
          <label className="block space-y-1 text-sm">
            <span>Domicilio real al que se comunicó la baja</span>
            <input
              required
              name="communicationAddress"
              maxLength={300}
              defaultValue={props.communicationAddress}
              className="w-full rounded-md border bg-background px-3 py-2"
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span>Acta o referencia de la decisión de Comisión Directiva</span>
            <input
              required
              name="decisionReference"
              maxLength={300}
              className="w-full rounded-md border bg-background px-3 py-2"
              placeholder="Número de acta y fecha"
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span>Fecha de comunicación fehaciente al domicilio declarado</span>
            <input
              required
              type="date"
              name="communicatedAt"
              max={today}
              defaultValue={today}
              className="w-full rounded-md border bg-background px-3 py-2"
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span>Constancia / referencia de comunicación fehaciente</span>
            <textarea
              required
              name="communicationNote"
              minLength={5}
              maxLength={1000}
              className="w-full rounded-md border bg-background px-3 py-2"
              placeholder="Por ejemplo, número de carta documento o constancia archivada"
            />
          </label>
        </>
      ) : (
        <>
          <label className="block space-y-1 text-sm">
            <span>Fecha efectiva de entrega</span>
            <input
              required
              type="date"
              name="deliveredAt"
              max={today}
              defaultValue={today}
              className="w-full rounded-md border bg-background px-3 py-2"
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span>Medio usado</span>
            <input
              required
              name="deliveryMethod"
              maxLength={80}
              value={method}
              onChange={(event) => setMethod(event.target.value)}
              className="w-full rounded-md border bg-background px-3 py-2"
              placeholder="Indicar cómo se entregó"
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span>Constancia / referencia</span>
            <textarea
              required
              name="deliveryEvidence"
              minLength={5}
              maxLength={1000}
              value={evidence}
              onChange={(event) => setEvidence(event.target.value)}
              className="w-full rounded-md border bg-background px-3 py-2"
              placeholder="Referencia a la constancia archivada"
            />
          </label>
        </>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button type="submit" disabled={busy}>
        {busy
          ? 'Guardando…'
          : props.discharge
            ? 'Registrar baja comunicada'
            : 'Guardar intimación'}
      </Button>
      {!props.discharge && (
        <p className="text-xs text-muted-foreground">
          El plazo de 30 días corridos empieza en la fecha de entrega
          registrada.
        </p>
      )}
    </form>
  );
}
