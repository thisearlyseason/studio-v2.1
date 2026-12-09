import { LegalPage } from '@/components/legal/legal-page';
import document from '@/components/legal/privacy-children.json';

export const metadata = { title: document.title };

export default function Page() {
  return <LegalPage document={document} />;
}
