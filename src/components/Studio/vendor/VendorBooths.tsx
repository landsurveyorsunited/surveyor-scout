/** "Visit {vendor} at booth N" lines on an event's details. */
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { vendorApi } from './vendorApi.ts';

export const VendorBooths: React.FC<{ eventId: string }> = ({ eventId }) => {
  const [booths, setBooths] = useState<{ vendor: string; slug: string; booth: string; note: string }[]>([]);
  useEffect(() => {
    let live = true;
    setBooths([]);
    vendorApi.booths(eventId).then((r) => live && setBooths(r.booths)).catch(() => {});
    return () => { live = false; };
  }, [eventId]);
  if (!booths.length) return null;
  return (
    <ul className="space-y-1 text-sm" aria-label="Vendors at this event">
      {booths.map((b, i) => (
        <li key={i} className="text-gray-200">
          Visit <Link to={`/vendors/${encodeURIComponent(b.slug)}`} className="font-bold text-sky-300 hover:underline">{b.vendor}</Link>{b.booth ? ` at booth ${b.booth}` : ''}{b.note ? ` · ${b.note}` : ''}
        </li>
      ))}
    </ul>
  );
};
