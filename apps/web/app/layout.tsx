import type { Metadata } from 'next';
import { Instrument_Sans, Plus_Jakarta_Sans, Source_Code_Pro } from 'next/font/google';
import type { ReactNode } from 'react';
import { AppProviders } from '@/providers/app-providers';
import './globals.css';

const instrumentSans = Instrument_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-instrument-sans',
  display: 'swap',
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-plus-jakarta-sans',
  display: 'swap',
});

const sourceCodePro = Source_Code_Pro({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-source-code-pro',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Clivora',
  description: 'Multi-tenant clinic appointment booking and browser video consultations.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const fontVariables = [
    instrumentSans.variable,
    plusJakartaSans.variable,
    sourceCodePro.variable,
  ].join(' ');

  return (
    <html lang="en" className={fontVariables}>
      <body className="min-h-screen bg-background font-sans text-foreground antialiased selection:bg-brand-subtle selection:text-text-primary">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
