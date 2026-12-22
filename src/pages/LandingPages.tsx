import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Building2, 
  MapPin, 
  Briefcase, 
  UserCheck, 
  GraduationCap, 
  Landmark, 
  Compass, 
  Wrench, 
  Users, 
  ShieldCheck, 
  Search, 
  PlusCircle, 
  ArrowRight, 
  CheckCircle2, 
  TrendingUp, 
  Award, 
  Cpu, 
  Layers, 
  Sparkles, 
  Clock, 
  FileText, 
  Calculator, 
  HelpCircle, 
  ExternalLink,
  ChevronRight,
  DollarSign,
  Radio,
  FileCheck,
  Video,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize2
} from 'lucide-react';
import { ViewMode, Company, JobWithCompanyInfo, User } from '../types.ts';

export type PersonaType = 
  | 'property-owners'
  | 'land-surveyor-near-me'
  | 'company-owners'
  | 'job-seekers'
  | 'recruiters'
  | 'vendors'
  | 'company-managers'
  | 'educators'
  | 'state-government'
  | 'for-surveyors';

interface LandingPagesProps {
  currentPersona: PersonaType;
  onSelectPersona: (persona: PersonaType) => void;
  onNavigate: (mode: ViewMode) => void;
  onAddListing: () => void;
  onPostJob: () => void;
  onClaimListing?: () => void;
  user?: User | null;
  counts: PortalCounts;
}

type StatKey = 'firms' | 'jobs' | 'events' | 'free';
export interface PortalCounts { firms: number; jobs: number; events: number }
const STATS: Record<StatKey, { label: string; value: (c: PortalCounts) => string }> = {
  firms: { label: 'Firms in the directory', value: (c) => c.firms.toLocaleString() },
  jobs: { label: 'Open surveying jobs', value: (c) => c.jobs.toLocaleString() },
  events: { label: 'Upcoming events', value: (c) => c.events.toLocaleString() },
  free: { label: 'To search & apply', value: () => 'Free' },
};

const PERSONA_CONFIG: Record<PersonaType, {
  title: string;
  badge: string;
  navLabel: string;
  icon: any;
  heroHeadline: string;
  heroSubheadline: string;
  workforceValueProp: string;
  primaryCta: { label: string; action: string };
  secondaryCta: { label: string; action: string };
  stats: StatKey[];
  features: { title: string; desc: string; icon: any; tag?: string }[];
  faq: { q: string; a: string }[];
}> = {
  'property-owners': {
    title: 'Property Owners & Buyers',
    badge: 'For property owners',
    navLabel: 'Property Owners',
    icon: Building2,
    heroHeadline: 'Find a Licensed Land Surveyor for Your Property',
    heroSubheadline: 'Search surveying firms by location and service, read reviews, and send a project inquiry straight to the firm.',
    workforceValueProp: 'Every inquiry goes directly to the firm you choose.',
    primaryCta: { label: 'Find a Surveyor', action: 'directory' },
    secondaryCta: { label: 'Estimate a Survey Cost', action: 'estimate' },
    stats: ['firms', 'free'],
    features: [
      { title: 'Search by Location & Service', desc: 'Filter the directory and map by state, city and service: boundary, ALTA/NSPS, topographic, construction staking and more.', icon: MapPin },
      { title: 'Reviews from Clients', desc: 'Read and leave reviews on firm profiles.', icon: CheckCircle2 },
      { title: 'Send an Inquiry', desc: 'Describe your project once and it goes straight to the firm\'s inbox.', icon: FileText },
      { title: 'PinProof Property Records', desc: 'Keep survey requests, plats, deeds and corner photos for each property in one private place.', icon: ShieldCheck, tag: 'New' }
    ],
    faq: [
      { q: 'Why do I need a licensed Professional Land Surveyor (PLS)?', a: 'Only a state-licensed surveyor can certify a boundary survey. Title companies, lenders and courts rely on sealed surveys.' },
      { q: 'How much does a boundary survey cost?', a: 'It depends on lot size, terrain, deed history and your area. Use the estimator below for a rough range, then ask firms for a quote.' },
      { q: 'How do I check a surveyor\'s license?', a: 'Look up the surveyor on your state licensing board\'s website. Firm profiles marked as verified have been reviewed by a Surveyor Scout admin.' }
    ]
  },
  'land-surveyor-near-me': {
    title: 'Find a Land Surveyor Near You',
    badge: 'Search near you',
    navLabel: 'Near Me',
    icon: MapPin,
    heroHeadline: 'Land Surveyors Near You',
    heroSubheadline: 'Open the map, zoom to your area and contact firms that work there.',
    workforceValueProp: 'Hiring a local firm keeps survey work, and field jobs, in your community.',
    primaryCta: { label: 'Open the Map', action: 'directory' },
    secondaryCta: { label: 'Estimate a Survey Cost', action: 'estimate' },
    stats: ['firms', 'free'],
    features: [
      { title: 'Map & List Search', desc: 'See firms on a map or in a list, and filter by service.', icon: MapPin },
      { title: 'Contact Details on Every Profile', desc: 'Phone, website and an inquiry form on each firm profile.', icon: FileText },
      { title: 'Save Firms', desc: 'Save firms you like and compare them later.', icon: CheckCircle2 },
      { title: 'Reviews', desc: 'See what other clients said about a firm.', icon: Award }
    ],
    faq: [
      { q: 'How do I find firms near me?', a: 'Open the directory map and zoom to your area, or search by city or state.' },
      { q: 'Are all listed firms licensed?', a: 'Firms are listed from public business data and by their owners. Verified badges mean an admin reviewed the firm\'s documents. Always confirm a license with your state board.' },
      { q: 'Can I get several quotes?', a: 'Yes. Send an inquiry to each firm you\'re interested in.' }
    ]
  },
  'company-owners': {
    title: 'Survey Company Owners & Principals',
    badge: 'For firm owners',
    navLabel: 'Company Owners',
    icon: Briefcase,
    heroHeadline: 'Claim Your Firm, Get Inquiries, and Hire Field Talent',
    heroSubheadline: 'Claim or list your firm, receive client inquiries in your inbox, post jobs and browse surveyors who are open to work.',
    workforceValueProp: 'Posting your openings here puts them in front of people who are looking specifically for surveying work.',
    primaryCta: { label: 'Claim Your Firm', action: 'claim' },
    secondaryCta: { label: 'Post a Job', action: 'post-job' },
    stats: ['firms', 'jobs'],
    features: [
      { title: 'Verified Firm Badge', desc: 'Submit your documents and an admin reviews them before your firm shows as verified.', icon: ShieldCheck },
      { title: 'Client Inquiries', desc: 'Inquiries from your profile arrive in your inbox, and you can be notified when one comes in.', icon: Radio },
      { title: 'Job Posts & Applicants', desc: 'Post openings and review applications and résumés from your firm dashboard.', icon: Briefcase },
      { title: 'Talent Search', desc: 'Browse surveyors who have made their résumé visible to employers, and message them.', icon: Users }
    ],
    faq: [
      { q: 'How do I claim my firm?', a: 'Find your firm in the directory, open its profile and choose "Claim". An admin reviews the claim before you can edit the profile.' },
      { q: 'My firm isn\'t listed. What now?', a: 'Use "List your company" to add it.' },
      { q: 'Who sees my job posts?', a: 'Anyone browsing the jobs board. Applicants\' résumés are visible only to your firm.' }
    ]
  },
  'job-seekers': {
    title: 'Surveying Job Seekers & Technicians',
    badge: 'For job seekers',
    navLabel: 'Job Seekers',
    icon: UserCheck,
    heroHeadline: 'Find Your Next Land Surveying Job',
    heroSubheadline: 'Browse surveying jobs, build a résumé, set up job alerts and track your applications in one place.',
    workforceValueProp: 'From rod person to PLS: find a mentor, log your PDH hours and apply when you\'re ready.',
    primaryCta: { label: 'Browse Jobs', action: 'jobs' },
    secondaryCta: { label: 'Build Your Résumé', action: 'resume-tailor' },
    stats: ['jobs', 'free'],
    features: [
      { title: 'Résumé Builder', desc: 'Build a résumé, export it as a PDF and attach it to applications. Tailor it to a specific job.', icon: FileText },
      { title: 'Application Tracker', desc: 'See every job you\'ve applied to and where each application stands.', icon: CheckCircle2 },
      { title: 'Visible to Employers (Your Choice)', desc: 'Turn on talent visibility so firm owners can find you, or keep your résumé private.', icon: ShieldCheck },
      { title: 'Mentorship', desc: 'Find a surveying mentor, or become one.', icon: GraduationCap }
    ],
    faq: [
      { q: 'Is Surveyor Scout free for job seekers?', a: 'Yes. Searching, applying, the résumé builder, PDH tracker and mentorship are free.' },
      { q: 'Can my current employer see that I\'m looking?', a: 'Only if you turn on talent visibility. It\'s off unless you switch it on.' },
      { q: 'Can I get notified about new jobs?', a: 'Yes. Save a job alert from the jobs board.' }
    ]
  },
  recruiters: {
    title: 'Geomatics Recruiters & Hiring Managers',
    badge: 'For recruiters',
    navLabel: 'Recruiters',
    icon: Users,
    heroHeadline: 'Hire Surveying Talent',
    heroSubheadline: 'Post surveying jobs and, once your firm is approved, browse candidates who\'ve chosen to be visible to employers.',
    workforceValueProp: 'Candidates choose whether employers can see them, so the people you find are open to hearing from you.',
    primaryCta: { label: 'Browse Talent', action: 'candidates' },
    secondaryCta: { label: 'Post a Job', action: 'post-job' },
    stats: ['jobs', 'firms'],
    features: [
      { title: 'Talent Search', desc: 'Filter visible candidates by state, experience and skills.', icon: Users },
      { title: 'Direct Messages', desc: 'Message candidates from their profile; replies arrive in your inbox.', icon: Radio },
      { title: 'Applicant Review', desc: 'Read applications and résumés for your posts in the firm dashboard.', icon: FileCheck },
      { title: 'License Verification Badges', desc: 'Candidates can submit their license for review by an admin.', icon: Award }
    ],
    faq: [
      { q: 'Who can browse talent?', a: 'Owners of approved firms on Surveyor Scout.' },
      { q: 'How are candidates verified?', a: 'Candidates can submit license details, which an admin reviews by hand. Unverified profiles aren\'t marked as verified.' },
      { q: 'Do I need a firm to post a job?', a: 'Yes. Claim or list your firm first; once it\'s approved you can post jobs.' }
    ]
  },
  vendors: {
    title: 'Equipment & Software Vendors',
    badge: 'For vendors',
    navLabel: 'Vendors',
    icon: Wrench,
    heroHeadline: 'Reach Land Surveyors at Events and in the Directory',
    heroSubheadline: 'Share demos, trainings and trade-show appearances on the community events calendar.',
    workforceValueProp: 'Training events help crews learn new gear and grow their skills.',
    primaryCta: { label: 'Open the Events Calendar', action: 'events' },
    secondaryCta: { label: 'Browse the Directory', action: 'directory' },
    stats: ['firms', 'events'],
    features: [
      { title: 'Community Events Calendar', desc: 'Add webinars, demos and trainings so surveyors can find and RSVP to them.', icon: Video },
      { title: 'Directory of Firms', desc: 'See which firms work in each region and what services they offer.', icon: MapPin }
    ],
    faq: [
      { q: 'Can I sell or rent equipment here?', a: 'Not yet. There\'s no marketplace on Surveyor Scout today.' },
      { q: 'How do I add an event?', a: 'Sign in, open the events calendar and add your event.' }
    ]
  },
  'company-managers': {
    title: 'Survey Operations & Crew Managers',
    badge: 'For operations managers',
    navLabel: 'Ops Managers',
    icon: Compass,
    heroHeadline: 'Hiring, Inquiries and License Hours in One Place',
    heroSubheadline: 'Manage your firm\'s job posts and applicants, answer client inquiries and track your own PDH hours.',
    workforceValueProp: 'Keep your crew staffed and your licenses current.',
    primaryCta: { label: 'Open the PDH Tracker', action: 'pdh' },
    secondaryCta: { label: 'Post a Job', action: 'post-job' },
    stats: ['jobs', 'events'],
    features: [
      { title: 'Firm Dashboard', desc: 'Your firm\'s profile, job posts, applicants and inquiries.', icon: Briefcase },
      { title: 'PDH Tracker', desc: 'Log continuing-education hours against each license and its renewal date.', icon: Award },
      { title: 'Boundary AI', desc: 'Describe a boundary dispute and get a structured, AI-written analysis to review.', icon: Sparkles, tag: 'AI' },
      { title: 'Events Calendar', desc: 'Find PDH-eligible trainings and state society meetings.', icon: Clock }
    ],
    faq: [
      { q: 'Does the PDH tracker know my state\'s rules?', a: 'You enter the hours your license requires and its renewal date; the tracker shows your progress toward that total.' },
      { q: 'Is Boundary AI legal advice?', a: 'No. It\'s a starting point for your own analysis. Always consult a licensed surveyor and attorney in your state.' }
    ]
  },
  educators: {
    title: 'Geomatics Educators & Students',
    badge: 'For educators & students',
    navLabel: 'Educators',
    icon: GraduationCap,
    heroHeadline: 'Help Students Become Land Surveyors',
    heroSubheadline: 'Students can find mentors, build a first résumé and look for entry-level field jobs.',
    workforceValueProp: 'Mentorship from working surveyors helps students into the profession.',
    primaryCta: { label: 'Find a Mentor', action: 'mentorship' },
    secondaryCta: { label: 'Browse Entry-Level Jobs', action: 'jobs' },
    stats: ['jobs', 'events'],
    features: [
      { title: 'Mentorship', desc: 'Students can browse surveyors who volunteer as mentors and send them a request.', icon: Users },
      { title: 'Résumé Builder', desc: 'A free résumé builder with PDF export.', icon: FileText },
      { title: 'Events', desc: 'Post career fairs and student chapter meetings on the events calendar.', icon: Landmark }
    ],
    faq: [
      { q: 'Is it free for students?', a: 'Yes. Everything a job seeker uses is free.' },
      { q: 'How does mentorship work?', a: 'Mentors create a profile with their specialties and state. Students send a request, and the conversation continues in the inbox.' }
    ]
  },
  'state-government': {
    title: 'State Government & Municipalities',
    badge: 'For public agencies',
    navLabel: 'Government',
    icon: Landmark,
    heroHeadline: 'Find Surveying Firms That Work in Your Region',
    heroSubheadline: 'Search the directory by state and service to see which firms work in your area.',
    workforceValueProp: 'Public projects need licensed, local professionals.',
    primaryCta: { label: 'Search the Directory', action: 'directory' },
    secondaryCta: { label: 'Post a Job', action: 'post-job' },
    stats: ['firms', 'jobs'],
    features: [
      { title: 'Directory by State & Service', desc: 'Filter firms by state and service type.', icon: MapPin },
      { title: 'Job Posts', desc: 'Agencies with an approved profile can post surveying positions.', icon: Briefcase }
    ],
    faq: [
      { q: 'Can we post RFPs?', a: 'Not yet. Surveyor Scout doesn\'t have an RFP or procurement feature today.' },
      { q: 'Are firms\' licenses checked automatically?', a: 'No. Verified badges are reviewed by an admin by hand. Confirm licenses with your state board.' }
    ]
  },
  'for-surveyors': {
    title: 'Professional Land Surveyors (PLS / RPLS)',
    badge: 'For surveyors',
    navLabel: 'Surveyors',
    icon: Compass,
    heroHeadline: 'Tools for Working Land Surveyors',
    heroSubheadline: 'Track PDH hours, analyze boundary disputes with AI, keep property records in PinProof, mentor others and find your next role.',
    workforceValueProp: 'Built by surveyors, for surveyors, and for the next generation of them.',
    primaryCta: { label: 'Open the Directory', action: 'directory' },
    secondaryCta: { label: 'Open the PDH Tracker', action: 'pdh' },
    stats: ['firms', 'jobs', 'events'],
    features: [
      { title: 'PDH Tracker', desc: 'Log continuing-education hours and certificates against each license.', icon: Award },
      { title: 'Boundary AI', desc: 'Get a structured, AI-written analysis of a boundary dispute: priority of calls, senior rights and acquiescence.', icon: Sparkles, tag: 'AI' },
      { title: 'PinProof', desc: 'Private property records: survey details, monuments, documents and #FindMyPin stories.', icon: ShieldCheck },
      { title: 'Mentorship', desc: 'Mentor someone working toward their license, or find a mentor yourself.', icon: Users }
    ],
    faq: [
      { q: 'Does the PDH tracker know my state\'s rules?', a: 'You enter the hours your license requires and its renewal date; the tracker shows your progress.' },
      { q: 'Where can I talk with other surveyors?', a: 'Land Surveyors United (landsurveyorsunited.com) hosts the community forums.' }
    ]
  }
};

export const LandingPages: React.FC<LandingPagesProps> = ({
  currentPersona,
  onSelectPersona,
  onNavigate,
  onAddListing,
  onPostJob,
  onClaimListing,
  user,
  counts
}) => {
  const [calculatorAcreage, setCalculatorAcreage] = useState<number>(5);
  const [calculatorTerrain, setCalculatorTerrain] = useState<'flat' | 'rolling' | 'dense' | 'mountainous'>('rolling');
  const [calculatorSurveyType, setCalculatorSurveyType] = useState<'boundary' | 'alta' | 'topo' | 'elevation'>('boundary');
  const [activeFaq, setActiveFaq] = useState<number | null>(null);
  const [zipInput, setZipInput] = useState('');

  const config = PERSONA_CONFIG[currentPersona];
  const IconComponent = config.icon;


  // Survey cost estimation calculation
  const calculateEstimate = () => {
    let base = 600;
    if (calculatorSurveyType === 'alta') base = 2200;
    if (calculatorSurveyType === 'topo') base = 1200;
    if (calculatorSurveyType === 'elevation') base = 450;

    const acreageMultiplier = calculatorAcreage <= 1 ? 1 : Math.log10(calculatorAcreage + 1) * 1.5;
    const terrainMultiplier = calculatorTerrain === 'flat' ? 1.0 : calculatorTerrain === 'rolling' ? 1.25 : calculatorTerrain === 'dense' ? 1.6 : 2.0;

    const min = Math.round(base * acreageMultiplier * terrainMultiplier);
    const max = Math.round(min * 1.45);
    return { min, max };
  };

  const estimate = calculateEstimate();

  const handleCtaAction = (action: string, ctaLabel: string) => {

    switch (action) {
      case 'directory':
        onNavigate('directory');
        break;
      case 'jobs':
        onNavigate('jobs');
        break;
      case 'candidates':
        onNavigate('candidates');
        break;
      case 'claim':
        if (onClaimListing) onClaimListing();
        else onAddListing();
        break;
      case 'post-job':
        onPostJob();
        break;
      case 'resume-tailor':
        onNavigate('resume');
        break;
      case 'mentorship':
        onNavigate('mentorship');
        break;
      case 'events':
        onNavigate('events');
        break;
      case 'pdh':
        onNavigate('pdh-tracking');
        break;
      case 'estimate':
        const calcElem = document.getElementById('interactive-calculator');
        if (calcElem) calcElem.scrollIntoView({ behavior: 'smooth' });
        break;
      case 'quote':
        onNavigate('directory');
        break;
      default:
        onNavigate('directory');
    }
  };

  return (
    <div className="w-full h-full overflow-y-auto bg-brand-primary text-white selection:bg-brand-accent selection:text-black">
      
      {/* Top Persona Switcher Bar */}
      <div className="sticky top-0 z-40 bg-black/90 backdrop-blur-md border-b border-gray-800/80 px-4 py-2.5 overflow-x-auto no-scrollbar">
        <div className="max-w-7xl mx-auto flex items-center gap-2 min-w-max">
          <span className="text-xs font-mono uppercase tracking-wider text-gray-400 mr-2 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-brand-accent animate-pulse"></span>
            Role Portals:
          </span>
          {(Object.keys(PERSONA_CONFIG) as PersonaType[]).map((key) => {
            const item = PERSONA_CONFIG[key];
            const ItemIcon = item.icon;
            const isActive = currentPersona === key;
            return (
              <button
                key={key}
                onClick={() => onSelectPersona(key)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-brand-accent text-black shadow-lg shadow-brand-accent/25 scale-105 ring-2 ring-brand-accent/40'
                    : 'bg-gray-900/90 text-gray-300 hover:text-white hover:bg-gray-800 border border-gray-800'
                }`}
              >
                <ItemIcon size={14} className={isActive ? 'text-black' : 'text-brand-accent'} />
                <span>{item.navLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Hero Section with Video Background & High-Contrast Overlay */}
      <section className="relative min-h-[600px] lg:min-h-[660px] flex items-center justify-center overflow-hidden border-b border-gray-800">
        {/* Looping Geomatics Survey Video Background with Dark Scrim Overlay */}
        <div className="absolute inset-0 z-0 overflow-hidden bg-gray-950">
          <img
            src="https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=1920&q=80"
            alt=""
            className="w-full h-full object-cover opacity-35 scale-105 filter brightness-75 contrast-125"
          />
          
          {/* Tech HUD Grid & High-Contrast Gradient Scrim Overlays */}
          <div className="absolute inset-0 bg-gradient-to-t from-brand-primary via-black/85 to-black/60" />
          <div className="absolute inset-0 bg-[radial-gradient(#FF9900_1px,transparent_1px)] [background-size:24px_24px] opacity-15" />
          
        </div>

        {/* Hero Content Box */}
        <div className="relative z-10 max-w-5xl mx-auto px-6 py-16 text-center flex flex-col items-center">
          
          {/* Persona Badge */}
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-brand-accent/15 border border-brand-accent/40 text-brand-accent text-xs font-mono font-bold uppercase tracking-wider mb-6 shadow-md shadow-brand-accent/10"
          >
            <IconComponent size={16} />
            <span>{config.badge}</span>
          </motion.div>

          {/* Main Headline */}
          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.08 }}
            className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-extrabold text-white tracking-tight max-w-4xl leading-[1.15] mb-6 drop-shadow-md"
          >
            {config.heroHeadline}
          </motion.h1>

          {/* Subheadline */}
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.16 }}
            className="text-base sm:text-lg md:text-xl text-gray-200 max-w-3xl mb-8 leading-relaxed font-normal drop-shadow"
          >
            {config.heroSubheadline}
          </motion.p>

          {/* Unique Workforce & Company Value Prop Highlight Box */}
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.45, delay: 0.22 }}
            className="w-full max-w-3xl bg-black/80 backdrop-blur-md border-2 border-brand-accent/40 rounded-2xl p-4 sm:p-5 mb-10 text-left shadow-2xl relative overflow-hidden ring-1 ring-brand-accent/20"
          >
            <div className="absolute top-0 left-0 bottom-0 w-2 bg-brand-accent" />
            <div className="flex items-start gap-3.5 pl-2">
              <div className="p-2.5 rounded-xl bg-brand-accent/20 text-brand-accent shrink-0 mt-0.5 border border-brand-accent/30">
                <Sparkles size={20} />
              </div>
              <div>
                <h4 className="text-xs font-bold font-mono uppercase tracking-wider text-brand-accent mb-1 flex items-center gap-2">
                  <span>Why it matters</span>
                </h4>
                <p className="text-sm text-gray-100 leading-relaxed font-medium">
                  {config.workforceValueProp}
                </p>
              </div>
            </div>
          </motion.div>

          {/* High-Contrast Action CTAs */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.28 }}
            className="flex flex-col sm:flex-row items-center gap-4 w-full sm:w-auto"
          >
            <button
              onClick={() => handleCtaAction(config.primaryCta.action, config.primaryCta.label)}
              className="w-full sm:w-auto px-8 py-4 rounded-xl bg-brand-accent text-black font-extrabold text-base hover:bg-orange-400 transition-all transform hover:scale-105 shadow-2xl shadow-brand-accent/30 border-2 border-brand-accent flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{config.primaryCta.label}</span>
              <ArrowRight size={19} className="stroke-[2.5]" />
            </button>
            <button
              onClick={() => handleCtaAction(config.secondaryCta.action, config.secondaryCta.label)}
              className="w-full sm:w-auto px-7 py-4 rounded-xl bg-gray-950/95 text-white font-bold text-base hover:bg-gray-800 hover:text-brand-accent border-2 border-white/30 hover:border-brand-accent transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg"
            >
              <span>{config.secondaryCta.label}</span>
              <ChevronRight size={19} className="text-gray-400 group-hover:text-brand-accent" />
            </button>
          </motion.div>

          <div className="mt-4 flex items-center gap-4 text-xs text-gray-400 font-mono">
            <span className="flex items-center gap-1">
              <CheckCircle2 size={13} className="text-emerald-400" /> Free to search
            </span>
            <span>•</span>
            <span className="flex items-center gap-1">
              <CheckCircle2 size={13} className="text-emerald-400" /> Firm profiles reviewed by an admin
            </span>
            <span>•</span>
            <span className="flex items-center gap-1">
              <CheckCircle2 size={13} className="text-emerald-400" /> Inquiries go straight to the firm
            </span>
          </div>

        </div>
      </section>

      {/* Stats Counter Bar */}
      <section className="bg-gray-950/90 border-b border-gray-800 py-8 px-6">
        <div className="max-w-4xl mx-auto flex flex-wrap justify-center gap-x-16 gap-y-6 text-center">
          {config.stats.map((key) => (
            <div key={key} className="flex flex-col items-center">
              <span className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight mb-1 font-mono">
                {STATS[key].value(counts)}
              </span>
              <span className="text-xs text-gray-400 font-medium uppercase tracking-wider">
                {STATS[key].label}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Feature Capabilities Grid */}
      <section className="py-16 px-6 max-w-7xl mx-auto">
        <div className="text-center max-w-3xl mx-auto mb-12">
          <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mb-3">
            What You Can Do Here
          </h2>
          <p className="text-sm text-gray-400">
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {config.features.map((feat, idx) => {
            const FeatIcon = feat.icon;
            return (
              <div
                key={idx}
                className="bg-gray-900/70 border border-gray-800 hover:border-brand-accent/50 rounded-2xl p-6 transition-all group relative overflow-hidden"
              >
                <div className="flex items-start justify-between mb-4">
                  <div className="p-3 rounded-xl bg-brand-accent/10 text-brand-accent group-hover:bg-brand-accent group-hover:text-black transition-colors">
                    <FeatIcon size={24} />
                  </div>
                  {feat.tag && (
                    <span className="px-2.5 py-1 rounded-full text-xs font-mono font-bold bg-brand-accent/20 text-brand-accent border border-brand-accent/30">
                      {feat.tag}
                    </span>
                  )}
                </div>
                <h3 className="text-lg font-bold text-white mb-2 group-hover:text-brand-accent transition-colors">
                  {feat.title}
                </h3>
                <p className="text-sm text-gray-400 leading-relaxed">
                  {feat.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Interactive Tool Highlights based on Persona */}
      
      {/* 1. Property Owner & Near Me: Interactive Estimator & ZIP Lookup */}
      {(currentPersona === 'property-owners' || currentPersona === 'land-surveyor-near-me') && (
        <section id="interactive-calculator" className="py-12 px-6 bg-gray-950/60 border-y border-gray-800">
          <div className="max-w-4xl mx-auto bg-gray-900/90 border border-gray-800 rounded-3xl p-6 sm:p-8 shadow-2xl">
            <div className="flex items-center gap-3 mb-6">
              <div className="p-2.5 rounded-xl bg-brand-accent text-black">
                <Calculator size={22} />
              </div>
              <div>
                <h3 className="text-xl font-bold text-white">Rough Survey Cost Estimator</h3>
                <p className="text-xs text-gray-400">A ballpark range only. Ask firms near you for an actual quote.</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
              <div>
                <label className="block text-xs font-mono uppercase text-gray-400 mb-2">Survey Type</label>
                <select
                  value={calculatorSurveyType}
                  onChange={(e) => setCalculatorSurveyType(e.target.value as any)}
                  className="w-full bg-gray-950 border border-gray-700 rounded-xl px-3 py-2.5 text-sm text-white focus:border-brand-accent outline-none"
                >
                  <option value="boundary">Boundary / Property Line</option>
                  <option value="alta">ALTA / NSPS Title Survey</option>
                  <option value="topo">Topographic 3D Elevation</option>
                  <option value="elevation">FEMA Elevation Certificate</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-mono uppercase text-gray-400 mb-2">
                  Property Size: <span className="text-brand-accent font-bold">{calculatorAcreage} Acres</span>
                </label>
                <input
                  type="range"
                  min="0.25"
                  max="100"
                  step="0.25"
                  value={calculatorAcreage}
                  onChange={(e) => setCalculatorAcreage(parseFloat(e.target.value))}
                  className="w-full accent-brand-accent mt-2 cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-xs font-mono uppercase text-gray-400 mb-2">Terrain & Foliage</label>
                <select
                  value={calculatorTerrain}
                  onChange={(e) => setCalculatorTerrain(e.target.value as any)}
                  className="w-full bg-gray-950 border border-gray-700 rounded-xl px-3 py-2.5 text-sm text-white focus:border-brand-accent outline-none"
                >
                  <option value="flat">Open / Flat Lot (Urban/Suburban)</option>
                  <option value="rolling">Rolling Hills / Moderate Trees</option>
                  <option value="dense">Dense Woods / Heavy Brush</option>
                  <option value="mountainous">Steep Mountain / Remote</option>
                </select>
              </div>
            </div>

            {/* Result Box */}
            <div className="bg-black/60 border border-gray-800 rounded-2xl p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div>
                <span className="text-xs font-mono text-gray-400 uppercase">Estimated Professional Fee:</span>
                <div className="text-2xl sm:text-3xl font-extrabold text-brand-accent font-mono">
                  ${estimate.min.toLocaleString()} – ${estimate.max.toLocaleString()}
                </div>
                <span className="text-xs text-gray-400">Actual prices vary by region, deed history and access.</span>
              </div>
              <button
                onClick={() => onNavigate('directory')}
                className="px-6 py-3 rounded-xl bg-brand-accent text-black font-bold text-sm hover:bg-orange-400 transition-all cursor-pointer whitespace-nowrap flex items-center gap-2"
              >
                <span>Find Surveyors Near You</span>
                <ArrowRight size={16} />
              </button>
            </div>
          </div>
        </section>
      )}

      {/* 2. Company Owners & Managers: Quick Claim Search Bar */}
      {(currentPersona === 'company-owners' || currentPersona === 'company-managers') && (
        <section className="py-12 px-6 bg-gray-950/60 border-y border-gray-800">
          <div className="max-w-4xl mx-auto bg-gradient-to-r from-gray-900 to-black border border-brand-accent/30 rounded-3xl p-6 sm:p-8 text-center">
            <h3 className="text-2xl font-bold text-white mb-2">Claim Your Survey Firm</h3>
            <p className="text-sm text-gray-300 max-w-2xl mx-auto mb-6">
              {counts.firms.toLocaleString()} surveying firms are in the directory. Find yours and claim it to manage its profile and receive client inquiries.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 max-w-xl mx-auto">
              <input
                type="text"
                placeholder="Enter your survey firm name or state..."
                className="flex-grow bg-gray-950 border border-gray-700 rounded-xl px-4 py-3 text-sm text-white focus:border-brand-accent outline-none"
              />
              <button
                onClick={() => onNavigate('directory')}
                className="px-6 py-3 rounded-xl bg-brand-accent text-black font-bold text-sm hover:bg-orange-400 transition-all whitespace-nowrap cursor-pointer"
              >
                Search & Claim Profile
              </button>
            </div>
          </div>
        </section>
      )}

      {/* 3. Job Seekers & Recruiters: Live Openings & Career Ladder */}
      {(currentPersona === 'job-seekers' || currentPersona === 'recruiters') && (
        <section className="py-12 px-6 bg-gray-950/60 border-y border-gray-800">
          <div className="max-w-5xl mx-auto">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-8">
              <div>
                <h3 className="text-xl font-bold text-white">Typical Surveying Career Path</h3>
                <p className="text-xs text-gray-400">Rough U.S. salary ranges for illustration only; pay varies widely by region and employer.</p>
              </div>
              <button
                onClick={() => onNavigate('jobs')}
                className="px-4 py-2 rounded-xl bg-gray-800 hover:bg-gray-700 text-brand-accent text-xs font-bold border border-gray-700 transition-all flex items-center gap-1.5"
              >
                <span>View All {counts.jobs.toLocaleString()} Jobs</span>
                <ArrowRight size={14} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { role: 'Rodman / Instrument Tech', salary: '$42k – $58k', exp: '0–2 Yrs', cert: 'CST Level I' },
                { role: 'Survey Party Chief', salary: '$68k – $92k', exp: '3–6 Yrs', cert: 'CST Level III / SIT' },
                { role: 'CAD / GIS Specialist', salary: '$62k – $85k', exp: '2–5 Yrs', cert: 'Civil 3D / Carlson' },
                { role: 'Licensed PLS / RPLS', salary: '$95k – $145k+', exp: '6+ Yrs', cert: 'State Board Stamp' }
              ].map((tier, idx) => (
                <div key={idx} className="bg-gray-900 border border-gray-800 rounded-2xl p-4 flex flex-col justify-between">
                  <div>
                    <span className="text-xs font-mono text-brand-accent uppercase font-bold">{tier.exp}</span>
                    <h4 className="text-sm font-bold text-white mt-1 mb-2">{tier.role}</h4>
                    <div className="text-lg font-extrabold text-white font-mono mb-2">{tier.salary}</div>
                  </div>
                  <div className="text-xs text-gray-400 border-t border-gray-800 pt-2 flex items-center gap-1">
                    <Award size={12} className="text-brand-accent" />
                    <span>Target: {tier.cert}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}




      {/* Frequently Asked Questions */}
      <section className="py-16 px-6 max-w-4xl mx-auto">
        <div className="text-center mb-12">
          <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mb-2">
            Frequently Asked Questions
          </h2>
          <p className="text-sm text-gray-400">
            Answers to common questions for {config.title.toLowerCase()}.
          </p>
        </div>

        <div className="space-y-4">
          {config.faq.map((item, idx) => (
            <div
              key={idx}
              className="bg-gray-900/80 border border-gray-800 rounded-2xl overflow-hidden transition-all"
            >
              <button
                onClick={() => setActiveFaq(activeFaq === idx ? null : idx)}
                className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 cursor-pointer hover:bg-gray-800/50"
              >
                <span className="text-sm sm:text-base font-bold text-white flex items-center gap-2.5">
                  <HelpCircle size={16} className="text-brand-accent shrink-0" />
                  {item.q}
                </span>
                <ChevronRight
                  size={18}
                  className={`text-gray-400 transition-transform ${activeFaq === idx ? 'rotate-90 text-brand-accent' : ''}`}
                />
              </button>
              {activeFaq === idx && (
                <div className="px-6 pb-5 pt-1 text-sm text-gray-300 leading-relaxed border-t border-gray-800/60 bg-black/40">
                  {item.a}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Bottom Global Conversion Bar */}
      <section className="bg-gradient-to-r from-amber-500/20 via-brand-accent/20 to-orange-500/20 border-t border-brand-accent/30 py-16 px-6 text-center">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-white mb-4 tracking-tight">
            Ready to get started?
          </h2>
          <p className="text-base text-gray-300 max-w-2xl mx-auto mb-8">
            Find a surveyor, list your firm or post a job.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <button
              onClick={() => onNavigate('directory')}
              className="px-8 py-4 rounded-xl bg-brand-accent text-black font-bold text-base hover:bg-orange-400 transition-all shadow-xl shadow-brand-accent/20 cursor-pointer"
            >
              Explore Map Directory
            </button>
            <button
              onClick={() => onAddListing()}
              className="px-8 py-4 rounded-xl bg-black text-white font-bold text-base hover:bg-gray-900 border border-gray-700 transition-all cursor-pointer"
            >
              List Your Company
            </button>
            <button
              onClick={() => onPostJob()}
              className="px-8 py-4 rounded-xl bg-emerald-500 text-black font-bold text-base hover:bg-emerald-400 transition-all cursor-pointer"
            >
              Post a Survey Job
            </button>
          </div>
        </div>
      </section>

    </div>
  );
};
