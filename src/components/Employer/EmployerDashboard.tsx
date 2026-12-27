import { Link } from 'react-router-dom';
import React, { useState, useEffect, useMemo } from 'react';
import {
  Company,
  User,
  Job,
  ContactMessage,
  StoredApplication,
  ApplicationStatus,
} from '../../types.ts';
import { contactService } from '../../services/contactService.ts';
import { applicationService } from '../../services/applicationService.ts';
import { MessageDialog } from '../Career/MessageDialog.tsx';
import { jobService } from '../../services/jobService.ts';
import { api } from '../../services/api.ts';
import { companies as companyCache, notifyCompaniesChanged } from '../../services/database.ts';
import { companyService } from '../../services/companyService.ts';
import { ownerService, OwnerFeedItem } from '../../services/ownerService.ts';
import { OwnerActivity } from './OwnerActivity.tsx';
import { OwnerRequests } from './OwnerRequests.tsx';
import { NotifyToggle } from '../NotifyToggle.tsx';
import {FirmManagement,FirmAnalytics,TeamInvitations} from './FirmManagement.tsx';
import {PipelineTools,ApplicationTimeline,pipelineOptions} from './PipelineTools.tsx';
import {
  BriefcaseIcon,
  MailIcon,
  PhoneIcon,
  StarIcon,
  PlusIcon,
  TrashIcon,
  CheckCircle2Icon,
  CheckBadgeIcon,
  UserCircleIcon,
  ArrowDownTrayIcon,
  MapPinIcon,
  GlobeIcon,
  ShieldCheckIcon,
} from '../icons.tsx';

interface EmployerDashboardProps {
  user: User | null;
  company: Company | null;
  allCompanies?: Company[];
  onDataChange?: () => void;
  onPostJob?: () => void;
  onClaimCompany?: (company: Company) => void;
  onAddListing?: () => void;
  onViewPublicProfile?: (company: Company) => void;
  onOpenTalentSearch?: () => void;
  /** Inside the company hub (/org): show only this section, without the header and tab bar. */
  embed?: HubTab;
  /** Inside the hub: open one of the hub's tabs (home, leads, hiring, reviews…). */
  onHubTab?: (tab: string) => void;
}

export type HubTab = 'overview' | 'leads' | 'jobs' | 'applicants' | 'profile' | 'team';

function formatResumePreview(app: StoredApplication): string {
  if (!app.resumeText) return 'No text preview available. Use the Download button above to inspect the attached file.';
  try {
    const parsed = JSON.parse(app.resumeText);
    const lines: string[] = [];
    if (parsed.fullName) lines.push(parsed.fullName);
    if (parsed.email || parsed.phone) lines.push([parsed.email, parsed.phone].filter(Boolean).join(' • '));
    if (parsed.summary) lines.push(`\nSummary:\n${parsed.summary}`);
    if (Array.isArray(parsed.experience) && parsed.experience.length) {
      lines.push(
        '\nExperience:\n' +
          parsed.experience
            .map((e: any) => `• ${e.title || e.role || ''} — ${e.company || ''} (${e.dates || ''})\n  ${e.description || ''}`)
            .join('\n')
      );
    }
    if (Array.isArray(parsed.skills) && parsed.skills.length) {
      lines.push(`\nSkills: ${parsed.skills.join(', ')}`);
    }
    if (Array.isArray(parsed.certifications) && parsed.certifications.length) {
      lines.push(`Certifications: ${parsed.certifications.join(', ')}`);
    }
    return lines.join('\n') || app.resumeText;
  } catch {
    return app.resumeText;
  }
}

export const EmployerDashboard: React.FC<EmployerDashboardProps> = ({
  user,
  company,
  allCompanies = [],
  onDataChange,
  onPostJob,
  onClaimCompany,
  onAddListing,
  onViewPublicProfile,
  onOpenTalentSearch,
  embed,
  onHubTab,
}) => {
  const [tabState, setActiveTab] = useState<HubTab>(embed || 'overview');
  const activeTab: HubTab = embed || tabState;
  const [interviewDraft, setInterviewDraft] = useState('');
  const [messagingApp, setMessagingApp] = useState<StoredApplication | null>(null);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [applications, setApplications] = useState<StoredApplication[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [feed, setFeed] = useState<OwnerFeedItem[]>([]);
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const [importPreference, setImportPreference] = useState<Company['allowImportedJobs']>(company?.allowImportedJobs || 'ask');
  const reportError = (error: any) => setSaveError(error?.message || 'Could not save. Please try again.');

  // Onboarding claim search
  const [claimSearch, setClaimSearch] = useState('');

  // ATS filters & selected applicant
  const [atsJobFilter, setAtsJobFilter] = useState<string>('all');
  const [atsStageFilter, setAtsStageFilter] = useState<'all' | ApplicationStatus>('all');
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  // Inline Job Creator state
  const [showJobForm, setShowJobForm] = useState(false);
  const [jobFormError, setJobFormError] = useState<{ error: string; problems: string[] } | null>(null);
  const [jobForm, setJobForm] = useState({
    title: '',
    location: company ? `${company.address.city}, ${company.address.state}` : '',
    salaryRange: '$80,000 - $110,000',
    employmentType: 'Full-time' as Job['employmentType'],
    experienceLevel: 'Mid' as Job['experienceLevel'],
    licenseRequired: 'None' as NonNullable<Job['licenseRequired']>,
    fieldOfficeSplit: 'Hybrid' as NonNullable<Job['fieldOfficeSplit']>,
    travelPercentage: 'Up to 25%',
    equipmentStack: 'Trimble R12i, AutoCAD Civil 3D, TBC',
    description: '',
  });

  // Profile editor state
  const [profileForm, setProfileForm] = useState({
    tagline: company?.tagline || '',
    contactPerson: company?.contactPerson || '',
    phone: company?.phone || '',
    email: company?.email || '',
    website: company?.website || '',
    yearsInBusiness: company?.yearsInBusiness?.toString() || '',
    services: company?.services?.join(', ') || '',
    certifications: company?.certifications?.join(', ') || '',
    availability: company?.availability || 'available',
  });

  const flashBanner = (msg: string) => {
    setStatusBanner(msg);
    setTimeout(() => setStatusBanner(null), 3200);
  };

  useEffect(() => {
    if (!company) return;
    setProfileForm({
      tagline: company.tagline || '',
      contactPerson: company.contactPerson || '',
      phone: company.phone || '',
      email: company.email || '',
      website: company.website || '',
      yearsInBusiness: company.yearsInBusiness?.toString() || '',
      services: company.services?.join(', ') || '',
      certifications: company.certifications?.join(', ') || '',
      availability: company.availability || 'available',
    });
    setImportPreference(company.allowImportedJobs || 'ask');
    setJobForm((prev) => ({
      ...prev,
      location: prev.location || `${company.address.city}, ${company.address.state}`,
    }));
  }, [company?.id]);

  const loadEmployerData = async () => {
    if (!company) return;
    setIsLoadingData(true);
    try {
      const [inbox, apps, updates] = await Promise.all([
        contactService.getMessages(company.id),
        applicationService.getApplicationsByCompany(company.id, company.name),
        ownerService.feed(company.id),
      ]);
      setMessages(inbox.filter(m => m.status !== 'archived').map(m => {
        const item = updates.find(i => i.id === `lead:${m.id}`);
        return item && (m.status === 'unread' || m.status === 'read') ? { ...m, status: item.read ? 'read' as const : 'unread' as const } : m;
      }));
      setFeed(updates);
      setApplications(apps);
      if (apps.length > 0 && !selectedAppId) {
        setSelectedAppId(apps[0].id);
        setNoteDraft(apps[0].employerNotes || '');
      }
    } catch (error) { reportError(error); } finally {
      setIsLoadingData(false);
    }
  };

  useEffect(() => {
    setMessages([]);
    setFeed([]);
    setApplications([]);
    loadEmployerData();
    const timer = setInterval(() => { if (!document.hidden) loadEmployerData(); }, 60000);
    return () => clearInterval(timer);
  }, [company?.id]);

  const matchingClaimCompanies = useMemo(() => {
    const q = claimSearch.trim().toLowerCase();
    const unclaimed = allCompanies.filter((c) => !c.claimedByUserId);
    if (!q) return unclaimed.slice(0, 8);
    return unclaimed
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.address.city.toLowerCase().includes(q) ||
          c.address.state.toLowerCase().includes(q)
      )
      .slice(0, 10);
  }, [allCompanies, claimSearch]);

  const filteredApplications = useMemo(() => {
    return applications.filter((a) => {
      if (atsJobFilter !== 'all' && a.jobId !== atsJobFilter) return false;
      if (atsStageFilter !== 'all' && a.status !== atsStageFilter) return false;
      return true;
    });
  }, [applications, atsJobFilter, atsStageFilter]);

  const selectedApplication = useMemo(
    () => applications.find((a) => a.id === selectedAppId) || filteredApplications[0] || null,
    [applications, filteredApplications, selectedAppId]
  );

  // Onboarding View if owner hasn't claimed/created a company yet
  if (!company) {
    return (
      <div className="max-w-5xl mx-auto p-4 sm:p-6 pb-24 lg:pb-10 space-y-6">
        {user&&<TeamInvitations/>}
        <div className="bg-brand-secondary border border-white/10 rounded-2xl p-6 sm:p-8">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-brand-accent mb-2">
            <ShieldCheckIcon className="w-4 h-4" /> Employer Command Center
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-white">
            Set Up Your Surveying Firm Hub
          </h2>
          <p className="text-sm text-gray-300 mt-2 max-w-2xl">
            Claim your existing directory listing or add a new surveying firm to unlock your client leads inbox, post surveying jobs, manage applicants, and invite verified talent.
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            {onAddListing && (
              <button
                type="button"
                onClick={onAddListing}
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-brand-accent hover:bg-orange-400 text-black font-extrabold text-sm flex items-center gap-2"
              >
                <PlusIcon className="w-4 h-4" /> Create New Surveying Firm
              </button>
            )}
            {onPostJob && (
              <button
                type="button"
                onClick={onPostJob}
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-white font-bold text-sm border border-gray-700 flex items-center gap-2"
              >
                <BriefcaseIcon className="w-4 h-4 text-brand-accent" /> Post a Job Directly
              </button>
            )}
          </div>
        </div>

        <div className="bg-brand-secondary border border-white/10 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-white">Already Listed in Our Directory?</h3>
              <p className="text-xs text-gray-400">Search below and claim ownership in under 30 seconds.</p>
            </div>
            <input
              type="text"
              value={claimSearch}
              onChange={(e) => setClaimSearch(e.target.value)}
              placeholder="Search firm name, city, or state..."
              className="w-full sm:w-72 min-h-[44px] bg-gray-900 border border-gray-700 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-brand-accent"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {matchingClaimCompanies.map((c) => (
              <div
                key={c.id}
                className="p-4 rounded-xl bg-gray-900/70 border border-gray-800 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="font-bold text-white text-sm truncate">{c.name}</p>
                  <p className="text-xs text-gray-400 flex items-center gap-1 mt-0.5">
                    <MapPinIcon className="w-3 h-3" /> {c.address.city}, {c.address.state}
                  </p>
                </div>
                {onClaimCompany && (
                  <button
                    type="button"
                    onClick={() => onClaimCompany(c)}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-brand-accent/15 hover:bg-brand-accent text-brand-accent hover:text-black border border-brand-accent/40 font-bold text-xs whitespace-nowrap transition-colors"
                  >
                    Claim Firm
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const managedJobs = company.jobs.map(job => {
    const update = feed.find(item => item.type === 'import' && item.entityId === job.id);
    return update ? { ...job, status: update.status as Job['status'] } : job;
  });
  const activeJobs = managedJobs.filter((j) => j.status === 'active' && (!j.expiresAt || Date.parse(j.expiresAt) > Date.now()));
  const unreadLeads = messages.filter((m) => m.status === 'unread').length;

  const handleMarkLeadRead = async (id: string) => {
    try {
    await contactService.markAsRead(id);
    if (feed.some(i => i.id === `lead:${id}`)) await ownerService.markRead(company.id, `lead:${id}`);
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, status: 'read' } : m)));
    await loadEmployerData();
    } catch (error) { reportError(error); }
  };

  const handleDeleteLead = async (id: string) => {
    try {
    await contactService.archiveMessage(id);
    setMessages((prev) => prev.filter((m) => m.id !== id));
    setFeed(prev => prev.filter(i => i.id !== `lead:${id}`));
    flashBanner('Lead archived.');
    } catch (error) { reportError(error); }
  };

  const handleCreateInlineJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jobForm.title.trim() || !jobForm.description.trim()) return;
    const generatedSlug = jobForm.title
      .trim()
      .toLowerCase()
      .replace(/[^\w\s-]/g, '')
      .replace(/\s+/g, '-');
    if (saving) return;
    setSaving(true);
    setJobFormError(null);
    const jobData = {
      title: jobForm.title.trim(),
      location: jobForm.location.trim() || `${company.address.city}, ${company.address.state}`,
      salaryRange: jobForm.salaryRange.trim() || 'Competitive',
      employmentType: jobForm.employmentType,
      experienceLevel: jobForm.experienceLevel,
      licenseRequired: jobForm.licenseRequired,
      fieldOfficeSplit: jobForm.fieldOfficeSplit,
      travelPercentage: jobForm.travelPercentage.trim(),
      equipmentStack: jobForm.equipmentStack
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      description: jobForm.description.trim(),
      slug: `${generatedSlug}-${Date.now()}`,
      status: 'active' as const,
    };
    // Posted directly (not via jobService.addJob) so a 422 review refusal keeps its full problem list.
    let saved: Job | null = null;
    try {
      saved = (await api<{ job: Job }>(`/api/companies/${encodeURIComponent(company.id)}/jobs`, { body: jobData })).job;
      const cached = companyCache.find((c) => c.id === company.id);
      if (cached) { cached.jobs = [saved, ...cached.jobs]; notifyCompaniesChanged(); }
    } catch (error: any) {
      const problems: string[] = Array.isArray(error?.details?.problems) ? error.details.problems : [];
      setJobFormError({ error: error?.message || 'Could not publish the job.', problems: problems.filter((p) => p && p !== error?.message) });
    } finally { setSaving(false); }
    if (!saved) return;
    setShowJobForm(false);
    setJobForm((prev) => ({ ...prev, title: '', description: '' }));
    onDataChange?.();
    flashBanner('New surveying role published and saved!');
  };

  const handleToggleJobPause = async (job: Job) => {
    const nextStatus = job.status === 'paused' ? 'active' : 'paused';
    if (!(await jobService.updateJob(company.id, job.id, { status: nextStatus }))) return;
    onDataChange?.();
    flashBanner(nextStatus === 'paused' ? `Paused "${job.title}".` : `Re-activated "${job.title}".`);
  };

  const handleDeleteJob = async (jobId: string, title: string) => {
    if (!(await jobService.removeJob(company.id, jobId))) return;
    onDataChange?.();
    flashBanner(`Removed job "${title}".`);
  };

  const handleUpdateStage = async (app: StoredApplication, nextStage: ApplicationStatus) => {
    try {
    await applicationService.updateApplicationStage(app.id, nextStage, noteDraft);
    setApplications((prev) =>
      prev.map((a) =>
        a.id === app.id ? { ...a, status: nextStage, employerNotes: noteDraft, updatedAt: new Date().toISOString() } : a
      )
    );
    flashBanner(`Updated ${app.applicantName} to "${nextStage}" — synced to candidate.`);
    } catch (error) { reportError(error); }
  };

  const toLocalInput = (iso?: string) => {
    if (!iso || isNaN(Date.parse(iso))) return '';
    const d = new Date(iso);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  };
  const handleScheduleInterview = async (app: StoredApplication, clear = false) => {
    try {
    const when = clear || !interviewDraft ? '' : new Date(interviewDraft).toISOString();
    const label = when ? new Date(when).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short', timeZoneName: 'short' } as Intl.DateTimeFormatOptions) : '';
    const status: ApplicationStatus = when && app.status === 'Screening' ? 'Interviewing' : app.status;
    await applicationService.updateApplicationStage(app.id, status, noteDraft, when, label);
    setApplications((prev) => prev.map((a) => (a.id === app.id ? { ...a, status, interviewDate: when || undefined, updatedAt: new Date().toISOString() } : a)));
    if (clear) setInterviewDraft('');
    flashBanner(when ? `Interview with ${app.applicantName} saved for ${label}.` : 'Interview cleared.');
    } catch (error) { reportError(error); }
  };

  const handleSaveNotes = async (app: StoredApplication) => {
    try {
    await applicationService.updateApplicationStage(app.id, app.status, noteDraft);
    setApplications((prev) =>
      prev.map((a) => (a.id === app.id ? { ...a, employerNotes: noteDraft, updatedAt: new Date().toISOString() } : a))
    );
    flashBanner('Saved hiring manager notes.');
    } catch (error) { reportError(error); }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setSaveError('');
    try {
    const updates: Partial<Company> = {
      allowImportedJobs: importPreference,
      tagline: profileForm.tagline.trim(),
      contactPerson: profileForm.contactPerson.trim(),
      phone: profileForm.phone.trim(),
      email: profileForm.email.trim(),
      website: profileForm.website.trim(),
      yearsInBusiness: profileForm.yearsInBusiness ? parseInt(profileForm.yearsInBusiness, 10) : company.yearsInBusiness,
      services: profileForm.services
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      certifications: profileForm.certifications
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      availability: profileForm.availability as Company['availability'],
    };
    const saved = await companyService.updateCompany(company.id, updates);
    if (!saved) throw new Error('Firm not found. Refresh and try again.');
    onDataChange?.();
    flashBanner('Firm profile updated and persisted!');
    } catch (error) { reportError(error); } finally { setSaving(false); }
  };

  const stageStyles: Record<ApplicationStatus, string> = {
    Screening: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
    Hired: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    Withdrawn: 'bg-gray-500/20 text-gray-300 border-gray-500/40',
    Applied: 'bg-blue-500/20 text-blue-300 border-blue-500/40',
    Interviewing: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    Offer: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    Rejected: 'bg-red-500/20 text-red-300 border-red-500/40',
  };

  return (
    <div className={embed ? 'space-y-6' : 'max-w-7xl mx-auto p-4 sm:p-6 pb-24 lg:pb-10 space-y-6'}>
      {!embed && <>
      {/* Header Bar */}
      <div className="bg-brand-secondary border border-white/10 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-2xl sm:text-3xl font-black text-white truncate">{company.name}</h2>
            {company.isVerified && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-blue-500/20 border border-blue-500/30 text-blue-300 text-xs font-bold">
                <CheckBadgeIcon className="w-3.5 h-3.5" /> Verified Firm
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-gray-400 mt-1">
            Employer Command Center &bull; {company.address.city}, {company.address.state}
            {user?.name ? ` • Signed in as ${user.name}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/post-job?firm=${encodeURIComponent(company.id)}`}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-brand-accent hover:bg-orange-400 text-black font-extrabold text-xs sm:text-sm flex items-center gap-1.5 whitespace-nowrap"
          >
            <PlusIcon className="w-4 h-4" /> Post a job
          </Link>
          <Link
            to={`/org?firm=${encodeURIComponent(company.id)}`}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-gray-800 hover:bg-gray-700 text-white font-bold text-xs sm:text-sm border border-gray-700 whitespace-nowrap inline-flex items-center"
          >
            Offices, areas &amp; credentials
          </Link>
          {onOpenTalentSearch && (
            <button
              type="button"
              onClick={onOpenTalentSearch}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-gray-800 hover:bg-gray-700 text-white font-bold text-xs sm:text-sm border border-gray-700 whitespace-nowrap"
            >
              Browse Talent
            </button>
          )}
          {onViewPublicProfile && (
            <button
              type="button"
              onClick={() => onViewPublicProfile(company)}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-200 font-semibold text-xs sm:text-sm border border-gray-700 whitespace-nowrap"
            >
              Public Profile
            </button>
          )}
        </div>
      </div>

      </>}
      {statusBanner && (
        <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-sm font-semibold flex items-center gap-2">
          <CheckCircle2Icon className="w-5 h-5 shrink-0" />
          <span>{statusBanner}</span>
        </div>
      )}
      {saveError && <p role="alert" className="p-3 rounded-xl bg-red-900/30 text-red-300">{saveError}</p>}
      {!embed && <>
      <NotifyToggle label="Notify me about firm updates" />
      <TeamInvitations/>
      {allCompanies.filter(c=>(user as any)?.ownedCompanyIds?.includes(c.id)).length>1&&<select aria-label="Managed firm" className="bg-gray-900 text-white border border-gray-700 p-2 rounded-lg" value={company.id} onChange={e=>window.location.assign('/employer?firm='+encodeURIComponent(e.target.value))}>
        {allCompanies.filter(c=>(user as any)?.ownedCompanyIds?.includes(c.id)).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
      </select>}

      {/* Navigation Tabs */}
      <div className="flex overflow-x-auto gap-2 border-b border-gray-800 pb-3 no-scrollbar">
        {(
          [
            { id: 'overview', label: 'Overview' },
            { id: 'leads', label: `Leads Inbox${unreadLeads > 0 ? ` (${unreadLeads})` : ''}` },
            { id: 'jobs', label: `Jobs Manager (${company.jobs.length})` },
            { id: 'applicants', label: `Applicants ATS (${applications.length})` },
            { id: 'profile', label: 'Firm Profile' },
            { id: 'team', label: 'Team & History' },
          ] as const
        ).filter(tab=>tab.id==='overview'||tab.id==='team'||!company.capabilities||company.capabilities.includes(tab.id==='profile'?'profile':tab.id)).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-colors ${
              activeTab === tab.id
                ? 'bg-brand-accent text-black'
                : 'bg-gray-900 text-gray-300 hover:text-white border border-gray-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      </>}
      {activeTab==='team'&&<FirmManagement company={company} onChange={onDataChange}/>}

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {!embed && company.capabilities?.includes('stats')&&<FirmAnalytics companyId={company.id}/>}
          {!embed && <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-brand-secondary border border-gray-800 rounded-2xl p-5">
              <p className="text-xs font-bold uppercase tracking-wider text-gray-400">Active Jobs</p>
              <p className="text-3xl font-black text-white mt-2 tabular-nums">{activeJobs.length}</p>
              <p className="text-xs text-gray-400 mt-1">{company.jobs.length} total roles listed</p>
            </div>
            <div className="bg-brand-secondary border border-gray-800 rounded-2xl p-5">
              <p className="text-xs font-bold uppercase tracking-wider text-gray-400">Total Applicants</p>
              <p className="text-3xl font-black text-brand-accent mt-2 tabular-nums">{applications.length}</p>
              <p className="text-xs text-gray-400 mt-1">
                {applications.filter((a) => a.status === 'Interviewing').length} interviewing
              </p>
            </div>
            <div className="bg-brand-secondary border border-gray-800 rounded-2xl p-5">
              <p className="text-xs font-bold uppercase tracking-wider text-gray-400">Unread Client Leads</p>
              <p className="text-3xl font-black text-emerald-400 mt-2 tabular-nums">{unreadLeads}</p>
              <p className="text-xs text-gray-400 mt-1">{messages.length} total quote inquiries</p>
            </div>
            <div className="bg-brand-secondary border border-gray-800 rounded-2xl p-5">
              <p className="text-xs font-bold uppercase tracking-wider text-gray-400">Directory Rating</p>
              <p className="text-3xl font-black text-amber-400 mt-2 tabular-nums flex items-center gap-1.5">
                {company.reviewCount > 0 ? (<>{company.rating.toFixed(1)} <StarIcon className="w-6 h-6 fill-amber-400" /></>) : '—'}
              </p>
              <p className="text-xs text-gray-400 mt-1 tabular-nums">{company.reviewCount} reviews</p>
            </div>
          </div>}

          <OwnerActivity items={feed} onRead={async (item, read) => {
            try {
              await ownerService.markRead(company.id, item.id, read);
              setFeed(prev => prev.map(i => i.id === item.id ? { ...i, read } : i));
              if (item.type === 'lead') setMessages(prev => prev.map(m => m.id === item.entityId ? { ...m, status: read ? 'read' : 'unread' } : m));
            } catch (error) { reportError(error); }
          }} onOpen={(item) => {
            if (embed) {
              onHubTab?.(item.type === 'applicant' || item.type === 'import' ? 'hiring' : item.type === 'review' ? 'reviews' : 'leads');
              return;
            }
            if (item.type === 'applicant') { setSelectedAppId(item.entityId); setActiveTab('applicants'); }
            else if (item.type === 'import') setActiveTab('jobs');
            else if (item.type === 'review') onViewPublicProfile?.(company);
            else setActiveTab('leads');
          }} />
        </div>
      )}

      {/* TAB 2: LEADS INBOX */}
      {activeTab === 'leads' && (
        <div className="space-y-4">
          <OwnerRequests items={feed.filter(i => i.type === 'quote' || i.type === 'appointment')} onChange={loadEmployerData} onError={reportError} />
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-white">Client Quote &amp; Contact Inquiries</h3>
            <button
              type="button"
              onClick={loadEmployerData}
              className="min-h-[40px] px-3 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-xs font-bold text-gray-200 border border-gray-700"
            >
              {isLoadingData ? 'Refreshing...' : 'Refresh Inbox'}
            </button>
          </div>
          {messages.length === 0 ? (
            <div className="bg-brand-secondary border border-dashed border-gray-700 rounded-2xl p-10 text-center">
              <MailIcon className="w-10 h-10 text-gray-600 mx-auto mb-3" />
              <p className="text-white font-bold">Your Leads Inbox is Empty</p>
              <p className="text-xs text-gray-400 mt-1">
                When property owners, developers, or engineers contact {company.name}, their project details show up here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`p-5 rounded-2xl border ${
                    msg.status === 'unread'
                      ? 'bg-brand-secondary border-brand-accent/40'
                      : 'bg-gray-900/60 border-gray-800'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-bold text-white text-base">{msg.senderName}</h4>
                        {msg.status === 'unread' && (
                          <span className="px-2 py-0.5 rounded bg-brand-accent text-black text-xs font-black uppercase">
                            Unread
                          </span>
                        )}
                        <span className="text-xs text-gray-400">
                          {new Date(msg.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-xs text-brand-accent font-semibold mt-1">{msg.subject || msg.projectType || 'Survey Inquiry'}</p>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <a
                        href={`mailto:${msg.senderEmail}?subject=${encodeURIComponent(`Re: ${msg.subject || msg.projectType || 'Survey Inquiry'} — ${company.name}`)}`}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg bg-brand-accent text-black font-bold text-xs flex items-center gap-1.5"
                      >
                        <MailIcon className="w-3.5 h-3.5" /> Reply Email
                      </a>
                      {msg.senderPhone && (
                        <a
                          href={`tel:${msg.senderPhone}`}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-white font-semibold text-xs border border-gray-700 flex items-center gap-1.5"
                        >
                          <PhoneIcon className="w-3.5 h-3.5" /> {msg.senderPhone}
                        </a>
                      )}
                      {msg.status === 'unread' && (
                        <button
                          type="button"
                          onClick={() => handleMarkLeadRead(msg.id)}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 font-semibold text-xs border border-gray-700"
                        >
                          Mark Read
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteLead(msg.id)}
                        aria-label="Archive inquiry"
                        title="Archive inquiry"
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg bg-gray-800 hover:bg-red-900/40 text-gray-400 hover:text-red-400 border border-gray-700"
                      >
                        <TrashIcon className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <p className="text-sm text-gray-200 mt-3 whitespace-pre-wrap leading-relaxed bg-black/20 p-3.5 rounded-xl">
                    {msg.message}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: JOBS MANAGER */}
      {activeTab === 'jobs' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-white">Your Surveying Job Listings</h3>
              <p className="text-xs text-gray-400">
                Roles created here appear immediately on the public Jobs board and persist across refreshes.
              </p>
            </div>
            <button
              type="button"
              onClick={() => { setShowJobForm(!showJobForm); setJobFormError(null); }}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-brand-accent hover:bg-orange-400 text-black font-extrabold text-sm flex items-center gap-2 self-start sm:self-auto"
            >
              <PlusIcon className="w-4 h-4" /> {showJobForm ? 'Cancel New Job' : 'Create Surveying Role'}
            </button>
          </div>

          {showJobForm && (
            <form
              onSubmit={handleCreateInlineJob}
              className="bg-brand-secondary border border-brand-accent/30 rounded-2xl p-5 space-y-4"
            >
              <h4 className="font-bold text-white text-base">New Surveying Role for {company.name}</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="text-xs font-semibold text-gray-300">Job Title *</label>
                  <input
                    required
                    value={jobForm.title}
                    onChange={(e) => setJobForm({ ...jobForm, title: e.target.value })}
                    placeholder="e.g. Party Chief / Licensed PLS"
                    className="w-full mt-1 min-h-[44px] bg-gray-900 border border-gray-700 rounded-xl px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-300">Location *</label>
                  <input
                    required
                    value={jobForm.location}
                    onChange={(e) => setJobForm({ ...jobForm, location: e.target.value })}
                    placeholder="Austin, TX"
                    className="w-full mt-1 min-h-[44px] bg-gray-900 border border-gray-700 rounded-xl px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-300">Salary Range *</label>
                  <input
                    required
                    value={jobForm.salaryRange}
                    onChange={(e) => setJobForm({ ...jobForm, salaryRange: e.target.value })}
                    placeholder="$85,000 - $115,000"
                    className="w-full mt-1 min-h-[44px] bg-gray-900 border border-gray-700 rounded-xl px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-300">Employment Type</label>
                  <select
                    value={jobForm.employmentType}
                    onChange={(e) => setJobForm({ ...jobForm, employmentType: e.target.value as Job['employmentType'] })}
                    className="w-full mt-1 min-h-[44px] bg-gray-900 border border-gray-700 rounded-xl px-3 py-2 text-sm text-white"
                  >
                    <option value="Full-time">Full-time</option>
                    <option value="Part-time">Part-time</option>
                    <option value="Contract">Contract</option>
                    <option value="Internship">Internship</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-300">Experience Level</label>
                  <select
                    value={jobForm.experienceLevel}
                    onChange={(e) => setJobForm({ ...jobForm, experienceLevel: e.target.value as Job['experienceLevel'] })}
                    className="w-full mt-1 min-h-[44px] bg-gray-900 border border-gray-700 rounded-xl px-3 py-2 text-sm text-white"
                  >
                    <option value="Entry">Entry</option>
                    <option value="Mid">Mid</option>
                    <option value="Senior">Senior</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-300">License / Credential</label>
                  <select
                    value={jobForm.licenseRequired}
                    onChange={(e) => setJobForm({ ...jobForm, licenseRequired: e.target.value as any })}
                    className="w-full mt-1 min-h-[44px] bg-gray-900 border border-gray-700 rounded-xl px-3 py-2 text-sm text-white"
                  >
                    <option value="None">None Required</option>
                    <option value="SIT/LSIT">SIT / LSIT</option>
                    <option value="PLS/RPLS/PSM">PLS / RPLS / PSM</option>
                    <option value="CST">CST</option>
                    <option value="FAA Part 107">FAA Part 107</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-300">Field / Office Split</label>
                  <select
                    value={jobForm.fieldOfficeSplit}
                    onChange={(e) => setJobForm({ ...jobForm, fieldOfficeSplit: e.target.value as any })}
                    className="w-full mt-1 min-h-[44px] bg-gray-900 border border-gray-700 rounded-xl px-3 py-2 text-sm text-white"
                  >
                    <option value="Field-Heavy">Field-Heavy</option>
                    <option value="Hybrid">Hybrid</option>
                    <option value="Office-Heavy">Office-Heavy</option>
                    <option value="Remote">Remote</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs font-semibold text-gray-300">Equipment &amp; Software Stack (comma-separated)</label>
                  <input
                    value={jobForm.equipmentStack}
                    onChange={(e) => setJobForm({ ...jobForm, equipmentStack: e.target.value })}
                    placeholder="Trimble R12i, SX12, AutoCAD Civil 3D, TBC"
                    className="w-full mt-1 min-h-[44px] bg-gray-900 border border-gray-700 rounded-xl px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-300">Role Description *</label>
                <textarea
                  required
                  rows={4}
                  value={jobForm.description}
                  onChange={(e) => setJobForm({ ...jobForm, description: e.target.value })}
                  placeholder="Describe survey project types (ALTA, boundary, topo, staking), crew truck/perks, and career growth..."
                  className="w-full mt-1 bg-gray-900 border border-gray-700 rounded-xl p-3 text-sm text-white"
                />
              </div>
              {jobFormError && (
                <div role="alert" className="p-3 rounded-xl bg-red-900/30 text-red-300 text-sm">
                  <p className="font-semibold">{jobFormError.error}</p>
                  {jobFormError.problems.length > 0 && <ul className="mt-1 list-disc pl-5 space-y-0.5">{jobFormError.problems.map((p) => <li key={p}>{p}</li>)}</ul>}
                </div>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowJobForm(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-gray-800 text-gray-300 font-bold text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit" disabled={saving}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-brand-accent hover:bg-orange-400 text-black font-extrabold text-sm"
                >
                  {saving ? 'Saving…' : 'Publish Job Now'}
                </button>
              </div>
            </form>
          )}

          {company.jobs.length === 0 ? (
            <div className="bg-brand-secondary border border-dashed border-gray-700 rounded-2xl p-10 text-center">
              <BriefcaseIcon className="w-10 h-10 text-gray-600 mx-auto mb-3" />
              <p className="text-white font-bold">No Open Roles Posted Yet</p>
              <p className="text-xs text-gray-400 mt-1">
                Create your first Party Chief, Instrument Operator, CAD Tech, or PLS listing above.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {managedJobs.map((job) => {
                const count = applications.filter((a) => a.jobId === job.id).length;
                const isPaused = job.status === 'paused';
                return (
                  <div
                    key={job.id}
                    className="p-4 sm:p-5 rounded-2xl bg-brand-secondary border border-gray-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-bold text-white text-base">{job.title}</h4>
                        <span
                          className={`px-2 py-0.5 rounded text-xs font-black uppercase ${
                            isPaused
                              ? 'bg-gray-700 text-gray-300'
                              : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          }`}
                        >
                          {job.status === 'pending_owner' ? 'Awaiting approval' : job.status || 'Draft'}
                        </span>
                      </div>
                      <p className="text-xs text-gray-400 mt-1">
                        {job.location} &bull; {job.employmentType} &bull; {job.salaryRange}
                        {job.licenseRequired && job.licenseRequired !== 'None' ? ` • ${job.licenseRequired}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      {job.status === 'pending_owner' && <>
                        <button type="button" className="px-3 py-2 text-sm text-emerald-300 border border-emerald-600 rounded-lg" onClick={async () => {
                          if (job.ownerReviewDeadline && Date.parse(job.ownerReviewDeadline) <= Date.now()) { reportError(new Error('The review deadline has passed. Refresh the inbox.')); return; }
                          if (await jobService.updateJob(company.id, job.id, { status: 'active' })) { onDataChange?.(); await loadEmployerData(); }
                        }}>Approve</button>
                        <button type="button" className="px-3 py-2 text-sm text-red-300" onClick={async () => {
                          if (await jobService.updateJob(company.id, job.id, { status: 'closed' })) { onDataChange?.(); await loadEmployerData(); }
                        }}>Decline</button>
                      </>}
                      <button
                        type="button"
                        onClick={() => {
                          setAtsJobFilter(job.id);
                          setActiveTab('applicants');
                        }}
                        className="min-h-[40px] px-3 py-1.5 rounded-lg bg-brand-accent/15 text-brand-accent border border-brand-accent/30 text-xs font-bold tabular-nums"
                      >
                        {count} Applicant{count === 1 ? '' : 's'}
                      </button>
                      <button
                        type="button"
                        disabled={job.status !== 'active' && job.status !== 'paused'}
                        onClick={() => handleToggleJobPause(job)}
                        className="min-h-[40px] px-3 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 text-xs font-semibold border border-gray-700"
                      >
                        {isPaused ? 'Resume' : 'Pause'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteJob(job.id, job.title)}
                        aria-label={`Delete ${job.title}`}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-gray-800 hover:bg-red-900/40 text-gray-400 hover:text-red-400 border border-gray-700"
                      >
                        <TrashIcon className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: APPLICANTS ATS */}
      {activeTab === 'applicants' && (
        <div className="space-y-4">
          <PipelineTools companyId={company.id} applications={applications} onChange={loadEmployerData}/>
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={atsJobFilter}
              onChange={(e) => setAtsJobFilter(e.target.value)}
              className="min-h-[42px] bg-gray-900 border border-gray-700 rounded-xl px-3 py-2 text-xs sm:text-sm text-white"
            >
              <option value="all">All Roles ({applications.length})</option>
              {company.jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title}
                </option>
              ))}
            </select>
            <select
              value={atsStageFilter}
              onChange={(e) => setAtsStageFilter(e.target.value as any)}
              className="min-h-[42px] bg-gray-900 border border-gray-700 rounded-xl px-3 py-2 text-xs sm:text-sm text-white"
            >
              <option value="all">All Stages</option>
              <option value="Applied">Applied</option>
              <option value="Screening">Screening</option>
              <option value="Interviewing">Interviewing</option>
              <option value="Offer">Offer</option>
              <option value="Rejected">Rejected</option>
              <option value="Hired">Hired</option>
              <option value="Withdrawn">Withdrawn</option>
            </select>
            <button
              type="button"
              onClick={loadEmployerData}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-gray-800 hover:bg-gray-700 text-xs font-bold text-gray-200 border border-gray-700 ml-auto"
            >
              Sync Applicants
            </button>
          </div>

          {filteredApplications.length === 0 ? (
            <div className="bg-brand-secondary border border-dashed border-gray-700 rounded-2xl p-10 text-center">
              <UserCircleIcon className="w-10 h-10 text-gray-600 mx-auto mb-3" />
              <p className="text-white font-bold">No Applicants Match This Filter</p>
              <p className="text-xs text-gray-400 mt-1">
                When surveyors submit Quick Apply applications to {company.name}, their resume and cover letter appear here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Applicant List */}
              <div className="lg:col-span-5 space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
                {filteredApplications.map((app) => (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => {
                      setSelectedAppId(app.id);
                      setNoteDraft(app.employerNotes || '');
                      setInterviewDraft(toLocalInput(app.interviewDate));
                    }}
                    className={`w-full text-left p-4 rounded-xl border transition-all ${
                      selectedApplication?.id === app.id
                        ? 'bg-gray-800 border-brand-accent'
                        : 'bg-brand-secondary border-gray-800 hover:border-gray-600'
                    }`}
                  >
                    <div className="flex justify-between items-start gap-2">
                      <div className="min-w-0">
                        <p className="font-bold text-white text-sm truncate">{app.applicantName}</p>
                        <p className="text-xs text-brand-accent truncate">{app.jobTitle}</p>
                        <p className="text-xs text-gray-400 mt-1">
                          Applied {new Date(app.date).toLocaleDateString()} &bull; {app.resumeFileName}
                        </p>
                      </div>
                      <span className={`px-2 py-0.5 rounded border text-xs font-bold shrink-0 ${stageStyles[app.status]}`}>
                        {app.status}
                      </span>
                    </div>
                  </button>
                ))}
              </div>

              {/* Applicant Detail & Resume Viewer */}
              {selectedApplication && (
                <div className="lg:col-span-7 bg-brand-secondary border border-gray-800 rounded-2xl p-5 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-gray-800 pb-4">
                    <div>
                      <h4 className="text-xl font-black text-white">{selectedApplication.applicantName}</h4>
                      <p className="text-sm text-brand-accent font-semibold">{selectedApplication.jobTitle}</p>
                      <div className="flex flex-wrap gap-3 mt-2 text-xs text-gray-300">
                        <a href={`mailto:${selectedApplication.applicantEmail}`} className="hover:text-brand-accent flex items-center gap-1">
                          <MailIcon className="w-3.5 h-3.5" /> {selectedApplication.applicantEmail}
                        </a>
                        {selectedApplication.applicantPhone && (
                          <a href={`tel:${selectedApplication.applicantPhone}`} className="hover:text-brand-accent flex items-center gap-1">
                            <PhoneIcon className="w-3.5 h-3.5" /> {selectedApplication.applicantPhone}
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col items-stretch sm:items-end gap-2">
                      <label className="text-xs uppercase font-bold text-gray-400">Hiring Stage</label>
                      <select
                        value={selectedApplication.status}
                        onChange={(e) =>
                          handleUpdateStage(selectedApplication, e.target.value as ApplicationStatus)
                        }
                        className="min-h-[42px] bg-gray-900 border border-brand-accent/50 rounded-xl px-3 py-2 text-xs font-bold text-white"
                      >
                        {pipelineOptions(selectedApplication.status).map(status=><option key={status} value={status}>{status}</option>)}
                      </select>
                    </div>
                  </div>

                  <ApplicationTimeline key={selectedApplication.id+selectedApplication.updatedAt} id={selectedApplication.id}/>
                  <div className="flex flex-col sm:flex-row sm:items-end gap-2">
                    <label className="flex-1">
                      <span className="block text-xs uppercase font-bold text-gray-400 mb-1">Interview</span>
                      <input
                        type="datetime-local"
                        value={interviewDraft || toLocalInput(selectedApplication.interviewDate)}
                        onChange={(e) => setInterviewDraft(e.target.value)}
                        className="w-full min-h-[42px] bg-gray-900 border border-gray-700 rounded-xl px-3 py-2 text-sm text-white"
                      />
                    </label>
                    <button type="button" disabled={!interviewDraft} onClick={() => handleScheduleInterview(selectedApplication)}
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-brand-accent hover:bg-orange-400 text-black font-bold text-xs disabled:opacity-50">
                      {selectedApplication.interviewDate ? 'Reschedule' : 'Schedule'}
                    </button>
                    {selectedApplication.interviewDate && (
                      <button type="button" onClick={() => handleScheduleInterview(selectedApplication, true)} className="min-h-[42px] px-3 py-2 text-xs text-gray-400 hover:text-white">Clear</button>
                    )}
                    {selectedApplication.userId && (
                      <button type="button" onClick={() => setMessagingApp(selectedApplication)}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-gray-800 hover:bg-gray-700 text-white font-bold text-xs border border-gray-600">
                        Message
                      </button>
                    )}
                  </div>

                  {selectedApplication.coverLetter && (
                    <div>
                      <h5 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-1.5">Cover Note</h5>
                      <p className="text-sm text-gray-200 bg-gray-900/70 p-3.5 rounded-xl border border-gray-800 whitespace-pre-wrap">
                        {selectedApplication.coverLetter}
                      </p>
                    </div>
                  )}

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <h5 className="text-xs font-bold uppercase tracking-wider text-gray-400">
                        Resume ({selectedApplication.resumeFileName})
                      </h5>
                      {selectedApplication.resumeDataUrl && (
                        <a
                          href={selectedApplication.resumeDataUrl}
                          download={selectedApplication.resumeFileName}
                          className="text-xs font-bold text-brand-accent hover:underline flex items-center gap-1"
                        >
                          <ArrowDownTrayIcon className="w-3.5 h-3.5" /> Download Resume File
                        </a>
                      )}
                    </div>
                    <pre className="text-xs text-gray-200 bg-gray-900/80 p-4 rounded-xl border border-gray-800 whitespace-pre-wrap font-sans max-h-60 overflow-y-auto leading-relaxed">
                      {formatResumePreview(selectedApplication)}
                    </pre>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-gray-800">
                    <label className="text-xs font-bold uppercase tracking-wider text-gray-400">
                      Hiring Manager Notes (Shared on status updates)
                    </label>
                    <textarea
                      rows={3}
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      placeholder="e.g. Strong Trimble R12i & ALTA background — schedule 30-min call with Principal PLS."
                      className="w-full bg-gray-900 border border-gray-700 rounded-xl p-3 text-sm text-white focus:outline-none focus:border-brand-accent"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleSaveNotes(selectedApplication)}
                        className="min-h-[40px] px-4 py-2 rounded-xl bg-gray-800 hover:bg-gray-700 text-white font-bold text-xs border border-gray-600"
                      >
                        Save Notes
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: FIRM PROFILE EDITOR */}
      {activeTab === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="bg-brand-secondary border border-gray-800 rounded-2xl p-5 sm:p-6 space-y-5"
        >
          <div className="flex items-center gap-2 border-b border-gray-800 pb-3">
            <GlobeIcon className="w-5 h-5 text-brand-accent" />
            <h3 className="text-lg font-bold text-white">Edit Public Directory Listing</h3>
          </div>

          <label className="block text-sm text-gray-300">
            Allow imported jobs
            <select value={importPreference} onChange={e => setImportPreference(e.target.value as Company['allowImportedJobs'])}
              className="block mt-2 bg-gray-900 border border-gray-700 rounded-lg p-3 text-white">
              <option value="yes">Yes — publish automatically</option>
              <option value="ask">Ask me — close if unanswered after 7 days</option>
              <option value="no">No — keep imported jobs closed</option>
            </select>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-gray-300">Firm Tagline</label>
              <input
                value={profileForm.tagline}
                onChange={(e) => setProfileForm({ ...profileForm, tagline: e.target.value })}
                className="w-full mt-1 min-h-[44px] bg-gray-900 border border-gray-700 rounded-xl px-3.5 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-300">Primary Contact Person</label>
              <input
                value={profileForm.contactPerson}
                onChange={(e) => setProfileForm({ ...profileForm, contactPerson: e.target.value })}
                placeholder="e.g. Sarah Jenkins, PLS"
                className="w-full mt-1 min-h-[44px] bg-gray-900 border border-gray-700 rounded-xl px-3.5 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-300">Direct Phone</label>
              <input
                value={profileForm.phone}
                onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                className="w-full mt-1 min-h-[44px] bg-gray-900 border border-gray-700 rounded-xl px-3.5 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-300">Direct Email</label>
              <input
                type="email"
                value={profileForm.email}
                onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                className="w-full mt-1 min-h-[44px] bg-gray-900 border border-gray-700 rounded-xl px-3.5 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-300">Website URL</label>
              <input
                value={profileForm.website}
                onChange={(e) => setProfileForm({ ...profileForm, website: e.target.value })}
                className="w-full mt-1 min-h-[44px] bg-gray-900 border border-gray-700 rounded-xl px-3.5 py-2 text-sm text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-gray-300">Years in Business</label>
                <input
                  type="number"
                  min="0"
                  value={profileForm.yearsInBusiness}
                  onChange={(e) => setProfileForm({ ...profileForm, yearsInBusiness: e.target.value })}
                  className="w-full mt-1 min-h-[44px] bg-gray-900 border border-gray-700 rounded-xl px-3.5 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-300">Crew Availability</label>
                <select
                  value={profileForm.availability}
                  onChange={(e) => setProfileForm({ ...profileForm, availability: e.target.value as any })}
                  className="w-full mt-1 min-h-[44px] bg-gray-900 border border-gray-700 rounded-xl px-3 py-2 text-sm text-white"
                >
                  <option value="available">Available Now</option>
                  <option value="busy">Booked / Busy</option>
                  <option value="unavailable">Unavailable</option>
                </select>
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="text-xs font-semibold text-gray-300">Services Offered (comma-separated)</label>
              <input
                value={profileForm.services}
                onChange={(e) => setProfileForm({ ...profileForm, services: e.target.value })}
                placeholder="Boundary Surveys, ALTA/NSPS, Topographic Surveys, Construction Staking, Drone LiDAR"
                className="w-full mt-1 min-h-[44px] bg-gray-900 border border-gray-700 rounded-xl px-3.5 py-2 text-sm text-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="text-xs font-semibold text-gray-300">Certifications &amp; Licenses (comma-separated)</label>
              <input
                value={profileForm.certifications}
                onChange={(e) => setProfileForm({ ...profileForm, certifications: e.target.value })}
                placeholder="PLS, RPLS, FAA Part 107, CFedS, WBE"
                className="w-full mt-1 min-h-[44px] bg-gray-900 border border-gray-700 rounded-xl px-3.5 py-2 text-sm text-white"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit" disabled={saving}
              className="min-h-[48px] px-6 py-3 rounded-xl bg-brand-accent hover:bg-orange-400 text-black font-extrabold text-sm"
            >
              {saving ? 'Saving…' : 'Save Firm Profile'}
            </button>
          </div>
        </form>
      )}
      {messagingApp && (
        <MessageDialog toId={messagingApp.userId} toName={messagingApp.applicantName} topic={messagingApp.jobTitle}
          placeholder="Follow up with this applicant." onClose={() => setMessagingApp(null)} />
      )}
    </div>
  );
};
