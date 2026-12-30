import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { lnd, Tool, Handoff } from '../services/toolsService.ts';
import { ToolFrame, BridgeMessage, NAV_PAD } from '../components/landing/ToolFrame.tsx';
import { LeadForm } from '../components/landing/LeadForm.tsx';

interface Props {
  slug: string;
  signedIn: boolean;
  onSignIn: () => void;
  onContinue: (q: string, target: Handoff) => void;
}

export const ToolPage: React.FC<Props> = ({ slug, signedIn, onSignIn, onContinue }) => {
  const navigate = useNavigate();
  const [tool, setTool] = useState<Tool | null>(null);
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    setTool(null); setError('');
    lnd.get<Tool>('tool', slug).then(r => {
      if (!live) return;
      if (r.redirect) { navigate(`/tool/${r.redirect}`, { replace: true }); return; }
      setTool(r.item || null); setPreview(r.item?.status !== 'published');
    }).catch(e => live && setError(e?.status === 404 ? 'This tool isn’t available.' : e?.message || 'Could not load the tool.'));
    return () => { live = false; };
  }, [slug, navigate]);

  useEffect(() => { if (tool) document.title = `${tool.title} · Surveyor Scout`; }, [tool]);

  const handoff = tool?.settings.handoff || 'directory';
  const onBridge = useCallback((m: BridgeMessage) => {
    if (tool?.role === 'gateway' && m.type === 'handoff') onContinue(m.q || '', handoff);
  }, [tool?.role, handoff, onContinue]);

  if (error) return <div className="w-full p-10 text-center text-gray-400">{error}</div>;
  if (!tool) return <div className="w-full p-10 text-center text-gray-500">Loading…</div>;

  const banner = preview && (
    <div className="bg-amber-500/15 border-b border-amber-500/30 text-amber-200 text-sm px-4 py-2 text-center">Preview: this tool is a {tool.status} and only admins can see it.</div>
  );

  if (tool.role === 'tool') {
    return (
      // The tool owns the screen under the header and scrolls itself.
      <div className={`flex flex-col w-full h-full min-h-0 ${NAV_PAD}`}>
        {banner}
        <ToolFrame tool={tool} mode="fill" onBridge={onBridge} />
      </div>
    );
  }

  const ctaLabel = handoff === 'jobs' ? 'Browse surveying jobs' : handoff === 'find' ? 'Find my surveyor' : 'See surveyors near you';
  return (
    // <main> clips overflow, so this page is its own scroll container.
    <div className={`w-full h-full min-h-0 overflow-y-auto overscroll-contain bg-gray-950 text-white ${NAV_PAD}`}>
      {banner}
      <section className="max-w-6xl mx-auto px-5 md:px-8 pt-10 pb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-3xl">
          <h1 className="text-3xl md:text-5xl font-extrabold tracking-tight">{tool.settings.headline || tool.title}</h1>
          {(tool.settings.subhead || tool.description) && <p className="mt-3 text-lg text-gray-300">{tool.settings.subhead || tool.description}</p>}
        </div>
        {tool.role === 'gateway' && (
          <button type="button" onClick={() => onContinue('', handoff)} className="h-11 px-5 rounded-lg border border-gray-700 font-bold hover:bg-white/5 inline-flex items-center gap-2">
            {ctaLabel}<ArrowRight className="w-4 h-4" />
          </button>
        )}
      </section>
      <div className="max-w-6xl mx-auto px-0 md:px-8">
        <div className="md:rounded-2xl overflow-hidden border-y md:border border-gray-800">
          <ToolFrame tool={tool} onBridge={onBridge} />
        </div>
      </div>
      <section id="lp-lead" className="max-w-6xl mx-auto px-5 md:px-8 py-14 grid md:grid-cols-[1fr_1.2fr] gap-10 items-start">
        <div>
          <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight">{tool.settings.cta || 'Want a licensed surveyor to confirm it?'}</h2>
          <p className="mt-3 text-gray-300">Tell us where the property is. We pass your request to surveying firms that cover the area.</p>
        </div>
        <div className="bg-gray-900/80 border border-gray-800 rounded-2xl p-5 md:p-6">
          <LeadForm source={{ kind: 'tool', slug: tool.slug }} projectType={tool.settings.projectType} theme="dark" signedIn={signedIn} onSignIn={onSignIn}
            onContinue={tool.role === 'gateway' ? (q) => onContinue(q, handoff) : undefined} continueLabel={ctaLabel} />
        </div>
      </section>
    </div>
  );
};
