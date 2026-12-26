import { Link } from 'react-router-dom'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cn } from '../lib/format'

type Variant = 'primary' | 'secondary' | 'outline' | 'onBrand' | 'outlineOnBrand' | 'ghostOnBrand' | 'highlight' | 'outlineInk' | 'ghost'
type Size = 'sm' | 'md' | 'lg' | 'xl'

const variantClass: Record<Variant, string> = {
  primary: 'bg-accent-700 text-white hover:bg-accent-800 active:bg-accent-900',
  secondary:
    'border border-ink-300 bg-white text-ink-900 hover:border-ink-400 hover:bg-ink-50',
  outline: 'border border-accent-700 bg-white text-accent-700 hover:bg-accent-50',
  onBrand: 'bg-white text-accent-700 hover:bg-accent-50',
  outlineOnBrand: 'border border-white text-white hover:bg-white/10',
  ghostOnBrand: 'text-white hover:bg-white/10',
  highlight: 'bg-pool-mine text-ink hover:bg-[#ffd084]',
  outlineInk: 'border border-ink text-ink hover:bg-ink/10',
  ghost: 'bg-transparent text-ink-800 hover:bg-ink-100',
}

const sizeClass: Record<Size, string> = {
  sm: 'h-10 px-3 text-sm',
  md: 'h-11 px-4 text-sm',
  lg: 'h-12 px-5 text-base',
  xl: 'min-h-13 px-5 py-3 text-lg font-bold',
}

type ButtonProps = {
  variant?: Variant
  size?: Size
  className?: string
  children: ReactNode
  to?: string
  href?: string
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children'>

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  children,
  to,
  href,
  type,
  ...rest
}: ButtonProps) {
  const classes = cn(
    'inline-flex cursor-pointer items-center justify-center gap-2 rounded-md font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40',
    variantClass[variant],
    sizeClass[size],
    className,
  )

  if (to) {
    return (
      <Link to={to} className={classes}>
        {children}
      </Link>
    )
  }

  if (href) {
    return (
      <a href={href} className={classes}>
        {children}
      </a>
    )
  }

  return (
    <button type={type ?? 'button'} className={classes} {...rest}>
      {children}
    </button>
  )
}
