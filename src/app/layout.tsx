"use client"

import "./globals.css"
import { AppShell } from "@/components/layout/app-shell"

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <title>CDP Ninja</title>
        <meta name="description" content="Bulk operations for Hightouch and Segment" />
      </head>
      <body className="antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  )
}
