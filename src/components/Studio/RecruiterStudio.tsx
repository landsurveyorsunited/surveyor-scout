/** Recruiter Studio: Home · Jobs · Matches · Talent · Pipeline · Clients · Messages · Agency · Plan. */
import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { StudioShell, PlanTab, type StudioProps } from './StudioShell.tsx';
import { recruiterApi, type AgencyJob } from './recruiter/api.ts';
import { RecruiterHome, RecruiterJobs } from './recruiter/HomeJobs.tsx';
import { RecruiterMatches } from './recruiter/Matches.tsx';
import { RecruiterPipeline, RecruiterClients, RecruiterTalent, RecruiterMessages, RecruiterAgency } from './recruiter/PipelineMore.tsx';

const TABS = [
  { id: 'home', label: 'Home' }, { id: 'jobs', label: 'Jobs' }, { id: 'matches', label: 'Matches' }, { id: 'talent', label: 'Talent' }, { id: 'pipeline', label: 'Pipeline' },
  { id: 'clients', label: 'Clients' }, { id: 'messages', label: 'Messages' }, { id: 'agency', label: 'Agency' }, { id: 'plan', label: 'Plan' },
];

export const RecruiterStudio: React.FC<StudioProps> = ({ ov, reload, tab, setTab }) => {
  const location = useLocation();
  const [jobId, setJobId] = useState<string | null>(null);
  const [jobs, setJobs] = useState<AgencyJob[] | null>(null);
  const active = TABS.some((t) => t.id === tab) ? tab! : 'home';
  useEffect(() => {
    if (active === 'matches' || active === 'pipeline') recruiterApi.jobs(ov.org.id).then((r) => setJobs(r.jobs)).catch(() => setJobs([]));
  }, [active, ov.org.id]);
  const go = (t: string, job?: string) => { if (job) setJobId(job); setTab(t); };
  const h = ov.home || {};
  const tabs = TABS.map((t) => ({ ...t, count: t.id === 'matches' ? h.strongMatches : t.id === 'pipeline' ? h.applicantsWaiting : undefined }));
  return (
    <StudioShell ov={ov} tabs={tabs} active={active} setTab={setTab} publicPath={`/recruiters/${ov.org.slug}`}>
      {active === 'home' && <RecruiterHome ov={ov} go={go} />}
      {active === 'jobs' && <RecruiterJobs ov={ov} go={go} />}
      {active === 'matches' && <RecruiterMatches orgId={ov.org.id} jobs={jobs} jobId={jobId} setJob={setJobId} />}
      {active === 'talent' && <RecruiterTalent orgId={ov.org.id} />}
      {active === 'pipeline' && <RecruiterPipeline orgId={ov.org.id} jobs={jobs} jobId={jobId} setJob={(id) => setJobId(id || null)} />}
      {active === 'clients' && <RecruiterClients orgId={ov.org.id} />}
      {active === 'messages' && <RecruiterMessages />}
      {active === 'agency' && <RecruiterAgency ov={ov} reload={reload} />}
      {active === 'plan' && <PlanTab ov={ov} checkoutSeen={new URLSearchParams(location.search).has('checkout')} />}
    </StudioShell>
  );
};
