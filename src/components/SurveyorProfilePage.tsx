import { scoutShareLink } from '../utils/scoutRoutes.ts';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { companyService } from '../services/companyService.ts';
import { Company, JobWithCompanyInfo, Review, User } from '../types.ts';
import {
  ArrowLeftIcon,
  BriefcaseIcon,
  GlobeIcon,
  MailIcon,
  MapPinIcon,
  PhoneIcon,
  ShareIcon,
  ShieldCheckIcon,
  StarIcon,
  CheckIcon,
  EditIcon,
} from './icons.tsx';
// The map library loads only when asked for, so a map outage never takes the company page down.
const ServiceAreaMap = React.lazy(() => import('./ServiceAreaMap.tsx').then((m) => ({ default: m.ServiceAreaMap })));
class MapGuard extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <p className="text-sm text-gray-400 p-3 rounded-xl border border-gray-800">The map isn't available right now. The office address and contact details above still work.</p> : this.props.children; }
}
import { ReviewSystem } from './Reviews/ReviewSystem.tsx';
import { QuoteRequestDialog } from './Directory/QuoteRequestDialog.tsx';
import { replyLine } from '../utils/replyLine.ts';
import { FirmServicesCareers } from './Directory/FirmServicesCareers.tsx';
import { LinkedInShareModal } from './LinkedInShareModal.tsx';
import { normalizeStateToName } from '../utils/usStates.ts';
import { StateFlag } from './StateFlag.tsx';
import { FirmLogo } from './FirmLogo.tsx';
import { AskMarvinButton } from './marvin/AskMarvinButton.tsx';

interface SurveyorProfilePageProps {
  company: Company;
  currentUser: User | null;
  isFavorite: boolean;
  onToggleFavorite: (companyId: string) => void;
  onBack: () => void;
  onClaimListing: (company: Company) => void;
  onApplyForJob?: (job: JobWithCompanyInfo) => void;
  onOpenManageModal?: (company: Company) => void;
  onReviewsUpdated?: (companyId: string, reviews: Review[], averageRating: number) => void;
  defaultOpenReviewForm?: boolean;
  onSignIn?: () => void;
}


const formatSafeWebsite = (raw?: string) => {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
};

export const SurveyorProfilePage: React.FC<SurveyorProfilePageProps> = ({
  onSignIn,
  company,
  currentUser,
  isFavorite,
  onToggleFavorite,
  onBack,
  onClaimListing,
  onApplyForJob,
  onOpenManageModal,
  onReviewsUpdated,
  defaultOpenReviewForm = false,
}) => {
  const [isQuoteModalOpen, setIsQuoteModalOpen] = useState(false);
  const [isLinkedInModalOpen, setIsLinkedInModalOpen] = useState(false);
  const [isShareMenuOpen, setIsShareMenuOpen] = useState(false);
  const [copiedField, setCopiedField] = useState<'link' | 'address' | null>(null);
  const [shareStatus, setShareStatus] = useState<string | null>(null);
  const [pdfExported, setPdfExported] = useState(false);
  const [liveRating, setLiveRating] = useState<number>(company.rating || 0);
  const [liveReviewCount, setLiveReviewCount] = useState<number>(
    company.reviews?.length || company.reviewCount || 0
  );
  const [openReviewNow, setOpenReviewNow] = useState<boolean>(defaultOpenReviewForm);
  const reviewsSectionRef = useRef<HTMLDivElement>(null);
  const shareMenuRef = useRef<HTMLDivElement>(null);

  const fullAddress = useMemo(() => {
    const parts = [
      company.address?.street,
      [company.address?.city, company.address?.state].filter(Boolean).join(', '),
      company.address?.zip,
    ].filter(Boolean);
    return parts.join(' ').trim();
  }, [company.address]);

  const cityStateLabel = [company.address?.city, company.address?.state].filter(Boolean).join(', ');
  const stateFullName = normalizeStateToName(company.address?.state || '');
  const websiteHref = formatSafeWebsite(company.website);

  const canManage =
    currentUser &&
    (currentUser.role === 'admin' ||
      company.capabilities?.includes('profile') ||
      (company.claimedByUserId && company.claimedByUserId === currentUser.id));

  const specialties = useMemo(() => {
    const set = new Set<string>([
      ...(company.specialization || []),
      ...(company.services || []),
    ]);
    return Array.from(set).filter(Boolean);
  }, [company.specialization, company.services]);

  const credentials = useMemo(() => {
    const set = new Set<string>([
      ...(company.certifications || []),
      ...(company.licenses || []),
    ]);
    return Array.from(set).filter(Boolean);
  }, [company.certifications, company.licenses]);

  // Only what the firm (or an admin) actually put on file — no filler for missing fields.
  const serviceAreas = (company.serviceArea || []).filter(Boolean);
  const yearsExp = company.yearsInBusiness || company.experienceYears;
  const telHref = company.phone ? `tel:${company.phone.replace(/[^\d+]/g, '')}` : null;
  const canMessage = company.inquiryDelivery === 'inbox';
  const about = (company.description || company.mission || company.cultureDescription || '').trim();
  const projects = (company.portfolio || []).filter((p) => p && p.title);
  const leadServices = company.leads?.services || [];
  const [showMap, setShowMap] = useState(false);
  const [publishing, setPublishing] = useState(false);

  // Links from the public profile page ask for the quote form straight away.
  useEffect(() => {
    /* ?quote=1 is handled by the Survey services section */
  }, [canMessage]);

  const publishLeadServices = async () => {
    setPublishing(true);
    try { await companyService.updateCompany(company.id, { services: leadServices }); }
    catch (e) { alert((e as Error).message || 'Could not save these services.'); }
    finally { setPublishing(false); }
  };

  const supportsNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const copyTextSafely = async (value: string): Promise<boolean> => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(value);
        return true;
      }
    } catch {
      // Fallback below for restricted iframe clipboard permissions
    }
    try {
      const textarea = document.createElement('textarea');
      textarea.value = value;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  };

  const handleCopy = async (value: string, field: 'link' | 'address') => {
    const ok = await copyTextSafely(value);
    if (ok) {
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2200);
    }
  };

  const handleNativeShare = async () => {
    const profileUrl = scoutShareLink('company', company.slug);
    const shareData = {
      title: `${company.name} — Land Surveyor Profile`,
      text: `Check out ${company.name}${cityStateLabel ? ` in ${cityStateLabel}` : ''} on Surveyor Scout.`,
      url: profileUrl,
    };

    if (supportsNativeShare) {
      try {
        await navigator.share(shareData);
        setShareStatus('Shared');
        setIsShareMenuOpen(false);
        setTimeout(() => setShareStatus(null), 2000);
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }

    await handleCopy(profileUrl, 'link');
    setIsShareMenuOpen(false);
  };

  // A firm's "ask for a review" notification links to /?company=<slug>&review=1: jump to the review form once.
  const reviewLinkHandled = useRef(false);
  useEffect(() => {
    if (reviewLinkHandled.current) return;
    const q = new URLSearchParams(window.location.hash.includes('?') ? window.location.hash.split('?')[1] : window.location.search);
    if (q.get('review') !== '1') return;
    if (currentUser) { reviewLinkHandled.current = true; setOpenReviewNow(true); }
    const t = window.setTimeout(() => reviewsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
    return () => window.clearTimeout(t);
  }, [currentUser?.id, company.id]);

  const handleScrollToReviews = (openForm = false) => {
    if (openForm) setOpenReviewNow(true);
    reviewsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handlePrintToPDF = async () => {
    // The PDF library is large, so it loads only when someone exports.
    const { exportSurveyorProfileToPDF } = await import('../utils/pdfExport.ts');
    exportSurveyorProfileToPDF(company, {
      rating: liveRating,
      reviewCount: liveReviewCount,
      profileUrl: scoutShareLink('company', company.slug),
    });
    setPdfExported(true);
    setTimeout(() => setPdfExported(false), 2400);
  };

  return (
    <div className="h-full w-full overflow-y-auto bg-brand-primary text-brand-text pb-24 md:pb-12">
      {/* Top Action & Breadcrumb Bar */}
      <div className="sticky top-0 z-20 bg-brand-secondary/95 backdrop-blur-md border-b border-gray-800">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-semibold text-gray-300 hover:text-white transition-colors min-h-[40px]"
          >
            <ArrowLeftIcon className="w-4 h-4 text-brand-accent" />
            <span>Back to Directory</span>
          </button>

          <div className="flex items-center gap-2 flex-wrap justify-end">
            {canManage && onOpenManageModal && (
              <button
                type="button"
                onClick={() => onOpenManageModal(company)}
                aria-label="Manage firm"
                className="h-9 px-3 rounded-lg bg-gray-800 hover:bg-gray-700 border border-gray-700 text-xs font-semibold text-gray-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <EditIcon className="w-3.5 h-3.5 text-brand-accent" />
                <span className="hidden md:inline">Manage Firm</span>
              </button>
            )}

            <button
              type="button"
              onClick={handlePrintToPDF}
              aria-label="Export profile as PDF"
              className="h-9 px-3 rounded-lg bg-gray-800 hover:bg-gray-700 border border-gray-700 text-xs font-semibold text-gray-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              title="Export formatted surveyor profile as PDF"
            >
              {pdfExported ? (
                <>
                  <CheckIcon className="w-3.5 h-3.5 text-emerald-400" />
                  <span>PDF Saved</span>
                </>
              ) : (
                <>
                  <svg className="w-3.5 h-3.5 text-brand-accent" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 9V2h12v7M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2M6 14h12v8H6v-8z" />
                  </svg>
                  <span className="hidden sm:inline">Print to PDF</span>
                  <span className="sm:hidden">PDF</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsLinkedInModalOpen(true)}
              className="h-9 px-3 rounded-lg bg-[#0A66C2] hover:bg-[#0958A8] text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              title="Generate a pre-filled LinkedIn post for this surveyor"
            >
              <svg className="w-3.5 h-3.5 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
              </svg>
              <span className="hidden md:inline">Share on LinkedIn</span>
              <span className="md:hidden">LinkedIn</span>
            </button>

            <div className="relative" ref={shareMenuRef}>
              <button
                type="button"
                onClick={() => setIsShareMenuOpen((prev) => !prev)}
                aria-expanded={isShareMenuOpen}
                aria-haspopup="menu"
                className="h-9 px-3 rounded-lg bg-gray-800 hover:bg-gray-700 border border-gray-700 text-xs font-semibold text-gray-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                {copiedField === 'link' || shareStatus ? (
                  <>
                    <CheckIcon className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{shareStatus || 'Link Copied'}</span>
                  </>
                ) : (
                  <>
                    <ShareIcon className="w-3.5 h-3.5 text-brand-accent" />
                    <span>Share</span>
                  </>
                )}
              </button>

              {isShareMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setIsShareMenuOpen(false)}
                    aria-hidden="true"
                  />
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-56 rounded-xl bg-brand-secondary border border-gray-700 shadow-2xl py-1.5 z-30"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={async () => {
                        await handleCopy(scoutShareLink('company', company.slug), 'link');
                        setIsShareMenuOpen(false);
                      }}
                      className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-gray-200 hover:bg-gray-800 flex items-center gap-2.5 transition-colors"
                    >
                      <CheckIcon className="w-4 h-4 text-brand-accent flex-shrink-0" />
                      <span>Copy Profile Link</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsShareMenuOpen(false);
                        setIsLinkedInModalOpen(true);
                      }}
                      className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-gray-200 hover:bg-gray-800 flex items-center gap-2.5 transition-colors"
                    >
                      <svg className="w-4 h-4 fill-[#0A66C2] flex-shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
                      </svg>
                      <span>Share on LinkedIn</span>
                    </button>

                    {supportsNativeShare && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleNativeShare}
                        className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-gray-200 hover:bg-gray-800 flex items-center gap-2.5 transition-colors"
                      >
                        <ShareIcon className="w-4 h-4 text-brand-accent flex-shrink-0" />
                        <span>Share via OS Menu...</span>
                      </button>
                    )}

                    <a
                      role="menuitem"
                      href={`mailto:?subject=${encodeURIComponent(
                        `${company.name} — Land Surveyor Profile`
                      )}&body=${encodeURIComponent(
                        `Take a look at ${company.name}${cityStateLabel ? ` (${cityStateLabel})` : ''}:\n${scoutShareLink('company', company.slug)}`
                      )}`}
                      onClick={() => setIsShareMenuOpen(false)}
                      className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-gray-200 hover:bg-gray-800 flex items-center gap-2.5 transition-colors"
                    >
                      <MailIcon className="w-4 h-4 text-gray-400 flex-shrink-0" />
                      <span>Share via Email</span>
                    </a>
                  </div>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => onToggleFavorite(company.id)}
              aria-pressed={isFavorite}
              className={`h-9 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                isFavorite
                  ? 'bg-brand-accent/15 border-brand-accent text-brand-accent'
                  : 'bg-gray-800 hover:bg-gray-700 border-gray-700 text-gray-200'
              }`}
            >
              <StarIcon
                className={`w-3.5 h-3.5 ${isFavorite ? 'fill-brand-accent text-brand-accent' : ''}`}
              />
              <span>{isFavorite ? 'Saved' : 'Save'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Profile Content — ordered around hiring: who, where, what, how to reach them */}
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        <section className="bg-brand-secondary border border-gray-800 rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="flex items-start gap-4 sm:gap-5 min-w-0">
            <FirmLogo
              name={company.name}
              logoUrl={company.logoUrl}
              alt={`${company.name} logo`}
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl border border-gray-700 flex-shrink-0 text-xl"
            />
            <div className="min-w-0 space-y-1.5">
              <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">{company.name}</h1>
              <p className="text-sm text-gray-300 flex flex-wrap items-center gap-x-1.5">
                {company.officeUnconfirmed ? (
                  <span className="text-gray-400">
                    Office not confirmed{company.leads?.jobLocation ? ` · hiring near ${company.leads.jobLocation}` : ''}
                  </span>
                ) : cityStateLabel ? (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPinIcon className="w-3.5 h-3.5 text-gray-400" />
                    <StateFlag state={company.address?.state} size="md" />
                    {company.address?.city}, {stateFullName || company.address?.state}
                  </span>
                ) : null}
                {yearsExp ? <span className="text-gray-400 tabular-nums">· {yearsExp} yrs in business</span> : null}
                {liveReviewCount > 0 && (
                  <button type="button" onClick={() => handleScrollToReviews(false)} className="inline-flex items-center gap-1 text-white hover:text-brand-accent tabular-nums">
                    · <StarIcon className="w-3.5 h-3.5 text-brand-accent fill-brand-accent" />
                    {liveRating.toFixed(1)} <span className="text-gray-400">({liveReviewCount})</span>
                  </button>
                )}
              </p>
            </div>
          </div>

          {specialties.length > 0 && (
            <ul className="flex flex-wrap gap-2" aria-label="Services">
              {specialties.map((item) => (
                <li key={item} className="px-3 py-1 rounded-full bg-gray-900/70 border border-gray-700 text-sm text-gray-200">{item}</li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
            {company.isVerified ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-400">
                <ShieldCheckIcon className="w-4 h-4" /> License verified by Surveyor Scout
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-gray-400">
                <ShieldCheckIcon className="w-4 h-4" /> License not yet verified
              </span>
            )}
            <span className="text-gray-400">{company.claimedByUserId ? 'Listing managed by the firm' : 'Unclaimed listing'}</span>
            {company.contactChangedSinceVerification && <span className="text-amber-300">Contact details changed since verification</span>}
          </div>

          <div className="flex flex-wrap gap-2.5">
            {telHref && (
              <a href={telHref} className="h-11 px-5 rounded-xl bg-brand-accent hover:bg-amber-400 text-black font-bold text-sm inline-flex items-center gap-2 transition-colors tabular-nums">
                <PhoneIcon className="w-4 h-4" /> Call {company.phone}
              </a>
            )}
            {canMessage && (
              <button
                type="button"
                onClick={() => setIsQuoteModalOpen(true)}
                className={`h-11 px-5 rounded-xl font-bold text-sm inline-flex items-center gap-2 transition-colors ${telHref ? 'bg-gray-800 hover:bg-gray-700 border border-gray-700 text-white' : 'bg-brand-accent hover:bg-amber-400 text-black'}`}
              >
                <MailIcon className="w-4 h-4" /> Request a quote
              </button>
            )}
            {websiteHref && (
              <a
                href={websiteHref}
                target="_blank"
                rel="noopener noreferrer"
                className={`h-11 px-5 rounded-xl font-semibold text-sm inline-flex items-center gap-2 transition-colors ${telHref || canMessage ? 'bg-gray-800 hover:bg-gray-700 border border-gray-700 text-white' : 'bg-brand-accent hover:bg-amber-400 text-black font-bold'}`}
              >
                <GlobeIcon className="w-4 h-4" /> Visit website
              </a>
            )}
            {company.email && (
              <a
                href={`mailto:${company.email}?subject=${encodeURIComponent(`Survey inquiry from Surveyor Scout`)}`}
                className="h-11 px-4 rounded-xl bg-gray-800 hover:bg-gray-700 border border-gray-700 text-gray-200 text-sm font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <MailIcon className="w-4 h-4 text-gray-400" /> Email
              </a>
            )}
            {!telHref && !canMessage && !websiteHref && !company.email && (
              <p className="text-sm text-gray-400">No contact details on file yet.</p>
            )}
            <AskMarvinButton context={{ kind: 'firm', id: company.id, label: company.name }} />
          </div>
          {/* Typical reply time, from this firm's last 180 days of requests (shown once there are 3). */}
          {canMessage && (company as any).reply && (
            <p className="mt-2 text-xs text-gray-400">{replyLine((company as any).reply)}</p>
          )}

          {!company.claimedByUserId && (
            <p className="text-xs text-gray-400">
              Work here?{' '}
              <button type="button" onClick={() => onClaimListing(company)} className="link-gold">
                Claim this listing
              </button>{' '}
              to confirm your services and receive quote requests.
            </p>
          )}
        </section>

        <FirmServicesCareers firmKey={company.slug || company.id} firmName={company.name} onSignIn={onSignIn || (() => {})} />

        {/* Job-import guesses: only the people who can confirm them see these. */}
        {canManage && (leadServices.length > 0 || company.officeUnconfirmed) && (
          <section className="border border-amber-700/60 bg-amber-950/20 rounded-xl p-5 space-y-3 text-sm">
            <h2 className="font-bold text-amber-200">Unconfirmed details from a job listing</h2>
            <p className="text-gray-300">
              {company.leads?.note || 'This firm was added from a job post.'} These guesses aren't shown to visitors until someone confirms them.
            </p>
            {leadServices.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-gray-400">Possible services:</span>
                {leadServices.map((s) => <span key={s} className="px-2.5 py-0.5 rounded-full border border-gray-700 text-gray-200">{s}</span>)}
                <button type="button" disabled={publishing} onClick={publishLeadServices} className="ml-1 h-8 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold disabled:opacity-50">
                  {publishing ? 'Saving…' : 'Publish these services'}
                </button>
              </div>
            )}
            {company.officeUnconfirmed && (
              <p className="text-gray-300">
                The location{company.leads?.jobLocation ? ` (${company.leads.jobLocation})` : ''} is where the job was, not necessarily the office.
                {onOpenManageModal && <> <button type="button" onClick={() => onOpenManageModal(company)} className="link-gold">Save the office address</button> to confirm it.</>}
              </p>
            )}
          </section>
        )}

        {(serviceAreas.length > 0 || (company.serviceRadius && !company.officeUnconfirmed) || (fullAddress && !company.officeUnconfirmed)) && (
          <section className="bg-brand-secondary border border-gray-800 rounded-xl p-6 space-y-4">
            <h2 className="text-lg font-bold text-white">Office and service area</h2>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              {fullAddress && !company.officeUnconfirmed && (
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-gray-400">Office</dt>
                  <dd className="mt-1 text-gray-200">
                    {fullAddress}{' '}
                    <button type="button" onClick={() => handleCopy(fullAddress, 'address')} className="text-xs font-semibold text-brand-accent hover:underline">
                      {copiedField === 'address' ? 'Copied' : 'Copy'}
                    </button>
                  </dd>
                </div>
              )}
              {serviceAreas.length > 0 && (
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-gray-400">Areas served</dt>
                  <dd className="mt-1 text-gray-200">{serviceAreas.join(' · ')}</dd>
                </div>
              )}
              {company.serviceRadius && !company.officeUnconfirmed ? (
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-gray-400">Travel</dt>
                  <dd className="mt-1 text-gray-200 tabular-nums">Within {company.serviceRadius} miles of {company.address?.city}</dd>
                </div>
              ) : null}
            </dl>
          </section>
        )}

        {(about || credentials.length > 0) && (
          <section className="bg-brand-secondary border border-gray-800 rounded-xl p-6 space-y-4">
            {about && (
              <div className="space-y-1.5">
                <h2 className="text-lg font-bold text-white">About {company.name}</h2>
                <p className="text-sm text-gray-300 leading-relaxed whitespace-pre-line">{about}</p>
              </div>
            )}
            {credentials.length > 0 && (
              <div className={about ? 'pt-4 border-t border-gray-800' : ''}>
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">Licenses and certifications listed by the firm</h3>
                <ul className="space-y-1.5 text-sm text-gray-300">
                  {credentials.map((cred) => <li key={cred}>{cred}</li>)}
                </ul>
              </div>
            )}
          </section>
        )}

        {projects.length > 0 && (
          <section className="bg-brand-secondary border border-gray-800 rounded-xl p-6 space-y-4">
            <h2 className="text-lg font-bold text-white">Projects</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {projects.map((p) => (
                <article key={p.id || p.title} className="rounded-lg border border-gray-800 bg-gray-900/50 overflow-hidden">
                  {p.imageUrl && <img src={p.imageUrl} alt="" loading="lazy" className="w-full h-36 object-cover" />}
                  <div className="p-3.5">
                    <h3 className="text-sm font-bold text-white">{p.title}</h3>
                    {p.description && <p className="text-xs text-gray-400 mt-1 leading-relaxed">{p.description}</p>}
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {company.location?.lat && !company.officeUnconfirmed && (
          showMap ? (
            <MapGuard><React.Suspense fallback={<div className="h-48 rounded-xl bg-gray-800/60 animate-pulse" role="status" aria-label="Loading map" />}>
              <ServiceAreaMap
                companyName={company.name}
                location={company.location}
                serviceRadiusMiles={company.serviceRadius}
                addressLabel={fullAddress || cityStateLabel}
              />
            </React.Suspense></MapGuard>
          ) : (
            <button
              type="button"
              onClick={() => setShowMap(true)}
              className="w-full h-12 rounded-xl bg-brand-secondary border border-gray-800 hover:border-gray-600 text-sm font-semibold text-gray-200 inline-flex items-center justify-center gap-2 transition-colors"
            >
              <MapPinIcon className="w-4 h-4 text-brand-accent" /> Show office on map
            </button>
          )
        )}

        <section
          ref={reviewsSectionRef}
          id="surveyor-reviews"
          className="bg-brand-secondary border border-gray-800 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-white">Reviews</h2>
            <button type="button" onClick={() => handleScrollToReviews(true)} className="text-sm font-semibold text-brand-accent hover:underline">
              Write a review
            </button>
          </div>
          <ReviewSystem
            companyId={company.id}
            companyName={company.name}
            initialReviews={company.reviews || []}
            currentUser={currentUser}
            defaultOpenForm={openReviewNow}
            onReviewsChanged={(updatedReviews, newAvg) => {
              setLiveRating(newAvg);
              setLiveReviewCount(updatedReviews.length);
              onReviewsUpdated?.(company.id, updatedReviews, newAvg);
            }}
          />
        </section>

      </div>

      {/* Request Quote Modal */}
      {isQuoteModalOpen && canMessage && (
        <QuoteRequestDialog firm={{ id: company.id, name: company.name }} onClose={() => setIsQuoteModalOpen(false)} onSignIn={onSignIn || (() => {})} />
      )}

      {/* Share on LinkedIn Modal */}
      <LinkedInShareModal
        company={company}
        isOpen={isLinkedInModalOpen}
        onClose={() => setIsLinkedInModalOpen(false)}
        liveRating={liveRating}
        liveReviewCount={liveReviewCount}
      />
    </div>
  );
};
