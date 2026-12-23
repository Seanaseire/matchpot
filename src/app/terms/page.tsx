import type { Metadata } from 'next'
import Link from 'next/link'

import { LegalPage } from '@/components/LegalPage'
import { CONTACT_EMAIL, LEGAL_UPDATED, MINIMUM_AGE, OPERATOR } from '@/lib/legal'

export const metadata: Metadata = { title: 'Terms of service' }

/** The rules for using Matchpot. Plain wording; Irish law. */
export default function TermsPage() {
  const mail = <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
  return (
    <LegalPage title="Terms of service" updated={LEGAL_UPDATED}>
      <p>
        Matchpot (matchpot.io) is run by {OPERATOR}, an individual based in Ireland (&ldquo;Matchpot&rdquo;,
        &ldquo;we&rdquo;). By using the site or creating an account, you agree to these terms. If you do not agree, please
        do not use Matchpot. How your data is handled is explained in the <Link href="/privacy">Privacy policy</Link>.
      </p>

      <h2>1. The service</h2>
      <ul>
        <li>Matchpot is free. It helps you find similar paints across brands and plan colour schemes.</li>
        <li>
          Paint colours come from community sources and from users, not from the manufacturers. They are approximate:
          screens, batches, finishes and how a paint is applied all change how it looks. Matches are worked out from the
          colour alone. Check a paint yourself before you rely on a match.
        </li>
        <li>Features may change, and the service may stop, at any time.</li>
      </ul>

      <h2>2. Your account</h2>
      <ul>
        <li>You must be {MINIMUM_AGE} or over to create an account.</li>
        <li>An account is for one person. Keep access to your email account secure, because it is how you log in.</li>
        <li>
          Your username must not pretend to be someone else, or be offensive. A username that breaks these terms may be
          removed.
        </li>
        <li>You can delete your account at any time in <Link href="/settings">Settings</Link>.</li>
      </ul>

      <h2>3. What you add</h2>
      <ul>
        <li>
          You keep ownership of what you make on Matchpot. You allow Matchpot to store it and show it to you, and to
          others where you choose, as needed to run the site.
        </li>
        <li>
          <strong>Public projects:</strong> anyone can view a public project, and people with an account can save a copy
          to their own account. You can make a project private again at any time, but copies already saved stay with the
          people who saved them.
        </li>
        <li>
          <strong>Paint submissions:</strong> by submitting paint details you give Matchpot a permanent, free, worldwide
          permission to use, correct and publish them as part of the paint catalogue, including under the open licence the
          catalogue uses. Only submit details you are free to share. A reviewer decides whether a submission is added.
        </li>
      </ul>

      <h2>4. Rules</h2>
      <p>Do not use Matchpot to:</p>
      <ul>
        <li>post anything illegal, hateful, harassing, sexual or violent, or anything that infringes someone else&rsquo;s rights;</li>
        <li>share other people&rsquo;s personal details, or spam;</li>
        <li>submit paint details you know are false, or misuse the report button;</li>
        <li>try to get around security, get into other accounts, or overload the site, including by heavy automated use.</li>
      </ul>

      <h2>5. Moderation</h2>
      <p>
        Matchpot may hide or delete public projects, reject submissions, and suspend or delete accounts that break these
        terms. If you see something that breaks them, use Report on the project, or email {mail}.
      </p>

      <h2>6. Brands and trademarks</h2>
      <p>
        Paint and brand names belong to their owners and are used only to identify paints. Matchpot is not affiliated with
        or endorsed by any paint brand.
      </p>

      <h2>7. No guarantee</h2>
      <p>
        Matchpot is provided as it is, without any promise that it is accurate, complete or always available, as far as
        the law allows.
      </p>

      <h2>8. Liability</h2>
      <p>
        Matchpot is not responsible for paint you buy or use because of a match, or for any indirect loss. Nothing in these
        terms limits liability that cannot be limited by law, such as for death or personal injury caused by negligence,
        or for fraud, and nothing affects your rights as a consumer.
      </p>

      <h2>9. Changes to these terms</h2>
      <p>
        If these terms change, the date at the top changes too. Important changes will be announced on the site before
        they take effect. If you keep using Matchpot after that, the new terms apply.
      </p>

      <h2>10. Law</h2>
      <p>
        These terms are governed by Irish law, and the Irish courts deal with any dispute. If you live elsewhere in the EU,
        you keep the protection of the consumer law where you live, and you can bring a claim there.
      </p>

      <h2>11. Contact</h2>
      <p>
        {OPERATOR}, Ireland. {mail}.
      </p>
    </LegalPage>
  )
}
