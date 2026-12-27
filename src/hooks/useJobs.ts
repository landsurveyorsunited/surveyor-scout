import { useState, useMemo, useEffect, useCallback } from 'react';
import { JobWithCompanyInfo, Location, Job, User, Company } from '../types.ts';
import { haversineDistance } from '../utils/haversine.ts';
import { cacheJobsInIndexedDB, getCachedJobsFromIndexedDB } from '../services/indexedDbUtils.ts';
import { useResume } from './useResume.ts';
import { resumeTerms, matchJob, resumeYears } from '../utils/jobMatch.ts';
import {api} from '../services/api.ts';
import { jobEmployerName } from '../utils/jobEmployer.ts';

/**
 * Extracts the minimum years of experience from a job description text.
 * Uses regex to find patterns like "5 years", "3-5 years", "5+ years", etc.
 */
/** Highest annual pay a salary string mentions ("$70,000–$90,000" → 90000, "$32/hr" → 66560, "$85k" → 85000), or null. */
const topOfPayRange = (text?: string): number | null => {
  if (!text) return null;
  const hourly = /hr|hour|\/h\b/i.test(text);
  const clean = text.replace(/,/g, '').replace(/401\s*\(?k\)?/gi, '');
  const dollar = clean.indexOf('$');
  // Numbers from the first "$" on ("$70000 - 90000"); without a "$", only "85k"-style amounts count.
  const nums = [...(dollar >= 0 ? clean.slice(dollar) : clean).matchAll(/(\d+(?:\.\d+)?)\s*(k)?\b/gi)]
    .filter((m) => dollar >= 0 || m[2])
    .map((m) => parseFloat(m[1]) * (m[2] ? 1000 : 1))
    .filter((n) => n > 0);
  if (!nums.length) return null;
  const top = Math.max(...nums);
  return hourly ? top * 2080 : top;
};

const extractExperienceYears =(description: string): number | null => {
  const text = description.toLowerCase();

  const rangeRegex = /(\d{1,2})\s*(?:to|-)\s*(\d{1,2})\s*years/;
  const rangeMatch = text.match(rangeRegex);
  if (rangeMatch) {
    return parseInt(rangeMatch[1], 10);
  }

  const minRegex = /(?:minimum|min|at least|(\d{1,2}\+))\s*(\d{1,2})\s*years/;
  const minMatch = text.match(minRegex);
  if (minMatch) {
    return parseInt(minMatch[1] || minMatch[2], 10);
  }

  const simpleRegex = /(\d{1,2})\s*years/;
  const simpleMatch = text.match(simpleRegex);
  if (simpleMatch) {
    return parseInt(simpleMatch[1], 10);
  }

  return null;
};

export const useJobs = (user: User | null, allCompanies: Company[]) => {
  const [boardJobs,setBoardJobs]=useState<JobWithCompanyInfo[]>([]);
  useEffect(()=>{
    let active=true;
    (async()=>{
      let after:string|null=null;const jobs:JobWithCompanyInfo[]=[];
      do{
        const result=await api(`/api/jobs?limit=200${after?'&after='+encodeURIComponent(after):''}`);
        jobs.push(...result.jobs);after=result.nextCursor;
        if(active)setBoardJobs([...jobs]);
      }while(active&&after);
    })().catch(e=>console.warn('Could not load job board',e));
    return()=>{active=false;};
  },[]);
  const [isOffline, setIsOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [cachedJobs, setCachedJobs] = useState<JobWithCompanyInfo[]>([]);
  const [isUsingOfflineCache, setIsUsingOfflineCache] = useState<boolean>(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [userLocation, setUserLocation] = useState<Location | null>(null);
  const [sortBy, setSortBy] = useState<'relevance' | 'date' | 'distance'>('relevance');
  const [employmentTypeFilter, setEmploymentTypeFilter] = useState<'all' | Job['employmentType']>('all');
  const [experienceLevelFilter, setExperienceLevelFilter] = useState<'all' | Job['experienceLevel']>('all');
  const [remoteFilter, setRemoteFilter] = useState<'all' | 'remote' | 'hybrid' | 'onsite'>('all');
  const [minSalaryFilter, setMinSalaryFilter] = useState<number>(0);
  const [sourceFilter, setSourceFilter] = useState<'all' | 'members' | 'imported'>('all');
  const [resume] = useResume();
  const terms = useMemo(() => resumeTerms(resume), [resume]);
  const years = useMemo(() => resumeYears(resume) ?? user?.experienceYears, [resume, user?.experienceYears]);

  // Compute live jobs from companies
  const liveJobs = useMemo((): JobWithCompanyInfo[] => {
    // Closed and paused jobs stay in the employer's dashboard but leave the public board.
    const hydrated = allCompanies.filter(company => !company.isPendingApproval).flatMap((company) =>
      company.jobs.filter((job) => job.status === 'active' && (!job.expiresAt || Date.parse(job.expiresAt) > Date.now())).map((job) => ({
        ...job,
        companyId: company.id,
        companyName: jobEmployerName(job, company.name),
        companyLocation: company.location,
        companyRating: job.postedByAgency ? 0 : company.rating,
        companyReviewCount: job.postedByAgency ? 0 : company.reviewCount,
      }))
    );
    const map=new Map(boardJobs.map(j=>{
      const c=allCompanies.find(c=>c.id===j.companyId);
      return [j.id,c?{...j,companyName:jobEmployerName(j,c.name),companyLocation:c.location,companyRating:j.postedByAgency?0:c.rating,companyReviewCount:j.postedByAgency?0:c.reviewCount}:j];
    }));
    for(const job of hydrated)map.set(job.id,job);
    return [...map.values()];
  }, [allCompanies,boardJobs]);

  // Monitor online/offline state and hydrate cached jobs from IndexedDB
  useEffect(() => {
    let isMounted = true;

    const loadFromIndexedDB = async () => {
      const stored = await getCachedJobsFromIndexedDB();
      if (isMounted && stored && stored.length > 0) {
        setCachedJobs(stored);
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          setIsUsingOfflineCache(true);
        }
      }
    };

    loadFromIndexedDB();

    const handleOnline = () => {
      setIsOffline(false);
      setIsUsingOfflineCache(false);
    };

    const handleOffline = () => {
      setIsOffline(true);
      loadFromIndexedDB();
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
    }

    return () => {
      isMounted = false;
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      }
    };
  }, []);

  // Persist live jobs into IndexedDB whenever online and jobs are available
  useEffect(() => {
    if (!isOffline) {
      cacheJobsInIndexedDB(liveJobs);
      setIsUsingOfflineCache(false);
    }
  }, [liveJobs, isOffline]);

  // Prefer IndexedDB cached jobs when offline (or if liveJobs is empty)
  const allJobs = useMemo((): JobWithCompanyInfo[] => {
    if (isOffline && cachedJobs.length > 0) {
      return cachedJobs.filter((job) => job.status === 'active' && (!job.expiresAt || Date.parse(job.expiresAt) > Date.now()));
    }
    return liveJobs;
  }, [isOffline, liveJobs, cachedJobs]);

  const filteredAndSortedJobs = useMemo(() => {
    const lowerSearchTerm = searchTerm.toLowerCase().trim();
    let filtered = allJobs.map((job) => ({ ...job, matchedTerms: matchJob(terms, job) })).filter(
      (job) =>
        !lowerSearchTerm ||
        job.title.toLowerCase().includes(lowerSearchTerm) ||
        job.description.toLowerCase().includes(lowerSearchTerm) ||
        job.companyName.toLowerCase().includes(lowerSearchTerm) ||
        job.location.toLowerCase().includes(lowerSearchTerm)
    );

    if (sourceFilter === 'members') filtered = filtered.filter((job) => !job.imported);
    else if (sourceFilter === 'imported') filtered = filtered.filter((job) => job.imported);

    if (employmentTypeFilter !== 'all') {
      filtered = filtered.filter((job) => job.employmentType === employmentTypeFilter);
    }

    if (experienceLevelFilter !== 'all') {
      filtered = filtered.filter((job) => job.experienceLevel === experienceLevelFilter);
    }

    if (remoteFilter === 'remote') {
      filtered = filtered.filter((job) => job.isRemote || job.location.toLowerCase().includes('remote'));
    } else if (remoteFilter === 'hybrid') {
      filtered = filtered.filter((job) => job.isHybrid || job.location.toLowerCase().includes('hybrid'));
    } else if (remoteFilter === 'onsite') {
      filtered = filtered.filter(
        (job) =>
          !job.isRemote &&
          !job.isHybrid &&
          !job.location.toLowerCase().includes('remote') &&
          !job.location.toLowerCase().includes('hybrid')
      );
    }

    if (minSalaryFilter > 0) {
      filtered = filtered.filter((job) => {
        const field = job.maxSalary || job.minSalary;
        // Structured pay under $1,000 is an hourly rate; annualize it like the text parser does.
        const top = field ? (field < 1000 ? field * 2080 : field) : topOfPayRange(job.salaryRange);
        return top != null && top >= minSalaryFilter;
      });
    }

    if (sortBy === 'date') {
      filtered.sort((a, b) => new Date(b.postedDate).getTime() - new Date(a.postedDate).getTime());
    } else if (sortBy === 'distance' && userLocation) {
      filtered.sort((a, b) => {
        const distA = haversineDistance(userLocation, a.companyLocation);
        const distB = haversineDistance(userLocation, b.companyLocation);
        return distA - distB;
      });
    } else if (sortBy === 'relevance') {
      const scoredJobs = filtered.map((job) => {
        let score = 0;

        if (lowerSearchTerm) {
          if (job.title.toLowerCase().includes(lowerSearchTerm)) score += 30;
          if (job.companyName.toLowerCase().includes(lowerSearchTerm)) score += 15;
          if (job.description.toLowerCase().includes(lowerSearchTerm)) score += 5;
        }

        const reputationScore = (job.companyRating || 0) * Math.log10((job.companyReviewCount || 0) + 1);
        score += reputationScore * 2;

        // Posts that say what they pay rank above ones that don't.
        if (job.maxSalary || job.minSalary || topOfPayRange(job.salaryRange) != null) score += 10;

        const requiredExp = extractExperienceYears(job.description);
        if (requiredExp !== null && years !== undefined) {
          // Meeting the requirement counts fully; falling short costs more than being over.
          const gap = years - requiredExp;
          score += gap >= 0 ? Math.max(6, 15 - gap) : Math.max(0, 15 + gap * 4);
        }

        // Each skill, license, piece of equipment or software from the résumé the job mentions.
        score += job.matchedTerms.length * 8;

        return { ...job, relevanceScore: Math.round(score) };
      });

      filtered = scoredJobs.sort((a, b) => (b.relevanceScore || 0) - (a.relevanceScore || 0));
    }

    return filtered;
  }, [
    allJobs,
    searchTerm,
    sortBy,
    userLocation,
    employmentTypeFilter,
    experienceLevelFilter,
    remoteFilter,
    minSalaryFilter,
    sourceFilter,
    terms,
    years,
  ]);

  // When nothing matches, the board offers the nearest openings (or remote ones) instead of a dead end.
  const fallback = useMemo((): { kind: 'nearest' | 'remote' | 'newest'; jobs: JobWithCompanyInfo[] } => {
    if (filteredAndSortedJobs.length || !allJobs.length) return { kind: 'newest', jobs: [] };
    const withMatches = (list: JobWithCompanyInfo[]) => list.slice(0, 5).map((job) => ({ ...job, matchedTerms: matchJob(terms, job) }));
    const located = userLocation ? allJobs.filter((j) => j.companyLocation && Number.isFinite(j.companyLocation.lat) && Number.isFinite(j.companyLocation.lng)) : [];
    if (userLocation && located.length) {
      return { kind: 'nearest', jobs: withMatches([...located].sort((a, b) => haversineDistance(userLocation, a.companyLocation) - haversineDistance(userLocation, b.companyLocation))) };
    }
    const remote = allJobs.filter((j) => j.isRemote || j.location.toLowerCase().includes('remote'));
    if (remote.length) return { kind: 'remote', jobs: withMatches(remote) };
    return { kind: 'newest', jobs: withMatches([...allJobs].sort((a, b) => new Date(b.postedDate).getTime() - new Date(a.postedDate).getTime())) };
  }, [filteredAndSortedJobs.length, allJobs, userLocation, terms]);

  return {
    jobs: filteredAndSortedJobs,
    fallbackJobs: fallback.jobs,
    fallbackKind: fallback.kind,
    hasResumeTerms: terms.length > 0,
    allJobs,
    isOffline,
    isUsingOfflineCache,
    searchTerm,
    setSearchTerm,
    userLocation,
    setUserLocation,
    sortBy,
    setSortBy,
    employmentTypeFilter,
    setEmploymentTypeFilter,
    experienceLevelFilter,
    setExperienceLevelFilter,
    remoteFilter,
    setRemoteFilter,
    minSalaryFilter,
    setMinSalaryFilter,
    sourceFilter,
    setSourceFilter,
  };
};
