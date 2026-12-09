import { ParentCompanyBrand } from '@/components/ParentCompanyBrand';
import Link from 'next/link';
import BrandLogo from '@/components/BrandLogo';

export function SquadFooter() {
  return (
    <footer className="border-t bg-zinc-50 px-5 py-12 text-zinc-700 sm:px-8">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
        <Link href="https://thesquad.pro/" aria-label="The Squad home"><BrandLogo variant="light-background" className="h-10 w-40" /></Link>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-4 text-sm font-semibold">
          <Link href="https://thesquad.pro/for/municipalities">Municipal recreation programs</Link>
          <Link href="https://thesquad.pro/sports">Explore Sports</Link>
          <Link href="https://thesquad.pro/sports-hub">Sports Hub</Link>
          <Link href="https://thesquad.pro/sports-hub/playbook?type=score-sheet">Branded Scoresheets</Link>
          <Link href="https://thesquad.pro/cookies">Cookies</Link>
          <Link href="https://thesquad.pro/refunds">Refunds</Link>
          <Link href="https://thesquad.pro/how-to">How to Guide</Link>
          <Link href="https://thesquad.pro/privacy">Privacy Policy</Link> <Link href="https://thesquad.pro/privacy/children">Children’s Privacy Notice</Link>
          <Link href="https://thesquad.pro/changelog">Product updates</Link>
          <Link href="https://thesquad.pro/terms">Terms of Service</Link> <Link href="https://thesquad.pro/terms/waivers">Waiver Feature Terms</Link>
        </nav>
        <p className="text-xs">© 2026 The Squad by Gameday Sports</p>
      </div>
      <div className="mt-6 flex justify-center"><ParentCompanyBrand /></div>
    </footer>
  );
}
