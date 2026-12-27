import React, { useState, useEffect, useMemo } from 'react';
import {
  Mail,
  Phone,
  MapPin,
  Globe,
  Send,
  CheckCircle2,
  MessageSquare,
  ShieldCheck,
  Copy,
  Check,
  ExternalLink,
  AlertCircle,
} from 'lucide-react';
import { Company, User } from '../types.ts';
import { contactService } from '../services/contactService.ts';
import { Sheet } from './ui/Sheet.tsx';

interface ContactSurveyorModalProps {
  company: Company | null;
  isOpen: boolean;
  onClose: () => void;
  user?: User | null;
}

const DEFAULT_PROJECT_TYPES = [
  'Boundary Survey',
  'Topographic Survey',
  'ALTA/NSPS Title Survey',
  'Construction Staking',
  'FEMA Elevation Certificate',
  'Subdivision Platting',
  'Drone/UAS Photogrammetry',
  'GIS & Mapping Services',
  'Hydrographic Survey',
  'Other',
];

export const ContactSurveyorModal: React.FC<ContactSurveyorModalProps> = ({
  company,
  isOpen,
  onClose,
  user,
}) => {
  const [formData, setFormData] = useState({
    name: user?.name || '',
    email: user?.email || '',
    phone: user?.phone || '',
    projectType: company?.services?.[0] || 'Boundary Survey',
    message: '',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [isQueued, setIsQueued] = useState(false);
  const [hp, setHp] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<'phone' | 'email' | null>(null);

  const projectTypeOptions = useMemo(() => {
    const companyServices = company?.services || [];
    const merged = Array.from(new Set([...companyServices, ...DEFAULT_PROJECT_TYPES]));
    return merged;
  }, [company]);

  useEffect(() => {
    if (!isOpen || !company) return;
    setIsSuccess(false);
    setIsQueued(false);
    setErrorMessage(null);
    setFormData((prev) => ({
      name: user?.name || prev.name || '',
      email: user?.email || prev.email || '',
      phone: user?.phone || prev.phone || '',
      projectType: company.services?.[0] || 'Boundary Survey',
      message: '',
    }));
  }, [isOpen, company, user]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen || !company) return null;

  const recipientEmail = company.email || '';
  const prefilledMailtoHref = recipientEmail
    ? `mailto:${recipientEmail}?subject=${encodeURIComponent(
        `Survey Inquiry: ${formData.projectType} - ${company.name}`
      )}&body=${encodeURIComponent(
        [
          `Hello ${company.contactPerson || company.name},`,
          '',
          `I found your surveying firm on Surveyor Scout and would like to inquire about ${formData.projectType}.`,
          formData.message ? `\nProject Details:\n${formData.message}` : '',
          '',
          formData.name ? `Name: ${formData.name}` : '',
          formData.phone ? `Phone: ${formData.phone}` : '',
          formData.email ? `Email: ${formData.email}` : '',
        ]
          .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
          .join('\n')
      )}`
    : '';

  const handleCopy = async (value: string, field: 'phone' | 'email') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!formData.name.trim() || !formData.email.trim() || !formData.message.trim()) {
      setErrorMessage('Please fill in your name, email address, and project details.');
      return;
    }

    setIsSubmitting(true);
    try {
      const sent = await contactService.sendMessage({
        companyId: company.id,
        companyName: company.name,
        senderName: formData.name.trim(),
        senderEmail: formData.email.trim(),
        senderPhone: formData.phone.trim(),
        projectType: formData.projectType,
        message: formData.message.trim(),
      }, { hp });
      setIsQueued(!!sent.queued);
      setIsSuccess(true);
    } catch (err) {
      console.error('Failed to send contact message:', err);
      const status = (err as any)?.status;
      setErrorMessage(
        status && status < 500
          ? (err as Error).message
          : 'Could not deliver your message right now. You can use the direct phone or pre-filled email button above.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetAndClose = () => {
    setIsSuccess(false);
    setErrorMessage(null);
    onClose();
  };

  const footer = isSuccess ? (
    <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
      {recipientEmail && (
        <a
          href={prefilledMailtoHref}
          className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 bg-gray-800 hover:bg-gray-700 border border-gray-700 text-white text-xs font-bold uppercase tracking-wider rounded-xl transition-all inline-flex items-center justify-center gap-2"
        >
          <Mail className="w-4 h-4 text-brand-accent" />
          Also Send via Email App
        </a>
      )}
      <button
        type="button"
        onClick={handleResetAndClose}
        className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 bg-brand-accent hover:bg-orange-400 text-black text-xs font-black uppercase tracking-wider rounded-xl transition-all"
      >
        Done
      </button>
    </div>
  ) : company.inquiryDelivery === 'inbox' ? (
    <div className="flex flex-col sm:flex-row gap-2.5">
      <button
        type="submit"
        form="contact-surveyor-form"
        disabled={isSubmitting}
        className="flex-1 min-h-[48px] py-3 px-5 bg-brand-accent hover:bg-orange-400 disabled:opacity-50 text-black font-black uppercase tracking-wider text-sm rounded-xl transition-all shadow-lg shadow-brand-accent/20 flex items-center justify-center gap-2"
      >
        <Send className="w-4 h-4" />
        {isSubmitting ? 'Sending Inquiry...' : `Send to ${company.name.split(' ')[0]}`}
      </button>
      {recipientEmail && (
        <a
          href={prefilledMailtoHref}
          className="sm:w-auto min-h-[48px] py-3 px-4 bg-gray-800 hover:bg-gray-700 border border-gray-700 text-gray-100 font-bold text-xs uppercase tracking-wider rounded-xl transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <Mail className="w-4 h-4 text-brand-accent" />
          <span>Use Email App</span>
        </a>
      )}
    </div>
  ) : undefined;

  return (
    <Sheet
      onClose={handleResetAndClose}
      size="2xl"
      zIndex={130}
      dialogOptions={{ escape: false }}
      ariaLabel={`Contact ${company.name}`}
      title={
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-brand-accent/15 border border-brand-accent/30 flex items-center justify-center text-brand-accent shrink-0">
            <Mail className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 id="contact-surveyor-title" className="text-lg sm:text-xl font-black text-white tracking-tight truncate">
              Contact Surveyor
            </h2>
            <p className="text-xs sm:text-sm text-brand-accent font-semibold truncate">
              To: {company.name}
              {company.contactPerson ? ` (${company.contactPerson})` : ''}
            </p>
          </div>
        </div>
      }
      footer={footer}
      bodyClassName="p-4 sm:p-6 space-y-5"
    >
      {/* Direct Contact Information Card */}
      <div className="bg-gray-800/60 border border-gray-700/80 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-gray-300 uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Direct Contact Information</span>
          </div>
          {recipientEmail && (
            <a
              href={prefilledMailtoHref}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-black bg-brand-accent hover:bg-orange-400 px-3 py-2 min-h-[44px] md:min-h-[36px] rounded-lg transition-colors whitespace-nowrap"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Open Pre-Filled Email</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm">
          {company.phone && (
            <div className="flex items-center justify-between gap-2 p-3 bg-gray-900/90 border border-gray-700 rounded-xl">
              <a
                href={`tel:${company.phone}`}
                className="flex items-center gap-3 min-w-0 flex-1 group"
              >
                <div className="p-2 bg-emerald-500/15 text-emerald-400 rounded-lg group-hover:bg-emerald-500 group-hover:text-black transition-colors shrink-0">
                  <Phone className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs text-gray-400 uppercase font-bold">Call Direct</div>
                  <div className="font-mono font-bold truncate text-emerald-400 tabular-nums">
                    {company.phone}
                  </div>
                </div>
              </a>
              <button
                type="button"
                onClick={() => handleCopy(company.phone, 'phone')}
                aria-label="Copy phone number"
                className="min-h-[44px] min-w-[44px] md:min-h-[36px] md:min-w-[36px] flex items-center justify-center rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 transition-colors shrink-0"
              >
                {copiedField === 'phone' ? (
                  <Check className="w-4 h-4 text-emerald-400" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            </div>
          )}

          {recipientEmail && (
            <div className="flex items-center justify-between gap-2 p-3 bg-gray-900/90 border border-gray-700 rounded-xl">
              <a
                href={prefilledMailtoHref}
                className="flex items-center gap-3 min-w-0 flex-1 group"
              >
                <div className="p-2 bg-blue-500/15 text-blue-400 rounded-lg group-hover:bg-blue-500 group-hover:text-black transition-colors shrink-0">
                  <Mail className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs text-gray-400 uppercase font-bold">Email Direct</div>
                  <div className="font-medium truncate text-blue-400">{recipientEmail}</div>
                </div>
              </a>
              <button
                type="button"
                onClick={() => handleCopy(recipientEmail, 'email')}
                aria-label="Copy email address"
                className="min-h-[44px] min-w-[44px] md:min-h-[36px] md:min-w-[36px] flex items-center justify-center rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 transition-colors shrink-0"
              >
                {copiedField === 'email' ? (
                  <Check className="w-4 h-4 text-emerald-400" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            </div>
          )}

          <div className="flex items-center gap-3 p-3 bg-gray-900/90 border border-gray-700 rounded-xl text-white">
            <div className="p-2 bg-brand-accent/15 text-brand-accent rounded-lg shrink-0">
              <MapPin className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs text-gray-400 uppercase font-bold">Office Address</div>
              <div className="font-medium truncate text-gray-200 text-xs sm:text-sm">
                {[company.address.street, company.address.city, company.address.state, company.address.zip]
                  .filter(Boolean)
                  .join(', ')}
              </div>
            </div>
          </div>

          {company.website && (
            <a
              href={company.website.startsWith('http') ? company.website : `https://${company.website}`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-3 p-3 bg-gray-900/90 hover:bg-gray-900 border border-gray-700 rounded-xl text-white transition-colors group"
            >
              <div className="p-2 bg-purple-500/15 text-purple-400 rounded-lg group-hover:bg-purple-500 group-hover:text-black transition-colors shrink-0">
                <Globe className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs text-gray-400 uppercase font-bold">Website</div>
                <div className="font-medium truncate text-purple-300 text-xs sm:text-sm">
                  {company.website.replace(/^https?:\/\//, '')}
                </div>
              </div>
            </a>
          )}
        </div>
      </div>

      {/* Direct Inquiry Form */}
      {isSuccess ? (
        <div className="p-6 sm:p-8 bg-emerald-950/30 border border-emerald-800 rounded-2xl text-center space-y-4">
          <div className="w-14 h-14 bg-emerald-500 text-black rounded-full flex items-center justify-center mx-auto shadow-lg shadow-emerald-500/20">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          {isQueued ? (
            <>
              <h3 className="text-xl font-bold text-white">Saved on this device</h3>
              <p className="text-sm text-gray-300 max-w-md mx-auto">
                You're offline, so your {formData.projectType} inquiry hasn't reached {company.name} yet. It will send automatically when you're back online.
              </p>
            </>
          ) : (
            <>
              <h3 className="text-xl font-bold text-white">Delivered to {company.name}</h3>
              <p className="text-sm text-gray-300 max-w-md mx-auto">
                Your {formData.projectType} inquiry is in the firm's Surveyor Scout inbox. They can reply to{' '}
                <span className="text-white font-semibold">{formData.email}</span>.
              </p>
            </>
          )}
        </div>
      ) : company.inquiryDelivery !== 'inbox' ? (
        // No owner account to receive a message: don't offer a form that goes nowhere.
        <p className="text-sm text-gray-300 bg-gray-800/40 border border-gray-700 rounded-xl p-4">
          {company.name} hasn't claimed its Surveyor Scout listing yet, so messages sent here wouldn't reach them.
          {company.phone || company.website || company.email ? ' Use the contact details above.' : ' No contact details are on file yet.'}
        </p>
      ) : (
        <form id="contact-surveyor-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-center justify-between px-0.5">
            <div className="flex items-center gap-2 text-xs font-bold text-gray-300 uppercase tracking-wider">
              <MessageSquare className="w-4 h-4 text-brand-accent" />
              <span>Pre-Addressed Inquiry Form</span>
            </div>
            <span className="text-xs text-gray-400 truncate max-w-[50%]">
              Recipient: {company.name}
            </span>
          </div>

          <input type="text" name="hp" tabIndex={-1} autoComplete="off" aria-hidden="true" value={hp}
            onChange={(e) => setHp(e.target.value)} style={{ position: 'absolute', left: '-10000px', width: 1, height: 1, opacity: 0 }} />

          {errorMessage && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-red-950/50 border border-red-700/60 text-red-200 text-xs sm:text-sm">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="contact-name" className="block text-xs font-semibold text-gray-300 mb-1.5">
                Your Full Name <span className="text-red-400">*</span>
              </label>
              <input
                id="contact-name"
                type="text"
                autoComplete="name"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="Jane Doe"
                className="w-full min-h-[44px] bg-gray-800/80 border border-gray-700 rounded-xl px-3.5 py-2.5 text-base md:text-sm text-white placeholder-gray-500 focus:outline-none focus:border-brand-accent focus:ring-1 focus:ring-brand-accent"
              />
            </div>
            <div>
              <label htmlFor="contact-email" className="block text-xs font-semibold text-gray-300 mb-1.5">
                Email Address <span className="text-red-400">*</span>
              </label>
              <input
                id="contact-email"
                type="email"
                autoComplete="email"
                required
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                placeholder="jane@example.com"
                className="w-full min-h-[44px] bg-gray-800/80 border border-gray-700 rounded-xl px-3.5 py-2.5 text-base md:text-sm text-white placeholder-gray-500 focus:outline-none focus:border-brand-accent focus:ring-1 focus:ring-brand-accent"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="contact-phone" className="block text-xs font-semibold text-gray-300 mb-1.5">
                Phone Number
              </label>
              <input
                id="contact-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                placeholder="(555) 123-4567"
                className="w-full min-h-[44px] bg-gray-800/80 border border-gray-700 rounded-xl px-3.5 py-2.5 text-base md:text-sm text-white placeholder-gray-500 focus:outline-none focus:border-brand-accent focus:ring-1 focus:ring-brand-accent"
              />
            </div>
            <div>
              <label htmlFor="contact-project" className="block text-xs font-semibold text-gray-300 mb-1.5">
                Service Needed
              </label>
              <select
                id="contact-project"
                value={formData.projectType}
                onChange={(e) => setFormData({ ...formData, projectType: e.target.value })}
                className="w-full min-h-[44px] bg-gray-800/80 border border-gray-700 rounded-xl px-3.5 py-2.5 text-base md:text-sm text-white focus:outline-none focus:border-brand-accent focus:ring-1 focus:ring-brand-accent"
              >
                {projectTypeOptions.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="contact-message" className="block text-xs font-semibold text-gray-300 mb-1.5">
              Message / Property Details <span className="text-red-400">*</span>
            </label>
            <textarea
              id="contact-message"
              required
              rows={4}
              value={formData.message}
              onChange={(e) => setFormData({ ...formData, message: e.target.value })}
              placeholder={`Hi ${company.name}, I need a quote for a survey at...`}
              className="w-full bg-gray-800/80 border border-gray-700 rounded-xl px-3.5 py-2.5 text-base md:text-sm text-white placeholder-gray-500 focus:outline-none focus:border-brand-accent focus:ring-1 focus:ring-brand-accent resize-y"
            />
          </div>
        </form>
      )}
    </Sheet>
  );
};
