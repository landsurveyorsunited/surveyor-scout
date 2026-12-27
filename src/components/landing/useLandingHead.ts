import { useEffect } from 'react';
import { headFor, pageUrl, type GeoOpts, type PageBody } from '../../services/lpBlocks.ts';

/** Title, description, canonical, Open Graph, geo meta tags and JSON-LD for a landing page; all restored when the page closes.
 *  The canonical points at the crawlable copy on www.surveyorscout.com, which carries the same tags in its HTML. */
export function useLandingHead(o: { slug: string; purpose: string; page: PageBody; geoOpts: GeoOpts; reviewer: string; updatedAt?: string } | null) {
  const key = o ? JSON.stringify([o.slug, o.page.meta, o.page.facts, o.geoOpts, o.reviewer, o.updatedAt, (o.page.blocks || []).filter(b => b.type === 'faq' || b.type === 'steps' || b.hidden)]) : '';
  useEffect(() => {
    if (!o) return;
    const url = pageUrl(o.slug, o.page.facts);
    const { ld, metaTags } = headFor({ url, purpose: o.purpose, page: o.page, geoOpts: o.geoOpts, reviewer: o.reviewer, updatedAt: o.updatedAt });
    const undo: (() => void)[] = [];
    const prevTitle = document.title;
    if (o.page.meta?.title) { document.title = o.page.meta.title; undo.push(() => { document.title = prevTitle; }); }
    const tag = (sel: string, make: () => HTMLElement, attr: string, value: string) => {
      let el = document.head.querySelector(sel) as HTMLElement | null;
      const created = !el;
      if (!el) { el = make(); document.head.appendChild(el); }
      const before = el.getAttribute(attr);
      el.setAttribute(attr, value);
      undo.push(() => (created ? el!.remove() : before == null ? el!.removeAttribute(attr) : el!.setAttribute(attr, before)));
    };
    const meta = (k: 'name' | 'property', name: string, value?: string) => value && tag(`meta[${k}="${name}"]`, () => { const m = document.createElement('meta'); m.setAttribute(k, name); return m; }, 'content', value);
    meta('name', 'description', o.page.meta?.description);
    meta('property', 'og:title', o.page.meta?.title);
    meta('property', 'og:description', o.page.meta?.description);
    meta('property', 'og:url', url);
    for (const [name, v] of Object.entries(metaTags)) meta('name', name, v);
    tag('link[rel="canonical"]', () => { const l = document.createElement('link'); l.rel = 'canonical'; return l; }, 'href', url);
    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.dataset.lp = '1';
    script.textContent = JSON.stringify(ld);
    document.head.appendChild(script);
    undo.push(() => script.remove());
    return () => { undo.reverse().forEach(f => f()); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
