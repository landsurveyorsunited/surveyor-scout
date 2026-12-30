
export interface Location {
  lat: number;
  lng: number;
}

export interface Review {
  id: string;
  author: string;
  authorId: string;
  authorAvatar?: string;
  rating: number;
  text: string;
  date: string;
  createdAt?: string;
  projectType?: string;
  verifiedClient?: boolean;
  status?: 'published' | 'flagged_for_moderation' | 'pending_manual_review' | 'removed';
  moderationReason?: string;
  flagCount?: number;
  companyId?: string;
  companyName?: string;
  /** The firm owner's public reply, if any. */
  ownerReply?: { text: string; date: string; author?: string };
}

export interface Favorite {
  id: string;
  userId: string;
  companyId: string;
  createdAt: string;
}

export interface Job {
  id: string;
  companyId?: string;
  title: string;
  description: string;
  employmentType: 'Full-time' | 'Part-time' | 'Contract' | 'Temporary' | 'Internship' | 'Unknown';
  salaryRange: string;
  experienceLevel: 'Entry' | 'Mid' | 'Senior';
  location: string;
  isRemote?: boolean;
  isHybrid?: boolean;
  minSalary?: number;
  maxSalary?: number;
  postedDate: string;
  applyUrl?: string;
  contactEmail?: string;
  companyWebsite?: string;
  requirements?: string[];
  responsibilities?: string[];
  benefits?: string[];
  licenseRequired?: string;
  fieldOfficeSplit?: 'Field-Heavy' | 'Hybrid' | 'Office-Heavy' | 'Remote';
  travelPercentage?: string;
  equipmentStack?: string[];
  status?: 'draft' | 'active' | 'paused' | 'filled' | 'closed' | 'pending_owner';
  ownerReviewDeadline?: string;
  slug: string;
  /** Jobs backfilled from job-board feeds (OPML import). Applications happen on the original site. */
  imported?: boolean;
  source?: { type: 'feed'; sourceId: string; sourceName: string; link: string; batchId?: string | null };
  /** The original post didn't name the employer (e.g. a recruiter). */
  employerHidden?: boolean;
  expiresAt?: string;
  /** Listed by a recruiting agency for a client. */
  postedByAgency?: boolean;
  agencyName?: string;
  clientName?: string;
  /** The client's directory listing, when the client is named. */
  clientCompanyId?: string;
  confidentialClient?: boolean;
  /** Where a job imported from a link was first posted. */
  sourceUrl?: string;
  sourceHost?: string;
}

/** A firm or recruiting agency the signed-in user may list jobs for. */
export interface PostableCompany {
  id: string;
  name: string;
  role: 'owner' | 'manager' | 'recruiter';
  kind: 'firm' | 'agency';
  city: string;
  state: string;
  logoUrl: string;
  website: string;
  phone: string;
}

export interface RecruiterApplication {
  id: string;
  status: 'pending' | 'approved' | 'rejected';
  reason: string;
  companyId: string | null;
  createdAt: string;
  decidedAt: string | null;
  agencyName: string;
  website?: string;
  email: string;
  phone?: string;
  city?: string;
  state: string;
  linkedin?: string;
  specialty?: string;
  note?: string;
  userId?: string;
  username?: string;
  signals?: { emailMatchesWebsite: boolean; freeEmail: boolean };
}

export interface StoredApplication {
  id: string;
  jobId: string;
  jobTitle: string;
  companyId: string;
  companyName: string;
  applicantName: string;
  applicantEmail: string;
  applicantPhone?: string;
  resumeFileName: string;
  resumeFileType: string;
  resumeDataUrl?: string;
  resumeText?: string;
  coverLetter?: string;
  userId: string;
  status: ApplicationStatus;
  employerNotes?: string;
  interviewDate?: string;
  date: string;
  updatedAt?: string;
}

/**
 * FIX: Added CompanyAnalytics interface for tracking profile metrics
 */
export interface CompanyAnalytics {
  profileViews: { date: string; count: number }[];
  websiteClicks: { date: string; count: number }[];
  applicationFunnel: { stage: string; count: number }[];
}

export interface PortfolioProject {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
}

export interface Company {
  activeJobCount?:number;
  detailsLoaded?: boolean;
  myRole?: 'owner'|'manager'|'recruiter';
  capabilities?: string[];
  contactChangedSinceVerification?: string;
  allowImportedJobs?: 'yes' | 'ask' | 'no';
  /** Set by the server: the signed-in visitor's claim on this firm, if any. */
  myClaim?: 'pending' | 'approved' | 'rejected';
  /** websim username of the approved owner. */
  ownerUsername?: string;
  id: string;
  name: string;
  contactPerson?: string;
  email?: string;
  address: {
    street: string;
    city: string;
    state: string;
    zip: string;
  };
  phone: string;
  services: string[];
  location: Location;
  tagline: string;
  logoUrl: string | null;
  rating: number;
  reviewCount: number;
  website: string;
  employeeCount?: number;
  serviceRadius?: number;
  reviews: Review[];
  jobs: Job[];
  isVerified: boolean;
  isPendingApproval?: boolean;
  verificationLevel: 'Unverified' | 'Claimed' | 'Verified Business';
  responsibleSurveyorId?: string;
  verifiedStaffCount?: number;
  topBadges?: Badge[];
  claimedByUserId?: string;
  /** Where a quote request goes: 'inbox' when the firm has an owner account; null means no form. */
  inquiryDelivery?: 'inbox' | null;
  /** Short firm-written description. */
  description?: string;
  /** The office city came from a job post and hasn't been confirmed by the firm or an admin. */
  officeUnconfirmed?: boolean;
  /** Guesses from job imports, kept for review instead of being shown as firm facts. */
  leads?: { services: string[]; jobLocation: string; note?: string } | null;
  verificationRequest?: {
    status: 'pending' | 'approved' | 'rejected';
    licenseUrl: string;
    submittedAt: string;
    reason?: string;
    details?: {
      licenseNumber?: string;
      state?: string;
      expiryDate?: string;
    };
  };
  cultureDescription?: string;
  culturePhotos?: string[];
  mission?: string;
  history?: string;
  values?: string;
  /**
   * FIX: Added analytics property to Company interface
   */
  analytics?: CompanyAnalytics;
  serviceArea?: string[];
  portfolio?: PortfolioProject[];
  certifications?: string[];
  licenses?: string[];
  yearsInBusiness?: number;
  specialization?: string[];
  experienceYears?: number;
  availability?: 'available' | 'busy' | 'unavailable';
  slug: string;
  embedding?: number[];
  lastEmbeddedAt?: string;
  lastEmbeddedText?: string;
  relevanceScore?: number;
  /** Set by an admin; featured firms lead the Featured section. */
  isFeatured?: boolean;
  featuredUntil?: string;
  /** Placeholder records (e.g. "Unlisted employer" for imported jobs) that never show in the directory or on the map. */
  hiddenFromDirectory?: boolean;
  /** Shown on firms added automatically from a job listing. */
  importedNote?: string;
  employerType?: string;
  /** Other spellings members used for this firm (from the member-export seed). */
  aliases?: string[];
  /** Anonymous, member-reported counts from the latest member export. */
  memberEvidence?: { publicMembers: number; localServicesYes: number };
}

export interface WaitlistEntry {
  id: string;
  email: string;
  userId?: string;
  role: UserType;
  status: 'pending' | 'invited' | 'active' | 'opted-out';
  priorityScore: number;
  position?: number;
  createdAt: string;
  onboardingData: {
    fullName?: string;
    phoneNumber?: string;
    licenseNumber?: string;
    licenseState?: string;
    companyName?: string;
    companyAddress?: string;
    companyLogoUrl?: string;
    website?: string;
    bio?: string;
    specialization?: string[];
    yearsExperience?: number;
    linkedinProfile?: string;
    desiredRole?: string;
    portfolioUrl?: string;
    firmSize?: string;
    agencyName?: string;
  };
}

export type ApplicationStatus = 'Applied' | 'Screening' | 'Interviewing' | 'Offer' | 'Hired' | 'Rejected' | 'Withdrawn';

export interface ApplicationReminder {
  id: string;
  date: string;
  note: string;
  completed: boolean;
}

export interface TrackedApplication {
  id: string;
  jobId: string;
  jobTitle?: string;
  companyName?: string;
  status: ApplicationStatus;
  appliedDate: string;
  notes?: string;
  reminders?: ApplicationReminder[];
}

export interface JobAlert {
  id: string;
  name: string;
  searchTerm: string;
  location?: string;
  employmentType: 'all' | Job['employmentType'];
  experienceLevel: 'all' | Job['experienceLevel'];
  createdDate: string;
}

export type ViewMode =
  | 'directory'
  | 'surveyor-profile'
  | 'jobs'
  | 'candidates'
  | 'events'
  | 'resume'
  | 'pdh-tracking'
  | 'mentorship'
  | 'profile'
  | 'privacy-policy'
  | 'terms-of-service'
  | 'sitemap'
  | 'employer-dashboard'
  | 'admin-dashboard'
  | 'favorites'
  | 'boundary-analysis'
  | 'property-owners'
  | 'inbox'
  | 'land-surveyor-near-me'
  | 'company-owners'
  | 'job-seekers'
  | 'recruiters'
  | 'vendors'
  | 'company-managers'
  | 'educators'
  | 'state-government'
  | 'for-surveyors'
  | 'pinproof'
  | 'marketplace'
  | 'onboarding'
  | 'org-dashboard'
  | 'post-job'
  | 'seeker-hub'
  | 'property-search'
  | 'my-requests'
  | 'shortlist'
  | 'partner-program'
  | 'studio'
  | 'recruiter-page'
  | 'vendor-page'
  | 'tool-page'
  | 'landing-page'
  | 'talent-invites';


export interface EquipmentItem {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerCompany?: string;
  title: string;
  category: 'GNSS / RTK' | 'Total Station' | '3D Laser Scanner' | 'Drone / UAV' | 'Echo Sounder' | 'Software / Data Collector';
  brand: 'Trimble' | 'Leica' | 'Topcon' | 'Carlson' | 'RIEGL' | 'DJI' | 'Other';
  model: string;
  dailyRate: number;
  weeklyRate?: number;
  location: string;
  coordinates?: Location;
  description: string;
  imageUrl?: string;
  availability: 'Available' | 'Rented' | 'Maintenance';
  specs?: string[];
  contactEmail?: string;
  contactPhone?: string;
  createdAt: string;
}

export interface QuoteBooking {
  id: string;
  companyId: string;
  companyName: string;
  requesterName: string;
  requesterEmail: string;
  requesterPhone: string;
  surveyType: 'ALTA/NSPS Title Survey' | 'Boundary Survey' | 'Construction Staking' | 'Topographic Survey' | 'Elevation Certificate' | 'As-Built Survey' | 'Subdivision Plat';
  propertyAddress: string;
  parcelId?: string;
  acreage?: number;
  preferredDeadline: string;
  notes?: string;
  status: 'Pending Quote' | 'Reviewed' | 'Estimate Sent' | 'Accepted' | 'Declined';
  createdAt: string;
}

export interface MentorshipGoal {
  id: string;
  matchId: string;
  title: string;
  description: string;
  status: 'pending' | 'in-progress' | 'completed';
  targetDate?: any;
  createdAt: any;
  completedAt?: any;
}

export interface MentorshipSession {
  id: string;
  matchId: string;
  mentorId: string;
  menteeId: string;
  title: string;
  description?: string;
  startTime: any;
  endTime: any;
  status: 'scheduled' | 'completed' | 'cancelled';
  meetingLink?: string;
  notes?: string;
  feedback?: {
    rating: number;
    comment: string;
    createdAt: any;
  };
}

export interface AvailabilitySlot {
  id: string;
  dayOfWeek: number; // 0-6
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  status?: 'available' | 'booked';
}

export interface MentorProfile {
  userId: string;
  name: string;
  bio: string;
  specialties: string[];
  yearsExperience: number;
  availabilityStatus: 'Available' | 'Busy' | 'Unavailable';
  isAvailable: boolean;
  rating?: number;
  reviewCount?: number;
  badges: Badge[];
  feedbackCount: number;
  averageRating: number;
  responsivenessScore: number; // 0-100
  availabilitySlots: AvailabilitySlot[];
  preferredCommunication: string[];
  createdAt: any;
}

export interface MentorshipMatch {
  id: string;
  mentorId: string;
  menteeId: string;
  status: 'pending' | 'active' | 'completed' | 'cancelled';
  matchScore?: number;
  matchReason?: string;
  goals: MentorshipGoal[];
  sessionHistory: MentorshipSession[];
  createdAt: any;
  mentor?: MentorProfile;
  mentee?: User;
}

export interface MentorshipMessage {
  id: string;
  matchId: string;
  senderId: string;
  text: string;
  createdAt: any;
}

export interface JobWithCompanyInfo extends Job {
  companyId: string;
  companyName: string;
  companyLocation: Location;
  companyRating: number;
  companyReviewCount: number;
  relevanceScore?: number;
  /** Skills, licenses, equipment and software from the viewer's Scout résumé that this job mentions. */
  matchedTerms?: string[];
}

/**
 * FIX: Added UserType union for role-specific personas
 */
export type UserType = 'Land Surveyor' | 'Company Owner / Manager' | 'Seeking Employment' | 'Recruiter' | 'surveyor' | 'client';

export interface Badge {
  id: string;
  label: string;
  icon: string; // Icon name from lucide or custom
  category: 'Identity' | 'Licensure' | 'LEARN' | 'Skill' | 'Reputation';
  tier: 1 | 2 | 3; // 1: Bronze, 2: Silver, 3: Gold
  description: string;
  issuedAt: string;
  expiresAt?: string;
  verificationId?: string;
}

export interface License {
  id: string;
  userId: string;
  state: string;
  licenseNumber: string;
  type: 'PLS' | 'LSIT' | 'PE' | 'RPLS' | 'Other';
  status: 'self-reported' | 'pending' | 'verified' | 'expired' | 'rejected';
  documentUrl?: string;
  issuedDate: string;
  expirationDate: string;
  verifiedAt?: string;
  verifiedBy?: string;
}

export interface VerificationRecord {
  id: string;
  targetId: string; // userId or companyId
  targetType: 'user' | 'company';
  requesterId: string;
  status: 'pending' | 'approved' | 'rejected';
  documents: string[];
  notes?: string;
  adminNotes?: string;
  createdAt: string;
  updatedAt: string;
}

/** What a job seeker chooses to show firm owners on the Talent page. */
export interface TalentCard {
  visible: boolean;
  headline?: string;
  summary?: string;
  skills?: string[];
  licenses?: string[];
  city?: string;
  state?: string;
  experienceYears?: number;
  lookingFor?: string;
  /** Whether recruiting agencies may contact this person (defaults to on while actively seeking). */
  recruiterContact?: boolean;
}

export interface User {
  ownedCompanyIds?:string[];
  /** Firms this surveyor says they work for ("Crew at …"), newest first. */
  crew?: { companyId: string; name: string; slug: string; title: string | null; since: string }[];
  postableCompanies?: PostableCompany[];
  recruiterApplication?: RecruiterApplication | null;
  /** Recruiter and vendor studios this person belongs to (approved partners). */
  partnerOrgs?: { id: string; kind: 'recruiter' | 'vendor'; name: string; slug: string; role: string | null; status: string }[];
  talent?: TalentCard;
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'user';
  userType: UserType;
  avatarUrl?: string;
  coverPhotoUrl?: string;
  location?: string;
  slug: string;
  createdAt: string;
  isFeatured?: boolean;
  pushSubscription?: any;
  experienceYears?: number;
  city?: string;
  state?: string;
  bio?: string;
  certifications?: any[];
  activityLog?: any[];
  favorites?: string[];
  phone?: string;
  subscriptionPlan?: string;
  subscriptionStatus?: string;
  // Professional Details
  licenseNumber?: string;
  licenseState?: string;
  /** Every state or territory the person is licensed or certified in (set at sign-up). */
  licenseStates?: string[];
  /** PLS, SIT, field, office or student (set at sign-up). */
  credentialLevel?: string;
  /** Their role at their firm, for owners and managers (set at sign-up). */
  firmRole?: string;
  linkedinProfile?: string;
  website?: string;
  desiredRole?: string;
  firmSize?: string;
  specialization?: string[];
  // Candidate Stealth & Privacy Mode (SEC-JOB-02)
  isConfidential?: boolean;
  stealthMode?: boolean;
  currentEmployerMasked?: string;
  privacySettings?: {
    hideName?: boolean;
    hideCurrentEmployer?: boolean;
    hideContactInfo?: boolean;
  };
  // Trust Layer Fields
  isVerified: boolean;
  trustScore: number;
  topBadges: Badge[];
  isMentor?: boolean;
  mentorBio?: string;
  verifiedLicenseId?: string;
  verificationRequest?: {
    status: 'pending' | 'approved' | 'rejected';
    licenseUrl: string;
    submittedAt: string;
    reason?: string;
    details?: {
      licenseNumber?: string;
      state?: string;
      expiryDate?: string;
    };
  };
}

export interface PDHEntry {
  id: string;
  userId: string;
  title: string;
  provider: string;
  date: string;
  hours: number;
  category: 'Technical' | 'Ethics' | 'Business' | 'Other';
  status: 'Completed' | 'Pending' | 'Verified';
  type: 'Event' | 'Manual';
  eventId?: string;
  description?: string;
  certificateUrl?: string;
  createdAt: string;
}

export interface ResumeSection {
  id: string;
  title: string;
  content: string;
}

export interface ResumeProfile {
  id: string;
  name: string;
  lastModified: number;
  theme: 'modern' | 'classic' | 'minimal' | 'creative';
  sections: ResumeSection[];
}

export interface TailoredResumeVersion {
  id: string;
  name: string;
  content: string;
  aiFeedback?: string;
  suggestions?: string[];
  createdAt: number;
}

export interface TailoredApplication {
  id: string;
  jobTitle: string;
  company: string;
  jobDescription: string;
  tailoredResume?: string;
  aiSuggestions?: string;
  status: ApplicationStatus;
  date: number;
  versions: TailoredResumeVersion[];
  activeVersionId: string;
  reminders?: ApplicationReminder[];
}

export interface Feed {
  id: string;
  url: string;
  label?: string;
  lastCheckedAt: string | null;
  lastImportStatus: 'Never checked' | 'Success' | 'Pending' | 'Failed';
  jobsImportedCount?: number;
}

/**
 * FIX: Added ChatConversation interface
 */
export interface ChatConversation {
  id: string;
  participants: string[];
}

export type MessageDeliveryStatus = 'sending' | 'sent' | 'delivered' | 'read' | 'failed';

export interface ChatMessage {
  id: string;
  senderId: string;
  receiverId: string;
  text: string;
  timestamp: any;
  read: boolean;
  deliveryStatus?: MessageDeliveryStatus;
  conversationId?: string;
}

/**
 * FIX: Added Notification interface
 */
export interface Notification {
  id: string;
  type: string;
  text: string;
}

/**
 * FIX: Added CheckoutType union
 */
export type CheckoutType = 'list' | 'job' | 'claim';

export interface AppEvent {
  id: string;
  title: string;
  organizer?: string;
  date: string;
  endDate?: string;
  location: string;
  city?: string;
  state?: string;
  venue?: string;
  coordinates?: Location;
  type: 'Conference' | 'Webinar' | 'Meeting' | 'Exam' | 'Social' | 'Workshop' | 'Seminar' | 'CE Course';
  description: string;
  attendees: string[];
  link?: string;
  imageUrl?: string;
  keywords?: string[];
  cost?: string;
  /**
   * FIX: Added credits property for PDH tracking
   */
  credits?: string;
  slug: string;
  /** True for dates we expect but the organizer hasn't announced yet. */
  unconfirmed?: boolean;
}

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

export interface Appointment {
  id: string;
  companyId: string;
  companyName: string;
  userId: string;
  userName: string;
  userEmail: string;
  service: string;
  date: string;
  time: string;
  status: 'pending' | 'confirmed' | 'cancelled' | 'completed' | QuoteBooking['status'] | 'archived';
  notes?: string;
  createdAt: string;
}

export interface ContactMessage {
  id: string;
  companyId: string;
  companyName: string;
  senderName: string;
  senderEmail: string;
  senderPhone?: string;
  projectType?: string;
  subject?: string;
  message: string;
  createdAt: string;
  status: 'unread' | 'read' | 'replied' | 'archived';
}

export interface FeedItem {
  guid: string;
  title: string;
  link: string;
  pubDate: string;
  description: string;
  rawContent: string;
  feedLabel: string;
}

export interface ParsedJobData {
  company: {
    name: string;
    website?: string;
    phone?: string;
    location?: string;
  };
  job: {
    title: string;
    employment_type: Job['employmentType'];
    location: string;
    salary?: string;
    experience_level?: Job['experienceLevel'];
    requirements_list?: string[];
    description_summary: string;
    apply_url?: string;
    contact_info?: string;
  };
}

export interface PendingJob {
  id: string;
  feedItem: FeedItem;
  parsedData: ParsedJobData;
  status: 'pending' | 'approved' | 'rejected';
  suggestedMatch?: {
    id: string;
    name: string;
    score: number;
  };
}

export interface AccessibilitySettings {
  highContrast: boolean;
  reducedMotion: boolean;
  listOnlyView: boolean;
}
