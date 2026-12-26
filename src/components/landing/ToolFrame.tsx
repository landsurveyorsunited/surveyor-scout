import React, { useEffect, useRef, useState } from 'react';
import type { Tool } from '../../services/toolsService.ts';

/** The pinned version of the project, on the page the admin picked (e.g. pros.html) or its entry file. */
export function toolSrc(tool: Tool): string {
  const page = (tool.settings.page || '').replace(/^\/+/, '').replace(/\.\./g, '');
  const base = `https://${tool.projectId}.c.websim.com/${page}`;
  return tool.version ? `${base}?v=${tool.version}` : base;
}

export interface BridgeMessage { type: 'handoff' | 'lead' | 'resize'; q?: string; height?: number }

/**
 * Runs a Websim project inside the app. A project can talk to the page with
 * parent.postMessage({ source: 'scout-bridge', type: 'handoff', q: '80202' }, '*').
 */
export const ToolFrame: React.FC<{ tool: Tool; height?: number; onBridge?: (m: BridgeMessage) => void }> = ({ tool, height, onBridge }) => {
  const ref = useRef<HTMLIFrameElement>(null);
  const [h, setH] = useState(height || tool.settings.height || 820);
  useEffect(() => setH(height || tool.settings.height || 820), [height, tool.settings.height]);
  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.source !== ref.current?.contentWindow) return;
      const d = e.data;
      if (!d || typeof d !== 'object' || d.source !== 'scout-bridge') return;
      if (d.type === 'resize' && Number.isFinite(d.height)) setH(Math.min(Math.max(Number(d.height), 300), 4000));
      if (d.type === 'handoff' || d.type === 'lead') onBridge?.({ type: d.type, q: typeof d.q === 'string' ? d.q.slice(0, 120) : undefined });
    };
    window.addEventListener('message', on);
    return () => window.removeEventListener('message', on);
  }, [onBridge]);
  return (
    <iframe
      ref={ref}
      title={tool.title}
      src={toolSrc(tool)}
      style={{ height: h }}
      className="block w-full border-0 bg-white"
      allow="geolocation; clipboard-write; fullscreen"
      loading="lazy"
    />
  );
};
