import React, { useState } from 'react';
import { OwnerFeedItem, ownerService } from '../../services/ownerService.ts';

const nextStatuses: Record<string, string[]> = {
  'Pending Quote': ['Reviewed', 'Declined'],
  pending: ['Reviewed', 'Declined'],
  confirmed: ['Estimate Sent', 'Declined'],
  Reviewed: ['Estimate Sent', 'Declined'],
  'Estimate Sent': ['Accepted', 'Declined'],
};
export function OwnerRequests({ items, onChange, onError }: {
  items: OwnerFeedItem[];
  onChange: () => Promise<void>;
  onError: (error: unknown) => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const update = async (item: OwnerFeedItem, status: string) => {
    setBusy(item.id);
    try {
      await ownerService.updateRequest(item, status);
      if (!item.read) await ownerService.markRead(item.companyId, item.id);
      await onChange();
    } catch (error) { onError(error); }
    finally { setBusy(null); }
  };
  return <section className="space-y-3">
    <h3 className="text-lg text-white font-bold">Quotes &amp; Appointments</h3>
    {!items.length && <p className="text-sm text-gray-400">No quote or appointment requests yet.</p>}
    {items.map(item => {
      const d = item.data || {};
      const email = d.requesterEmail || d.userEmail;
      const phone = d.requesterPhone || d.userPhone;
      return <article key={item.id} className="bg-brand-secondary border border-gray-800 p-5 rounded-2xl space-y-3">
        <div className="flex justify-between gap-3">
          <div>
            <span className="text-xs text-brand-accent font-bold">{item.type === 'quote' ? 'Quote request' : 'Appointment'}</span>
            <h4 className="text-white font-bold">{item.title}</h4>
          </div>
          <span className="text-sm text-gray-300">{item.status === 'pending' ? 'Pending' : item.status}</span>
        </div>
        <p className="text-sm text-white">{d.surveyType || d.service}</p>
        {d.propertyAddress && <p className="text-sm text-gray-300">{d.propertyAddress}</p>}
        {(d.date || d.preferredDeadline) && <p className="text-sm text-gray-300">{d.date ? `Requested: ${d.date} ${d.time || ''}` : `Deadline: ${d.preferredDeadline}`}</p>}
        {d.parcelId && <p className="text-sm text-gray-300">Parcel: {d.parcelId}</p>}
        {d.acreage != null && <p className="text-sm text-gray-300">{d.acreage} acres</p>}
        {d.notes && <p className="text-sm text-gray-300 whitespace-pre-wrap">{d.notes}</p>}
        <div className="flex gap-3 text-sm text-brand-accent flex-wrap">
          {email && <a href={`mailto:${email}`}>{email}</a>}
          {phone && <a href={`tel:${phone}`}>{phone}</a>}
        </div>
        <div className="flex flex-wrap gap-2">
          {(nextStatuses[item.status || 'Pending Quote'] || []).map(status =>
            <button key={status} type="button" disabled={busy !== null} onClick={() => update(item, status)}
              className="px-3 py-2 bg-gray-800 border border-gray-700 text-sm text-white rounded-lg disabled:opacity-50">{status === 'Reviewed' ? 'Mark reviewed' : status === 'Estimate Sent' ? 'Mark estimate sent' : status}</button>)}
          <button type="button" disabled={busy !== null} onClick={() => update(item, 'archived')} className="px-3 py-2 text-sm text-gray-400 disabled:opacity-50">Archive</button>
        </div>
      </article>;
    })}
  </section>;
}
