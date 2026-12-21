import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import {
  createMemoryRouter,
  createRoutesFromElements,
  Navigate,
  RouterProvider,
  type RouteObject,
} from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { appRoutes } from './routes'
import { SettingsRedirect } from './screens/SettingsRedirect'
import { TabLayout } from './screens/TabLayout'

const { passThrough } = vi.hoisted(() => ({
  passThrough: ({ children }: { children: ReactNode }) => children,
}))
vi.mock('./features/transactions/TransactionSheetProvider', () => ({
  TransactionSheetProvider: passThrough,
}))
vi.mock('./features/transactions/UndoDelete', () => ({ UndoDeleteProvider: passThrough }))
vi.mock('./features/transactions/sheetContext', () => ({
  useTransactionSheet: () => ({ openTransactionSheet: vi.fn() }),
}))
vi.mock('./data/notifications', () => ({ syncPushSubscription: () => Promise.resolve() }))
vi.mock('./components/TabBar', () => ({ TabBar: () => null }))

const REDIRECTS = [Navigate, SettingsRedirect] as unknown[]
const isRedirect = (r: RouteObject) =>
  REDIRECTS.includes((r.element as { type?: unknown } | undefined)?.type)
const isTabLayout = (r: RouteObject) =>
  (r.element as { type?: unknown } | undefined)?.type === TabLayout

/** Every screen route (not a redirect), with whether TabLayout is above it. */
function screens(routes: RouteObject[], inLayout = false, base = ''): { path: string; inLayout: boolean }[] {
  return routes.flatMap((r) => {
    const path = r.index ? base || '/' : [base, r.path].filter(Boolean).join('/')
    if (r.children) return screens(r.children, inLayout || isTabLayout(r), path)
    if (isRedirect(r)) return []
    return [{ path: path.startsWith('/') ? path : `/${path}`, inLayout }]
  })
}

const tree = createRoutesFromElements(appRoutes)
const all = screens(tree)

/** The real route tree, with each screen swapped for a stub (the layout stays). */
function stubbed(routes: RouteObject[]): RouteObject[] {
  return routes.map((r) =>
    r.children
      ? { ...r, children: stubbed(r.children) }
      : isRedirect(r)
        ? r
        : { ...r, element: <main className="screen">pantalla</main> },
  )
}

const at = (y: number) => ({ touches: [{ clientX: 100, clientY: y }] })

describe('every screen bounces', () => {
  afterEach(() => document.body.replaceChildren())

  it('renders every screen route inside TabLayout (and so inside PullToRefresh)', () => {
    expect(all.length).toBeGreaterThan(10)
    expect(all.filter((s) => !s.inLayout)).toEqual([])
  })

  it.each(all.map((s) => s.path))('%s stretches at the top, even when it is short', (path) => {
    const url = path.replace(/:\w+/g, 'x')
    const router = createMemoryRouter(stubbed(tree), { initialEntries: [url] })
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    )
    const content = screen.getByRole('main').closest<HTMLElement>('.ptr__content')
    expect(content).not.toBeNull()

    // jsdom has no layout: the page fits the screen and sits at the top.
    fireEvent.touchStart(window, at(500))
    for (let i = 1; i <= 5; i++) fireEvent.touchMove(window, at(500 - i * 80))
    expect(content!.style.transform).toMatch(/^translateY\(-[\d.]+px\)$/)
    fireEvent.touchEnd(window, { touches: [] })
    expect(content!.style.transform).toBe('')

    // Last: on the tab screens letting go reloads and holds the content down.
    fireEvent.touchStart(window, at(300))
    for (let i = 1; i <= 5; i++) fireEvent.touchMove(window, at(300 + i * 80))
    expect(content!.style.transform).toMatch(/^translateY\([\d.]+px\)$/)
  })
})
