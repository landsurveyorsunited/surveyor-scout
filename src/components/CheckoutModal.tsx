import React, { useState, useEffect } from 'react';
import { CheckoutType, Company, PostableCompany, User } from '../types.ts';
import { JobImportPanel, JobImportResult } from './Jobs/JobImportPanel.tsx';
import { AskMarvinButton } from './marvin/AskMarvinButton.tsx';
import { ClientFields, ClientInfo, emptyClient } from './Jobs/ClientFields.tsx';
import {
  XIcon,
  BriefcaseIcon,
  MapPinIcon,
  DollarSignIcon,
  ClockIcon,
  GlobeIcon,
  ImageIcon,
  CheckCircle2Icon,
  InfoIcon,
  ArrowRightIcon,
  ExternalLinkIcon,
  ShieldCheckIcon,
} from './icons.tsx';
import { motion, AnimatePresence } from 'framer-motion';
import { companies } from '../services/database.ts';
import { useDialog } from '../hooks/useDialog.ts';

interface CheckoutModalProps {
  type: CheckoutType | null;
  onClose: () => void;
  onSuccess: (type: CheckoutType, data?: any) => void | Promise<void>;
  companyForJob?: Company;
  user?: User | null;
  /** Firms and agencies the user can list jobs for; the job form lets them pick one. */
  postableCompanies?: PostableCompany[];
}

interface CheckoutFormData {
  // Company Details (Listing)
  name?: string;
  tagline?: string;
  street?: string;
  city?: string;
  state?: string;
  zip?: string;
  phone?: string;
  email?: string;
  website?: string;
  services?: string;
  yearsInBusiness?: string;
  certifications?: string;

  // Job Details
  title?: string;
  description?: string;
  responsibilities?: string;
  requirements?: string;
  benefits?: string;
  location?: string;
  salaryRange?: string;
  employmentType: string;
  experienceLevel: string;
  licenseRequired: string;
  fieldOfficeSplit: string;
  travelPercentage: string;
  equipmentStack: string;
  duration: string;
  logoUrl?: string;
  applyUrl?: string;
  companyName?: string;
  companyCity?: string;
  companyState?: string;

  // Claim Details
  claimReason?: string;
  contactName?: string;
  contactPhone?: string;
  verificationMethod?: 'email' | 'phone' | 'document';
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  type,
  onClose,
  onSuccess,
  companyForJob,
  user,
  postableCompanies = [],
}) => {
  const dialogRef = useDialog(onClose);
  const [postingFor, setPostingFor] = useState<string>(() =>
    postableCompanies.find((c) => c.id === companyForJob?.id)?.id || postableCompanies[0]?.id || '');
  const posting = type === 'job' ? postableCompanies.find((c) => c.id === postingFor) : undefined;
  const isAgency = posting?.kind === 'agency';
  const [client, setClient] = useState<ClientInfo>(emptyClient);
  const [importedFrom, setImportedFrom] = useState<{ url: string; host: string } | null>(null);
  const claimedCompany = (posting && companies.find((c) => c.id === posting.id))
    || companyForJob || (user ? companies.find((c) => c.claimedByUserId === user.id||user.ownedCompanyIds?.includes(c.id)) : undefined);

  const [formData, setFormData] = useState<CheckoutFormData>({
    employmentType: 'Full-time',
    experienceLevel: 'Mid',
    licenseRequired: 'None',
    fieldOfficeSplit: 'Hybrid',
    travelPercentage: 'Up to 25%',
    equipmentStack: '',
    duration: '30 days',
    logoUrl: claimedCompany?.logoUrl || '',
    website: claimedCompany?.website || '',
    companyName: claimedCompany?.name || '',
    companyCity: claimedCompany?.address?.city || '',
    companyState: claimedCompany?.address?.state || '',
    location: claimedCompany ? `${claimedCompany.address.city}, ${claimedCompany.address.state}` : '',
    requirements: '',
    responsibilities: '',
    benefits: '',
    contactName: user?.name || '',
    contactPhone: claimedCompany?.phone || '',
    verificationMethod: 'email',
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [duplicates,setDuplicates]=useState<any[]>([]);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  useEffect(() => {
    const resolvedCompany = companyForJob || (user ? companies.find((c) => c.claimedByUserId === user.id||user.ownedCompanyIds?.includes(c.id)) : undefined);
    setFormData((prev) => ({
      ...prev,
      logoUrl: resolvedCompany?.logoUrl || prev.logoUrl,
      website: resolvedCompany?.website || prev.website,
      companyName: resolvedCompany?.name || prev.companyName,
      companyCity: resolvedCompany?.address?.city || prev.companyCity,
      companyState: resolvedCompany?.address?.state || prev.companyState,
      location: prev.location || (resolvedCompany ? `${resolvedCompany.address.city}, ${resolvedCompany.address.state}` : ''),
      contactName: prev.contactName || user?.name || '',
      contactPhone: prev.contactPhone || resolvedCompany?.phone || '',
    }));
  }, [user, companyForJob, type]);

  // Switching the firm or agency moves the defaults that came from the previous one.
  useEffect(() => {
    if (!posting) return;
    const c = companies.find((x) => x.id === posting.id);
    setFormData((prev) => ({
      ...prev,
      logoUrl: c?.logoUrl || posting.logoUrl || '',
      website: c?.website || posting.website || '',
      companyName: posting.name,
      location: importedFrom ? prev.location : posting.city ? `${posting.city}, ${posting.state}` : prev.location,
    }));
  }, [postingFor]);

  const applyImport = (r: JobImportResult) => {
    const d = r.draft;
    setImportedFrom(r.source.url ? { url: r.source.url, host: r.source.host } : null);
    setFormData((prev) => ({
      ...prev,
      title: d.title || prev.title,
      description: d.description || prev.description,
      responsibilities: d.responsibilities.join('\n') || prev.responsibilities,
      requirements: d.requirements.join('\n') || prev.requirements,
      benefits: d.benefits.join('\n') || prev.benefits,
      location: d.location || prev.location,
      salaryRange: d.salaryRange || prev.salaryRange,
      employmentType: d.employmentType || prev.employmentType,
      experienceLevel: d.experienceLevel || prev.experienceLevel,
      licenseRequired: d.licenseRequired || prev.licenseRequired,
      fieldOfficeSplit: d.fieldOfficeSplit || prev.fieldOfficeSplit,
      equipmentStack: d.equipmentStack.join(', ') || prev.equipmentStack,
    }));
    if (r.forAgency) {
      const e = r.employer;
      const hidden = !e.name || e.employerType === 'recruiter';
      setClient({
        confidential: hidden, name: hidden ? '' : e.name, city: e.city, state: e.state, website: e.website,
        companyId: r.directory.status === 'existing' && r.directory.firm ? r.directory.firm.id : '',
        placement: r.directory,
      });
    }
  };


  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const buildPayload = () => {
    const equipmentArray = formData.equipmentStack
      ? formData.equipmentStack
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
    return {
      ...formData,
      ...(type === 'job' ? {
        companyId: posting?.id,
        ...(importedFrom ? { sourceUrl: importedFrom.url } : {}),
        ...(isAgency ? (client.confidential ? { confidentialClient: true } : {
          clientName: client.name.trim(), clientCity: client.city.trim(), clientState: client.state,
          clientWebsite: client.website.trim(), ...(client.companyId ? { clientCompanyId: client.companyId } : {}),
        }) : {}),
      } : {}),
      ...(type === 'job' ? { expiresAt: new Date(Date.now() + (parseInt(formData.duration, 10) || 60) * 864e5).toISOString() } : {}),
      ...(type === 'job' ? { description: [
        formData.description,
        formData.responsibilities && `Responsibilities\n${formData.responsibilities}`,
        formData.requirements && `Requirements\n${formData.requirements}`,
        formData.benefits && `Benefits\n${formData.benefits}`,
      ].filter(Boolean).join('\n\n') } : {}),
      equipmentStack: equipmentArray,
      responsibilities: formData.responsibilities
        ? formData.responsibilities
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined,
      requirements: formData.requirements
        ? formData.requirements
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined,
      benefits: formData.benefits
        ? formData.benefits
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined,
      certifications: formData.certifications
        ? formData.certifications
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined,
    };
  };

  const handlePublishImmediately = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!type) return;
    setError('');
    setDuplicates([]);
    setIsLoading(true);
    try {
      const payload = buildPayload();
      await onSuccess(type, payload);
    } catch (err: any) {
      setError(err.message || 'Unable to publish right now. Please check all required fields.');
      setDuplicates(err.details?.duplicates||[]);
    }
    finally { setIsLoading(false); }
  };


  if (!type) return null;

  const resolvedCompanyName = isAgency
    ? (client.confidential ? 'Confidential client' : client.name.trim() || 'Your client')
    : posting?.name || companyForJob?.name || claimedCompany?.name || formData.companyName || 'Your Surveying Firm';

  const titles = {
    list: 'List Your Surveying Firm',
    claim: `Claim ${resolvedCompanyName}`,
    job: 'List a Job',
  };


  const renderForm = () => {
    switch (type) {
      case 'list':
        return (
          <div className="space-y-4">
            <div className="flex items-center gap-2 mb-2">
              <div className="p-2 bg-brand-accent/10 rounded-lg">
                <GlobeIcon className="w-5 h-5 text-brand-accent" />
              </div>
              <h3 className="text-lg font-black text-white uppercase tracking-wider">Firm Details</h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-300 uppercase tracking-wider ml-1">Company Name *</label>
                <input name="name" value={formData.name || ''} onChange={handleInputChange} placeholder="e.g. Precision Surveying LLC" required className="w-full min-h-[44px] bg-gray-900/70 p-3 rounded-xl border-white/15 border text-sm text-white focus:border-brand-accent focus:outline-none" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-300 uppercase tracking-wider ml-1">Tagline</label>
                <input name="tagline" value={formData.tagline || ''} onChange={handleInputChange} placeholder="e.g. Accuracy you can build on" className="w-full min-h-[44px] bg-gray-900/70 p-3 rounded-xl border-white/15 border text-sm text-white focus:border-brand-accent focus:outline-none" />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-bold text-gray-300 uppercase tracking-wider ml-1">Street Address *</label>
                <input name="street" value={formData.street || ''} onChange={handleInputChange} placeholder="123 Benchmark Way" required className="w-full min-h-[44px] bg-gray-900/70 p-3 rounded-xl border-white/15 border text-sm text-white focus:border-brand-accent focus:outline-none" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-300 uppercase tracking-wider ml-1">City *</label>
                <input name="city" value={formData.city || ''} onChange={handleInputChange} placeholder="Austin" required className="w-full min-h-[44px] bg-gray-900/70 p-3 rounded-xl border-white/15 border text-sm text-white focus:border-brand-accent focus:outline-none" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-300 uppercase tracking-wider ml-1">State *</label>
                <input name="state" value={formData.state || ''} onChange={handleInputChange} placeholder="TX" required className="w-full min-h-[44px] bg-gray-900/70 p-3 rounded-xl border-white/15 border text-sm text-white focus:border-brand-accent focus:outline-none" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-300 uppercase tracking-wider ml-1">Zip Code *</label>
                <input name="zip" inputMode="numeric" autoComplete="postal-code" value={formData.zip || ''} onChange={handleInputChange} placeholder="78701" required className="w-full min-h-[44px] bg-gray-900/70 p-3 rounded-xl border-white/15 border text-sm text-white focus:border-brand-accent focus:outline-none" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-300 uppercase tracking-wider ml-1">Phone *</label>
                <input name="phone" type="tel" inputMode="tel" autoComplete="tel" value={formData.phone || ''} onChange={handleInputChange} placeholder="(512) 555-0194" required className="w-full min-h-[44px] bg-gray-900/70 p-3 rounded-xl border-white/15 border text-sm text-white focus:border-brand-accent focus:outline-none" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-300 uppercase tracking-wider ml-1">Direct Email</label>
                <input name="email" type="email" autoComplete="email" value={formData.email || ''} onChange={handleInputChange} placeholder="projects@yourfirm.com" className="w-full min-h-[44px] bg-gray-900/70 p-3 rounded-xl border-white/15 border text-sm text-white focus:border-brand-accent focus:outline-none" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-300 uppercase tracking-wider ml-1">Years in Business</label>
                <input name="yearsInBusiness" type="number" min="0" value={formData.yearsInBusiness || ''} onChange={handleInputChange} placeholder="e.g. 15" className="w-full min-h-[44px] bg-gray-900/70 p-3 rounded-xl border-white/15 border text-sm text-white focus:border-brand-accent focus:outline-none" />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-bold text-gray-300 uppercase tracking-wider ml-1">Website URL</label>
                <input name="website" type="url" value={formData.website || ''} onChange={handleInputChange} placeholder="https://yourfirm.com" className="w-full min-h-[44px] bg-gray-900/70 p-3 rounded-xl border-white/15 border text-sm text-white focus:border-brand-accent focus:outline-none" />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-bold text-gray-300 uppercase tracking-wider ml-1">Certifications (comma-separated)</label>
                <input name="certifications" value={formData.certifications || ''} onChange={handleInputChange} placeholder="PLS, RPLS, FAA Part 107, CFedS" className="w-full min-h-[44px] bg-gray-900/70 p-3 rounded-xl border-white/15 border text-sm text-white focus:border-brand-accent focus:outline-none" />
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-gray-300 uppercase tracking-wider ml-1">Services Offered (comma-separated) *</label>
              <textarea name="services" value={formData.services || ''} onChange={handleInputChange} placeholder="Boundary Surveys, ALTA/NSPS, Topographic Surveys, Construction Staking, Drone LiDAR..." required className="w-full bg-gray-900/70 p-3 rounded-xl border-white/15 border text-sm text-white focus:border-brand-accent focus:outline-none h-24 resize-none" />
            </div>
          </div>
        );

      case 'job':
        return (
          <div className="space-y-6">
            <div className="flex items-center gap-2 mb-2">
              <div className="p-2 bg-brand-accent/10 rounded-lg">
                <BriefcaseIcon className="w-5 h-5 text-brand-accent" />
              </div>
              <h3 className="text-lg font-black text-white uppercase tracking-wider">Surveying Role Details</h3>
              <AskMarvinButton
                className="ml-auto h-9 px-3"
                label="Ask Marvin"
                context={() => ({
                  kind: 'jobDraft',
                  label: formData.title?.trim() || 'Your new job listing',
                  draft: {
                    companyName: posting?.name || formData.companyName || '',
                    title: formData.title || '', location: formData.location || '',
                    employmentType: formData.employmentType || '', experienceLevel: formData.experienceLevel || '',
                    salaryRange: formData.salaryRange || '', licenseRequired: formData.licenseRequired || '',
                    fieldOfficeSplit: formData.fieldOfficeSplit || '', equipmentStack: formData.equipmentStack || '',
                    description: formData.description || '', responsibilities: formData.responsibilities || '',
                    requirements: formData.requirements || '', benefits: formData.benefits || '',
                  },
                })}
              />
            </div>

            {posting && <JobImportPanel companyId={posting.id} onImported={applyImport} />}
            {importedFrom && (
              <p className="text-xs text-gray-400 -mt-3">
                The listing will mention it was also posted on <span className="text-gray-200">{importedFrom.host}</span>.{' '}
                <button type="button" className="underline hover:text-white" onClick={() => setImportedFrom(null)}>Don’t mention it</button>
              </p>
            )}
            {isAgency && <ClientFields value={client} onChange={setClient} companies={companies} />}

            {!claimedCompany && !posting && (
              <div className="p-4 rounded-2xl bg-brand-accent/10 border border-brand-accent/30 space-y-3">
                <p className="text-xs font-bold text-brand-accent uppercase tracking-wider">
                  Quick Firm Setup — We&apos;ll create and link your Employer Hub automatically
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-1">
                    <label className="text-xs font-bold text-gray-300 uppercase tracking-wider">Firm Name *</label>
                    <input
                      name="companyName"
                      value={formData.companyName || ''}
                      onChange={handleInputChange}
                      placeholder="e.g. Summit Geomatics"
                      required
                      className="w-full mt-1 min-h-[44px] bg-gray-900 p-2.5 rounded-xl border border-white/15 text-sm text-white focus:border-brand-accent focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-300 uppercase tracking-wider">Firm City *</label>
                    <input
                      name="companyCity"
                      value={formData.companyCity || ''}
                      onChange={handleInputChange}
                      placeholder="Denver"
                      required
                      className="w-full mt-1 min-h-[44px] bg-gray-900 p-2.5 rounded-xl border border-white/15 text-sm text-white focus:border-brand-accent focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-300 uppercase tracking-wider">State *</label>
                    <input
                      name="companyState"
                      value={formData.companyState || ''}
                      onChange={handleInputChange}
                      placeholder="CO"
                      required
                      className="w-full mt-1 min-h-[44px] bg-gray-900 p-2.5 rounded-xl border border-white/15 text-sm text-white focus:border-brand-accent focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-300 uppercase tracking-wider ml-1">Job Title *</label>
                <input name="title" value={formData.title || ''} onChange={handleInputChange} placeholder="e.g. Party Chief / Licensed Land Surveyor (PLS)" required className="w-full min-h-[44px] bg-gray-900/70 p-3 rounded-xl border-white/15 border text-sm text-white focus:border-brand-accent focus:outline-none" />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-300 uppercase tracking-wider ml-1">Job Description *</label>
                <textarea name="description" value={formData.description || ''} onChange={handleInputChange} placeholder="Describe the survey projects, crew setup, and growth path..." required className="w-full bg-gray-900/70 p-3 rounded-xl border-white/15 border text-sm text-white focus:border-brand-accent focus:outline-none h-24 resize-none" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-300 uppercase tracking-wider ml-1">Location *</label>
                  <div className="relative">
                    <MapPinIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input name="location" value={formData.location || ''} onChange={handleInputChange} placeholder="e.g. Dallas, TX (Hybrid)" required className="w-full min-h-[44px] bg-gray-900/70 pl-10 pr-3 py-3 rounded-xl border-white/15 border text-sm text-white focus:border-brand-accent focus:outline-none" />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-300 uppercase tracking-wider ml-1">Salary / Hourly Range *</label>
                  <div className="relative">
                    <DollarSignIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input name="salaryRange" value={formData.salaryRange || ''} onChange={handleInputChange} placeholder="e.g. $85,000 - $115,000" required className="w-full min-h-[44px] bg-gray-900/70 pl-10 pr-3 py-3 rounded-xl border-white/15 border text-sm text-white focus:border-brand-accent focus:outline-none" />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-300 uppercase tracking-wider ml-1">Employment Type</label>
                  <select name="employmentType" value={formData.employmentType} onChange={handleInputChange} className="w-full min-h-[44px] bg-gray-900 p-3 rounded-xl border-white/15 border text-sm text-white focus:border-brand-accent focus:outline-none">
                    <option>Full-time</option>
                    <option>Part-time</option>
                    <option>Contract</option>
                    <option>Temporary</option>
                    <option>Internship</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-300 uppercase tracking-wider ml-1">Experience Level</label>
                  <select name="experienceLevel" value={formData.experienceLevel} onChange={handleInputChange} className="w-full min-h-[44px] bg-gray-900 p-3 rounded-xl border-white/15 border text-sm text-white focus:border-brand-accent focus:outline-none">
                    <option>Entry</option>
                    <option>Mid</option>
                    <option>Senior</option>
                  </select>
                </div>

                {/* Surveying-specific metadata */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-300 uppercase tracking-wider ml-1">License / Credential</label>
                  <select name="licenseRequired" value={formData.licenseRequired} onChange={handleInputChange} className="w-full min-h-[44px] bg-gray-900 p-3 rounded-xl border-white/15 border text-sm text-white focus:border-brand-accent focus:outline-none">
                    <option value="None">None Required</option>
                    <option value="SIT/LSIT">SIT / LSIT Preferred</option>
                    <option value="PLS/RPLS/PSM">PLS / RPLS / PSM Required</option>
                    <option value="CST">CST Certified</option>
                    <option value="FAA Part 107">FAA Part 107 (Drone)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-300 uppercase tracking-wider ml-1">Field / Office Split</label>
                  <select name="fieldOfficeSplit" value={formData.fieldOfficeSplit} onChange={handleInputChange} className="w-full min-h-[44px] bg-gray-900 p-3 rounded-xl border-white/15 border text-sm text-white focus:border-brand-accent focus:outline-none">
                    <option value="Field-Heavy">Field-Heavy (80%+ Field)</option>
                    <option value="Hybrid">Hybrid (Field &amp; Office)</option>
                    <option value="Office-Heavy">Office-Heavy (CAD / Calcs)</option>
                    <option value="Remote">Remote</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-300 uppercase tracking-wider ml-1">Travel Requirement</label>
                  <input name="travelPercentage" value={formData.travelPercentage} onChange={handleInputChange} placeholder="e.g. Local only, Up to 25%" className="w-full min-h-[44px] bg-gray-900/70 p-3 rounded-xl border-white/15 border text-sm text-white focus:border-brand-accent focus:outline-none" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-300 uppercase tracking-wider ml-1">Equipment &amp; Software Stack</label>
                  <input name="equipmentStack" value={formData.equipmentStack} onChange={handleInputChange} placeholder="Trimble R12i, SX12, Civil 3D, TBC" className="w-full min-h-[44px] bg-gray-900/70 p-3 rounded-xl border-white/15 border text-sm text-white focus:border-brand-accent focus:outline-none" />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-300 uppercase tracking-wider ml-1">Key Responsibilities (one per line)</label>
                  <textarea name="responsibilities" value={formData.responsibilities || ''} onChange={handleInputChange} placeholder={'Lead boundary & ALTA field crews\nProcess GNSS & LiDAR data in TBC\nPrepare certified plats in Civil 3D'} className="w-full bg-gray-900/70 p-3 rounded-xl border-white/15 border text-sm text-white focus:border-brand-accent focus:outline-none h-20 resize-none" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-300 uppercase tracking-wider ml-1">Requirements (one per line)</label>
                  <textarea name="requirements" value={formData.requirements || ''} onChange={handleInputChange} placeholder={'3+ years Party Chief or PLS experience\nProficiency with Trimble Access & Civil 3D'} className="w-full bg-gray-900/70 p-3 rounded-xl border-white/15 border text-sm text-white focus:border-brand-accent focus:outline-none h-20 resize-none" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-300 uppercase tracking-wider ml-1">Benefits &amp; Perks (one per line)</label>
                  <textarea name="benefits" value={formData.benefits || ''} onChange={handleInputChange} placeholder={'Company Truck & Fuel Card\n401(k) Match + Health Insurance\nPaid PDH & Licensure Renewal'} className="w-full bg-gray-900/70 p-3 rounded-xl border-white/15 border text-sm text-white focus:border-brand-accent focus:outline-none h-20 resize-none" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-300 uppercase tracking-wider ml-1">Listing Duration</label>
                  <div className="relative">
                    <ClockIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <select name="duration" value={formData.duration} onChange={handleInputChange} className="w-full min-h-[44px] bg-gray-900 pl-10 pr-3 py-3 rounded-xl border-white/15 border text-sm text-white focus:border-brand-accent focus:outline-none">
                      <option>30 days</option>
                      <option>60 days</option>
                      <option>90 days</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            {/* Real-time Preview Card */}
            <div className="pt-4 border-t border-white/10">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-black text-gray-400 uppercase tracking-[0.15em]">Live Candidate Preview</h3>
                <button
                  type="button"
                  onClick={() => setIsPreviewOpen(true)}
                  className="text-xs text-brand-accent font-bold hover:underline"
                >
                  Expand Full Preview &rarr;
                </button>
              </div>
              <div
                onClick={() => setIsPreviewOpen(true)}
                className="bg-gray-900/80 border border-white/10 p-4 rounded-2xl cursor-pointer hover:border-brand-accent/50 transition-all"
              >
                <div className="flex gap-3">
                  <div className="w-11 h-11 bg-gray-800 rounded-xl flex items-center justify-center overflow-hidden border border-white/10 shrink-0">
                    {formData.logoUrl ? (
                      <img src={formData.logoUrl} alt="Logo" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    ) : (
                      <BriefcaseIcon className="w-5 h-5 text-brand-accent" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="text-white font-bold truncate">{formData.title || 'Your Surveying Job Title'}</h4>
                    <p className="text-xs text-gray-400 truncate mb-2">{resolvedCompanyName}{isAgency && posting ? ` · via ${posting.name}` : ''}</p>
                    <div className="flex flex-wrap gap-2 text-xs">
                      <span className="text-gray-300">{formData.location || 'Location'}</span>
                      <span className="text-gray-400">&bull;</span>
                      <span className="text-emerald-400 font-semibold">{formData.salaryRange || 'Salary'}</span>
                      <span className="text-gray-400">&bull;</span>
                      <span className="text-brand-accent font-semibold">{formData.fieldOfficeSplit}</span>
                      {formData.licenseRequired !== 'None' && (
                        <>
                          <span className="text-gray-400">&bull;</span>
                          <span className="text-blue-300 font-semibold">{formData.licenseRequired}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );

      case 'claim':
        return (
          <div className="space-y-5">
            <div className="p-5 bg-brand-accent/5 border border-brand-accent/25 rounded-2xl">
              <div className="flex items-center gap-3 mb-3">
                <div className="p-2 bg-brand-accent/20 rounded-lg">
                  <CheckCircle2Icon className="w-5 h-5 text-brand-accent" />
                </div>
                <h3 className="text-lg font-bold text-white">Confirm Ownership: {resolvedCompanyName}</h3>
              </div>
              <p className="text-sm text-gray-300 leading-relaxed mb-4">
                Claiming unlocks your Employer Hub so you can edit your directory profile, respond to client leads, post surveying jobs, and track applicants.
              </p>
              <div className="grid grid-cols-2 gap-2 mb-5">
                {['Eligible for Verified Badge', 'Client Leads Inbox', 'Post & Manage Jobs', 'Applicant Tracking'].map((feature) => (
                  <div key={feature} className="flex items-center gap-2 text-xs text-gray-200">
                    <CheckCircle2Icon className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>{feature}</span>
                  </div>
                ))}
              </div>

              <div className="space-y-4 pt-4 border-t border-white/10">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-300 uppercase tracking-wider ml-1">Primary Contact Name *</label>
                    <input name="contactName" value={formData.contactName || ''} onChange={handleInputChange} placeholder="Your Full Name" required className="w-full min-h-[44px] bg-gray-900/70 p-3 rounded-xl border-white/15 border text-sm text-white focus:border-brand-accent focus:outline-none" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-300 uppercase tracking-wider ml-1">Direct Phone *</label>
                    <input name="contactPhone" type="tel" inputMode="tel" autoComplete="tel" value={formData.contactPhone || ''} onChange={handleInputChange} placeholder="(555) 000-0000" required className="w-full min-h-[44px] bg-gray-900/70 p-3 rounded-xl border-white/15 border text-sm text-white focus:border-brand-accent focus:outline-none" />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-300 uppercase tracking-wider ml-1">Role at Firm (Optional)</label>
                  <input name="claimReason" value={formData.claimReason || ''} onChange={handleInputChange} placeholder="e.g. Principal PLS / Owner / Operations Manager" className="w-full min-h-[44px] bg-gray-900/70 p-3 rounded-xl border-white/15 border text-sm text-white focus:border-brand-accent focus:outline-none" />
                </div>
              </div>
            </div>
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <>
      <div ref={dialogRef} role="dialog" aria-modal="true"
        className="fixed inset-0 bg-black/80 backdrop-blur-md flex justify-center items-end sm:items-center z-[100] sm:p-4"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          className="bg-brand-primary border border-white/10 rounded-t-3xl sm:rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="p-5 sm:p-8 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-start mb-6 gap-4">
              <div>
                <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">{titles[type]}</h2>
                {type === 'job' && posting ? (
                  <div className="mt-2 flex items-center gap-2 text-sm text-gray-300">
                    <span>for</span>
                    {postableCompanies.length > 1 ? (
                      <select aria-label="List the job for" value={postingFor} onChange={(e) => { setPostingFor(e.target.value); setClient(emptyClient); }}
                        className="bg-gray-900 border border-white/15 rounded-lg px-2 py-1.5 text-white font-bold focus:border-brand-accent focus:outline-none">
                        {postableCompanies.map((c) => <option key={c.id} value={c.id}>{c.name}{c.kind === 'agency' ? ' (agency)' : ''}</option>)}
                      </select>
                    ) : <strong className="text-white">{posting.name}</strong>}
                    <span className="text-xs uppercase tracking-wider text-gray-400">{isAgency ? 'recruiter' : posting.role}</span>
                  </div>
                ) : (
                  <p className="text-xs text-gray-400 uppercase tracking-widest mt-1">
                    Go live immediately &mdash; saved directly to your Employer Hub
                  </p>
                )}
              </div>
              <button
                onClick={onClose}
                aria-label="Close modal"
                className="p-2 min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-white/5 rounded-full transition-colors text-gray-400 hover:text-white"
              >
                <XIcon className="w-6 h-6" />
              </button>
            </div>

            <form onSubmit={handlePublishImmediately} className="space-y-6">
              {renderForm()}

              {/* Summary Card */}
              <div className="bg-gray-900/80 border border-white/10 rounded-2xl overflow-hidden">
                <div className="p-4 border-b border-white/10 flex items-center justify-between bg-white/5">
                  <div className="flex items-center gap-2.5">
                    <ShieldCheckIcon className="w-5 h-5 text-emerald-400" />
                    <h3 className="text-xs font-black text-white uppercase tracking-widest">Publication Plan</h3>
                  </div>

                </div>
                <div className="p-4 space-y-3">
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-gray-300">{titles[type]}</span>
                    <div className="text-right tabular-nums">
                      <span className="text-lg font-black text-emerald-400">Free</span>
                    </div>
                  </div>
                  <div className="flex items-start gap-2 text-xs text-gray-400">
                    <InfoIcon className="w-4 h-4 text-gray-400 shrink-0 mt-0.5" />
                    <span>
                      {type === 'job' ? (isAgency
                        ? `Goes live right away under ${resolvedCompanyName}, listed by ${posting?.name}. Applications come to your agency. Duration: ${formData.duration || '30 days'}.`
                        : `Goes live right away on ${posting?.name || "your firm"}'s listing. Duration: ${formData.duration || '30 days'}.`) : 'Your listing appears right away; an admin confirms you run the firm before you can edit it or post jobs.'}
                    </span>
                  </div>
                </div>
              </div>

              {error && (
                <div className="p-3.5 bg-red-500/15 border border-red-500/30 rounded-xl flex items-center gap-3 text-red-300 text-sm">
                  <XIcon className="w-5 h-5 shrink-0" />
                  <p>{error}</p>
                </div>
              )}
              {duplicates.map(c=><a key={c.id} href={`/surveyor/${encodeURIComponent(c.slug)}`} className="block p-3 rounded-xl border border-brand-accent text-brand-accent text-sm">
                {c.name} · {c.address?.city}, {c.address?.state} — {c.claimed?'View existing firm':'Claim this existing firm instead'}
              </a>)}

              <div className="space-y-3">
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full min-h-[52px] bg-brand-accent text-black font-black py-3.5 px-6 rounded-2xl hover:bg-orange-400 transition-all shadow-lg shadow-orange-500/20 disabled:opacity-50 flex items-center justify-center gap-2.5"
                >
                  {isLoading ? (
                    <div className="w-5 h-5 border-2 border-black border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <span>
                        {type === 'job' ? 'Publish job' : 'Add firm'}
                      </span>
                      <ArrowRightIcon className="w-5 h-5" />
                    </>
                  )}
                </button>

              </div>
            </form>
          </div>
        </motion.div>
      </div>

      {/* Bottom Preview Panel */}
      <AnimatePresence>
        {isPreviewOpen && (
          <div className="fixed inset-0 z-[110] flex items-end justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsPreviewOpen(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="relative w-full max-w-2xl bg-brand-secondary border-t border-white/10 rounded-t-3xl shadow-2xl overflow-hidden max-h-[85vh] overflow-y-auto"
            >
              <div className="p-6 sm:p-8">
                <div className="flex justify-between items-start mb-6">
                  <div>
                    <h3 className="text-2xl font-black text-white mb-1">{formData.title || 'Job Title'}</h3>
                    <p className="text-brand-accent font-bold">{resolvedCompanyName}</p>
                    <div className="flex flex-wrap gap-2 mt-3 text-xs">
                      <span className="bg-white/5 px-3 py-1 rounded-md text-gray-300">{formData.location || 'Location'}</span>
                      <span className="bg-white/5 px-3 py-1 rounded-md text-emerald-400 font-semibold">{formData.salaryRange || 'Salary'}</span>
                      <span className="bg-brand-accent/15 px-3 py-1 rounded-md text-brand-accent font-bold">{formData.employmentType}</span>
                      <span className="bg-white/5 px-3 py-1 rounded-md text-gray-300">{formData.fieldOfficeSplit}</span>
                      {formData.licenseRequired !== 'None' && (
                        <span className="bg-blue-500/15 px-3 py-1 rounded-md text-blue-300 font-semibold">{formData.licenseRequired}</span>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => setIsPreviewOpen(false)}
                    className="p-2 hover:bg-white/5 rounded-full text-gray-400 hover:text-white"
                  >
                    <XIcon className="w-6 h-6" />
                  </button>
                </div>

                <div className="space-y-5 text-sm text-gray-300">
                  <div>
                    <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1.5">Description</h4>
                    <p className="whitespace-pre-wrap leading-relaxed">{formData.description || 'No description entered yet.'}</p>
                  </div>
                  {formData.equipmentStack && (
                    <div>
                      <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1.5">Equipment &amp; Software</h4>
                      <p className="text-white">{formData.equipmentStack}</p>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
