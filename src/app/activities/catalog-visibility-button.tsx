'use client';

import { useState } from 'react';

export default function CatalogVisibilityButton({
  activityId,
  visible: initialVisible,
  hasCover,
}: {
  activityId: string;
  visible: boolean;
  hasCover: boolean;
}) {
  const [visible, setVisible] = useState(initialVisible);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function toggle() {
    setSaving(true);
    setError('');
    try {
      const response = await fetch(
        `/api/activities/${activityId}/catalog-visibility`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ visible: !visible }),
        }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'No se pudo guardar.');
      setVisible(data.visible);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-1">
      <button
        type="button"
        role="switch"
        aria-checked={visible}
        onClick={toggle}
        disabled={saving}
        className="rounded-full border px-4 py-2 text-sm font-medium disabled:opacity-50"
      >
        Catálogo público: {visible ? 'Habilitado' : 'Oculto'}
      </button>
      {visible && !hasCover && (
        <p className="text-xs text-muted-foreground">
          Agregá una portada para mostrarla.
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
