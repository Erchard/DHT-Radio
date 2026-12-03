import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'AXYGATE HC — Human Connection',
  description: 'Spaces with one-speaker voice and optional central video. Commercial product at axygate.com.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body style={{ margin: 0 }}>{children}</body>
    </html>
  );
}
