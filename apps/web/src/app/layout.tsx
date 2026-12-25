import type { Metadata } from 'next';
import localFont from 'next/font/local';
import './globals.css';
import { N1StoreProvider } from '@/lib/store';

const geistSans = localFont({
  src: './fonts/Geist-Variable.woff2',
  variable: '--font-geist-sans',
  weight: '100 900',
  display: 'swap',
  fallback: ['system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
});

const geistMono = localFont({
  src: './fonts/GeistMono-Variable.woff2',
  variable: '--font-geist-mono',
  weight: '100 900',
  display: 'swap',
  fallback: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
});

export const metadata: Metadata = {
  title: 'N−1 | Evidence Contingency Control',
  description:
    'Open-source evidence contingency infrastructure for reliable multi-agent AI systems. Identify hidden dependencies, stress-test collective decisions and discover alternative evidence.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body className="min-h-screen bg-[#101010] font-sans text-[14px] leading-[1.5] text-[#f2ede6] antialiased">
        <N1StoreProvider>{children}</N1StoreProvider>
      </body>
    </html>
  );
}
