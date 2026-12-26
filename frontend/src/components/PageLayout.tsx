import type { ReactNode } from 'react'
import { Footer } from './Footer'
import { ExampleNotice } from './ExampleNotice'
import { Navbar } from './Navbar'

type PageLayoutProps = {
  children: ReactNode
  /** Dark green header, for a page that opens with a dark green panel. */
  brandHeader?: boolean
}

export function PageLayout({ children, brandHeader = false }: PageLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col bg-ink-50 text-ink-800">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <Navbar onBrand={brandHeader} />
      <ExampleNotice />
      <main id="main" className="flex-1">
        {children}
      </main>
      <Footer />
    </div>
  )
}
