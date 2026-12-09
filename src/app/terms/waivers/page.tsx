import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LegalPage } from '@/components/legal/legal-page';
import document from '@/components/legal/terms-waivers.json';

export const metadata = { title: document.title };

export default function Page() {
  return <LegalPage document={{ ...document, html: readFileSync(join(process.cwd(), 'src/components/legal/terms-waivers.md'), 'utf8') }} />;
}
