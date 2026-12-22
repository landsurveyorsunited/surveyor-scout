import { JobFacts } from './Jobs/JobFacts.tsx';
import { scoutShareLink } from '../utils/scoutRoutes.ts';
import React, { useState } from 'react';
import { JobWithCompanyInfo, TrackedApplication, User } from '../types.ts';
import { MapPinIcon, BriefcaseIcon, ShareIcon, SparklesIcon, StarIcon, CheckCircle2Icon } from './icons.tsx';
const SingleJobMap = React.lazy(() => import('./SingleJobMap.tsx').then((m) => ({ default: m.SingleJobMap })));
class MapGuard extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <p className="text-sm text-gray-400">The map isn't available right now.</p> : this.props.children; }
}
import { Sheet } from './ui/Sheet.tsx';
import { jobEmployerProfileId } from '../utils/jobEmployer.ts';
import { AskMarvinButton } from './marvin/AskMarvinButton.tsx';

interface JobModalProps {
  job: JobWithCompanyInfo | null;
  user: User | null;
  onClose: () => void;
  onApply: (job: JobWithCompanyInfo) => void;
  onOptimizeResume?: (job: JobWithCompanyInfo) => void;
  onViewCompany?: (companyId: string) => void;
  trackedApplication: TrackedApplication | undefined;
  onManageApplications: () => void;
}

export const JobModal: React.FC<JobModalProps> = ({
  job,
  user,
  onClose,
  onApply,
  onOptimizeResume,
  onViewCompany,
  trackedApplication,
  onManageApplications,
}) => {
  const [copied, setCopied] = useState(false);

  if (!job) return null;

  const handleShare = async () => {
    const url = scoutShareLink('job', job.slug);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }
  };

  return (
    <Sheet
      onClose={onClose}
      size="2xl"
      zIndex={50}
      dialogOptions={{ back: false }}
      ariaLabel={job.title}
      title={
        <>
          <div className="flex justify-between items-start gap-3">
            <div className="min-w-0">
              <h2 className="text-2xl sm:text-3xl font-bold text-brand-accent leading-tight">{job.title}</h2>
              {!job.imported && job.sourceHost && (
                <p className="mt-1 text-xs text-gray-400">
                  Also posted on <a href={job.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline">{job.sourceHost}</a>
                </p>
              )}
              {job.imported && (
                <p className="mt-1 text-xs text-purple-200">
                  Imported from <a href={job.source?.link || job.applyUrl} target="_blank" rel="noopener noreferrer" className="underline">{job.source?.sourceName || 'a job board'}</a>
                  {job.employerHidden ? ' · employer not named in the original post' : ''}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2 mt-1">
                {onViewCompany && jobEmployerProfileId(job) ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onViewCompany(jobEmployerProfileId(job)!);
                    }}
                    className="text-base sm:text-lg text-white hover:text-brand-accent font-semibold underline decoration-white/30 underline-offset-4 transition-colors text-left"
                  >
                    {job.companyName}
                  </button>
                ) : (
                  <p className="text-base sm:text-lg text-gray-200 font-semibold">{job.companyName}</p>
                )}
                {job.postedByAgency && job.agencyName && (
                  <span className="text-xs text-gray-400">Listed by recruiter {job.agencyName}</span>
                )}
                {typeof job.companyRating === 'number' && job.companyRating > 0 && (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-md tabular-nums">
                    <StarIcon className="w-3.5 h-3.5 fill-amber-400" />
                    {job.companyRating.toFixed(1)}
                    {job.companyReviewCount ? ` (${job.companyReviewCount})` : ''}
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={handleShare}
              className={`min-h-[44px] text-xs font-bold py-1.5 px-3 rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                copied
                  ? 'bg-emerald-600 text-white'
                  : 'bg-gray-700 hover:bg-gray-600 text-white'
              }`}
              title="Copy canonical job link"
            >
              {copied ? (
                <>
                  <CheckCircle2Icon className="w-4 h-4" /> Copied!
                </>
              ) : (
                <>
                  <ShareIcon className="w-4 h-4" /> Share
                </>
              )}
            </button>
          </div>
        <div className="flex items-center flex-wrap gap-x-4 gap-y-1.5 text-sm text-gray-300 mt-3">
          <div className="flex items-center">
            <MapPinIcon className="w-4 h-4 mr-1.5 text-gray-400" /> {job.location}
          </div>
          <div className="flex items-center">
            <BriefcaseIcon className="w-4 h-4 mr-1.5 text-gray-400" /> {job.employmentType}
          </div>
          <span>{job.experienceLevel} Level</span>
          <span className="font-bold text-emerald-400 tabular-nums">{job.salaryRange}</span>
        </div>

        {(job.licenseRequired && job.licenseRequired !== 'None') ||
        job.fieldOfficeSplit ||
        job.travelPercentage ? (
          <div className="flex flex-wrap gap-2 mt-3 text-xs">
            {job.licenseRequired && job.licenseRequired !== 'None' && (
              <span className="px-2.5 py-1 rounded-md bg-blue-500/15 border border-blue-500/30 text-blue-300 font-semibold">
                License: {job.licenseRequired}
              </span>
            )}
            {job.fieldOfficeSplit && (
              <span className="px-2.5 py-1 rounded-md bg-white/5 border border-white/10 text-gray-200 font-medium">
                Work Split: {job.fieldOfficeSplit}
              </span>
            )}
            {job.travelPercentage && (
              <span className="px-2.5 py-1 rounded-md bg-white/5 border border-white/10 text-gray-300">
                Travel: {job.travelPercentage}
              </span>
            )}
          </div>
        ) : null}
        </>
      }
      footer={
        <div className="flex justify-center items-center flex-col gap-3">
          {trackedApplication ? (
            <div className="text-center w-full bg-gray-900/60 border border-gray-700 rounded-xl p-4">
              <p className="text-gray-300 text-sm mb-2">
                Application Status:{' '}
                <span className="font-bold text-base text-brand-accent">{trackedApplication.status}</span>
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onManageApplications();
                }}
                className="min-h-[44px] bg-blue-600 text-white font-bold py-2.5 px-6 rounded-xl hover:bg-blue-500 transition-colors"
              >
                Open My Applications
              </button>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row gap-3 w-full">
              <button
                type="button"
                onClick={() => onApply(job)}
                className="flex-1 min-h-[48px] bg-brand-accent text-black font-extrabold py-3 px-6 rounded-xl hover:bg-orange-400 transition-colors text-base"
              >
                {job.imported ? 'Apply on original site' : 'Quick Apply'}
              </button>
              {onOptimizeResume && (
                <button
                  type="button"
                  onClick={() => onOptimizeResume(job)}
                  className="flex-1 min-h-[48px] bg-gray-800 text-white font-bold py-3 px-6 rounded-xl hover:bg-gray-700 transition-colors border border-gray-600 flex items-center justify-center gap-2 text-sm"
                >
                  <SparklesIcon className="w-4 h-4 text-brand-accent" />
                  Tailor Resume for This Role
                </button>
              )}
            </div>
          )}
        </div>
      }
    >
      <div className="px-5 sm:px-6 pb-6 pt-5 space-y-6">
          <JobFacts job={job} />
          <div>
            <h3 className="text-lg font-semibold text-white mb-2">Role Overview</h3>
            <p className="text-gray-300 whitespace-pre-wrap leading-relaxed text-sm sm:text-base">{job.description}</p>
          </div>

          {job.equipmentStack && job.equipmentStack.length > 0 && (
            <div>
              <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-2">Equipment &amp; Software Stack</h3>
              <div className="flex flex-wrap gap-2">
                {job.equipmentStack.map((item, idx) => (
                  <span key={idx} className="px-2.5 py-1 rounded-md bg-gray-800 border border-gray-700 text-xs font-medium text-gray-200">
                    {item}
                  </span>
                ))}
              </div>
            </div>
          )}

          {job.responsibilities && job.responsibilities.length > 0 && (
            <div>
              <h3 className="text-lg font-semibold text-white mb-2">Key Responsibilities</h3>
              <ul className="space-y-1.5 text-sm text-gray-300 list-disc pl-5">
                {job.responsibilities.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {job.requirements && job.requirements.length > 0 && (
            <div>
              <h3 className="text-lg font-semibold text-white mb-2">Qualifications</h3>
              <ul className="space-y-1.5 text-sm text-gray-300 list-disc pl-5">
                {job.requirements.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {job.benefits && job.benefits.length > 0 && (
            <div>
              <h3 className="text-lg font-semibold text-white mb-2">Benefits &amp; Perks</h3>
              <div className="flex flex-wrap gap-2">
                {job.benefits.map((benefit, idx) => (
                  <span key={idx} className="px-3 py-1 rounded-md bg-emerald-500/10 border border-emerald-500/25 text-xs font-medium text-emerald-300">
                    {benefit}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div>
            <h3 className="text-lg font-semibold text-white mb-2">Job Location</h3>
            <div className="w-full h-48 rounded-xl overflow-hidden border border-gray-700">
              <MapGuard><React.Suspense fallback={<div className="h-40 rounded-xl bg-gray-800/60 animate-pulse" role="status" aria-label="Loading map" />}><SingleJobMap location={job.companyLocation} /></React.Suspense></MapGuard>
            </div>
          </div>

          <AskMarvinButton
            className="w-full"
            label={user?.postableCompanies?.some((c) => c.id === job.companyId) ? 'Ask Marvin to improve this listing' : 'Ask Marvin about this job'}
            context={{
              kind: 'job',
              id: job.id,
              label: job.title,
              manages: user?.role === 'admin' || !!user?.postableCompanies?.some((c) => c.id === job.companyId),
            }}
          />

          <p className="text-xs text-gray-400 text-center">
            Posted on {new Date(job.postedDate).toLocaleDateString()}
          </p>
      </div>
    </Sheet>
  );
};
