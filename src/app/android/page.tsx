import Link from 'next/link';

export const metadata = {
  title: 'Acceso directo | Hualas Club',
  description: 'Agregá un acceso directo a Hualas desde tu navegador.',
};

export default function BrowserShortcutPage() {
  return (
    <section className="px-4 py-10">
      <div className="mx-auto max-w-2xl">
        <h1 className="font-heading text-3xl font-semibold">
          Acceso directo a Hualas
        </h1>
        <p className="mt-3 text-muted-foreground">
          Guardá Hualas desde el navegador para entrar más rápido.
        </p>
        <div className="mt-6 rounded-lg border bg-card p-5">
          <h2 className="font-heading text-lg font-semibold">En Android</h2>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
            <li>Abrí Hualas en Chrome u otro navegador.</li>
            <li>Abrí el menú del navegador.</li>
            <li>Elegí Agregar a pantalla de inicio o Crear acceso directo.</li>
            <li>Confirmá para guardar el acceso.</li>
          </ol>
        </div>
        <p className="mt-6">
          <Link
            href="/"
            className="text-sm font-medium text-primary hover:underline"
          >
            Volver al inicio
          </Link>
        </p>
      </div>
    </section>
  );
}
