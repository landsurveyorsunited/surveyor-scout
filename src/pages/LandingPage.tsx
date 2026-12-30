import React, { Suspense, lazy, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { lnd, LpPage, Tool, Handoff } from '../services/toolsService.ts';
import { view } from '../services/lpBlocks.ts';
import { LandingView } from '../components/landing/LandingView.tsx';
import { NAV_PAD } from '../components/landing/ToolFrame.tsx';
import { useLandingHead } from '../components/landing/useLandingHead.ts';

// Admins get the editing bar; visitors never download it.
const LandingAdmin = lazy(() => import('../components/landing/LandingAdmin.tsx').then(m => ({ default: m.LandingAdmin })));

interface Props {
  slug: string;
  signedIn: boolean;
  isAdmin?: boolean;
  onSignIn: () => void;
  onContinue: (q: string, target: Handoff) => void;
}

export const LandingPage: React.FC<Props> = ({ slug, signedIn, isAdmin, onSignIn, onContinue }) => {
  const navigate = useNavigate();
  const [data, setData] = useState<{ item: LpPage; tool: Tool | null } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    setData(null); setError('');
    (async () => {
      const r = await lnd.get<LpPage>('lp', slug);
      if (r.redirect) { navigate(`/lp/${r.redirect}`, { replace: true }); return; }
      const item = r.item!;
      // A featured tool that isn't published (or was removed) simply doesn't show.
      const tool = item.toolSlug ? await lnd.get<Tool>('tool', item.toolSlug).then(t => t.item || null).catch(() => null) : null;
      if (live) setData({ item, tool });
      if (live && !isAdmin && item.status === 'published') lnd.view(item.slug);
    })().catch(e => live && setError(e?.status === 404 ? 'This page isn’t available.' : e?.message || 'Could not load the page.'));
    return () => { live = false; };
  }, [slug, navigate]); // eslint-disable-line react-hooks/exhaustive-deps

  const v = data && !isAdmin ? view(data.item) : null;
  useLandingHead(v && data ? { slug: data.item.slug, purpose: data.item.purpose, page: v.page, geoOpts: v.geoOpts, reviewer: v.reviewer, updatedAt: data.item.at } : null);

  if (error) return <div className="w-full p-10 text-center text-gray-400">{error}</div>;
  if (!data) return <div className="w-full p-10 text-center text-gray-500">Loading…</div>;
  const go = (path: string) => { navigate(path); window.scrollTo({ top: 0 }); };
  // <main> clips overflow, so the page scrolls in its own box.
  const scroll = `w-full h-full min-h-0 overflow-y-auto overscroll-contain ${NAV_PAD}`;

  if (isAdmin) return (
    <div className={scroll}>
      <Suspense fallback={<div className="p-10 text-center text-gray-500">Loading…</div>}>
        <LandingAdmin item={data.item} tool={data.tool} signedIn={signedIn} onSignIn={onSignIn} onContinue={onContinue} onGo={go}
          onItem={item => setData(d => (d ? { ...d, item } : d))} />
      </Suspense>
    </div>
  );
  return (
    <div className={scroll}>
      <LandingView slug={data.item.slug} purpose={data.item.purpose} page={v!.page} template={v!.template} layout={v!.layout} reviewer={v!.reviewer} updatedAt={data.item.at}
        tool={data.tool} signedIn={signedIn} onSignIn={onSignIn} onContinue={onContinue} onGo={go} />
    </div>
  );
};
