import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { messageService } from '../../services/messageService.ts';
import { useDialog } from '../../hooks/useDialog.ts';
import { useToast } from '../../hooks/useToast.ts';
import { inputCls, btnPrimary } from './Page.tsx';
import { XIcon, SendIcon } from '../icons.tsx';

/** Compose the first message to a member (mentor, applicant or talent). */
export const MessageDialog: React.FC<{ toId: string; toName: string; topic?: string; placeholder?: string; onClose: () => void;
  /** One-tap sentences the sender can add (e.g. a relocation offer). */
  quickLines?: string[] }> = ({ toId, toName, topic, placeholder, onClose, quickLines = [] }) => {
  const ref = useDialog(onClose, { back: false });
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true); setError('');
    try {
      const { conversationId } = await messageService.start(toId, text.trim(), topic);
      showToast(`Message sent to ${toName}.`, 'success');
      onClose();
      navigate(`/inbox?c=${encodeURIComponent(conversationId)}`);
    } catch (err: any) {
      setError(err?.message || 'Could not send the message.');
      setBusy(false);
    }
  };

  return (
    <div ref={ref} role="dialog" aria-modal="true" aria-label={`Message ${toName}`} className="fixed inset-0 z-[80] bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={onClose}>
      <form onSubmit={send} onClick={(e) => e.stopPropagation()} className="bg-brand-secondary w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border border-gray-700 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-white">Message {toName}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-white"><XIcon className="w-5 h-5" /></button>
        </div>
        {topic && <p className="text-xs text-gray-400">Re: {topic}</p>}
        <textarea autoFocus className={inputCls} rows={5} maxLength={4000} value={text} placeholder={placeholder || 'Write a short, friendly note…'} onChange={(e) => setText(e.target.value)} />
        {quickLines.filter((l) => !text.includes(l)).map((l) => (
          <button key={l} type="button" onClick={() => setText((t) => (t.trim() ? `${t.trim()} ${l}` : l))}
            className="block w-full text-left text-xs px-3 py-2 rounded-lg border border-sky-500/40 bg-sky-500/10 text-sky-100 hover:bg-sky-500/20">+ {l}</button>
        ))}
        {error && <p className="text-sm text-red-400">{error}</p>}
        <button className={`${btnPrimary} w-full`} disabled={busy || !text.trim()}><SendIcon className="w-4 h-4" /> {busy ? 'Sending…' : 'Send'}</button>
      </form>
    </div>
  );
};
