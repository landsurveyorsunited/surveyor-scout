import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2, Minimize2, X, ArrowRight, ExternalLink } from 'lucide-react';
import type { Tool } from '../../services/toolsService.ts';
import { useIsPhone } from '../../hooks/useBreakpoint.ts';

/** The pinned version of the project, on the page the admin picked (e.g. pros.html) or its entry file. */
export function toolSrc(tool: Tool): string {
  const page = (tool.settings.page || '').replace(/^\/+/, '').replace(/\.\./g, '');
  const base = `https://${tool.projectId}.c.websim.com/${page}`;
  return tool.version ? `${base}?v=${tool.version}` : base;
}

export interface BridgeMessage { type: 'handoff' | 'lead' | 'resize' | 'ready'; q?: string; height?: number }

/** Clears the phone bottom nav (h-16 + safe area). */
export const NAV_PAD = 'max-md:pb-[calc(4rem+env(safe-area-inset-bottom))]';

const SLOW_MS = 15000;

/**
 * Runs a Websim project inside the app. A project can talk to the page with
 * parent.postMessage({ source: 'scout-bridge', type: 'handoff' | 'resize' | 'ready', ... }, '*').
 *
 * mode="fill":   the frame fills its parent (a flex-1 box); the tool scrolls itself.
 * mode="inline": a block inside a scrolling page. On phones it never takes more than
 *                ~70% of the screen, so there is always page left to grab and scroll;
 *                unless the admin chose "inline" for phones, it shows a card that opens
 *                the tool full screen instead, so map tools never trap the swipe.
 */
export const ToolFrame: React.FC<{
  tool: Tool; mode?: 'fill' | 'inline'; height?: number; maxHeight?: number; lazy?: boolean;
  onBridge?: (m: BridgeMessage) => void;
}> = ({ tool, mode = 'inline', height, maxHeight, lazy, onBridge }) => {
  const phone = useIsPhone();
  const [overlay, setOverlay] = useState(false);
  const base = Math.min(height || tool.settings.height || 820, maxHeight || 4000);

  if (tool.info?.unavailable) return <Offline tool={tool} fill={mode === 'fill'} />;

  // Phones get a launcher card for inline embeds (default); the tool opens edge to edge.
  if (mode === 'inline' && phone && tool.settings.mobile !== 'inline') {
    return (
      <>
        <button type="button" onClick={() => setOverlay(true)}
          className="w-full flex items-center gap-3 p-5 text-left bg-gray-900 text-white active:bg-gray-800">
          <span className="flex-1 min-w-0">
            <span className="block font-extrabold">{tool.title}</span>
            <span className="block text-sm text-gray-400 truncate">Opens full screen</span>
          </span>
          <span className="shrink-0 h-11 px-4 rounded-lg bg-brand-accent text-black font-bold inline-flex items-center gap-1.5">Open<ArrowRight className="w-4 h-4" /></span>
        </button>
        {overlay && <Overlay tool={tool} onClose={() => setOverlay(false)} onBridge={onBridge} />}
      </>
    );
  }

  return (
    <Frame tool={tool} onBridge={onBridge} lazy={lazy}
      fill={mode === 'fill'}
      // Inline: never taller than the screen (70% on phones), so the page around it stays scrollable.
      style={mode === 'fill' ? undefined : { height: phone ? `min(${base}px, 70dvh)` : `min(${base}px, calc(100dvh - 7rem))` }}
      autoMax={mode === 'fill' ? undefined : phone ? undefined : maxHeight}
      expandable />
  );
};

/** The iframe with a dark loading veil, a slow-load notice, the bridge and an Expand button. */
const Frame: React.FC<{
  tool: Tool; fill?: boolean; style?: React.CSSProperties; lazy?: boolean; expandable?: boolean; autoMax?: number;
  onBridge?: (m: BridgeMessage) => void;
}> = ({ tool, fill, style, lazy, expandable, autoMax, onBridge }) => {
  const box = useRef<HTMLDivElement>(null);
  const ref = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const [slow, setSlow] = useState(false);
  const [autoH, setAutoH] = useState<number | null>(null);
  const [full, setFull] = useState(false);
  const [overlay, setOverlay] = useState(false);
  const src = toolSrc(tool);
  const bridgeRef = useRef(onBridge);
  bridgeRef.current = onBridge;

  useEffect(() => { setReady(false); setSlow(false); setAutoH(null); const t = setTimeout(() => setSlow(true), SLOW_MS); return () => clearTimeout(t); }, [src]);

  useEffect(() => {
    // Growth guard: a tool sized in vh reports a bit more each time its frame grows.
    // Three rises in a row within a second means a feedback loop; stop listening.
    let rises = 0, lastAt = 0, locked = false, raf = 0;
    const on = (e: MessageEvent) => {
      if (e.source !== ref.current?.contentWindow) return;
      const d = e.data;
      if (!d || typeof d !== 'object' || d.source !== 'scout-bridge') return;
      if (d.type === 'ready') setReady(true);
      if (d.type === 'resize' && tool.settings.autoHeight && !fill && !locked && Number.isFinite(d.height)) {
        const want = Math.min(Math.max(Number(d.height), 300), autoMax || 4000);
        const cur = ref.current?.clientHeight || 0;
        if (Math.abs(want - cur) <= 4) return;
        const now = Date.now();
        rises = want > cur && now - lastAt < 1000 ? rises + 1 : want > cur ? 1 : 0;
        lastAt = now;
        if (rises >= 3) { locked = true; return; }
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => setAutoH(want));
      }
      if (d.type === 'handoff' || d.type === 'lead') bridgeRef.current?.({ type: d.type, q: typeof d.q === 'string' ? d.q.slice(0, 120) : undefined });
    };
    window.addEventListener('message', on);
    return () => { window.removeEventListener('message', on); cancelAnimationFrame(raf); };
  }, [tool.settings.autoHeight, fill, autoMax]);

  useEffect(() => {
    const f = () => setFull(document.fullscreenElement === box.current);
    document.addEventListener('fullscreenchange', f);
    return () => document.removeEventListener('fullscreenchange', f);
  }, []);

  // Native fullscreen keeps the tool's state; where it isn't offered (iPhone) fall back to the overlay.
  const expand = () => {
    if (full) { document.exitFullscreen?.(); return; }
    const el = box.current as (HTMLDivElement & { webkitRequestFullscreen?: () => void }) | null;
    if (el?.requestFullscreen) el.requestFullscreen().catch(() => setOverlay(true));
    else if (el?.webkitRequestFullscreen) el.webkitRequestFullscreen();
    else setOverlay(true);
  };

  const sized = autoH && !fill ? { ...style, height: autoH } : style;
  return (
    <div ref={box} className={`relative bg-gray-950 ${fill ? 'flex-1 min-h-0 w-full' : 'w-full'}`} style={sized}>
      <iframe
        ref={ref}
        title={tool.title}
        src={src}
        onLoad={() => setReady(true)}
        className={`absolute inset-0 block w-full h-full border-0 bg-white transition-opacity duration-300 ${ready ? 'opacity-100' : 'opacity-0'}`}
        allow="geolocation; clipboard-write; fullscreen"
        loading={lazy ? 'lazy' : 'eager'}
      />
      {!ready && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-gray-400 text-sm" role="status">
          <span className="w-8 h-8 rounded-full border-2 border-gray-700 border-t-brand-accent animate-spin motion-reduce:animate-none" aria-hidden="true" />
          {slow
            ? <span className="text-center px-6">{tool.title} is taking a while. <a href={src} target="_blank" rel="noopener noreferrer" className="text-brand-accent underline">Open it in a new tab</a></span>
            : <span>Loading {tool.title}…</span>}
        </div>
      )}
      {expandable && (
        <button type="button" onClick={expand} aria-label={full ? 'Exit full screen' : `Open ${tool.title} full screen`} title={full ? 'Exit full screen' : 'Full screen'}
          className="absolute bottom-3 right-3 z-10 w-10 h-10 rounded-lg bg-gray-950/80 text-white border border-gray-700 shadow-lg flex items-center justify-center opacity-70 hover:opacity-100 focus:opacity-100">
          {full ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>
      )}
      {overlay && <Overlay tool={tool} onClose={() => setOverlay(false)} onBridge={onBridge} />}
    </div>
  );
};

/** Edge-to-edge tool above everything (portalled out of the app's overflow/transform boxes). Back and Esc close it. */
const Overlay: React.FC<{ tool: Tool; onClose: () => void; onBridge?: (m: BridgeMessage) => void }> = ({ tool, onClose, onBridge }) => {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const id = useRef(Math.random().toString(36).slice(2)).current;
  const mine = () => window.history.state?.toolOverlay === id;
  // One history entry while open, so the phone's Back button closes the tool instead of leaving the page.
  const dismiss = () => (mine() ? window.history.back() : closeRef.current());
  useEffect(() => {
    if (!mine()) window.history.pushState({ ...(window.history.state || {}), toolOverlay: id }, '');
    const pop = () => closeRef.current();
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') dismiss(); };
    window.addEventListener('popstate', pop);
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('popstate', pop); window.removeEventListener('keydown', key); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // A handoff navigates away; close without going Back so the two don't race.
  const bridge = onBridge && ((m: BridgeMessage) => { if (m.type === 'handoff') closeRef.current(); onBridge(m); });
  return createPortal(
    <div className="fixed inset-0 z-[90] h-[100dvh] flex flex-col bg-gray-950 pb-[env(safe-area-inset-bottom)]" role="dialog" aria-modal="true" aria-label={tool.title}>
      {/* A bar of its own, so Close never sits on the tool's own corner controls. */}
      <div className="shrink-0 flex items-center gap-2 pl-4 pr-1 pt-[env(safe-area-inset-top)] h-[calc(3rem+env(safe-area-inset-top))] border-b border-gray-800 text-white">
        <span className="flex-1 min-w-0 truncate text-sm font-bold">{tool.title}</span>
        <button type="button" onClick={dismiss} aria-label={`Close ${tool.title}`} className="shrink-0 w-11 h-11 rounded-lg flex items-center justify-center hover:bg-white/10"><X className="w-5 h-5" /></button>
      </div>
      <Frame tool={tool} fill onBridge={bridge} />
    </div>,
    document.body,
  );
};

const Offline: React.FC<{ tool: Tool; fill?: boolean }> = ({ tool, fill }) => (
  <div className={`flex flex-col items-center justify-center gap-2 p-10 text-center bg-gray-900 text-gray-300 ${fill ? 'flex-1' : 'min-h-[14rem]'}`}>
    <p className="font-bold text-white">{tool.title} is offline right now.</p>
    <p className="text-sm text-gray-400">Check back soon{tool.sourceUrl ? <>, or <a href={tool.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-brand-accent underline inline-flex items-center gap-1">see the project<ExternalLink className="w-3 h-3" /></a></> : null}.</p>
  </div>
);
