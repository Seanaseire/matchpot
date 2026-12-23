import type { Metadata } from 'next'
import Link from 'next/link'

import { LegalPage } from '@/components/LegalPage'
import { CONTACT_EMAIL, LEGAL_UPDATED, MINIMUM_AGE, OPERATOR } from '@/lib/legal'

export const metadata: Metadata = { title: 'Privacy policy' }

/** What personal data Matchpot keeps, why, who else handles it, and people's rights. */
export default function PrivacyPage() {
  const mail = <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
  return (
    <LegalPage title="Privacy policy" updated={LEGAL_UPDATED}>
      <p>
        Matchpot (matchpot.io) is run by {OPERATOR}, an individual based in Ireland. He is responsible for the personal
        data described here (the &ldquo;data controller&rdquo;). You can contact him at {mail}.
      </p>
      <p>
        <strong>In short:</strong> searching, matches, harmonies and the palette generator work without an account. Matchpot
        keeps short-lived, pseudonymous counters to prevent automated abuse. With an account, Matchpot keeps your email
        address, your username and what you make on the site. There are no adverts, no analytics and no tracking, and your
        data is never sold.
      </p>

      <h2>What is collected</h2>
      <ul>
        <li>
          <strong>Without an account:</strong> Matchpot keeps short-lived counters to limit automated requests. They use a
          keyed one-way hash of your IP address, not the address itself. The hosting provider also keeps short-lived
          technical logs of requests, including IP addresses, to run and protect the site.
        </li>
        <li>
          <strong>Your account:</strong> your email address, the username you choose, and when you joined. If you log in
          with Google, Google also sends your name and profile picture. They are stored with your account but not shown or
          used.
        </li>
        <li>
          <strong>Logging in:</strong> a cookie keeps you logged in for up to 30 days, or until you log out. Log-in links
          sent by email expire after 24 hours. Requests for email links are limited using keyed one-way hashes of the email
          address and IP address.
        </li>
        <li>
          <strong>What you make:</strong> your projects, palettes, colour notes and collection. These are private unless
          you make a project public.
        </li>
        <li>
          <strong>Public projects:</strong> when you make a project public, anyone can see its name, its palettes, its
          colour notes (unless you turn them off), your username and the date. Other people with an account can save a
          copy to their own account. The copy is named after the project and your username.
        </li>
        <li>
          <strong>Paint submissions:</strong> the paint details you send, your note to the reviewer, and the outcome. An
          approved paint is added to the catalogue without your name.
        </li>
        <li>
          <strong>Reports:</strong> which project or paint you reported, the issue or reason you gave, any suggested
          colour and note, and the outcome.
        </li>
        <li>
          <strong>On your device:</strong> your choice of light or dark theme is kept in your browser. It is not sent to
          Matchpot.
        </li>
      </ul>

      <h2>Why it is used</h2>
      <ul>
        <li>
          To run your account and the features you use, such as saving palettes, publishing projects and submitting paints.
          The legal basis is that this is needed to provide the service you asked for (Article 6(1)(b) GDPR).
        </li>
        <li>
          To send you log-in links by email, on the same basis.
        </li>
        <li>
          To keep the site secure, prevent abuse, and moderate public projects, reports and submissions. The legal basis is
          legitimate interests in running a safe service (Article 6(1)(f) GDPR).
        </li>
      </ul>
      <p>Your data is not used for advertising, profiling or automated decisions about you.</p>

      <h2>Who can see it</h2>
      <p>
        Site administrators can see account email addresses, usernames, submissions and reports, so that they can review
        submissions and moderate the site. These companies handle data on Matchpot&rsquo;s behalf:
      </p>
      <ul>
        <li><strong>Vercel</strong> hosts the site, on servers in London.</li>
        <li><strong>Neon</strong> hosts the database, in London.</li>
        <li><strong>Resend</strong> sends log-in emails.</li>
        <li><strong>Google</strong>, only if you choose to log in with Google. Google&rsquo;s own privacy policy applies to your Google account.</li>
        <li><strong>Cloudflare</strong> provides the domain&rsquo;s DNS. It does not see the site&rsquo;s traffic.</li>
      </ul>
      <p>
        Some of these companies are based in the United States. Where your data leaves the EU or UK, the transfer is
        covered by the EU-US Data Privacy Framework or by standard contractual clauses.
      </p>

      <h2>How long it is kept</h2>
      <ul>
        <li>Your account and what you make are kept until you delete your account.</li>
        <li>
          Deleting your account in <Link href="/settings">Settings</Link> removes it straight away, with your log-ins,
          sessions, projects, palettes, notes, collection and submissions.
        </li>
        <li>
          Some things stay after that: copies other people saved of your public projects (they belong to them), paints
          approved from your submissions (without your name), and reports you made (without your name).
        </li>
        <li>Expired abuse-prevention counters are ignored immediately and periodically deleted.</li>
        <li>Hosting logs and database backups are kept for a short period and then deleted or overwritten.</li>
      </ul>

      <h2>Your rights</h2>
      <p>
        You can ask for a copy of your data, ask for it to be corrected or deleted, ask for its use to be restricted,
        object to its use, or ask for it in a form you can take elsewhere. Email {mail}. You will get a reply within one
        month.
      </p>
      <p>
        You can also complain to the Irish Data Protection Commission at{' '}
        <a href="https://www.dataprotection.ie" target="_blank" rel="noreferrer">dataprotection.ie</a>, or to the data
        protection authority where you live.
      </p>

      <h2>Age</h2>
      <p>You must be {MINIMUM_AGE} or over to create an account.</p>

      <h2>Changes</h2>
      <p>
        If this policy changes, the date at the top changes too. Important changes will be announced on the site before
        they take effect.
      </p>

      <h2>Contact</h2>
      <p>
        {OPERATOR}, Ireland. {mail}. See also the <Link href="/terms">Terms of service</Link>.
      </p>
    </LegalPage>
  )
}
