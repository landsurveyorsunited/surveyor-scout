import React from 'react';
import { OwnerFeedItem } from '../../services/ownerService.ts';

export function OwnerActivity({ items, onRead, onOpen }: {
  items: OwnerFeedItem[];
  onRead: (item: OwnerFeedItem, read: boolean) => void;
  onOpen: (item: OwnerFeedItem) => void;
}) {
  return <section className="bg-brand-secondary border border-gray-800 rounded-2xl p-5 space-y-3">
    <h3 className="text-base font-bold text-white">Owner Inbox <span className="text-brand-accent">({items.filter(i => !i.read).length} unread)</span></h3>
    {items.length === 0 && <p className="text-sm text-gray-400 py-5">No updates yet.</p>}
    {items.map(item => <div key={item.id} className={`p-3.5 rounded-xl border flex items-start justify-between gap-3 ${item.read ? 'border-gray-800 bg-gray-900/50' : 'border-brand-accent/40 bg-gray-900'}`}>
      <div className="min-w-0 flex-1">
      <button type="button" onClick={() => onOpen(item)} className="text-left w-full">
        <span className="text-xs uppercase text-brand-accent font-bold">{item.type}</span>
        <p className="font-bold text-white text-sm">{item.title}</p>
        <p className="text-xs text-gray-300 mt-1 line-clamp-2">{item.body}</p>
        <time className="text-xs text-gray-400" dateTime={item.at}>{new Date(item.at).toLocaleString()}</time>
      </button>
      {item.authorUsername && <a href={`https://websim.com/@${encodeURIComponent(item.authorUsername)}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs text-gray-300 mt-2">
        <img alt="" src={`https://images.websim.com/avatar/${encodeURIComponent(item.authorUsername)}`} className="w-5 h-5 rounded-full" />
        @{item.authorUsername}
      </a>}
      </div>
      <button type="button" onClick={() => onRead(item, !item.read)} className="text-xs text-brand-accent px-2 py-2 shrink-0">
        {item.read ? 'Mark unread' : 'Mark read'}
      </button>
    </div>)}
  </section>;
}
