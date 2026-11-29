import TransportAdminGrants from './transport-admin-grants';

export default function TransportAdminGrantsPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="text-3xl font-bold">Permisos del equipo de transporte</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Asigná a cada profesor solo las tareas que necesita. Estos permisos no
        agregan capacidades generales de administración.
      </p>
      <TransportAdminGrants />
    </main>
  );
}
