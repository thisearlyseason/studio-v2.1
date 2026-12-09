import { LegalPage } from '@/components/legal/legal-page';
import document from '@/components/legal/e-sign-consent.json';

export const metadata = { title: document.title };

export default function Page() {
  return <LegalPage document={document} consent />;
}
