import React, { useEffect, useState } from 'react';
import { api } from '../../services/api.ts';
import { AdminPanel } from '../AdminDashboard.tsx';

type Win = { total?: number; d7: number; d30: number };
interface Stats {
  firms: { total: number; claimed: number; verified: number };
  claims: Win & { pending: number };
  contacts: Win; applications: Win; reviews: Win; jobs: Win; aiQuestions: Win;
  searches: { directory: Win; jobs: Win };
  views: { profiles: Win; jobs: Win; marketItems?: Win };
  marketShares?: Win;
  imports?: { activeJobs: number; firmsAdded: number; firmsClaimed: number; applyClicks: Win };
  community?: { resumes: number; pdhUsers: number; talentVisible: number; mentors: number; messages: Win; conversations: number };
}

const fmt = (n: number) => n.toLocaleString('en-US');

const Tile: React.FC<{ label: string; value: number; sub?: string }> = ({ label, value, sub }) => (
  <div className="rounded-xl border border-gray-800 bg-gray-900/60 p-4">
    <p className="text-xs font-semibold text-gray-400">{label}</p>
    <p className="mt-1 text-2xl font-black text-white tabular-nums">{fmt(value)}</p>
    {sub && <p className="mt-0.5 text-xs text-gray-400 tabular-nums">{sub}</p>}
  </div>
);

/** How the directory is being used: activity over the last 7 and 30 days. */
export const UsagePanel: React.FC = () => {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api<Stats>('/api/admin/stats').then(setStats).catch((e) => setError(e.message || 'Could not load usage.'));
  }, []);

  if (error) return <AdminPanel title="Usage"><p className="text-sm text-red-400">{error}</p></AdminPanel>;
  if (!stats) return <AdminPanel title="Usage"><p className="text-sm text-gray-400" role="status">Loading…</p></AdminPanel>;

  const recent = (w: Win) => `${fmt(w.d7)} this week · ${fmt(w.d30)} in 30 days`;

  return (
    <AdminPanel title="Usage">
      <h4 className="text-sm font-bold text-gray-300 mb-3">Directory</h4>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <Tile label="Firms listed" value={stats.firms.total} sub={`${fmt(stats.firms.claimed)} claimed · ${fmt(stats.firms.verified)} verified`} />
        <Tile label="Claims waiting" value={stats.claims.pending} sub={recent(stats.claims)} />
        <Tile label="Published reviews" value={stats.reviews.total || 0} sub={recent(stats.reviews)} />
        <Tile label="Jobs posted" value={stats.jobs.total || 0} sub={recent(stats.jobs)} />
      </div>
      <h4 className="text-sm font-bold text-gray-300 mb-3">Last 7 days</h4>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Tile label="Directory searches" value={stats.searches.directory.d7} sub={`${fmt(stats.searches.directory.d30)} in 30 days`} />
        <Tile label="Job searches" value={stats.searches.jobs.d7} sub={`${fmt(stats.searches.jobs.d30)} in 30 days`} />
        <Tile label="Firm profile views" value={stats.views.profiles.d7} sub={`${fmt(stats.views.profiles.d30)} in 30 days`} />
        <Tile label="Job views" value={stats.views.jobs.d7} sub={`${fmt(stats.views.jobs.d30)} in 30 days`} />
        <Tile label="Inquiries to firms" value={stats.contacts.d7} sub={`${fmt(stats.contacts.d30)} in 30 days`} />
        <Tile label="Job applications" value={stats.applications.d7} sub={`${fmt(stats.applications.d30)} in 30 days`} />
        <Tile label="New claims" value={stats.claims.d7} sub={`${fmt(stats.claims.d30)} in 30 days`} />
        <Tile label="Questions to Marvin" value={stats.aiQuestions.d7} sub={`${fmt(stats.aiQuestions.d30)} in 30 days`} />
        {stats.views.marketItems && <Tile label="Marketplace item views" value={stats.views.marketItems.d7} sub={`${fmt(stats.views.marketItems.d30)} in 30 days`} />}
        {stats.marketShares && <Tile label="Marketplace shares" value={stats.marketShares.d7} sub={`${fmt(stats.marketShares.d30)} in 30 days`} />}
      </div>
      {stats.community && (
        <>
          <h4 className="text-sm font-bold text-gray-300 mt-6 mb-3">Career tools</h4>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Tile label="Resumes built" value={stats.community.resumes} sub={`${fmt(stats.community.talentVisible)} open to employers`} />
            <Tile label="PDH trackers" value={stats.community.pdhUsers} />
            <Tile label="Mentors" value={stats.community.mentors} />
            <Tile label="Messages" value={stats.community.messages.total || 0} sub={`${fmt(stats.community.conversations)} conversations · ${fmt(stats.community.messages.d7)} this week`} />
          </div>
        </>
      )}
      {stats.imports && (
        <>
          <h4 className="text-sm font-bold text-gray-300 mt-6 mb-3">Imported jobs</h4>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Tile label="Active imported jobs" value={stats.imports.activeJobs} />
            <Tile label="Firms added from listings" value={stats.imports.firmsAdded} sub={`${fmt(stats.imports.firmsClaimed)} since claimed`} />
            <Tile label="Clicks to original posts" value={stats.imports.applyClicks.d7} sub={`${fmt(stats.imports.applyClicks.d30)} in 30 days`} />
          </div>
        </>
      )}
    </AdminPanel>
  );
};
