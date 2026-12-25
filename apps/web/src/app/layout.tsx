import type { Metadata } from 'next';
import './globals.css';
import { N1StoreProvider } from '@/lib/store';

export const metadata: Metadata = {
  title: 'N−1 | Evidence Contingency Control',
  description:
    'Open-source evidence contingency infrastructure for reliable multi-agent AI systems. Identify hidden dependencies, stress-test collective decisions and discover alternative evidence.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Sometype+Mono:wght@400..700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-[#101010] text-[#f2ede6] antialiased">
        <N1StoreProvider>{children}</N1StoreProvider>
      </body>
    </html>
  );
}
