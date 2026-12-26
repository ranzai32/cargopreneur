import { useEffect, useId, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ClipboardList, Menu, X } from 'lucide-react'
import { Button } from './Button'
import { Container } from './Container'
import { Logo } from './Logo'
import { NotificationBell } from './NotificationBell'
import { runsShop, useAppState } from '../lib/app-state'
import { cn } from '../lib/format'
import { needsYou, useMyOrders } from '../lib/my-orders'

const links = [
  { href: '/#how-it-works', label: 'How it works' },
  { href: '/catalog', label: 'Catalog' },
  { href: '/orders', label: 'Open orders' },
]

const myOrdersPath = '/my-orders'

export function Navbar({ onBrand = false }: { onBrand?: boolean }) {
  const { user, ready, logout } = useAppState()
  const { orders: myOrders } = useMyOrders()
  const waiting = needsYou(myOrders)
  // Suppliers and admins only see it once they have joined an order themselves.
  const showMyOrders = Boolean(user) && (user?.role === 'business' || (myOrders?.length ?? 0) > 0)
  const roleLinks = user?.role === 'admin'
    ? [...links, { href: '/admin/suppliers', label: 'Admin' }]
    : runsShop(user)
      ? [{ href: '/supplier', label: 'My shop' }]
      : links
  const navLinks = showMyOrders ? [...roleLinks, { href: myOrdersPath, label: 'My orders' }] : roleLinks
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const menuId = useId()
  const headerRef = useRef<HTMLElement>(null)
  const toggleRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const restoreFocus = useRef(false)

  useEffect(() => {
    setOpen(false)
  }, [location])

  useEffect(() => {
    if (!open && restoreFocus.current) {
      toggleRef.current?.focus()
      restoreFocus.current = false
    }
  }, [open])

  useEffect(() => {
    if (!open) return

    const first = panelRef.current?.querySelector<HTMLElement>('a, button')
    first?.focus()

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        restoreFocus.current = true
        setOpen(false)
        return
      }
      if (event.key !== 'Tab' || !panelRef.current) return
      const items = [
        ...panelRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled])'),
      ]
      if (items.length === 0) return
      const firstItem = items[0]
      const lastItem = items[items.length - 1]
      if (event.shiftKey && document.activeElement === firstItem) {
        event.preventDefault()
        lastItem.focus()
      } else if (!event.shiftKey && document.activeElement === lastItem) {
        event.preventDefault()
        firstItem.focus()
      }
    }

    function onPointerDown(event: MouseEvent) {
      if (!headerRef.current?.contains(event.target as Node)) {
        setOpen(false)
      }
    }

    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('mousedown', onPointerDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('mousedown', onPointerDown)
    }
  }, [open])

  useEffect(() => {
    const media = window.matchMedia('(min-width: 1024px)')
    function onChange() {
      if (media.matches) setOpen(false)
    }
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  function closeFromToggle() {
    if (open) restoreFocus.current = true
    setOpen((value) => !value)
  }

  return (
    <header ref={headerRef} className={cn('sticky top-0 z-40 border-b', onBrand ? 'border-brand-line bg-accent-700' : 'border-ink-200 bg-ink-50')}>
      <Container className="flex h-16 items-center justify-between gap-4">
        <Link to={runsShop(user) ? '/supplier' : '/'} className={cn('rounded-md', onBrand && 'focus-visible:outline-white')}>
          <Logo onBrand={onBrand} />
        </Link>
        <nav aria-label="Primary" className="hidden items-center gap-6 lg:flex">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              to={link.href}
              className={cn(
                'rounded-sm text-sm font-semibold',
                onBrand ? 'text-white hover:text-pool-mine focus-visible:outline-white' : 'text-ink-800 hover:text-accent-800',
              )}
            >
              {link.label}
              {link.href === myOrdersPath && <WaitingCount count={waiting} className="ml-1.5" />}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-0 sm:gap-2">
          {showMyOrders && (
            <Link
              to={myOrdersPath}
              className={cn(
                'relative inline-flex size-11 items-center justify-center rounded-md lg:hidden',
                onBrand ? 'text-white hover:bg-white/10 focus-visible:outline-white' : 'text-ink-900 hover:bg-ink-100',
              )}
            >
              <ClipboardList aria-hidden="true" className="size-5" />
              <span className="sr-only">My orders</span>
              <WaitingCount count={waiting} className="absolute top-0.5 right-0" />
            </Link>
          )}
          {ready && user && <NotificationBell onBrand={onBrand} />}
          <div className="hidden items-center gap-2 lg:flex">
            <AccountActions userName={ready ? user?.businessName : undefined} onLogout={logout} onBrand={onBrand} />
          </div>
          <button
            ref={toggleRef}
            type="button"
            className={cn(
              'inline-flex size-11 items-center justify-center rounded-md lg:hidden',
              onBrand ? 'text-white hover:bg-white/10 focus-visible:outline-white' : 'text-ink-900 hover:bg-ink-100',
            )}
            aria-expanded={open}
            aria-controls={menuId}
            aria-label="Menu"
            onClick={closeFromToggle}
          >
            {open ? <X aria-hidden="true" className="size-5" /> : <Menu aria-hidden="true" className="size-5" />}
          </button>
        </div>
      </Container>
      <div
        id={menuId}
        ref={panelRef}
        hidden={!open}
        className="border-t border-ink-200 bg-ink-50 lg:hidden"
      >
        <Container className="flex flex-col py-2">
          <nav aria-label="Mobile">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                to={link.href}
                className="block rounded-md px-2 py-3 text-base font-semibold text-ink-900 hover:bg-ink-100"
              >
                {link.label}
                {link.href === myOrdersPath && <WaitingCount count={waiting} className="ml-2" />}
              </Link>
            ))}
          </nav>
          <div className="mt-2 flex flex-col gap-2 border-t border-ink-200 py-4">
            <AccountActions userName={ready ? user?.businessName : undefined} onLogout={logout} stacked />
          </div>
        </Container>
      </div>
    </header>
  )
}

/** How many of your orders need you to pay or confirm receipt. */
function WaitingCount({ count, className }: { count: number; className?: string }) {
  if (count === 0) return null
  return (
    <span className={cn('inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-pool-mine px-1.5 text-xs font-bold text-ink tabular-nums', className)}>
      {count}
      <span className="sr-only"> waiting for you</span>
    </span>
  )
}

function AccountActions({
  userName,
  onLogout,
  stacked = false,
  onBrand = false,
}: {
  userName?: string
  onLogout: () => Promise<void>
  stacked?: boolean
  onBrand?: boolean
}) {
  if (userName) {
    return (
      <>
        <Link to="/account" className={cn(
            'text-sm font-semibold',
            stacked ? 'px-2' : 'max-w-40 truncate rounded-sm',
            onBrand ? 'text-white hover:text-pool-mine focus-visible:outline-white' : 'text-ink-900 hover:text-accent-800',
          )}>
          {userName}
        </Link>
        <Button variant={onBrand ? 'ghostOnBrand' : 'ghost'} size="sm" className={cn(stacked && 'w-full', onBrand && 'focus-visible:outline-white')} onClick={() => void onLogout()}>
          Log out
        </Button>
      </>
    )
  }
  return (
    <>
      <Button to="/login" variant={stacked ? 'secondary' : onBrand ? 'ghostOnBrand' : 'ghost'} size={stacked ? 'md' : 'sm'} className={cn(stacked && 'w-full', onBrand && 'focus-visible:outline-white')}>
        Log in
      </Button>
      <Button to="/register" variant={onBrand ? 'onBrand' : 'primary'} size={stacked ? 'md' : 'sm'} className={cn(stacked && 'w-full', onBrand && 'focus-visible:outline-white')}>
        Sign up
      </Button>
    </>
  )
}
