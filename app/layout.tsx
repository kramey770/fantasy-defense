import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import Script from 'next/script'
import { Barlow_Condensed, Inter } from 'next/font/google'
import './globals.css'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' })
const barlowCondensed = Barlow_Condensed({ subsets: ['latin'], weight: ['700', '800'], variable: '--font-display' })
const themeBootstrap = `(()=>{const root=document.documentElement;let preference='dark';try{const saved=localStorage.getItem('famous-theme-preference');if(saved==='system'||saved==='light'||saved==='dark')preference=saved}catch{}const dark=preference==='dark'||(preference==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);root.dataset.theme=dark?'dark':'light';root.style.colorScheme=dark?'dark':'light'})()`

export const metadata: Metadata = {
  title: 'Famous — Weekly IDP Fantasy Football',
  description: 'Create IDP fantasy leagues, invite managers, draft weekly, and manage defensive rosters.',
  generator: 'v0.app',
  manifest: '/manifest.json',
  icons: {
    icon: '/icon-light-32x32.png',
    apple: '/apple-icon.png',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#041E42',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <Script id="famous-theme-bootstrap" strategy="beforeInteractive" dangerouslySetInnerHTML={{ __html: themeBootstrap }} />
      </head>
      <body className={`${inter.variable} ${barlowCondensed.variable} antialiased`}>
        {children}
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
