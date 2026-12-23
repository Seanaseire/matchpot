import Link from 'next/link'

import { AccountMenu } from '@/components/AccountMenu'
import { type HeaderAccount } from '@/components/HeaderMenu'
import { HeaderNav } from '@/components/HeaderNav'
import { MobileHeaderBar } from '@/components/MobileHeaderBar'
import { Logo } from '@/components/Logo'
import { SearchBox } from '@/components/SearchBox'
import { ThemeToggle } from '@/components/ThemeToggle'
import { getSession } from '@/lib/auth-helpers'

interface Props {
  /**
   * "page": a bar with search, sticky at the top.
   * "overlay": no bar, just the logo and buttons floating over the home page grid (phones).
   * On desktop the home page passes "home": the plain header without the search, since the
   * home page has its own large search.
   */
  variant?: 'page' | 'overlay'
}

/**
 * The site header. Phones and desktop are designed separately (see the vault's Design page),
 * so each has its own markup and only one shows at a time:
 * - Phones (below md, design C too): logo and name, a search icon that opens an underlined
 *   search, and the menu.
 * - Desktop (md and up, design C "Quiet"): wordmark, a small underlined search, text links,
 *   a theme icon and the account. No pills.
 * The account has three states: logged out, logged in without a username yet (sent to
 * /welcome), and a full account.
 */
export async function SiteHeader({ variant = 'page' }: Props) {
  const overlay = variant === 'overlay'
  const session = await getSession()
  const account: HeaderAccount = !session?.user?.id
    ? { kind: 'guest' }
    : session.user.username
      ? { kind: 'account', username: session.user.username, admin: session.user.role === 'ADMIN' }
      : { kind: 'incomplete' }

  return (
    <>
      <MobileHeader overlay={overlay} account={account} />
      <DesktopHeader home={overlay} account={account} />
    </>
  )
}

function MobileHeader({ overlay, account }: { overlay: boolean; account: HeaderAccount }) {
  return (
    <header className="sticky top-0 z-30 border-b border-neutral-200 bg-paper/90 backdrop-blur-xl md:hidden dark:border-neutral-800 dark:bg-neutral-950/90">
      <MobileHeaderBar account={account} home={overlay} />
    </header>
  )
}

const QUIET_LINK =
  'rounded py-1 text-sm font-medium text-neutral-600 transition hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100 dark:focus-visible:outline-white'

function DesktopHeader({ home, account }: { home: boolean; account: HeaderAccount }) {
  const links = [
    { href: '/palette', label: 'Palettes' },
    { href: '/explore', label: 'Explore' },
    ...(account.kind === 'account'
      ? [
          { href: '/projects', label: 'Projects' },
          { href: '/collection', label: 'Collection' },
        ]
      : []),
  ]
  return (
    <header
      className={`sticky top-0 z-30 hidden md:block ${
        home ? '' : 'border-b border-neutral-200 bg-paper/90 backdrop-blur-xl dark:border-neutral-800 dark:bg-neutral-950/90'
      }`}
    >
      <div className="flex h-16 items-center gap-8 px-8">
        <Logo />
        {!home && (
          <div className="w-full max-w-sm min-w-0">
            <SearchBox size="line" />
          </div>
        )}
        <div className="ml-auto flex items-center gap-6">
          <HeaderNav links={links} />
          <div className="flex items-center gap-1">
            <ThemeToggle display="bare" />
            {account.kind === 'account' ? (
              <AccountMenu username={account.username} admin={account.admin} display="icon" />
            ) : account.kind === 'incomplete' ? (
              <Link href="/welcome" className={`${QUIET_LINK} ml-2`}>
                Finish signing up
              </Link>
            ) : (
              <Link href="/login" className={`${QUIET_LINK} ml-2 text-neutral-900 dark:text-neutral-100`}>
                Log in
              </Link>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}
