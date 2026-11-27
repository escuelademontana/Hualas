import './globals.css';
import type { ReactNode } from 'react';
import type { Viewport } from 'next';
import Script from 'next/script';
import Navbar from '@/components/navbar';
import Footer from '@/components/footer';
import Providers from '@/components/providers';
import { isMercadoPagoTestingEnvironment } from '@/lib/mercadopago';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#393f45',
};

export async function generateMetadata() {
  const IPFS_HASH = 'QmToPhMQe1dqt7aVAoPumwkqyRhR2EjnvCmw1stPjCpvq3';
  return {
    title: 'Hualas Club',
    description: 'Club de montaña en San Martín de los Andes, Patagonia',
    manifest: '/manifest.webmanifest',
    applicationName: 'Hualas Club',
    appleWebApp: {
      capable: true,
      title: 'Hualas Club',
      statusBarStyle: 'default',
    },
    icons: [
      { rel: 'icon', url: '/favico.png', type: 'image/png' },
      { rel: 'apple-touch-icon', url: '/favico.png', type: 'image/png' },
    ],
  };
}

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await getServerSession(authOptions);
  const transportOnly =
    (session?.user as any)?.accessScope === 'TRANSPORT_ONLY';
  return (
    <html lang="es">
      <head>
        <Script id="pushalert-unified-code" strategy="beforeInteractive">
          {`(function(d, t) {
    var g = d.createElement(t),
    s = d.getElementsByTagName(t)[0];
    g.src = "https://cdn.pushalert.co/unified_bb185d3211576a36bc9a0d4726b49fc2.js";
    s.parentNode.insertBefore(g, s);
}(document, "script"));`}
        </Script>
      </head>
      <body className="min-h-screen text-foreground flex flex-col font-body">
        <Providers>
          {isMercadoPagoTestingEnvironment() ? (
            <div className="w-full bg-yellow-300 text-yellow-950 text-sm font-semibold text-center py-2 px-4">
              Mercado Pago en modo TESTING
            </div>
          ) : null}
          {!transportOnly && <Navbar />}
          <main className="flex-1">{children}</main>
          {!transportOnly && <Footer />}
        </Providers>
      </body>
    </html>
  );
}
