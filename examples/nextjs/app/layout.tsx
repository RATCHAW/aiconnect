// The root layout, a server component. It needs no 'use client': the chat's client component is rendered by the page.

import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Bookshop with an AI Connect chat',
  description: 'A Next.js bookshop whose side panel recommends books with the visitor\'s own AI.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
