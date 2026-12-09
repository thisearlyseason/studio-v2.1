import { appStoreListing } from '@/lib/app-store-listing';
import Link from 'next/link';
import { sportsHubPageMetadata } from '@/lib/sports-hub-page-metadata';

export const metadata = sportsHubPageMetadata('/changelog', 'The Squad product updates', 'Read dated updates to The Squad, including team resources, the private feedback form and verified links to the people behind the app.');

export default function Changelog() {
  return <main className="mx-auto max-w-3xl space-y-6 px-6 py-16">
    <Link href="/" className="underline">The Squad</Link>
    <h1 className="text-4xl font-bold">Product updates</h1>
    <p>From The Squad, founded by <a className="underline" href="https://www.linkedin.com/in/tylerans/">Tyler Ans</a>.</p>
    <article className="space-y-3 border-t pt-5">
      <time dateTime="2026-11-27">November 27, 2026</time>
      <h2 className="text-2xl font-bold">New ways to plan a practice and share feedback</h2>
      <p>Coaches can open the practice workbook, choose a session and follow its setup and timing instructions. Each entry links to the individual worksheet.</p>
      <Link href="/sports-hub/guides/practice-plan" className="underline">Open the practice workbook</Link>
      <p>Families and organizers can now send a private review. The form asks whether the team may follow up before publishing a quote.</p>
      <Link href="/review" className="underline">Share your experience</Link>
    </article>
    <article className="space-y-3 border-t pt-5">
      <time dateTime="2026-11-08">November 8, 2026</time>
      <h2 className="text-2xl font-bold">iPhone app version 1.0.3</h2>
      <p>The iPhone app added a sports splash screen at launch. Apple lists the release date and version in the app’s version history.</p>
      <a href={appStoreListing} className="underline">View The Squad on the App Store</a>
    </article>
  </main>;
}
