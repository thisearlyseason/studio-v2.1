import { NextRequest } from 'next/server';
import { assertEnabled, pageFailure, pageJSON } from '@/lib/squad-pages/http';
import { entityKey, parseEntity } from '@/lib/squad-pages/model';
import { pageStore } from '@/lib/squad-pages/store';
import { publicPage } from '@/lib/squad-pages/service';

export async function GET(request: NextRequest) {
  try {
    assertEnabled();
    const key = entityKey(parseEntity({kind:request.nextUrl.searchParams.get('kind'),id:request.nextUrl.searchParams.get('id')}));
    const store = await pageStore();
    const slug = await store.run(async scope => {
      const page = await scope.get('squadPagesPrivate/' + key);
      return page?.status === 'published' ? page.slug : null;
    });
    const published = slug && await publicPage(store, slug);
    return pageJSON({href:published?.key === key ? '/p/' + encodeURIComponent(slug) : null});
  } catch (error) { return pageFailure(error); }
}
