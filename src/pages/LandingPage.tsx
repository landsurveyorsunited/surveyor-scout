import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { lnd, LpPage, Tool, Handoff } from '../services/toolsService.ts';
import { PURPOSES } from '../services/lpSwarm.ts';
import { LandingView } from '../components/landing/LandingView.tsx';

interface Props {
  slug: string;
  signedIn: boolean;
  onSignIn: () => void;
  onContinue: (q: string, target: Handoff) => void;
}

export const LandingPage: React.FC<Props> = ({ slug, signedIn, onSignIn, onContinue }) => {
  const navigate = useNavigate();
  const [data, setData] = useState<{ page: LpPage; tool: Tool | null } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    setData(null); setError('');
    (async () => {
      const r = await lnd.get<LpPage>('lp', slug);
      if (r.redirect) { navigate(`/lp/${r.redirect}`, { replace: true }); return; }
      const page = r.item!;
      // A featured tool that isn't published (or was removed) simply doesn't show.
      const tool = page.toolSlug ? await lnd.get<Tool>('tool', page.toolSlug).then(t => t.item || null).catch(() => null) : null;
      if (live) setData({ page, tool });
    })().catch(e => live && setError(e?.status === 404 ? 'This page isn’t available.' : e?.message || 'Could not load the page.'));
    return () => { live = false; };
  }, [slug, navigate]);

  useEffect(() => {
    const meta = data?.page.page.meta;
    if (!meta) return;
    const prevTitle = document.title;
    document.title = meta.title || data!.page.title;
    let tag = document.querySelector('meta[name="description"]');
    if (!tag) { tag = document.createElement('meta'); tag.setAttribute('name', 'description'); document.head.appendChild(tag); }
    const before = tag.getAttribute('content');
    tag.setAttribute('content', meta.description || '');
    // FAQ structured data for search engines.
    const faq = data!.page.page.copy?.faq.items || [];
    const ld = document.createElement('script');
    ld.type = 'application/ld+json';
    ld.textContent = JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) });
    if (faq.length) document.head.appendChild(ld);
    return () => { ld.remove(); document.title = prevTitle; if (before !== null) tag!.setAttribute('content', before); };
  }, [data]);

  if (error) return <div className="p-10 text-center text-gray-400">{error}</div>;
  if (!data) return <div className="p-10 text-center text-gray-500">Loading…</div>;
  const purpose = PURPOSES[data.page.purpose];
  return (
    <div>
      {data.page.status !== 'published' && <div className="bg-amber-500/15 border-b border-amber-500/30 text-amber-200 text-sm px-4 py-2 text-center">Preview: this page is a draft and only admins can see it.</div>}
      <LandingView page={data.page} tool={data.tool} projectType={purpose?.projectType || 'not_sure'} ctaTarget={purpose?.cta || 'directory'}
        signedIn={signedIn} onSignIn={onSignIn} onContinue={onContinue} />
    </div>
  );
};
