import type { Metadata, Viewport } from 'next'

import { LegalLinks } from '@/components/LegalLinks'

import './globals.css'

export const metadata: Metadata = {
  title: { default: 'Matchpot', template: '%s · Matchpot' },
  description: 'Find exact and close matches for model paints across brands.',
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
}

// Applies a saved dark theme before first paint, so there is no flash of light colours.
// Same storage key as src/components/ThemeToggle.tsx. It contains no user data.
const THEME_BOOT = `(function(){try{if(localStorage.getItem('theme')==='dark')document.documentElement.classList.add('dark')}catch(e){}})()`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The boot script may add .dark before React loads, so the class can differ from the server.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body className="font-sans">
        {children}
        <LegalLinks />
      </body>
    </html>
  )
}
