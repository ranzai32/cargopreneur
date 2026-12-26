import type { ReactNode } from 'react'

export function SectionHeading({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2
      id={id}
      className="font-serif text-[clamp(2.125rem,4vw,3.125rem)] leading-[1.08] font-semibold tracking-[-0.015em] text-balance text-ink"
    >
      {children}
    </h2>
  )
}
