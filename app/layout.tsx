import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = {title:'FAIQ — The Vinyl Archive',description:'FAIQ, a student developer at PSMZA preparing for internship. Explore DeenStrive, practical development experience and a growing creative archive.'};
export default function Layout({children}:{children:React.ReactNode}) { return <html lang="en"><body>{children}</body></html>; }
