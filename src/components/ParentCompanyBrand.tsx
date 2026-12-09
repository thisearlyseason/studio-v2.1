import { gameDayLinkedIn, squadLinkedIn } from '@/lib/linkedin-pages';
import Image from 'next/image';

/** Parent brand attribution; The Squad remains the product identity. */
export function ParentCompanyBrand() {
  return (
    <div className="flex flex-col items-center gap-1 text-center">
      <span className="text-[10px] font-semibold text-muted-foreground">A Gameday Sports app</span>
      <div className="rounded-md bg-white px-3 py-1">
        <Image src="/gameday-sports-light.webp" alt="Gameday Sports" width={1774} height={887} sizes="128px" className="h-auto w-32 object-contain" />
      </div>
      <div className="flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs underline">
        <a href={squadLinkedIn}>The Squad on LinkedIn</a>
        <a href={gameDayLinkedIn}>Game Day Sports Tech on LinkedIn</a>
      </div>
    </div>
  );
}
