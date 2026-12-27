import { JobFinder } from './Jobs/JobFinder.tsx';
import { relocationBadge } from '../services/jobsV2.ts';
import { JobBoardNotice } from './Jobs/JobBoardNotice.tsx';
import { BoardBackfill } from './Jobs/PartnerJobs.tsx';
import { scoutShareLink } from '../utils/scoutRoutes.ts';
import i18n from '../i18n.ts';
import React, { useState, useRef } from 'react';
import { JobWithCompanyInfo, Job, TrackedApplication, ApplicationStatus } from '../types.ts';
import {
  BriefcaseIcon,
  BellIcon,
  SparkleIcon,
  MapIcon,
  LocationArrowIcon,
  TrashIcon,
  StarIcon,
} from './icons.tsx';
import { Share2 as ShareIcon, Check as CheckIcon, Mic, MicOff, SlidersHorizontal, X } from 'lucide-react';
import { getCardStyle } from '../utils/gradients.ts';
import { NotifyToggle } from './NotifyToggle.tsx';
import { jobEmployerProfileId } from '../utils/jobEmployer.ts';

interface JobListProps {
  jobs: JobWithCompanyInfo[];
  /** Shown only to people who can list jobs (firm owners and staff, approved recruiters). */
  onListJob?: () => void;
  searchTerm: string;
  onSearchTermChange: (term: string) => void;
  onSortChange: (sortBy: 'relevance' | 'date' | 'distance') => void;
  sortBy: 'relevance' | 'date' | 'distance';
  onJobSelect: (job: JobWithCompanyInfo) => void;
  onApply: (job: JobWithCompanyInfo) => void;
  onViewCompany?: (companyId: string) => void;
  hasUserLocation: boolean;
  employmentType: 'all' | Job['employmentType'];
  onEmploymentTypeChange: (type: 'all' | Job['employmentType']) => void;
  experienceLevel: 'all' | Job['experienceLevel'];
  onExperienceLevelChange: (level: 'all' | Job['experienceLevel']) => void;
  remoteFilter?: 'all' | 'remote' | 'hybrid' | 'onsite';
  onRemoteFilterChange?: (val: 'all' | 'remote' | 'hybrid' | 'onsite') => void;
  sourceFilter?: 'all' | 'members' | 'imported';
  onSourceFilterChange?: (val: 'all' | 'members' | 'imported') => void;
  minSalaryFilter?: number;
  onMinSalaryFilterChange?: (val: number) => void;
  trackedApplications: TrackedApplication[];
  onCreateAlert: () => void;
  onMyLocationClick: () => void;
  isLocating: boolean;
  isMapVisible: boolean;
  onToggleMap: () => void;
  hoveredJobId: string | null;
  onJobHover: (jobId: string | null) => void;
  onUpdateStatus?: (jobId: string, status: ApplicationStatus) => void;
  onUntrack?: (jobId: string) => void;
  isCalculatingAI?: boolean;
  isAISearching?: boolean;
  onAISearch?: (query: string) => void;
  isOffline?: boolean;
  isUsingOfflineCache?: boolean;
  /** False when the map can't be shown here (list-only view), so the toggle is hidden. */
  canShowMap?: boolean;
  /** Openings shown when nothing matches: nearest to the user, remote, or newest. */
  fallbackJobs?: JobWithCompanyInfo[];
  fallbackKind?: 'nearest' | 'remote' | 'newest';
  /** Save the current search as a job alert in one tap. */
  onSaveSearch?: () => void;
  isSearchSaved?: boolean;
}

const JobCard: React.FC<{
  job: JobWithCompanyInfo;
  onSelect: () => void;
  onApply: (job: JobWithCompanyInfo) => void;
  onViewCompany?: (companyId: string) => void;
  trackedStatus?: ApplicationStatus;
  sortBy: 'relevance' | 'date' | 'distance';
  isHovered: boolean;
  onHover: (jobId: string | null) => void;
  onUpdateStatus?: (id: string, s: ApplicationStatus) => void;
  onUntrack?: (id: string) => void;
}> = ({
  job,
  onSelect,
  onApply,
  onViewCompany,
  trackedStatus,
  sortBy,
  isHovered,
  onHover,
  onUpdateStatus,
  onUntrack,
}) => {
  const cardStyle = getCardStyle(job.location);
  const [isCopied, setIsCopied] = useState(false);

  const handleShare = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const shareUrl = scoutShareLink('job', job.slug);
    const shareData = {
      title: `${job.title} at ${job.companyName}`,
      text: `Check out this land surveying role: ${job.title} at ${job.companyName} (${job.location}) on Surveyor Scout`,
      url: shareUrl,
    };

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share(shareData);
      } catch (err: any) {
        if (err.name !== 'AbortError') {
          try {
            await navigator.clipboard.writeText(shareUrl);
            setIsCopied(true);
            setTimeout(() => setIsCopied(false), 2000);
          } catch {
            // ignore
          }
        }
      }
    } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(shareUrl);
        setIsCopied(true);
        setTimeout(() => setIsCopied(false), 2000);
      } catch {
        // ignore
      }
    }
  };

  const statusColors: Record<ApplicationStatus, string> = {
    Screening: 'bg-purple-600',
    Hired: 'bg-emerald-600',
    Withdrawn: 'bg-gray-600',
    Applied: 'bg-blue-600',
    Interviewing: 'bg-amber-600',
    Offer: 'bg-emerald-600',
    Rejected: 'bg-red-600',
  };

  return (
    <div
      data-scout-card
      className={`p-3.5 sm:p-4 rounded-xl cursor-pointer transition-all duration-200 border border-transparent outline-none focus-visible:ring-2 focus-visible:ring-brand-accent ${cardStyle} ${
        isHovered
          ? 'ring-2 ring-brand-accent scale-[1.005] border-[#ff9900]'
          : 'hover:border-[#ff9900]'
      }`}
      onClick={onSelect}
      onMouseEnter={() => onHover(job.id)}
      onMouseLeave={() => onHover(null)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect();
        }
      }}
      aria-label={`View details for ${job.title} at ${job.companyName}`}
    >
      <div className="flex flex-col sm:flex-row justify-between items-start gap-2.5">
        <div className="flex-grow min-w-0 w-full sm:w-auto">
          <h3 className="font-bold text-white text-base sm:text-lg leading-tight break-words">
            {job.title}
          </h3>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1">
            {onViewCompany && jobEmployerProfileId(job) ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onViewCompany(jobEmployerProfileId(job)!);
                }}
                className="text-xs sm:text-sm font-semibold text-brand-accent hover:underline text-left"
              >
                {job.companyName}
              </button>
            ) : (
              <span className="text-xs sm:text-sm font-semibold text-brand-accent/90">
                {job.companyName}
              </span>
            )}
            {job.postedByAgency && job.agencyName && (
              <span className="text-xs text-gray-400">via {job.agencyName}</span>
            )}
            {typeof job.companyRating === 'number' && job.companyRating > 0 && (
              <span className="inline-flex items-center gap-0.5 text-xs font-bold text-amber-400 tabular-nums">
                <StarIcon className="w-3 h-3 fill-amber-400" />
                {job.companyRating.toFixed(1)}
              </span>
            )}
            <span className="text-xs text-gray-300 flex items-center gap-1">
              <MapIcon className="w-3 h-3 text-gray-400" />
              {job.location || 'Location not stated'}
            </span>
            {relocationBadge((job as any).relocation) && (
              <span className="px-1.5 py-0.5 rounded-full text-xs font-bold bg-sky-500/15 text-sky-200">{relocationBadge((job as any).relocation)}</span>
            )}
            {(job as any).reportingOffice && (
              <span className="text-xs text-gray-400">Reports to {(job as any).reportingOffice.label} · {(job as any).reportingOffice.city}, {(job as any).reportingOffice.state}</span>
            )}
          </div>
        </div>

        {trackedStatus ? (
          <div className="flex flex-row sm:flex-col items-center sm:items-end gap-2 sm:gap-1 w-full sm:w-auto justify-between sm:justify-start pt-2 sm:pt-0 border-t border-gray-700/30 sm:border-0">
            <span
              className={`${statusColors[trackedStatus]} text-white text-xs font-bold px-2.5 py-0.5 rounded shadow-sm whitespace-nowrap`}
            >
              {trackedStatus === 'Applied' ? 'Applied ✓' : trackedStatus}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onUntrack?.(job.id);
              }}
              className="text-gray-400 hover:text-red-400 p-1 transition-colors"
              aria-label="Remove from tracker"
            >
              <TrashIcon className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="text-xs text-gray-300 text-left sm:text-right flex-shrink-0 w-full sm:w-auto flex sm:flex-col justify-between sm:justify-start items-center sm:items-end pt-2 sm:pt-0 border-t border-gray-700/30 sm:border-0">
            {/\d/.test(job.salaryRange || '') || job.minSalary || job.maxSalary ? (
              <p className="font-bold whitespace-nowrap text-emerald-400 tabular-nums">
                {job.salaryRange}
              </p>
            ) : (
              <p className="whitespace-nowrap text-gray-400">Pay not stated</p>
            )}
            <p className={`text-xs ${(job as any).freshness?.stale ? 'text-amber-300' : 'text-gray-400'}`}>
              {(job as any).freshness?.label || (job.postedDate ? `Posted ${new Date(job.postedDate).toLocaleDateString()}` : 'Posting date unknown')}
            </p>
          </div>
        )}
      </div>

      {job.matchedTerms && job.matchedTerms.length > 0 && (
        <p className="mt-2 text-xs text-gray-300 flex items-start gap-1.5" title="From your Scout résumé">
          <SparkleIcon className="w-3.5 h-3.5 text-brand-accent flex-shrink-0 mt-px" />
          <span className="min-w-0">
            <span className="text-brand-accent font-bold">Matches:</span>{' '}
            {job.matchedTerms.slice(0, 4).join(', ')}
            {job.matchedTerms.length > 4 && <span className="text-gray-400"> +{job.matchedTerms.length - 4}</span>}
          </span>
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-200">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center bg-black/40 px-2.5 py-1 rounded-md font-semibold">
            <BriefcaseIcon className="w-3.5 h-3.5 mr-1.5 text-gray-400" /> {job.employmentType}
          </span>
          <span className="bg-black/40 px-2.5 py-1 rounded-md font-semibold">
            {job.experienceLevel}
          </span>
          {job.imported ? (
            <span className="bg-purple-500/15 border border-purple-500/30 text-purple-200 px-2 py-1 rounded-md font-semibold" title={(job as any).sourcing?.label || 'Imported from a job-board feed'}>
              via {job.source?.sourceName?.split(' — ')[0] || 'job board'} · apply on {(job as any).applyDestination?.host || 'their site'}
            </span>
          ) : (
            <span className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 px-2 py-1 rounded-md font-semibold">Posted here · apply on Surveyor Scout</span>
          )}
          {job.licenseRequired && job.licenseRequired !== 'None' && (
            <span className="bg-blue-500/15 border border-blue-500/30 text-blue-300 px-2 py-1 rounded-md font-semibold">
              {job.licenseRequired}
            </span>
          )}
          {job.fieldOfficeSplit && (
            <span className="bg-white/10 text-gray-200 px-2 py-1 rounded-md font-medium">
              {job.fieldOfficeSplit}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleShare}
            className="min-h-[36px] flex items-center gap-1.5 px-3 py-1 bg-gray-800/90 hover:bg-gray-700 text-gray-200 hover:text-white rounded-lg text-xs font-semibold border border-gray-700 transition-all"
            title="Copy share link"
            aria-label={`Share ${job.title} job`}
          >
            {isCopied ? (
              <>
                <CheckIcon className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-400 font-bold">Copied!</span>
              </>
            ) : (
              <>
                <ShareIcon className="w-3.5 h-3.5 text-brand-accent" />
                <span>Share</span>
              </>
            )}
          </button>

          {trackedStatus ? (
            <select
              value={trackedStatus}
              onChange={(e) => {
                e.stopPropagation();
                onUpdateStatus?.(job.id, e.target.value as ApplicationStatus);
              }}
              onClick={(e) => e.stopPropagation()}
              className="min-h-[36px] bg-gray-800 text-xs text-white border border-gray-600 rounded-lg px-2 py-1"
            >
              <option value="Applied">Applied</option>
              <option value="Interviewing">Interviewing</option>
              <option value="Offer">Offer</option>
              <option value="Rejected">Rejected</option>
            </select>
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onApply(job);
              }}
              className="min-h-[36px] btn-gold-shimmer py-1.5 px-4 rounded-lg text-xs sm:text-sm font-extrabold whitespace-nowrap"
            >
              {job.imported ? 'Apply on original site' : 'Quick Apply'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export const JobList: React.FC<JobListProps> = (props) => {
  const trackedAppsMap = new Map(props.trackedApplications.map((app) => [app.jobId, app.status]));
  const [isListening, setIsListening] = useState(false);
  const [showFiltersMobile, setShowFiltersMobile] = useState(false);
  const [finderActive, setFinderActive] = useState(false);
  const recognitionRef = useRef<any>(null);

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);

  const toggleVoiceSearch = () => {
    if (!speechSupported) return;
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }
    const SpeechRecognitionCtor =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    const recognition = new SpeechRecognitionCtor();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        props.onSearchTermChange(transcript);
      }
      setIsListening(false);
    };
    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);
    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  };

  const activeFilterCount =
    (props.employmentType !== 'all' ? 1 : 0) +
    (props.experienceLevel !== 'all' ? 1 : 0) +
    (props.remoteFilter && props.remoteFilter !== 'all' ? 1 : 0) +
    (props.sourceFilter && props.sourceFilter !== 'all' ? 1 : 0) +
    (props.minSalaryFilter && props.minSalaryFilter > 0 ? 1 : 0);

  const clearAllFilters = () => {
    props.onSearchTermChange('');
    props.onEmploymentTypeChange('all');
    props.onExperienceLevelChange('all');
    props.onRemoteFilterChange?.('all');
    props.onSourceFilterChange?.('all');
    props.onMinSalaryFilterChange?.(0);
  };

  return (
    <div
      className="w-full h-full flex flex-col bg-brand-primary p-3 sm:p-4"
      role="region"
      aria-label="Job Listings"
    >
      <div className="flex-shrink-0 mb-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xl sm:text-2xl font-bold text-white">Surveying Jobs</h2>
          <div className="flex items-center gap-2">
            {props.isOffline && (
              <span className="text-xs font-bold text-amber-300 bg-amber-950/60 border border-amber-700/60 px-2.5 py-1 rounded-md whitespace-nowrap">
                Offline Cache
              </span>
            )}
            {props.onListJob && (
              <button
                type="button"
                onClick={props.onListJob}
                className="min-h-[36px] flex items-center gap-1.5 bg-brand-accent hover:bg-orange-400 text-black font-extrabold py-1.5 px-3 rounded-lg text-xs whitespace-nowrap"
              >
                <BriefcaseIcon className="w-3.5 h-3.5" /> List a Job
              </button>
            )}
            <button
              type="button"
              onClick={props.onCreateAlert}
              className="min-h-[36px] flex items-center gap-1.5 bg-gray-800 hover:bg-gray-700 text-white font-bold py-1.5 px-3 rounded-lg text-xs border border-gray-700 whitespace-nowrap"
              aria-label="Create job alert"
            >
              <BellIcon className="w-3.5 h-3.5 text-brand-accent" /> Save Alert
            </button>
          </div>
        </div>

        {props.isOffline && (
          <div className="px-3 py-2 rounded-lg bg-amber-950/40 border border-amber-700/50 text-amber-200 text-xs">
            Offline mode active — showing cached jobs from IndexedDB. Search and filters work offline.
          </div>
        )}

        {/* Single Unified Search Bar (Keyword + Voice + AI Smart Search + My Location) */}
        <div className="flex items-center w-full bg-gray-900 rounded-xl border border-gray-700 focus-within:border-brand-accent focus-within:ring-2 focus-within:ring-brand-accent/40 p-1 gap-1">
          <label htmlFor="job-search" className="sr-only">
            Search surveying jobs by title, company, license, or ask AI
          </label>
          <input
            id="job-search"
            type="text"
            placeholder={i18n.t('jobs.searchPlaceholder')}
            value={props.searchTerm}
            onChange={(e) => props.onSearchTermChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && props.searchTerm.trim() && props.onAISearch && !props.isOffline) {
                props.onAISearch(props.searchTerm);
              }
            }}
            className="flex-grow min-w-0 bg-transparent py-2.5 px-3 text-sm text-white placeholder-gray-400 focus:outline-none"
          />
          {props.searchTerm && (
            <button
              type="button"
              onClick={() => props.onSearchTermChange('')}
              aria-label="Clear search"
              className="p-2 text-gray-400 hover:text-white rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          {speechSupported && (
            <button
              type="button"
              onClick={toggleVoiceSearch}
              aria-label={isListening ? 'Stop voice search' : 'Voice search jobs'}
              title={isListening ? 'Listening...' : 'Voice Search'}
              className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg transition-colors ${
                isListening
                  ? 'bg-red-500/20 text-red-400 animate-pulse'
                  : 'text-gray-400 hover:text-white hover:bg-gray-800'
              }`}
            >
              {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
          )}
          <button
            type="button"
            onClick={props.onMyLocationClick}
            disabled={props.isLocating}
            aria-label="Use my current location"
            title="Jobs near me"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center text-gray-400 hover:text-white hover:bg-gray-800 rounded-lg"
          >
            {props.isLocating ? (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <LocationArrowIcon className="w-4 h-4" />
            )}
          </button>
          {props.onAISearch && !props.isOffline && (
            <button
              type="button"
              onClick={() => props.searchTerm.trim() && props.onAISearch?.(props.searchTerm)}
              disabled={props.isAISearching || !props.searchTerm.trim()}
              title="Run natural-language AI job filter"
              className="min-h-[38px] bg-brand-accent hover:bg-orange-400 disabled:opacity-40 text-black font-extrabold px-3 rounded-lg text-xs flex items-center gap-1 whitespace-nowrap"
            >
              {props.isAISearching ? (
                <div className="w-3.5 h-3.5 border-2 border-black border-t-transparent rounded-full animate-spin" />
              ) : (
                <SparkleIcon className="w-3.5 h-3.5" />
              )}
              <span>AI</span>
            </button>
          )}
        </div>

        {/* Directly Accessible Job Filters */}
        <div
          className={`${
            showFiltersMobile ? 'grid' : 'hidden sm:grid'
          } grid-cols-2 gap-2`}
        >
          <select
            aria-label="Filter by employment type"
            value={props.employmentType}
            onChange={(e) => props.onEmploymentTypeChange(e.target.value as any)}
            className="min-h-[38px] bg-gray-900 text-white rounded-lg px-2.5 py-1.5 border border-gray-700 text-xs focus:border-brand-accent focus:outline-none"
          >
            <option value="all">All Types</option>
            <option value="Full-time">Full-time</option>
            <option value="Part-time">Part-time</option>
            <option value="Contract">Contract</option>
            <option value="Internship">Internship</option>
          </select>

          <select
            aria-label="Filter by experience level"
            value={props.experienceLevel}
            onChange={(e) => props.onExperienceLevelChange(e.target.value as any)}
            className="min-h-[38px] bg-gray-900 text-white rounded-lg px-2.5 py-1.5 border border-gray-700 text-xs focus:border-brand-accent focus:outline-none"
          >
            <option value="all">All Experience</option>
            <option value="Entry">Entry Level</option>
            <option value="Mid">Mid Level</option>
            <option value="Senior">Senior Level</option>
            <option value="Principal">Principal / PLS</option>
          </select>

          {props.onRemoteFilterChange && (
            <select
              aria-label="Filter by work style"
              value={props.remoteFilter || 'all'}
              onChange={(e) => props.onRemoteFilterChange?.(e.target.value as any)}
              className="min-h-[38px] bg-gray-900 text-white rounded-lg px-2.5 py-1.5 border border-gray-700 text-xs focus:border-brand-accent focus:outline-none"
            >
              <option value="all">Any Work Style</option>
              <option value="remote">Remote</option>
              <option value="hybrid">Hybrid</option>
              <option value="onsite">On-site / Field</option>
            </select>
          )}

          {props.onSourceFilterChange && (
            <select
              aria-label="Filter by where the job was posted"
              value={props.sourceFilter || 'all'}
              onChange={(e) => props.onSourceFilterChange?.(e.target.value as any)}
              className="min-h-[38px] bg-gray-900 text-white rounded-lg px-2.5 py-1.5 border border-gray-700 text-xs focus:border-brand-accent focus:outline-none"
            >
              <option value="all">All Sources</option>
              <option value="members">Posted on Surveyor Scout</option>
              <option value="imported">Imported from job boards</option>
            </select>
          )}

          {props.onMinSalaryFilterChange && (
            <select
              aria-label="Filter by minimum salary"
              value={props.minSalaryFilter || 0}
              onChange={(e) => props.onMinSalaryFilterChange?.(Number(e.target.value))}
              className="min-h-[38px] bg-gray-900 text-white rounded-lg px-2.5 py-1.5 border border-gray-700 text-xs focus:border-brand-accent focus:outline-none"
            >
              <option value={0}>Any Salary</option>
              <option value={60000}>$60k+ / yr</option>
              <option value={80000}>$80k+ / yr</option>
              <option value={100000}>$100k+ / yr</option>
              <option value={120000}>$120k+ / yr</option>
            </select>
          )}
        </div>

        {/* Summary & Controls Strip */}
        <div className="flex flex-wrap justify-between items-center text-xs gap-2 pt-1">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowFiltersMobile(!showFiltersMobile)}
              aria-expanded={showFiltersMobile}
              className={`sm:hidden min-h-[44px] px-3 rounded-lg text-sm font-bold flex items-center gap-1.5 border ${
                activeFilterCount > 0
                  ? 'bg-brand-accent/15 border-brand-accent/40 text-brand-accent'
                  : 'bg-gray-800 border-gray-700 text-gray-200'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
              Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
            </button>
            <span className="text-gray-300 font-bold tabular-nums">
              {props.jobs.length} {props.jobs.length === 1 ? 'role' : 'roles'}
            </span>
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="min-h-[44px] md:min-h-0 text-brand-accent font-semibold hover:underline"
              >
                Clear ({activeFilterCount})
              </button>
            )}
            {props.isCalculatingAI && (
              <span className="flex items-center gap-1 text-brand-accent animate-pulse" role="status">
                <SparkleIcon className="w-3.5 h-3.5" /> Scoring...
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {props.canShowMap !== false && <button
              type="button"
              onClick={props.onToggleMap}
              className={`hidden md:flex min-h-[36px] items-center gap-1.5 font-bold py-1 px-3 rounded-lg text-xs transition-colors whitespace-nowrap ${
                props.isMapVisible
                  ? 'bg-brand-accent text-black hover:bg-orange-400'
                  : 'bg-gray-800 hover:bg-gray-700 text-white border border-gray-700'
              }`}
              aria-pressed={props.isMapVisible}
            >
              <MapIcon className="w-3.5 h-3.5" /> {props.isMapVisible ? 'Hide Map' : 'Show Map'}
            </button>}
            <select
              id="job-sort"
              aria-label="Sort jobs by"
              value={props.sortBy}
              onChange={(e) => props.onSortChange(e.target.value as any)}
              className="min-h-[44px] md:min-h-[36px] bg-gray-900 text-white rounded-lg px-2.5 py-1 border border-gray-700 text-xs focus:border-brand-accent focus:outline-none"
            >
              <option value="relevance">Relevance</option>
              <option value="date">Newest</option>
              {props.hasUserLocation && <option value="distance">Nearest</option>}
            </select>
          </div>
        </div>
      </div>

      <div className="flex-grow overflow-y-auto overflow-x-hidden space-y-3 pr-1 pb-24 lg:pb-4">
        <JobFinder onActiveChange={setFinderActive} />
        {finderActive ? null : props.jobs.length === 0 ? (
          <>
            {/* Partner backfill only matches keywords, so it stays out when other filters are set. */}
            {!props.isOffline && <BoardBackfill searchTerm={props.searchTerm} directCount={0} disabled={activeFilterCount > 0} />}
            <div data-scout-card className="text-center py-8 px-4 bg-gray-900/50 border border-dashed border-gray-700 rounded-xl">
              <JobBoardNotice filtered={!!props.searchTerm || activeFilterCount > 0} />
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                {props.onSaveSearch && (props.isSearchSaved ? (
                  <span className="min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-bold text-xs">
                    <CheckIcon className="w-3.5 h-3.5" /> Search saved
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={props.onSaveSearch}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-lg bg-brand-accent text-black font-bold text-xs"
                  >
                    <BellIcon className="w-3.5 h-3.5" /> Save this search
                  </button>
                ))}
                {(props.searchTerm || activeFilterCount > 0) && (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="min-h-[40px] px-4 rounded-lg bg-gray-800 border border-gray-700 text-white font-bold text-xs"
                  >
                    Reset filters
                  </button>
                )}
              </div>
              {props.isSearchSaved && (
                <div className="mt-3 flex justify-center">
                  <NotifyToggle label="Notify me when one is posted" />
                </div>
              )}
            </div>
            {props.fallbackJobs && props.fallbackJobs.length > 0 && (
              <>
                <h3 className="pt-2 text-xs font-bold uppercase tracking-wide text-gray-400">
                  {props.fallbackKind === 'nearest' ? 'Nearest openings' : props.fallbackKind === 'remote' ? 'Remote openings' : 'Latest openings'}
                </h3>
                {props.fallbackJobs.map((job) => (
                  <JobCard
                    key={job.id}
                    job={job}
                    onSelect={() => props.onJobSelect(job)}
                    onApply={props.onApply}
                    onViewCompany={props.onViewCompany}
                    trackedStatus={trackedAppsMap.get(job.id)}
                    sortBy={props.sortBy}
                    isHovered={job.id === props.hoveredJobId}
                    onHover={props.onJobHover}
                    onUpdateStatus={props.onUpdateStatus}
                    onUntrack={props.onUntrack}
                  />
                ))}
              </>
            )}
          </>
        ) : (
          <>
            {props.jobs.map((job) => (
              <JobCard
                key={job.id}
                job={job}
                onSelect={() => props.onJobSelect(job)}
                onApply={props.onApply}
                onViewCompany={props.onViewCompany}
                trackedStatus={trackedAppsMap.get(job.id)}
                sortBy={props.sortBy}
                isHovered={job.id === props.hoveredJobId}
                onHover={props.onJobHover}
                onUpdateStatus={props.onUpdateStatus}
                onUntrack={props.onUntrack}
              />
            ))}
            {/* Direct employer jobs first; partner listings only fill a thin result. */}
            {!props.isOffline && <BoardBackfill searchTerm={props.searchTerm} directCount={props.jobs.length} disabled={activeFilterCount > 0} />}
          </>
        )}
      </div>
    </div>
  );
};
