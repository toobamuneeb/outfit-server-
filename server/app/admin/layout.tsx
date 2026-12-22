import type { Metadata } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import './admin.css';

const playfair = localFont({ src: './PlayfairDisplay-Bold.ttf', weight: '700', variable: '--serif' });

export const metadata: Metadata = { title: 'HI FRANKIE Admin', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={playfair.variable}>
      <body>{children}</body>
    </html>
  );
}
