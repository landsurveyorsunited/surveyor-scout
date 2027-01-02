
import React, { useState, useCallback, useEffect, useMemo, useRef, Suspense, lazy } from 'react';
const DirectoryLeafletMap = lazy(() => import('./components/DirectoryLeafletMap.tsx').then(m => ({ default: m.DirectoryLeafletMap })));
const CompanyModal = lazy(() => import('./components/CompanyModal.tsx').then(m => ({ default: m.CompanyModal })));
const ClaimCompanyModal = lazy(() => import('./components/ClaimCompanyModal.tsx').then(m => ({ default: m.ClaimCompanyModal })));
import { JobList } from './components/JobList.tsx';
const JobModal = lazy(() => import('./components/JobModal.tsx').then(m => ({ default: m.JobModal })));
const ApplicationModal = lazy(() => import('./components/ApplicationModal.tsx').then(m => ({ default: m.ApplicationModal })));
import { useSurveyors } from './hooks/useSurveyors.ts';
import { useJobs } from './hooks/useJobs.ts';
import { User, Company, JobWithCompanyInfo, Location, ViewMode, CheckoutType, ApplicationStatus, BeforeInstallPromptEvent, AppEvent, AccessibilitySettings } from './types.ts';
import { Header, isCompanyOwner } from './components/Header.tsx';
import { SurveyorList } from './components/SurveyorList.tsx';
import { DirectoryFilterSidebar } from './components/DirectoryFilterSidebar.tsx';
import { useAuth } from './hooks/useAuth.ts';
const AuthModal = lazy(() => import('./components/AuthModal.tsx').then(m => ({ default: m.AuthModal })));
const AdminDashboard = lazy(() => import('./components/AdminDashboard.tsx').then(m => ({ default: m.AdminDashboard })));
const CheckoutModal = lazy(() => import('./components/CheckoutModal.tsx').then(m => ({ default: m.CheckoutModal })));
const StartPostingModal = lazy(() => import('./components/Jobs/StartPostingModal.tsx').then(m => ({ default: m.StartPostingModal })));
const AIAssistant = lazy(() => import('./components/AIAssistant.tsx').then(m => ({ default: m.AIAssistant })));
import { MarvinIcon, MarvinGoldIcon, ArrowLeftIcon } from './components/icons.tsx';
import { onOpenMarvin, MarvinContext } from './components/marvin/context.ts';
import { useApplicationTracker } from './hooks/useApplicationTracker.ts';
const MyApplicationsModal = lazy(() => import('./components/MyApplicationsModal.tsx').then(m => ({ default: m.MyApplicationsModal })));
const ReviewPromptModal = lazy(() => import('./components/ReviewPromptModal.tsx').then(m => ({ default: m.ReviewPromptModal })));
const TrustVerificationWizard = lazy(() => import('./components/TrustVerificationWizard.tsx').then(m => ({ default: m.TrustVerificationWizard })));
import { companies as allCompaniesData } from './services/database.ts';
import { useJobAlerts } from './hooks/useJobAlerts.ts';
import { companyService } from './services/companyService.ts';
import { listedFavorites } from './services/favoritesService.ts';
const JobMap = lazy(() => import('./components/JobMap.tsx').then(m => ({ default: m.JobMap })));
import { FooterNav } from './components/FooterNav.tsx';
import { useBreakpoint, getBreakpoint } from './hooks/useBreakpoint.ts';
import { ListSheetHandle, listSheetStyle } from './components/ui/ListSheetHandle.tsx';
import { settingsService } from './services/settingsService.ts';
const EventCalendar = lazy(() => import('./components/EventCalendar.tsx').then(m => ({ default: m.EventCalendar })));
import { Seo } from './components/Seo.tsx';
import { authService } from './services/authService.ts';
import { eventService } from './services/eventService.ts';
import { isDirectoryLoaded, loadCompanies, loadCompany } from './services/database.ts';
import { NOTIFY_EVENT } from './services/notify.ts';
const MobileDetailPanel = lazy(() => import('./components/MobileDetailPanel.tsx').then(m => ({ default: m.MobileDetailPanel })));
import { XIcon } from './components/icons.tsx';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { useNavigate, useLocation } from 'react-router-dom';
import { geocodeAddress } from './utils/googleMapsLoader.ts';
import { PageSkeleton } from './components/PageSkeleton.tsx';
import { trackUsage } from './services/usage.ts';
import { api } from './services/api.ts';
import { userSync, onUserDataChange } from './services/userSync.ts';
import { pathsByView, readScoutRoute, scoutShareLink, scoutCanonical, PUBLIC_SCOUT_ORIGIN } from './utils/scoutRoutes.ts';
const OnboardingWizard = lazy(() => import('./components/Org/OnboardingWizard.tsx').then(m => ({ default: m.OnboardingWizard })));
const JobEditor = lazy(() => import('./components/Jobs/JobEditor.tsx').then(m => ({ default: m.JobEditor })));
const PropertySearch = lazy(() => import('./components/Directory/PropertySearch.tsx').then(m => ({ default: m.PropertySearch })));
const MyRequests = lazy(() => import('./components/Directory/MyRequests.tsx').then(m => ({ default: m.MyRequests })));
const SavedPage = lazy(() => import('./components/Saved/SavedPage.tsx').then(m => ({ default: m.SavedPage })));
const SeekerHub = lazy(() => import('./components/Seeker/SeekerHub.tsx').then(m => ({ default: m.SeekerHub })));
const OrgDashboard = lazy(() => import('./components/Org/OrgDashboard.tsx').then(m => ({ default: m.OrgDashboard })));
const EmployerDashboard = lazy(() => import('./components/Employer/EmployerDashboard.tsx').then(m => ({ default: m.EmployerDashboard })));
import { useTranslation } from 'react-i18next';
import { Toaster } from 'sonner';
import { useToast } from './hooks/useToast.ts';
import { Footer } from './components/Footer.tsx';
import { PassportButton } from './components/PassportButton.tsx';
const PrivacyPolicy = lazy(() => import('./pages/LegalPages.tsx').then(m => ({ default: m.PrivacyPolicy })));
const TermsOfService = lazy(() => import('./pages/LegalPages.tsx').then(m => ({ default: m.TermsOfService })));
const Sitemap = lazy(() => import('./pages/LegalPages.tsx').then(m => ({ default: m.Sitemap })));
const StudioPage = lazy(() => import('./components/Studio/StudioPage.tsx').then(m => ({ default: m.StudioPage })));
const RecruiterPublicPage = lazy(() => import('./components/Studio/RecruiterPublicPage.tsx').then(m => ({ default: m.RecruiterPublicPage })));
const VendorPublicPage = lazy(() => import('./components/Studio/VendorPublicPage.tsx').then(m => ({ default: m.VendorPublicPage })));
const TalentInvitesPage = lazy(() => import('./components/Studio/TalentInvitesPage.tsx').then(m => ({ default: m.TalentInvitesPage })));
const PartnerProgramPage = lazy(() => import('./components/PartnerProgramPage.tsx').then(m => ({ default: m.PartnerProgramPage })));
const ShortlistPages = lazy(() => import('./pages/ShortlistPages.tsx').then(m => ({ default: m.ShortlistPages })));
const SurveyorProfilePage = lazy(() => import('./components/SurveyorProfilePage.tsx').then(m => ({ default: m.SurveyorProfilePage })));
const ResumePage = lazy(() => import('./components/Career/ResumePage.tsx').then(m => ({ default: m.ResumePage })));
const PDHPage = lazy(() => import('./components/Career/PDHPage.tsx').then(m => ({ default: m.PDHPage })));
const ProfilePage = lazy(() => import('./components/Career/ProfilePage.tsx').then(m => ({ default: m.ProfilePage })));
const TalentPage = lazy(() => import('./components/Career/TalentPage.tsx').then(m => ({ default: m.TalentPage })));
const MentorshipPage = lazy(() => import('./components/Career/MentorshipPage.tsx').then(m => ({ default: m.MentorshipPage })));
const InboxPage = lazy(() => import('./components/Career/InboxPage.tsx').then(m => ({ default: m.InboxPage })));
const Marketplace = lazy(() => import('./components/Marketplace.tsx').then(m => ({ default: m.Marketplace })));
const ExchangePage = lazy(() => import('./components/Exchange/ExchangePage.tsx').then(m => ({ default: m.ExchangePage })));
const MarketItemPage = lazy(() => import('./components/MarketItemPage.tsx').then(m => ({ default: m.MarketItemPage })));
const ListingPage = lazy(() => import('./components/Listings/ListingPage.tsx').then(m => ({ default: m.ListingPage })));
const PinProofRoot = lazy(() => import('./components/features/pinproof/PinProofRoot.tsx').then(m => ({ default: m.PinProofRoot })));
const BoundaryAnalysis = lazy(() => import('./components/features/boundary/BoundaryAnalysis.tsx').then(m => ({ default: m.BoundaryAnalysis })));
const LandingPages = lazy(() => import('./pages/LandingPages.tsx').then(m => ({ default: m.LandingPages })));
import type { PersonaType } from './pages/LandingPages.tsx';
const ToolPage = lazy(() => import('./pages/ToolPage.tsx').then(m => ({ default: m.ToolPage })));
const LandingPage = lazy(() => import('./pages/LandingPage.tsx').then(m => ({ default: m.LandingPage })));
import { SignInGate } from './components/Career/Page.tsx';
import { PERSONAS } from './utils/scoutRoutes.ts';
import { US_STATES } from './utils/usStates.ts';
import { useInboxCount } from './hooks/useInboxCount.ts';
import { attachWatchlistUser } from './services/watchlist.ts';
import { rememberRole, PERSONA_ROLE } from './services/door.ts';
import { RoleWelcomeSheet } from './components/Welcome/RoleWelcomeSheet.tsx';

/** Why a page asks for sign-in, shown in the sign-in dialog. */
const SIGN_IN_REASONS: Partial<Record<ViewMode, string>> = {
    resume: 'Sign in to build your résumé. It is saved to your account so firms and recruiters can find you.',
    'seeker-hub': 'Sign in to keep track of your applications and job alerts.',
    'my-requests': 'Sign in to see the quote requests you have sent and the replies from firms.',
    'post-job': 'Sign in to post a job. Applications come back to your account.',
    onboarding: 'Sign in to add or claim your firm, so only you can edit its listing.',
    'org-dashboard': 'Sign in to manage your firm.',
    inbox: 'Sign in to read your messages.',
    candidates: 'Sign in with a firm account to search surveyors who are open to work.',
    marketplace: 'Sign in to list equipment or contact a seller.',
    mentorship: 'Sign in to find a mentor or offer to be one.',
    'pdh-tracking': 'Sign in to keep your PDH hours in one place.',
    studio: 'Sign in to open your studio.',
    'talent-invites': 'Sign in to see invitations from recruiters.',
    'property-search': 'Sign in so the firms you contact can reply to you.',
    pinproof: 'Sign in to claim properties, request surveys and keep your survey records in one place.',
    'boundary-analysis': 'Sign in to analyze boundary disputes with AI.',
};


const App: React.FC = () => {
    const { t } = useTranslation();
    const { showToast } = useToast();
    const navigate = useNavigate();
    const location = useLocation();

    const routeSearch = window.location.hash ? location.search : window.location.search;
    const { viewMode, slug } = useMemo(
        () => readScoutRoute(location.pathname, routeSearch),
        [location.pathname, routeSearch]
    );
    // Saved (/my-favorites) has its own page; the directory only filters to saved firms when asked.
    const directoryActive = viewMode === 'directory';
    const [directoryVisited, setDirectoryVisited] = useState(directoryActive);
    const [lastDirectoryScope, setLastDirectoryScope] = useState(viewMode);
    const [directoryRequestFinished, setDirectoryRequestFinished] = useState(isDirectoryLoaded);

    useEffect(() => {
        if (directoryActive) {
            setDirectoryVisited(true);
            setLastDirectoryScope(viewMode);
        }
    }, [directoryActive, viewMode]);

    const navigateTo = useCallback((path: string, state?: { returnTo: ViewMode }, replace = false) => {
        if (path !== location.pathname + location.search) navigate(path, { state, replace });
    }, [location.pathname, location.search, navigate]);

    const setViewMode = useCallback((mode: ViewMode) => {
        const path = pathsByView[mode];
        if (path) navigateTo(path);
    }, [navigateTo]);

    const [accessibilitySettings, setAccessibilitySettings] = useState<AccessibilitySettings>(() => {
        const saved = localStorage.getItem('accessibility_settings');
        if (saved) {
            try {
                return JSON.parse(saved);
            } catch (err) {
                console.error('Failed to parse accessibility_settings from localStorage:', err);
                localStorage.removeItem('accessibility_settings');
            }
        }
        return {
            highContrast: false,
            reducedMotion: false,
            listOnlyView: false,
        };
    });

    const prefersReducedMotion = useReducedMotion();
    const reducedMotion = accessibilitySettings.reducedMotion || !!prefersReducedMotion;
    // The mobile list/map choice lives in the URL (?view=map) so refresh and Back keep it.
    const [mobileView, setMobileViewState] = useState<'list' | 'map'>(() => new URLSearchParams(routeSearch).get('view') === 'map' ? 'map' : 'list');
    const setMobileView = setMobileViewState;
    // Mirror the choice into the current URL (replace, so it doesn't add history entries).
    useEffect(() => {
        const params = new URLSearchParams(location.search);
        const want = mobileView === 'map' ? 'map' : null;
        if (params.get('view') === want) return;
        if (want) params.set('view', want); else params.delete('view');
        const qs = params.toString();
        navigate(location.pathname + (qs ? `?${qs}` : ''), { replace: true, state: location.state });
    }, [mobileView, location.pathname, location.search, location.state, navigate]);
    const breakpoint = useBreakpoint();
    const isMobile = breakpoint === 'phone';

    // Smooth, eased page transition on every view change (no remount, so kept-alive views keep their state).
    const mainRef = useRef<HTMLElement>(null);
    const lastViewRef = useRef(viewMode);
    useEffect(() => {
        if (lastViewRef.current === viewMode) return;
        lastViewRef.current = viewMode;
        const el = mainRef.current;
        if (!el || reducedMotion || !el.animate) return;
        el.animate(
            [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }],
            { duration: 380, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
        );
    }, [viewMode, reducedMotion]);

    const [companyOverride, setCompanyOverride] = useState<{ source: Company; updated: Company } | null>(null);
    const [manageModalCompany, setManageModalCompany] = useState<Company | null>(null);
    const [activeCompanyId, setActiveCompanyId] = useState<string | null>(null);
    const [hoveredCompanyId, setHoveredCompanyId] = useState<string | null>(null);
    const [hoveredJobId, setHoveredJobId] = useState<string | null>(null);
    
    // Mobile Map Interaction
    const [mobilePreviewItem, setMobilePreviewItem] = useState<any>(null);

    // Events Data State
    const [events, setEvents] = useState<AppEvent[]>([]);

    const [isClaimModalOpen, setIsClaimModalOpen] = useState(false);
    // A claim link (the QR code a crew member shows their boss): /?claim=<firm id> opens that firm's claim form.
    const claimLinkFor = new URLSearchParams(routeSearch).get('claim');
    const claimLinkDone = useRef<string | null>(null);
    useEffect(() => {
        if (!claimLinkFor || claimLinkDone.current === claimLinkFor) return;
        claimLinkDone.current = claimLinkFor;
        loadCompany(claimLinkFor)
            .then((c) => { setCompanyToClaim(c); setIsClaimModalOpen(true); })
            .catch(() => showToast("That firm couldn't be found. Search for it in the directory.", 'error'));
    }, [claimLinkFor]);
    const [companyToClaim, setCompanyToClaim] = useState<Company | null>(null);
    const [isApplicationModalOpen, setIsApplicationModalOpen] = useState(false);
    const [jobToApply, setJobToApply] = useState<JobWithCompanyInfo | null>(null);
    useEffect(()=>{if(isApplicationModalOpen&&jobToApply&&!jobToApply.imported)trackUsage('apply_click',{jobId:jobToApply.id});},[isApplicationModalOpen,jobToApply?.id]);
    const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
    const [authReason, setAuthReason] = useState<string | undefined>();
    // Ask for sign-in only when an action needs it, saying why (falls back to the page's reason).
    const askSignIn = (reason?: string) => { setAuthReason(reason); setIsAuthModalOpen(true); };
    // Back from Land Surveyors United's sign-in (?from=lsu): finish with a websim account if needed.
    const [fromLsu, setFromLsu] = useState(() => new URLSearchParams(routeSearch).get('from') === 'lsu');
    // Role pages suggest the role to preselect at sign-up.
    useEffect(() => { const r = PERSONA_ROLE[viewMode]; if (r) rememberRole(r); }, [viewMode]);
    const [isCheckoutModalOpen, setIsCheckoutModalOpen] = useState(false);
    const [checkoutType, setCheckoutType] = useState<CheckoutType | null>(null);
    const [isStartPostingOpen, setIsStartPostingOpen] = useState(false);
    const [isAIAssistantOpen, setIsAIAssistantOpen] = useState(false);
    const [marvinLoaded, setMarvinLoaded] = useState(false);
    useEffect(() => { if (isAIAssistantOpen) setMarvinLoaded(true); }, [isAIAssistantOpen]);
    // "Ask Marvin" buttons on job ads, firm profiles and the job form open Marvin with that page attached.
    const [marvinOpenRequest, setMarvinOpenRequest] = useState<{ context: MarvinContext | null; at: number } | null>(null);
    useEffect(() => onOpenMarvin((context) => {
        setMarvinOpenRequest({ context, at: Date.now() });
        setIsAIAssistantOpen(true);
        setUnreadMarvinCount(0);
    }), []);
    const [isVerificationWizardOpen, setIsVerificationWizardOpen] = useState(false);

    const { 
        companies, 
        allDirectoryCompanies,
        baseCompanies,
        allFilteredCompanies,
        searchTerm: surveyorSearch, 
        setSearchTerm: setSurveyorSearch, 
        userLocation, 
        setUserLocation, 
        sortBy, 
        setSortBy, 
        refreshData, 
        favoriteIds, 
        toggleFavorite, 
        showFavoritesOnly, 
        setShowFavoritesOnly, 
        allTags, 
        allCertifications, 
        stateFilter, 
        setStateFilter, 
        cityFilter,
        setCityFilter,
        zipFilter,
        setZipFilter,
        tagFilter, 
        setTagFilter, 
        ratingFilter,
        setRatingFilter,
        hiringFilter, 
        setHiringFilter, 
        experienceFilter, 
        setExperienceFilter, 
        certificationFilter, 
        setCertificationFilter, 
        availabilityFilter, 
        setAvailabilityFilter,
        specializationFilter,
        setSpecializationFilter,
        servicesFilter,
        setServicesFilter,
        firmSizeFilter,
        setFirmSizeFilter,
        radiusFilter,
        setRadiusFilter,
        loadMore,
        hasMore,
        isOffline: surveyorsOffline,
        isUsingOfflineCache: surveyorsUsingCache
    } = useSurveyors(false);
    // Counts leave out saved firms that are no longer listed (the Saved page offers to remove them).
    const savedFirmCount = useMemo(() => directoryRequestFinished ? listedFavorites(favoriteIds, baseCompanies, true).listed.length : favoriteIds.length, [favoriteIds, baseCompanies, directoryRequestFinished]);
    const { user, logout, updateUser, isLoading: authLoading, isAdmin, realIsAdmin, viewAsRole } = useAuth();
    useEffect(() => { if (!authLoading) attachWatchlistUser(user?.id ?? null); }, [user?.id, authLoading]);
    useEffect(() => {
        if (!fromLsu || authLoading) return;
        if (user) { setFromLsu(false); showToast('Welcome back from Land Surveyors United.', 'success'); }
        else setIsAuthModalOpen(true);
    }, [fromLsu, authLoading, !!user]);
    // While an admin previews a member type, firm tools follow that type rather than the admin's own firms.
    const ownsFirm = viewAsRole ? viewAsRole.ownsFirm : !!user && companies.some(c => c.claimedByUserId === user.id || user.ownedCompanyIds?.includes(c.id));
    // Firms and agencies this person can list jobs for (owner, manager or recruiter seat, or an approved agency).
    const postableCompanies = user?.postableCompanies || [];
    const openListJob = () => {
        if (!user) askSignIn('Sign in to post a job. Applications come back to your account.');
        else if (postableCompanies.length) { setCheckoutType('job'); setIsCheckoutModalOpen(true); }
        else setIsStartPostingOpen(true);
    };
    // The studios open the same "List a Job" dialog as the header button.
    const listJobRef = useRef(openListJob);
    listJobRef.current = openListJob;
    useEffect(() => { const h = () => listJobRef.current(); window.addEventListener('scout:list-job', h); return () => window.removeEventListener('scout:list-job', h); }, []);
    const inboxCount = useInboxCount(user?.id);
    // "Install app" appears in the account menu only when the browser offers it.
    const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
    useEffect(() => {
        const onPrompt = (e: Event) => { e.preventDefault(); setInstallPrompt(e as BeforeInstallPromptEvent); };
        const onInstalled = () => setInstallPrompt(null);
        window.addEventListener('beforeinstallprompt', onPrompt);
        window.addEventListener('appinstalled', onInstalled);
        return () => { window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled); };
    }, []);

    // Personal data (favorites, alerts, tracker, RSVPs, settings) follows the account across devices.
    useEffect(() => {
        if (authLoading) return;
        userSync.start(user?.id ?? null);
    }, [user?.id, authLoading]);
    useEffect(() => {
        const offA11y = onUserDataChange('accessibility_settings', () => {
            try {
                const saved = JSON.parse(localStorage.getItem('accessibility_settings') || 'null');
                if (saved) setAccessibilitySettings(saved);
            } catch { /* ignore bad data */ }
        });
        const offSettings = onUserDataChange('surveyorScoutSettings', () => setIsAIAssistantEnabled(settingsService.isMarvinEnabled()));
        return () => { offA11y(); offSettings(); };
    }, []);
    // Anonymous daily counters for the admin Usage panel.
    useEffect(() => {
        if (!surveyorSearch || surveyorSearch.trim().length < 2) return;
        const t = setTimeout(() => trackUsage('search_directory'), 1500);
        return () => clearTimeout(t);
    }, [surveyorSearch]);

    // Gateway tools and landing pages hand visitors into the app, filtered to their area.
    const continueFromLanding = useCallback((q: string, target: 'directory' | 'find' | 'jobs') => {
        if (target === 'directory' && q) setSurveyorSearch(q);
        setViewMode(target === 'find' ? 'property-search' : target);
        window.scrollTo({ top: 0 });
    }, [setSurveyorSearch, setViewMode]);

    // A search passed in the URL (?q=…, e.g. from the share target) pre-fills the directory search once.
    const initialQueryApplied = useRef(false);
    useEffect(() => {
        if (initialQueryApplied.current) return;
        initialQueryApplied.current = true;
        const q = new URLSearchParams(routeSearch).get('q');
        if (q) setSurveyorSearch(q);
    }, [routeSearch, setSurveyorSearch]);

    const { jobs, allJobs, fallbackJobs, fallbackKind, searchTerm: jobSearch, setSearchTerm: setJobSearch, sortBy: jobSortBy, setSortBy: setJobSortBy, setUserLocation: setJobUserLocation, employmentTypeFilter, setEmploymentTypeFilter, experienceLevelFilter, setExperienceLevelFilter, remoteFilter, setRemoteFilter, minSalaryFilter, setMinSalaryFilter, sourceFilter: jobSourceFilter, setSourceFilter: setJobSourceFilter, isOffline: jobsOffline, isUsingOfflineCache: jobsUsingCache } = useJobs(user, baseCompanies);
    const profileCompany = viewMode === 'surveyor-profile' && slug
        ? baseCompanies.find(c => c.slug === slug) || baseCompanies.find(c => c.id === slug)
        : undefined;
    const selectedCompany = companyOverride && companyOverride.source === profileCompany
        ? companyOverride.updated
        : profileCompany;
    useEffect(()=>{
        // Old links (firm ids, retired or merged slugs) resolve on the server; move the address to the current slug.
        if(viewMode==='surveyor-profile'&&slug)loadCompany(slug).then(c=>{
            if(c?.slug&&c.slug!==slug&&!baseCompanies.some(x=>x.slug===slug))navigate(`/?company=${encodeURIComponent(c.slug)}`,{replace:true,state:location.state});
        }).catch(e=>showToast(e.message,'error'));
    },[viewMode,slug]);
    useEffect(()=>{
        if(viewMode==='employer-dashboard'&&user?.id){
            const ids=(user as any).ownedCompanyIds||[];
            for(const id of ids)loadCompany(id,true).catch(()=>{});
        }
    },[viewMode,user?.id]);
    const selectedJob = viewMode === 'jobs' && slug
        ? jobs.find(job => job.slug === slug) || allJobs.find(job => job.slug === slug)
        : undefined;
    const selectedEventId = viewMode === 'events' && slug
        ? events.find(event => event.slug === slug)?.id || null
        : null;

    useEffect(() => {
        const nextA11y = JSON.stringify(accessibilitySettings);
        if (localStorage.getItem('accessibility_settings') !== nextA11y) {
            localStorage.setItem('accessibility_settings', nextA11y);
            userSync.touch('accessibility_settings');
        }
        if (accessibilitySettings.highContrast) {
            document.documentElement.classList.add('high-contrast');
        } else {
            document.documentElement.classList.remove('high-contrast');
        }

        if (accessibilitySettings.reducedMotion) {
            document.documentElement.classList.add('reduced-motion');
        } else {
            document.documentElement.classList.remove('reduced-motion');
        }
    }, [accessibilitySettings]);

    // Applying needs an account (applications are tied to it), so send guests to sign in first.
    const applyAfterSignIn = useRef(false);
    useEffect(() => {
        // Imported jobs are applied for on the original site, so no account is needed.
        if (isApplicationModalOpen && !authLoading && !user && !jobToApply?.imported) {
            setIsApplicationModalOpen(false);
            applyAfterSignIn.current = true;
            askSignIn('Sign in to apply. Your application is saved to your account so you can follow it.');
        }
        // Back from signing in: pick up the application where they left off.
        if (user && applyAfterSignIn.current && jobToApply) {
            applyAfterSignIn.current = false;
            setIsApplicationModalOpen(true);
        }
    }, [isApplicationModalOpen, authLoading, user, jobToApply]);

    // Load the directory from the server, and surface service-level messages as toasts.
    useEffect(() => {
        let active = true;
        loadCompanies().then(() => {
            if (active) setDirectoryRequestFinished(true);
        });
        const onNotify = (e: Event) => {
            const { message, type } = (e as CustomEvent).detail || {};
            if (message) showToast(message, type || 'info');
        };
        window.addEventListener(NOTIFY_EVENT, onNotify);
        return () => {
            active = false;
            window.removeEventListener(NOTIFY_EVENT, onNotify);
        };
    }, [showToast]);

    const { trackedApplications, trackApplication, updateApplicationStatus, untrackApplication, updateApplicationNotes, updateApplicationReminders } = useApplicationTracker(user?.id);
    const { alerts, addAlert, removeAlert } = useJobAlerts();
    // The board's current search as a job alert (the server notifies on new matching posts).
    const currentJobSearch = {
        searchTerm: jobSearch.trim(),
        location: remoteFilter === 'remote' ? 'Remote' : '',
        employmentType: employmentTypeFilter,
        experienceLevel: experienceLevelFilter,
    };
    const hasJobSearchCriteria = !!(currentJobSearch.searchTerm || currentJobSearch.location || currentJobSearch.employmentType !== 'all' || currentJobSearch.experienceLevel !== 'all');
    const isJobSearchSaved = alerts.some(a => (a.searchTerm || '').trim().toLowerCase() === currentJobSearch.searchTerm.toLowerCase()
        && (a.location || '') === currentJobSearch.location && (a.employmentType || 'all') === currentJobSearch.employmentType && (a.experienceLevel || 'all') === currentJobSearch.experienceLevel);
    const saveJobSearch = () => {
        if (!user) { askSignIn('Sign in to get an alert when new jobs match this search.'); return; }
        if (isJobSearchSaved) return;
        const label = [currentJobSearch.searchTerm, currentJobSearch.experienceLevel !== 'all' ? currentJobSearch.experienceLevel : '', currentJobSearch.employmentType !== 'all' ? currentJobSearch.employmentType : ''].filter(Boolean).join(' · ') || 'Surveying';
        addAlert({ ...currentJobSearch, name: `${label} jobs${currentJobSearch.location ? ` · ${currentJobSearch.location}` : ''}` });
    };






    // isAIAssistantEnabled tracks settings, showMarvinFab shows the Marvin FAB (with Framer Motion unread pulse badge)
    const [isAIAssistantEnabled, setIsAIAssistantEnabled] = useState(settingsService.isMarvinEnabled());
    const [showMarvinFab, setShowMarvinFab] = useState(true);
    const [unreadMarvinCount, setUnreadMarvinCount] = useState<number>(0);

    const [isDashboardModalOpen, setIsDashboardModalOpen] = useState(false);
    const [dashboardDefaultTab, setDashboardDefaultTab] = useState<any>('pipeline');
    const [reviewPromptCompany, setReviewPromptCompany] = useState<Company | null>(null);
    const [openReviewForm, setOpenReviewForm] = useState(false);
    const [initialAlertData, setInitialAlertData] = useState<Partial<any> | null>(null);
    const [mapCenter, setMapCenter] = useState<Location>({ lat: 39.8283, lng: -98.5795 });
    const [mapZoom, setMapZoom] = useState(4);
    const [jobMapFocus, setJobMapFocus] = useState<Location | null>(null);
    const [isLocating, setIsLocating] = useState(false);
    const [isJobMapVisible, setIsJobMapVisible] = useState(true);
    const [isMapVisible, setIsMapVisible] = useState(true);
    const [directoryMapVisited, setDirectoryMapVisited] = useState(false);
    const directoryMapEnabled = !accessibilitySettings.listOnlyView && (isMobile ? mobileView === 'map' : isMapVisible);
    // Phones: the list is a sheet over the map (drag down for the map, up for the list) instead of two separate screens.
    const directoryListOverMap = isMobile && !accessibilitySettings.listOnlyView;
    const jobsListOverMap = isMobile && !accessibilitySettings.listOnlyView;
    // Phones: corner buttons hide while anything scrolls, and lift above the list's peek strip when the map is showing.
    const listPeeking = (directoryActive || viewMode === 'jobs') && (directoryListOverMap || jobsListOverMap) && mobileView === 'map';
    useEffect(() => {
        document.documentElement.classList.toggle('scout-peek', listPeeking);
    }, [listPeeking]);
    useEffect(() => {
        if (!isMobile) return;
        const root = document.documentElement;
        let timer = 0;
        const onScroll = () => {
            root.classList.add('scout-scrolling');
            window.clearTimeout(timer);
            timer = window.setTimeout(() => root.classList.remove('scout-scrolling'), 900);
        };
        document.addEventListener('scroll', onScroll, { capture: true, passive: true });
        return () => { document.removeEventListener('scroll', onScroll, { capture: true } as any); window.clearTimeout(timer); root.classList.remove('scout-scrolling'); };
    }, [isMobile]);
    useEffect(() => {
        if (directoryActive && directoryMapEnabled) setDirectoryMapVisited(true);
    }, [directoryActive, directoryMapEnabled]);
    // Desktop remembers whether the filter sidebar was collapsed; phones start with it closed.
    const [isFilterSidebarOpen, setIsFilterSidebarOpen] = useState<boolean>(() => {
        if (typeof window === 'undefined') return true;
        if (getBreakpoint() !== 'desktop') return false;
        try { return localStorage.getItem('scoutFilterSidebar') !== 'collapsed'; } catch { return true; }
    });
    useEffect(() => {
        if (breakpoint !== 'desktop') return;
        try { localStorage.setItem('scoutFilterSidebar', isFilterSidebarOpen ? 'open' : 'collapsed'); } catch { /* ignore */ }
    }, [isFilterSidebarOpen, breakpoint]);
    
    // Chat state

    // PWA State
    const [isOffline, setIsOffline] = useState(!navigator.onLine);

    // Fetch Events on Mount for Map Layer
    useEffect(() => {
        const unsubscribe = eventService.onEventsChange((newEvents) => {
            setEvents(newEvents);
        });
        
        // Trigger external fetches
        eventService.fetchExternalEvents();
        eventService.fetchNSPSEvents();
        
        return () => unsubscribe();
    }, []);

    useEffect(() => {
        
        const handleOnline = () => setIsOffline(false);
        const handleOffline = () => setIsOffline(true);
        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);
        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
        };
    }, []);


    useEffect(() => { if (userLocation) setJobUserLocation(userLocation); }, [userLocation, setJobUserLocation]);
    
    const handleToggleAIAssistant = () => { const newState = !isAIAssistantEnabled; settingsService.setMarvinEnabled(newState); setIsAIAssistantEnabled(newState); };
    const handleMyLocationClick = () => {
        setIsLocating(true);
        try {
            navigator.geolocation.getCurrentPosition((position) => {
                const location = { lat: position.coords.latitude, lng: position.coords.longitude };
                setUserLocation(location);
                if (viewMode === 'jobs') {
                    setJobMapFocus(location);
                } else {
                    setMapCenter(location);
                    setMapZoom(16);
                }
                setIsLocating(false);
            }, (error) => { 
                console.error('Geolocation error:', error);
                showToast('Could not get your location. Please check your browser permissions.', 'error');
                setIsLocating(false); 
            }, {
                enableHighAccuracy: true,
                timeout: 10000,
                maximumAge: 15000,
            });
        } catch (err) {
            console.error('Geolocation failed to initiate:', err);
            setIsLocating(false);
        }
    };

    const [locationSearchTerm, setLocationSearchTerm] = useState('');
    const geocodeTimeoutRef = useRef<NodeJS.Timeout | null>(null);

    const handleLocationSearch = (term: string) => {
        setLocationSearchTerm(term);
        if (geocodeTimeoutRef.current) clearTimeout(geocodeTimeoutRef.current);

        if (!term) {
            setUserLocation(null);
            return;
        }

        geocodeTimeoutRef.current = setTimeout(async () => {
            const loc = await geocodeAddress(term);
            if (loc) {
                setUserLocation(loc);
                setMapCenter(loc);
                setMapZoom(10);
            } else {
                showToast(`Couldn't find "${term}". Try a city and state, like "Mobile, AL".`, 'info');
            }
        }, 800);
    };

    const handleCompanySelect = useCallback((company: Company | null) => {
        if (company) {
            navigateTo(
                `/surveyor/${encodeURIComponent(company.slug)}`,
                directoryActive ? { returnTo: viewMode } : undefined
            );
        } else {
            setOpenReviewForm(false);
            if (location.state?.returnTo === 'directory' || location.state?.returnTo === 'favorites' || location.state?.returnTo === 'property-search') navigate(-1);
            else navigateTo('/directory', undefined, true);
        }
    }, [directoryActive, location.state, navigate, navigateTo, viewMode]);

    const handleJobSelect = useCallback((job: JobWithCompanyInfo | null) => {
        if (job) {
            setJobMapFocus(job.companyLocation);
            if (isMobile) setMobileView('map');
            const returnToJobs = !slug || location.state?.returnTo === 'jobs';
            navigateTo(`/job/${encodeURIComponent(job.slug)}`, returnToJobs ? { returnTo: 'jobs' } : undefined, !!slug);
        } else if (slug) {
            if (location.state?.returnTo === 'jobs') navigate(-1);
            else navigateTo('/jobs', undefined, true);
        }
    }, [isMobile, location.state, navigate, navigateTo, slug]);

    const handleEventSelect = useCallback((event: AppEvent | null) => {
        if (event) {
            const returnToEvents = !slug || location.state?.returnTo === 'events';
            navigateTo(`/event/${encodeURIComponent(event.slug)}`, returnToEvents ? { returnTo: 'events' } : undefined, !!slug);
        } else if (slug) {
            if (location.state?.returnTo === 'events') navigate(-1);
            else navigateTo('/events', undefined, true);
        }
    }, [location.state, navigate, navigateTo, slug]);


    useEffect(() => {
        if (!jobSearch || jobSearch.trim().length < 2) return;
        const t = setTimeout(() => trackUsage('search_jobs'), 1500);
        return () => clearTimeout(t);
    }, [jobSearch]);
    const viewedCompanyId = viewMode === 'surveyor-profile' ? selectedCompany?.id : undefined;
    useEffect(() => { if (viewedCompanyId) trackUsage('profile_view',{companyId:viewedCompanyId}); }, [viewedCompanyId]);
    const viewedJobId = viewMode === 'jobs' ? selectedJob?.id : undefined;
    // Where a job view came from, for the firm's per-job analytics: a utm_source tag (alerts, the www site,
    // job feeds add one), else Google or another site that linked here, else browsing the board.
    useEffect(() => {
        if (!viewedJobId) return;
        const q = new URLSearchParams(`${window.location.search}&${window.location.hash.split('?')[1] || ''}`);
        const ref = document.referrer;
        const src = q.get('utm_source') || (/google\./.test(ref) ? 'google' : /surveyorscout\.com/.test(ref) ? 'www' : ref && !ref.includes(window.location.host) ? 'other' : 'board');
        trackUsage('job_view', { jobId: viewedJobId, src });
    }, [viewedJobId]);

    // SEO: Determine dynamic props based on selection
    let seoTitle = 'Surveyor Scout';
    let seoDesc = 'Find the best land surveyors and surveying jobs near you.';
    let seoCompany = undefined;
    
    if (viewMode === 'surveyor-profile' && selectedCompany) {
        const place = !selectedCompany.officeUnconfirmed && selectedCompany.address?.city ? ` in ${selectedCompany.address.city}, ${selectedCompany.address.state}` : '';
        seoTitle = `${selectedCompany.name} | ${selectedCompany.services?.length ? 'Land Surveying' : 'Surveying'}${place}`;
        seoCompany = selectedCompany;
    } else if (viewMode === 'jobs') {
        seoTitle = selectedJob ? `${selectedJob.title} — ${selectedJob.companyName}` : 'Land Surveying Jobs';
    } else if (viewMode === 'directory') {
        seoTitle = 'Land Surveyor Directory';
    } else if (viewMode === 'events') {
        seoTitle = 'Surveying Events & PDH';
    } else if (viewMode === 'resume') {
        seoTitle = 'Resume';
    } else if (viewMode === 'pdh-tracking') {
        seoTitle = 'PDH Tracker';
    } else if (viewMode === 'profile') {
        seoTitle = 'Profile';
    } else if (viewMode === 'candidates') {
        seoTitle = 'Talent';
    } else if (viewMode === 'mentorship') {
        seoTitle = 'Surveyor Mentorship';
    } else if (viewMode === 'inbox') {
        seoTitle = 'Inbox';
    } else if (viewMode === 'marketplace') {
        seoTitle = new URLSearchParams(routeSearch).has('exchange') ? 'A to Zenith Equipment Exchange' : 'Surveying Equipment Marketplace';
    } else if (viewMode === 'pinproof') {
        seoTitle = 'PinProof';
    } else if (viewMode === 'boundary-analysis') {
        seoTitle = 'Boundary AI';
    } else if ((PERSONAS as readonly string[]).includes(viewMode)) {
        seoTitle = 'Role Portals';
    } else if (viewMode === 'partner-program') {
        seoTitle = slug === 'vendors' ? 'Vendors · Coming soon' : 'Recruiters · Coming soon';
    } else if (viewMode === 'studio') {
        seoTitle = slug === 'vendor' ? 'Vendor Studio' : slug === 'recruiter' ? 'Recruiter Studio' : 'Studio';
    } else if (viewMode === 'recruiter-page' || viewMode === 'vendor-page') {
        seoTitle = viewMode === 'vendor-page' ? 'Vendor' : 'Recruiter';
    } else if (viewMode === 'tool-page') {
        seoTitle = 'Tools';
    } else if (viewMode === 'landing-page') {
        seoTitle = 'Find a land surveyor';
    } else if (viewMode === 'talent-invites') {
        seoTitle = 'Recruiter invitations';
    } else if (viewMode === 'shortlist') {
        const code = slug && /^[a-z]{2}$/i.test(slug) ? slug.toUpperCase() : '';
        const stateLabel = code && US_STATES.find(s => s.abbr === code)?.name;
        seoTitle = slug?.toLowerCase() === 'methodology' ? 'State Shortlist Methodology' : stateLabel ? `State Shortlist · ${stateLabel}` : 'Surveyor Scout State Shortlist';
    }
    const seoUrl = viewMode === 'surveyor-profile' && selectedCompany
        ? scoutCanonical('company', selectedCompany.slug)
        : viewMode === 'jobs' && selectedJob ? scoutCanonical('job', selectedJob.slug)
        : !slug && ['jobs','directory','marketplace'].includes(viewMode) ? PUBLIC_SCOUT_ORIGIN + '/' + viewMode
        : viewMode === 'property-search' ? PUBLIC_SCOUT_ORIGIN + '/' : undefined;


    // Admin-featured firms first, then top-rated ones.
    const featuredSurveyors = useMemo(() => {
        // Featured firms take turns: the order rotates daily so every paying firm gets home-page time.
        const day = Math.floor(Date.now() / 864e5);
        const all = companies.filter(c => c.isFeatured);
        const picked = all.map((_, i) => all[(i + day) % all.length]);
        const topRated = companies
            .filter(c => !c.isFeatured && c.rating >= 4.5 && c.reviewCount > 10)
            .sort((a, b) => b.rating - a.rating);
        return [...picked, ...topRated].slice(0, 3);
    }, [companies]);

    return (
        <div className="h-[100dvh] flex flex-col bg-brand-primary text-white overflow-x-hidden">
            <a 
                href="#main-content"
                onClick={(event) => {
                    event.preventDefault();
                    document.getElementById('main-content')?.focus();
                }}
                className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-[100] bg-brand-accent text-black px-4 py-2 rounded-md font-bold shadow-xl ring-2 ring-white"
            >
                Skip to main content
            </a>
            

            <Seo 
                title={seoTitle} 
                description={seoDesc} 
                companyName={seoCompany?.name} 
                location={seoCompany?.address.city && !seoCompany.officeUnconfirmed ? `${seoCompany.address.city}, ${seoCompany.address.state}` : undefined}
                services={seoCompany?.services}
                phone={seoCompany?.phone}
                rating={seoCompany?.rating}
                reviewCount={seoCompany?.reviewCount}
                url={seoUrl}
                job={viewMode === 'jobs' && selectedJob && !selectedJob.employerHidden && !selectedJob.imported ? {
                    title: selectedJob.title, description: selectedJob.description, employmentType: selectedJob.employmentType,
                    postedDate: selectedJob.postedDate, location: selectedJob.location, companyName: selectedJob.companyName, salaryRange: selectedJob.salaryRange,
                } : undefined}
            />

            <Toaster position="top-right" richColors closeButton />

            <Header
                user={user}
                viewMode={viewMode}
                setViewMode={setViewMode}
                onLoginClick={() => askSignIn()}
                onAdminClick={() => navigateTo('/admin')}
                isAdmin={isAdmin}
                realIsAdmin={realIsAdmin}
                viewAsRole={viewAsRole}
                onDashboardClick={() => setIsDashboardModalOpen(true)}
                onViewProfile={(u) => navigateTo(`/?profile=${encodeURIComponent((u as any).username || u.slug)}`)}
                onAddListingClick={() => navigateTo('/list')}
                onPostJobClick={openListJob}
                onEnableMarvin={() => { setShowMarvinFab(true); setIsAIAssistantOpen(true); setUnreadMarvinCount(0); }}
                ownsFirm={ownsFirm}
                accessibilitySettings={accessibilitySettings}
                onAccessibilityChange={setAccessibilitySettings}
                favoriteCount={savedFirmCount}
                inboxCount={inboxCount}
                onInstallApp={installPrompt ? () => { installPrompt.prompt(); installPrompt.userChoice.finally(() => setInstallPrompt(null)); } : undefined}
            />
            
            <main ref={mainRef} id="main-content" className="flex-grow flex flex-col md:flex-row overflow-hidden relative min-h-0" tabIndex={-1}>
                {!directoryActive && (
                    <div key={viewMode} className="w-full h-full flex flex-col md:flex-row overflow-hidden relative min-h-0">
                        <Suspense fallback={<PageSkeleton />}>
                    {viewMode === 'onboarding' && (
                        <OnboardingWizard user={user} authLoading={authLoading} onSignIn={() => askSignIn()}
                            initialIntent={new URLSearchParams(routeSearch).get('intent') === 'job' ? 'job' : undefined} search={routeSearch} />
                    )}
                    {viewMode === 'org-dashboard' && <OrgDashboard user={user} authLoading={authLoading} onSignIn={() => askSignIn()}
                        companies={allCompaniesData}
                        renderLegacy={(company, section, goTo) => (
                            <EmployerDashboard user={user} company={company} allCompanies={allCompaniesData} onDataChange={refreshData}
                                embed={section} onHubTab={goTo} onViewPublicProfile={handleCompanySelect}
                                onPostJob={() => navigateTo(`/post-job?firm=${encodeURIComponent(company.id)}`)} />
                        )} />}
                    {viewMode === 'post-job' && <JobEditor user={user} authLoading={authLoading} onSignIn={() => askSignIn()} />}
                    {viewMode === 'property-search' && <PropertySearch onSignIn={() => askSignIn()} signedIn={!!user} />}
                    {viewMode === 'favorites' && <SavedPage user={user} authLoading={authLoading} onSignIn={() => askSignIn()} companies={baseCompanies}
                        directoryLoaded={directoryRequestFinished} favoriteIds={favoriteIds} toggleFavorite={toggleFavorite} />}
                    {viewMode === 'my-requests' && <MyRequests user={user} authLoading={authLoading} onSignIn={() => askSignIn()} />}
                    {viewMode === 'seeker-hub' && <SeekerHub user={user} authLoading={authLoading} onSignIn={() => askSignIn()} />}
                    {viewMode === 'employer-dashboard' && (
                        <EmployerDashboard 
                            user={user} 
                            company={allCompaniesData.find(c => ((user as any)?.ownedCompanyIds?.includes(c.id)||c.claimedByUserId===user?.id) && c.id === new URLSearchParams(window.location.search).get('firm')) || allCompaniesData.find(c => (user as any)?.ownedCompanyIds?.includes(c.id)||c.claimedByUserId === user?.id) || null}
                            allCompanies={allCompaniesData}
                            onDataChange={refreshData}
                            onPostJob={() => navigateTo('/list?intent=job')}
                            onClaimCompany={(c) => {
                                setCompanyToClaim(c);
                                setIsClaimModalOpen(true);
                            }}
                            onAddListing={() => navigateTo('/list')}
                            onViewPublicProfile={handleCompanySelect}
                        />
                    )}
                    {viewMode === 'admin-dashboard' && (
                        isAdmin
                            ? <AdminDashboard tab={slug} onClose={() => setViewMode('directory')} onDataChange={refreshData} />
                            : (
                                <div className="m-auto p-8 text-center max-w-sm">
                                    <h1 className="text-xl font-bold text-white mb-2">Admins only</h1>
                                    <p className="text-sm text-gray-300 mb-4">{user ? 'Your account does not have admin access to this project.' : 'Sign in with an admin account to open the admin dashboard.'}</p>
                                    <div className="flex gap-2 justify-center">
                                        {!user && <button onClick={() => askSignIn()} className="px-4 py-2 rounded-lg bg-brand-accent text-black font-bold">Sign in</button>}
                                        <button onClick={() => setViewMode('directory')} className="px-4 py-2 rounded-lg bg-gray-700 text-white font-bold">Back to directory</button>
                                    </div>
                                </div>
                            )
                    )}
                    {viewMode === 'privacy-policy' && <PrivacyPolicy onBack={() => setViewMode('directory')} />}
                    {viewMode === 'terms-of-service' && <TermsOfService onBack={() => setViewMode('directory')} />}
                    {viewMode === 'sitemap' && <Sitemap onBack={() => setViewMode('directory')} />}
                    {viewMode === 'partner-program' && <PartnerProgramPage slug={slug} user={user} onSignIn={() => askSignIn()} />}
                    {viewMode === 'studio' && <StudioPage slug={slug} user={user} isLoading={authLoading} realIsAdmin={realIsAdmin} onSignIn={() => askSignIn()} />}
                    {viewMode === 'recruiter-page' && slug && <RecruiterPublicPage slug={slug} user={user} onSignIn={() => askSignIn()} />}
                    {viewMode === 'vendor-page' && slug && <VendorPublicPage slug={slug} user={user} onSignIn={() => askSignIn()} />}
                    {viewMode === 'tool-page' && slug && <ToolPage slug={slug} signedIn={!!user} onSignIn={() => askSignIn()} onContinue={continueFromLanding} />}
                    {viewMode === 'landing-page' && slug && <LandingPage slug={slug} signedIn={!!user} isAdmin={isAdmin} onSignIn={() => askSignIn()} onContinue={continueFromLanding} />}
                    {viewMode === 'talent-invites' && <TalentInvitesPage user={user} isLoading={authLoading} onSignIn={() => askSignIn()} />}
                    {viewMode === 'shortlist' && <ShortlistPages slug={slug} onClaim={(id) => loadCompany(id)
                        .then((c) => { setCompanyToClaim(c); setIsClaimModalOpen(true); })
                        .catch((e) => showToast(e?.message || "That firm couldn't be loaded.", 'error'))} />}
                    {viewMode === 'resume' && (
                        <ResumePage user={user} isLoading={authLoading} onSignIn={() => askSignIn()} onUserUpdate={updateUser}
                            jobs={allJobs} tailorJobId={new URLSearchParams(routeSearch).get('tailor')} search={routeSearch} />
                    )}
                    {viewMode === 'profile' && slug && <ProfilePage username={slug} user={user} onSignIn={() => askSignIn()} />}
                    {viewMode === 'pdh-tracking' && <PDHPage user={user} isLoading={authLoading} onSignIn={() => askSignIn()} />}
                    {viewMode === 'candidates' && (
                        <TalentPage user={user} isLoading={authLoading} onSignIn={() => askSignIn()} isAdmin={isAdmin}
                            ownsFirm={ownsFirm || (!viewAsRole && !!user?.ownedCompanyIds?.length)}
                            onListFirm={() => { setCheckoutType('list'); setIsCheckoutModalOpen(true); }} />
                    )}
                    {viewMode === 'marketplace' && (slug
                        ? (slug.startsWith('lst-') ? <ListingPage slug={slug} user={user} onSignIn={() => askSignIn()} /> : <MarketItemPage slug={slug} />)
                        : new URLSearchParams(routeSearch).has('exchange')
                            ? <ExchangePage user={user} authLoading={authLoading} onSignIn={() => askSignIn()} search={routeSearch} />
                            : <Marketplace user={user} onSignIn={() => askSignIn()} />)}
                    {viewMode === 'mentorship' && <MentorshipPage user={user} isLoading={authLoading} onSignIn={() => askSignIn()} />}
                    {viewMode === 'pinproof' && (
                        <SignInGate user={user} loading={authLoading} title="PinProof" reason="Sign in to claim properties, request surveys and keep your survey records in one place." onSignIn={() => askSignIn()}>
                            <div className="w-full h-full overflow-y-auto"><PinProofRoot onExit={() => setViewMode('directory')} onSignIn={() => askSignIn()} /></div>
                        </SignInGate>
                    )}
                    {viewMode === 'boundary-analysis' && (
                        <SignInGate user={user} loading={authLoading} title="Boundary AI" reason="Sign in to analyze boundary disputes with AI." onSignIn={() => askSignIn()}>
                            <BoundaryAnalysis />
                        </SignInGate>
                    )}
                    {(PERSONAS as readonly string[]).includes(viewMode) && (
                        <>
                            <LandingPages
                                currentPersona={viewMode as PersonaType}
                                onSelectPersona={(p) => setViewMode(p)}
                                onNavigate={(mode) => setViewMode(mode)}
                                onAddListing={() => { setCheckoutType('list'); setIsCheckoutModalOpen(true); }}
                                onPostJob={openListJob}
                                onClaimListing={() => { setViewMode('directory'); showToast('Select your company from the list to claim ownership', 'info'); }}
                                user={user}
                                counts={{ firms: allDirectoryCompanies.length, jobs: allJobs.length, events: events.length }}
                            />
                        </>
                    )}
                    {viewMode === 'inbox' && <InboxPage user={user} isLoading={authLoading} onSignIn={() => askSignIn()} onOpenApplications={() => setIsDashboardModalOpen(true)} />}
                    {viewMode === 'events' && <EventCalendar user={user} selectedEventId={selectedEventId} onEventSelect={(id) => {
                        const event = events.find(e => e.id === id) || null;
                        handleEventSelect(event);
                    }} />}
                    
                    {viewMode === 'surveyor-profile' && selectedCompany && (
                        <SurveyorProfilePage
                            key={selectedCompany.id}
                            onSignIn={() => askSignIn()}
                            company={selectedCompany}
                            currentUser={user}
                            isFavorite={favoriteIds.includes(selectedCompany.id)}
                            onToggleFavorite={toggleFavorite}
                            onBack={() => handleCompanySelect(null)}
                            onClaimListing={(c) => { setCompanyToClaim(c); setIsClaimModalOpen(true); }}
                            onApplyForJob={(job) => { setJobToApply(job); setIsApplicationModalOpen(true); }}
                            onOpenManageModal={(c) => setManageModalCompany(c)}
                            defaultOpenReviewForm={openReviewForm}
                            onReviewsUpdated={(companyId, updatedReviews, averageRating) => {
                                refreshData();
                                if (profileCompany?.id === companyId) {
                                    setCompanyOverride({
                                        source: profileCompany,
                                        updated: { ...profileCompany, reviews: updatedReviews, rating: averageRating, reviewCount: updatedReviews.length },
                                    });
                                }
                            }}
                        />
                    )}

                    {viewMode === 'surveyor-profile' && !selectedCompany && (
                        <div className="p-4 text-sm text-gray-300">
                            <p role="status">
                                {!directoryRequestFinished ? 'Loading surveyor…'
                                    : isDirectoryLoaded() || surveyorsUsingCache ? 'Surveyor profile unavailable.'
                                    : 'The directory could not be loaded.'}
                            </p>
                            <button type="button" className="mt-3 text-brand-accent" onClick={() => handleCompanySelect(null)}>
                                Back to directory
                            </button>
                        </div>
                    )}

                    {viewMode === 'jobs' && (
                        <>
                            <div className={`h-full w-full ${(!isJobMapVisible || accessibilitySettings.listOnlyView) ? 'md:w-full' : 'md:w-[340px] lg:w-[390px] xl:w-[420px] 2xl:w-[440px] md:border-r md:border-gray-800'} flex-shrink-0 ${jobsListOverMap ? 'max-md:absolute max-md:inset-0 max-md:z-20 max-md:flex max-md:flex-col max-md:bg-brand-primary max-md:rounded-t-2xl max-md:shadow-[0_-8px_24px_rgba(0,0,0,0.45)] transition-transform duration-300 ease-out motion-reduce:transition-none' : ''}`} style={jobsListOverMap ? listSheetStyle(true, mobileView === 'list') : undefined} role="complementary" aria-label="Job List">
                                {jobsListOverMap && <ListSheetHandle expanded={mobileView === 'list'} onExpandedChange={(open) => setMobileView(open ? 'list' : 'map')} summary={`${jobs.length} ${jobs.length === 1 ? 'job' : 'jobs'} · Show list`} />}
                                <div className="h-full max-md:h-auto max-md:flex-1 max-md:min-h-0">
                                <JobList {...{ 
                                    jobs, 
                                    // Only firm representatives, their staff and recruiters see "List a Job".
                                    onListJob: postableCompanies.length || user?.userType === 'Recruiter' ? openListJob : undefined,
                                    searchTerm: jobSearch, 
                                    onSearchTermChange: setJobSearch, 
                                    onSortChange: setJobSortBy, 
                                    sortBy: jobSortBy, 
                                    onJobSelect: handleJobSelect, 
                                    onApply: (j) => { setJobToApply(j); setIsApplicationModalOpen(true); },
                                    onViewCompany: (companyId) => {
                                        const found = allCompaniesData.find(c => c.id === companyId);
                                        if (found) handleCompanySelect(found);
                                    },
                                    hasUserLocation: !!userLocation, 
                                    employmentType: employmentTypeFilter, 
                                    onEmploymentTypeChange: setEmploymentTypeFilter, 
                                    experienceLevel: experienceLevelFilter, 
                                    onExperienceLevelChange: setExperienceLevelFilter,
                                    remoteFilter,
                                    onRemoteFilterChange: setRemoteFilter,
                                    sourceFilter: jobSourceFilter,
                                    onSourceFilterChange: setJobSourceFilter,
                                    minSalaryFilter,
                                    onMinSalaryFilterChange: setMinSalaryFilter,
                                    trackedApplications, 
                                    onSaveSearch: hasJobSearchCriteria ? saveJobSearch : undefined,
                                    isSearchSaved: isJobSearchSaved,
                                    fallbackJobs,
                                    fallbackKind,
                                    canShowMap: !accessibilitySettings.listOnlyView,
                                    onCreateAlert: () => { 
                                        if (!user) { askSignIn('Sign in to get an alert when new jobs match.'); return; }
                                        setInitialAlertData({
                                            searchTerm: jobSearch,
                                            employmentType: employmentTypeFilter,
                                            experienceLevel: experienceLevelFilter,
                                            location: ''
                                        }); 
                                        setDashboardDefaultTab('alerts'); 
                                        setIsDashboardModalOpen(true); 
                                    }, 
                                    onMyLocationClick: handleMyLocationClick, 
                                    isLocating, 
                                    isMapVisible: isJobMapVisible, 
                                    onToggleMap: () => {
                                        if (isMobile) {
                                            setMobileView(mobileView === 'list' ? 'map' : 'list');
                                        } else {
                                            setIsJobMapVisible(!isJobMapVisible);
                                        }
                                    }, 
                                    hoveredJobId, 
                                    onJobHover: setHoveredJobId,
                                    onUpdateStatus: updateApplicationStatus,
                                    onUntrack: untrackApplication,
                                    isOffline: isOffline || jobsOffline,
                                    isUsingOfflineCache: jobsUsingCache
                                }} />
                                </div>
                            </div>
                            {(!accessibilitySettings.listOnlyView && (isJobMapVisible || (isMobile && mobileView === 'map'))) && (
                                <div className="h-full w-full md:flex-1 min-w-0 relative isolate max-md:absolute max-md:inset-0 max-md:pb-[calc(7.5rem+env(safe-area-inset-bottom))]" role="region" aria-label="Job Map View" aria-hidden={isMobile && mobileView === 'list' ? true : undefined}>
                                    <JobMap 
                                        jobs={jobs} 
                                        hoveredJobId={hoveredJobId} 
                                        selectedJobId={selectedJob?.id} 
                                        onJobSelect={handleJobSelect} 
                                        onJobHover={setHoveredJobId} 
                                        center={jobMapFocus || mapCenter}
                                        zoom={jobMapFocus ? 16 : mapZoom}
                                        userLocation={userLocation}
                                        onToggleMobileView={() => setMobileView(mobileView === 'list' ? 'map' : 'list')}
                                        onMyLocationClick={handleMyLocationClick}
                                        isLocating={isLocating}
                                    />
                                </div>
                            )}
                        </>
                    )}
                    
                    {/* Mobile Preview Panel */}
                    <MobileDetailPanel 
                        item={mobilePreviewItem} 
                        onClose={() => setMobilePreviewItem(null)} 
                        onViewFullDetails={() => {
                            const item = mobilePreviewItem;
                            setMobilePreviewItem(null);
                            if (item.type === 'company') handleCompanySelect(item.data);
                            if (item.type === 'job') { setJobToApply(item.data); setIsApplicationModalOpen(true); }
                            if (item.type === 'event') { handleEventSelect(item.data); }
                        }}
                        userLocation={userLocation}
                    />
                        </Suspense>
                    </div>
                )}
                {(directoryActive || directoryVisited) && (
                    <div className={directoryActive ? 'w-full h-full flex flex-col md:flex-row overflow-hidden relative min-h-0' : 'hidden'}>
                            <DirectoryFilterSidebar
                                allDirectoryCompanies={allDirectoryCompanies}
                                filteredCount={allFilteredCompanies.length}
                                stateFilter={stateFilter}
                                onStateFilterChange={setStateFilter}
                                cityFilter={cityFilter}
                                onCityFilterChange={setCityFilter}
                                certificationFilter={certificationFilter}
                                onCertificationFilterChange={setCertificationFilter}
                                allCertifications={allCertifications}
                                ratingFilter={ratingFilter}
                                onRatingFilterChange={setRatingFilter}
                                servicesFilter={servicesFilter}
                                onServicesFilterChange={setServicesFilter}
                                experienceFilter={experienceFilter}
                                onExperienceFilterChange={setExperienceFilter}
                                hiringFilter={hiringFilter}
                                onHiringFilterChange={setHiringFilter}
                                showFavoritesOnly={showFavoritesOnly}
                                onShowFavoritesChange={(val) => {
                                    if (viewMode === 'favorites' && !val) {
                                        setViewMode('directory');
                                        setShowFavoritesOnly(false);
                                    } else {
                                        setShowFavoritesOnly(val);
                                    }
                                }}
                                favoriteCount={savedFirmCount}
                                isOpen={isFilterSidebarOpen}
                                onCloseMobile={() => setIsFilterSidebarOpen(false)}
                                onOpen={() => setIsFilterSidebarOpen(true)}
                                onResetAll={() => {
                                    setSurveyorSearch('');
                                    setStateFilter('all');
                                    setCityFilter('');
                                    setZipFilter('');
                                    setCertificationFilter('all');
                                    setRatingFilter(0);
                                    setServicesFilter('all');
                                    setExperienceFilter('all');
                                    setHiringFilter('all');
                                    setSpecializationFilter('all');
                                    setTagFilter('all');
                                    setAvailabilityFilter('all');
                                    setFirmSizeFilter('all');
                                    setRadiusFilter('all');
                                    if (viewMode === 'favorites') {
                                        setViewMode('directory');
                                    }
                                    setShowFavoritesOnly(false);
                                }}
                            />
                            <div className={`h-full w-full ${(!isMapVisible || accessibilitySettings.listOnlyView) ? 'md:flex-1 min-w-0' : 'md:w-[340px] lg:w-[370px] xl:w-[400px] 2xl:w-[430px] md:border-r md:border-gray-800'} flex-shrink-0 ${directoryListOverMap ? 'max-md:absolute max-md:inset-0 max-md:z-20 max-md:flex max-md:flex-col max-md:bg-brand-primary max-md:rounded-t-2xl max-md:shadow-[0_-8px_24px_rgba(0,0,0,0.45)] transition-transform duration-300 ease-out motion-reduce:transition-none' : 'scout-view-enter'}`} style={directoryListOverMap ? listSheetStyle(true, mobileView === 'list') : undefined} role="complementary" aria-label="Company List">
                                {directoryListOverMap && <ListSheetHandle expanded={mobileView === 'list'} onExpandedChange={(open) => setMobileView(open ? 'list' : 'map')} summary={`${allFilteredCompanies.length} ${allFilteredCompanies.length === 1 ? 'firm' : 'firms'} · Show list`} />}
                                <div className="h-full max-md:h-auto max-md:flex-1 max-md:min-h-0">
                                <SurveyorList {...{ 
                                    companies, 
                                    onSignIn: () => askSignIn('Sign in to send your quote request. Replies come back to My requests.'),
                                    featuredSurveyors,
                                    isLoading: !directoryRequestFinished && baseCompanies.length === 0,
                                    searchTerm: surveyorSearch, 
                                    onSearchTermChange: setSurveyorSearch, 
                                    sortBy, 
                                    onSortChange: setSortBy, 
                                    onCompanySelect: handleCompanySelect, 
                                    onCompanyCardClick: (c) => { setActiveCompanyId(c.id); setMapCenter(c.location); setMapZoom(14); if(isMobile) setMobileView('map'); }, 
                                    activeCompanyId, 
                                    onCompanyHover: setHoveredCompanyId, 
                                    userLocation, 
                                    hasUserLocation: !!userLocation, 
                                    favoriteIds, 
                                    toggleFavorite, 
                                    showFavoritesOnly,
                                    onShowFavoritesChange: (val) => {
                                        if (viewMode === 'favorites' && !val) {
                                            setViewMode('directory');
                                            setShowFavoritesOnly(false);
                                        } else {
                                            setShowFavoritesOnly(val);
                                        }
                                    }, 
                                    onClaimCompany: (c) => { setCompanyToClaim(c); setIsClaimModalOpen(true); }, 
                                    allTags, 
                                    stateFilter, 
                                    onStateFilterChange: setStateFilter, 
                                    cityFilter,
                                    onCityFilterChange: setCityFilter,
                                    zipFilter,
                                    onZipFilterChange: setZipFilter,
                                    tagFilter, 
                                    onTagFilterChange: setTagFilter, 
                                    ratingFilter,
                                    onRatingFilterChange: setRatingFilter,
                                    hiringFilter, 
                                    onHiringFilterChange: setHiringFilter, 
                                    experienceFilter, 
                                    onExperienceFilterChange: setExperienceFilter, 
                                    certificationFilter, 
                                    onCertificationFilterChange: setCertificationFilter, 
                                    availabilityFilter, 
                                    onAvailabilityFilterChange: setAvailabilityFilter, 
                                    specializationFilter,
                                    onSpecializationFilterChange: setSpecializationFilter,
                                    servicesFilter,
                                    onServicesFilterChange: setServicesFilter,
                                    allCertifications, 
                                    onMyLocationClick: handleMyLocationClick, 
                                    isLocating,
                                    firmSizeFilter,
                                    onFirmSizeFilterChange: setFirmSizeFilter,
                                    radiusFilter,
                                    onRadiusFilterChange: setRadiusFilter,
                                    locationSearchTerm,
                                    onLocationSearch: handleLocationSearch,
                                    loadMore,
                                    hasMore,
                                    isMapVisible,
                                    isOffline: isOffline || surveyorsOffline,
                                    isUsingOfflineCache: surveyorsUsingCache,
                                    totalCount: allFilteredCompanies.length,
                                    user,
                                    isFilterSidebarOpen,
                                    onToggleFilterSidebar: () => setIsFilterSidebarOpen((prev) => !prev),
                                    onToggleMap: () => {
                                        if (isMobile) {
                                            setMobileView(mobileView === 'list' ? 'map' : 'list');
                                        } else {
                                            setIsMapVisible(!isMapVisible);
                                        }
                                    }
                                }} />
                                </div>
                            </div>
                            {((directoryActive && directoryMapEnabled) || directoryMapVisited) && (
                                <div className={directoryMapEnabled ? 'scout-view-enter h-full w-full md:flex-1 min-w-0 relative isolate max-md:absolute max-md:inset-0 max-md:pb-[calc(7.5rem+env(safe-area-inset-bottom))]' : 'hidden'} role="region" aria-label="Interactive Surveyor Map View">
                                    <Suspense fallback={<p className="p-4 text-sm text-gray-400" role="status">Loading map…</p>}>
                                    <DirectoryLeafletMap
                                        companies={allFilteredCompanies}
                                        hoveredCompanyId={hoveredCompanyId}
                                        selectedCompanyId={activeCompanyId}
                                        onCompanySelect={handleCompanySelect}
                                        onCompanyHover={setHoveredCompanyId}
                                        center={mapCenter}
                                        zoom={mapZoom}
                                        userLocation={userLocation}
                                        onMyLocationClick={handleMyLocationClick}
                                        onUserLocationFound={setUserLocation}
                                        isLocating={isLocating}
                                        reducedMotion={reducedMotion}
                                    />
                                    </Suspense>
                                </div>
                            )}
                    </div>
                )}
            </main>

            {/* PWA Toasts */}
            {isOffline && (
                <div className="fixed bottom-20 lg:bottom-6 left-1/2 transform -translate-x-1/2 bg-red-900 text-white px-4 py-2 rounded-full shadow-lg z-50 flex items-center gap-2 animate-fade-in-up border border-red-700">
                    <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse"></span>
                    <span className="text-sm font-bold">You are offline. Viewing cached data.</span>
                </div>
            )}



            <FooterNav {...{ viewMode, mobileView, onViewModeChange: setViewMode, onMobileViewChange: setMobileView, onDashboardClick: () => setIsDashboardModalOpen(true), favoriteCount: savedFirmCount, isOwner: isCompanyOwner(user, ownsFirm) }} />
            
            <Footer />


            <Suspense fallback={null}>
                {manageModalCompany && <CompanyModal 
                    company={manageModalCompany} 
                    user={user} 
                    onSignIn={() => { setManageModalCompany(null); askSignIn('Sign in to send your quote request. Replies come back to My requests.'); }}
                    onClose={() => { setOpenReviewForm(false); setManageModalCompany(null); }} 
                    onDataChange={() => {
                        refreshData();
                        const updated = allCompaniesData.find(c => c.id === manageModalCompany.id);
                        if (updated) {
                            setManageModalCompany({ ...updated });

                        }
                    }} 
                    isFavorite={favoriteIds.includes(manageModalCompany.id)} 
                    onToggleFavorite={toggleFavorite} 
                    onClaimCompany={(c) => { setCompanyToClaim(c); setIsClaimModalOpen(true); }} 
                    onVerifyClick={() => setIsVerificationWizardOpen(true)}
                    onApply={(j) => { setJobToApply({ ...j, companyId: manageModalCompany.id, companyName: manageModalCompany.name, companyLocation: manageModalCompany.location, companyRating: manageModalCompany.rating, companyReviewCount: manageModalCompany.reviewCount }); setIsApplicationModalOpen(true); }} 
                    onViewJobs={() => {
                    if (manageModalCompany.jobs.length === 1) {
                        const job = manageModalCompany.jobs[0];
                        setJobToApply({ 
                            ...job, 
                            companyId: manageModalCompany.id, 
                            companyName: manageModalCompany.name, 
                            companyLocation: manageModalCompany.location, 
                            companyRating: manageModalCompany.rating, 
                            companyReviewCount: manageModalCompany.reviewCount 
                        });
                        setIsApplicationModalOpen(true);
                    } else {
                        setJobSearch(manageModalCompany.name);
                        setViewMode('jobs');
                        setManageModalCompany(null);
                    }
                }} showReviewFormOnLoad={openReviewForm} />}
                
                {isVerificationWizardOpen && user && (
                    <TrustVerificationWizard 
                        user={user} 
                        company={companies.find(c => c.claimedByUserId === user.id||user.ownedCompanyIds?.includes(c.id))}
                        onClose={() => setIsVerificationWizardOpen(false)}
                        onComplete={() => {
                            setIsVerificationWizardOpen(false);
                            refreshData();
                        }}
                    />
                )}
                {selectedJob && <JobModal key={selectedJob.id} {...{ 
                    job: selectedJob, 
                    user, 
                    onClose: () => handleJobSelect(null), 
                    onApply: (j) => { setJobToApply(j); setIsApplicationModalOpen(true); }, 
                    onViewCompany: (companyId) => {
                        const found = allCompaniesData.find(c => c.id === companyId);
                        if (found) handleCompanySelect(found);
                    },
                    trackedApplication: trackedApplications.find(a => a.jobId === selectedJob.id), 
                    onManageApplications: () => { handleJobSelect(null); setIsDashboardModalOpen(true); },
                    onOptimizeResume: selectedJob.imported ? undefined : (j: JobWithCompanyInfo) => navigate(`/resume?tailor=${encodeURIComponent(j.id)}`),
                }} />}
                {isClaimModalOpen && <ClaimCompanyModal {...{ company: companyToClaim, onClose: () => setIsClaimModalOpen(false), onSignIn: () => { setIsClaimModalOpen(false); askSignIn('Sign in to claim this firm, so only you can edit its listing.'); }, onSubmitted: () => { refreshData(); } }} />}
                {isApplicationModalOpen && <ApplicationModal {...{ job: jobToApply, user, onClose: () => setIsApplicationModalOpen(false), onApplicationSuccess: (j) => { trackApplication(j.id, j.title, j.companyName); showToast(`Application submitted to ${j.companyName}! Track status in My Applications.`, 'success'); } }} />}
                <RoleWelcomeSheet signedIn={!!user} onSignUp={() => askSignIn()} reducedMotion={reducedMotion} />
                {isAuthModalOpen && <AuthModal onClose={() => { setIsAuthModalOpen(false); setFromLsu(false); }} fromLsu={fromLsu}
                    reason={authReason || SIGN_IN_REASONS[viewMode]} />}
                {isStartPostingOpen && user && (
                    <StartPostingModal
                        user={user}
                        onClose={() => setIsStartPostingOpen(false)}
                        onClaimFirm={() => { setIsStartPostingOpen(false); navigateTo('/'); showToast('Find your firm in the directory, then press Claim on its profile.', 'info'); }}
                        onListFirm={() => { setIsStartPostingOpen(false); setCheckoutType('list'); setIsCheckoutModalOpen(true); }}
                        onCanPost={() => { setIsStartPostingOpen(false); setCheckoutType('job'); setIsCheckoutModalOpen(true); }}
                    />
                )}
                {isCheckoutModalOpen && (
                <CheckoutModal 
                    type={checkoutType}
                    user={user}
                    postableCompanies={postableCompanies}
                    companyForJob={
                        checkoutType === 'claim'
                            ? companyToClaim || undefined
                            : allCompaniesData.find(c => (c.claimedByUserId===user?.id||user?.ownedCompanyIds?.includes(c.id))&&c.id===new URLSearchParams(window.location.search).get('firm')) || allCompaniesData.find(c => c.claimedByUserId === user?.id||user?.ownedCompanyIds?.includes(c.id)) || undefined
                    }
                    onClose={() => setIsCheckoutModalOpen(false)} 
                    onSuccess={async (t, d) => { 
                    try {
                        if (t === 'list') {
                            await companyService.addCompany(d);
                            refreshData();
                            showToast(`"${d.name}" added. An admin will confirm you run it, then you can edit it and post jobs.`, 'success');
                        } else if (t === 'job') {
                            const target = postableCompanies.find(c => c.id === d.companyId) || postableCompanies[0];
                            if (!target) throw new Error('Claim or list your firm first. Once an admin approves it, you can list jobs.');
                            const res = await api<{ job: any; clientFirm: { id: string; name: string; added: boolean } | null }>(`/api/companies/${encodeURIComponent(target.id)}/jobs`, { body: d });
                            await loadCompany(target.id, true).catch(() => {});
                            if (res.clientFirm?.added) await loadCompany(res.clientFirm.id, true).catch(() => {});
                            refreshData();
                            const forWhom = target.kind === 'agency' ? (res.job.confidentialClient ? 'a confidential client' : res.job.clientName) : target.name;
                            showToast(`"${d.title}" is live for ${forWhom}.${res.clientFirm?.added ? ` ${res.clientFirm.name} was added to the directory.` : ''}`, 'success');
                        }
                        setIsCheckoutModalOpen(false);
                    } catch (err: any) {
                        showToast(err?.message || 'Something went wrong while publishing. Please try again.', 'error');
                        throw err;
                    }
                    }} 
                />
                )}
                {/* Loaded the first time it's opened, then kept mounted so answers can arrive in the background. */}
                {marvinLoaded && <AIAssistant
                    isOpen={isAIAssistantOpen}
                    onClose={() => setIsAIAssistantOpen(false)}
                    userRole={user?.userType}
                    userId={user?.id ?? null}
                    openRequest={marvinOpenRequest}
                    onSignIn={() => askSignIn()}
                    onBackgroundResponse={() => setUnreadMarvinCount((c) => c + 1)}
                />}
                {isDashboardModalOpen && user && <MyApplicationsModal {...{ 
                    isOpen: isDashboardModalOpen, 
                    onClose: () => setIsDashboardModalOpen(false), 
                    allJobs: jobs, 
                    trackedApplications, 
                    onUpdateStatus: updateApplicationStatus, 
                    onUntrack: untrackApplication, 
                    onUpdateNotes: updateApplicationNotes, 
                    onUpdateReminders: updateApplicationReminders,
                    jobAlerts: alerts, 
                    onAddAlert: addAlert, 
                    onRemoveAlert: removeAlert,
                    onRunAlert: (alert) => {
                        setJobSearch(alert.searchTerm || alert.location || '');
                        if (alert.employmentType) setEmploymentTypeFilter(alert.employmentType as any);
                        if (alert.experienceLevel) setExperienceLevelFilter(alert.experienceLevel as any);
                        setIsDashboardModalOpen(false);
                        setViewMode('jobs');
                    },
                    user, 
                    onUserUpdate: updateUser, 
                    defaultTab: dashboardDefaultTab, 
                    initialAlertData,
                    favoriteIds,
                    toggleFavorite,
                    companies: allCompaniesData,
                    onCompanySelect: handleCompanySelect
                }} />}
                {reviewPromptCompany && <ReviewPromptModal {...{ company: reviewPromptCompany, onClose: () => setReviewPromptCompany(null), onLeaveReview: (c) => { setReviewPromptCompany(null); setOpenReviewForm(true); handleCompanySelect(c); } }} />}
                
            </Suspense>
            
            <PassportButton />

            {/* Marvin FAB with Framer Motion pulsing unread indicator badge */}
            {showMarvinFab && isAIAssistantEnabled && (
                <motion.button
                    type="button"
                    whileHover={{ scale: 1.06 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => {
                        setIsAIAssistantOpen(true);
                        setUnreadMarvinCount(0);
                    }}
                    aria-label={
                        unreadMarvinCount > 0
                            ? `Open Marvin Mentor PLS (${unreadMarvinCount} unread AI ${unreadMarvinCount === 1 ? 'message' : 'messages'})`
                            : 'Open Marvin Mentor PLS'
                    }
                    title="Ask Marvin the Mentor PLS"
                    className="corner-clear scout-fab fixed bottom-20 right-5 lg:bottom-6 lg:right-6 p-2.5 rounded-full z-40 transition-colors bg-gradient-to-b from-gray-800 to-gray-950 hover:from-gray-700 hover:to-gray-900 ring-1 ring-amber-400/50 shadow-[0_6px_18px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.12)] focus-visible:ring-2 focus-visible:ring-amber-300"
                >
                    <MarvinGoldIcon className="w-9 h-9 drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]" />
                    <AnimatePresence>
                        {unreadMarvinCount > 0 && (
                            <motion.span
                                key="marvin-unread-badge"
                                initial={{ scale: 0, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                exit={{ scale: 0, opacity: 0 }}
                                transition={{ type: 'spring', stiffness: 450, damping: 24 }}
                                className="absolute -top-1 -right-1 flex h-5 min-w-[20px] items-center justify-center pointer-events-none"
                                aria-hidden="true"
                            >
                                <motion.span
                                    className="absolute inline-flex h-full w-full rounded-full bg-red-500"
                                    animate={{ scale: [1, 1.9, 1], opacity: [0.85, 0, 0.85] }}
                                    transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                                />
                                <span className="relative inline-flex h-5 min-w-[20px] px-1 items-center justify-center rounded-full bg-red-500 border-2 border-brand-primary text-xs font-black text-white tabular-nums shadow-md">
                                    {unreadMarvinCount > 9 ? '9+' : unreadMarvinCount}
                                </span>
                            </motion.span>
                        )}
                    </AnimatePresence>
                </motion.button>
            )}
        </div>
    );
};

export default App;
