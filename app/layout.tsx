import type { Metadata } from 'next';
import './globals.css';

const title = 'FAIQ — The Vinyl Archive';
const description = 'Explore Trust Me, Bro!, DeenStrive and the interactive 3D portfolio of FAIQ, a PSMZA student and software engineering intern at JOM MAHIR SDN. BHD.';
const domain = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
const site = process.env.SITE_URL || (domain && `https://${domain}`);
const origin = site ? new URL(site).origin : undefined;
const image = origin ? {
  url: new URL('/share.jpg', origin).href,
  width: 1200, height: 800,
  alt: 'FAIQ’s listening desk with a turntable, records and a warm reading lamp',
} : undefined;

export const metadata: Metadata = {
  metadataBase: new URL(origin || 'https://faiqfazli-portfolio.vercel.app'),
  title, description,
  alternates: origin ? { canonical: origin + '/' } : undefined,
  openGraph: { type: 'website', title, description, url: origin, images: image && [image] },
  twitter: { card: 'summary_large_image', title, description, images: image && [image] },
};

export default function Layout({children}:{children:React.ReactNode}) { return <html lang="en"><body>{children}</body></html>; }
