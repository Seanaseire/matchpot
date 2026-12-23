import { AdminActionButton } from '@/components/AdminActionButton'
import { TEXT_BUTTON } from '@/components/button-styles'
import { requireAdmin } from '@/lib/auth-helpers'
import { formatDate } from '@/lib/dates'
import { deleteUserAsAdmin, disableUser, enableUser } from '@/server/actions/admin'
import { adminUsers } from '@/server/queries/admin'

export const metadata = { title: 'Users' }

export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const me = await requireAdmin()
  const q = (typeof (await searchParams).q === 'string' ? (await searchParams).q! : '').trim().slice(0, 80)
  const { rows, total } = await adminUsers(q)

  return (
    <div>
      <form action="/admin/users" method="get" role="search" className="max-w-sm">
        <label htmlFor="users-q" className="sr-only">Search accounts</label>
        <input
          id="users-q"
          name="q"
          type="search"
          defaultValue={q}
          placeholder="Search by username or email"
          className="w-full border-b border-neutral-300 bg-transparent py-2 text-base outline-none placeholder:text-neutral-500 focus:border-neutral-900 sm:text-sm dark:border-neutral-700 dark:focus:border-neutral-100"
        />
      </form>
      <p className="mt-4 text-sm text-neutral-500">{total} {total === 1 ? 'account' : 'accounts'}{total > rows.length ? `, showing the newest ${rows.length}` : ''}</p>
      <ul className="mt-2 divide-y divide-neutral-200 border-y border-neutral-200 text-sm dark:divide-neutral-800 dark:border-neutral-800">
        {rows.map((u) => (
          <li key={u.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 py-3">
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{u.username ?? <span className="text-neutral-500">No username yet</span>}</span>
                {u.role === 'ADMIN' && <span className="rounded-full bg-neutral-900 px-2 py-0.5 text-xs font-semibold text-white dark:bg-white dark:text-neutral-900">Admin</span>}
                {u.id === me.id && <span className="text-xs text-neutral-500">(you)</span>}
                {u.disabledAt && <span className="rounded-full border border-red-700 px-2 py-0.5 text-xs font-semibold text-red-700 dark:border-red-400 dark:text-red-400">Disabled</span>}
              </p>
              <p className="break-all text-neutral-600 dark:text-neutral-400">{u.email}</p>
              <p className="text-xs text-neutral-500">Joined {formatDate(u.createdAt)} · {u._count.projects} {u._count.projects === 1 ? 'project' : 'projects'} · {u._count.submissions} {u._count.submissions === 1 ? 'submission' : 'submissions'}</p>
            </div>
            {u.id !== me.id && (
              <div className="flex flex-wrap gap-1">
                <a href={`/api/admin/users/${u.id}/export`} download className={TEXT_BUTTON}>Download data</a>
                {u.disabledAt ? (
                  <AdminActionButton action={enableUser} args={{ userId: u.id }} label="Enable" confirm={`Let ${u.username ?? u.email} log in again?`} />
                ) : (
                  <AdminActionButton
                    action={disableUser}
                    args={{ userId: u.id }}
                    label="Disable"
                    prompt={`This logs ${u.username ?? u.email} out and stops them logging in. Nothing is deleted. Type ${u.username ?? u.email} to confirm.`}
                    danger
                  />
                )}
                <AdminActionButton
                  action={deleteUserAsAdmin}
                  args={{ userId: u.id }}
                  label="Delete"
                  prompt={`This deletes ${u.username ?? u.email} and everything in their account. Type ${u.username ?? u.email} to confirm.`}
                  danger
                />
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
