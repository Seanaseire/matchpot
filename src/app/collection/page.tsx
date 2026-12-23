import type { Metadata } from 'next'

import { CollectionView } from '@/components/CollectionView'
import { Page } from '@/components/Page'
import { requireAccount } from '@/lib/auth-helpers'
import { listCollection } from '@/server/queries/collection'
import { getCatalogue } from '@/server/queries/paints'

export const metadata: Metadata = { title: 'My collection' }

/** The paints the account owns. Private: only the owner sees them. */
export default async function CollectionPage() {
  const account = await requireAccount()
  const [{ paints, missing }, catalogue] = await Promise.all([listCollection(account.id), getCatalogue()])

  return (
    <Page>
      <CollectionView initial={paints} missing={missing} brandNames={catalogue.brands.map((b) => b.name)} />
    </Page>
  )
}
