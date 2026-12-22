import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { orgService } from '../../services/orgService.ts';

type BoardStatus = Awaited<ReturnType<typeof orgService.jobsStatus>>;

/** Explains an empty job board: still loading, could not load, nothing published yet, or nothing matching the filters. */
export const JobBoardNotice: React.FC<{ filtered: boolean }> = ({ filtered }) => {
  const [state, setState] = useState<{ status: 'loading' | 'error' | 'ready'; data?: BoardStatus }>({ status: 'loading' });
  const load = () => {
    setState({ status: 'loading' });
    orgService.jobsStatus().then((data) => setState({ status: 'ready', data })).catch(() => setState({ status: 'error' }));
  };
  useEffect(load, []);
  if (state.status === 'loading') return <p className="text-white font-bold text-sm" role="status">Loading open roles…</p>;
  if (state.status === 'error') return (
    <p className="text-white font-bold text-sm" role="alert">Could not load the job board. <button className="underline text-brand-accent" onClick={load}>Try again</button></p>
  );
  const d = state.data!;
  if (filtered) return <p className="text-white font-bold text-sm">No roles match these filters</p>;
  // Roles are published but the list came back empty: that is a failed load, not an empty board.
  if (d.activeJobs > 0) return (
    <p className="text-white font-bold text-sm" role="alert">{d.activeJobs} role{d.activeJobs > 1 ? 's are' : ' is'} published, but the list didn't load. <button className="underline text-brand-accent" onClick={() => window.location.reload()}>Reload jobs</button></p>
  );
  return (
    <div className="space-y-1">
      <p className="text-white font-bold text-sm">No open roles are published right now</p>
      {d.awaitingReview > 0 && <p className="text-xs text-gray-400">{d.awaitingReview} imported role{d.awaitingReview > 1 ? 's are' : ' is'} waiting for review before publishing.</p>}
      <p className="text-xs text-gray-400">
        <Link to="/my-jobs?tab=searches" className="underline text-brand-accent">Get an alert</Link> when roles are posted · Hiring? <Link to="/post-job" className="underline text-brand-accent">Post a job</Link>
      </p>
    </div>
  );
};
