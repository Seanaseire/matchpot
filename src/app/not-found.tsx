import Link from 'next/link'

export default function NotFound() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="max-w-sm text-center">
        <h1 className="text-2xl font-semibold">Not found</h1>
        <p className="mt-3 text-neutral-700 dark:text-neutral-300">There is no paint or colour at this address.</p>
        <Link href="/" className="mt-6 inline-block rounded-full border border-neutral-300 dark:border-neutral-700 px-4 py-2 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800">
          Back to search
        </Link>
      </div>
    </main>
  )
}
