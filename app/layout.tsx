import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { cookies } from 'next/headers'
import { Barlow_Condensed, Inter } from 'next/font/google'
import './globals.css'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' })
const barlowCondensed = Barlow_Condensed({ subsets: ['latin'], weight: ['700', '800'], variable: '--font-display' })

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
  maximumScale: 1,
  colorScheme: 'light dark',
  themeColor: '#28549a',
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const theme = (await cookies()).get('famous-theme')?.value === 'dark' ? 'dark' : 'light'

  return (
    <html lang="en" className="bg-background" data-theme={theme}>
      <body className={`${inter.variable} ${barlowCondensed.variable} antialiased`}>
        {children}
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
