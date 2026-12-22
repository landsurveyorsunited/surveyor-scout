import React, { useEffect, useState } from 'react';
import { Company, User } from '../types.ts';
import { MailIcon, CheckCircleIcon } from './icons.tsx';
import { contactService } from '../services/contactService.ts';
import { Sheet } from './ui/Sheet.tsx';

interface RequestQuoteModalProps {
  company: Company;
  isOpen: boolean;
  onClose: () => void;
  user?: User | null;
}

const SURVEY_TYPES = [
  'Boundary Survey',
  'Topographic Survey',
  'ALTA / NSPS Land Title Survey',
  'Construction Staking',
  'FEMA Elevation Certificate',
  'Subdivision Platting',
  'Drone / UAS Photogrammetry',
  'Other Surveying Need',
];

export const RequestQuoteModal: React.FC<RequestQuoteModalProps> = ({
  company,
  isOpen,
  onClose,
  user,
}) => {
  const [senderName, setSenderName] = useState(user?.name || '');
  const [senderEmail, setSenderEmail] = useState(user?.email || '');
  const [senderPhone, setSenderPhone] = useState(user?.phone || '');
  const [projectType, setProjectType] = useState(company.services?.[0] || SURVEY_TYPES[0]);
  const [propertyAddress, setPropertyAddress] = useState('');
  const [details, setDetails] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSent, setIsSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setIsSent(false);
    setError(null);
    setSenderName((prev) => user?.name || prev || '');
    setSenderEmail((prev) => user?.email || prev || '');
    setSenderPhone((prev) => user?.phone || prev || '');
    setProjectType(company.services?.[0] || SURVEY_TYPES[0]);
  }, [isOpen, company, user]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // Only an address the firm actually listed; never a guessed one.
  const recipientEmail = company.email || '';
  const subjectText = `Quote Request: ${projectType} — ${company.name}`;
  const emailBody = [
    `Hello ${company.contactPerson || company.name},`,
    '',
    `I would like to request a quote for a ${projectType}.`,
    propertyAddress.trim() ? `Property Location: ${propertyAddress.trim()}` : '',
    '',
    details.trim() ? `Project Details:\n${details.trim()}` : '',
    '',
    senderName.trim() ? `Name: ${senderName.trim()}` : '',
    senderEmail.trim() ? `Email: ${senderEmail.trim()}` : '',
    senderPhone.trim() ? `Phone: ${senderPhone.trim()}` : '',
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');

  const mailtoHref = recipientEmail && `mailto:${encodeURIComponent(recipientEmail)}?subject=${encodeURIComponent(
    subjectText
  )}&body=${encodeURIComponent(emailBody)}`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!senderName.trim() || !senderEmail.trim() || !details.trim()) {
      setError('Please enter your name, email address, and project details.');
      return;
    }

    setIsSubmitting(true);
    try {
      const fullMessage = propertyAddress.trim()
        ? `Property Location: ${propertyAddress.trim()}\n\n${details.trim()}`
        : details.trim();

      await contactService.sendMessage({
        companyId: company.id,
        companyName: company.name,
        senderName: senderName.trim(),
        senderEmail: senderEmail.trim(),
        senderPhone: senderPhone.trim(),
        projectType,
        message: fullMessage,
      });
      setIsSent(true);
    } catch (err) {
      console.error('Quote request submission error:', err);
      const status = (err as any)?.status;
      setError(status && status < 500 ? (err as Error).message : `Your request didn't go through. Please try again${company.phone ? ` or call ${company.phone}` : ''}.`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Sheet
      onClose={onClose}
      size="lg"
      zIndex={130}
      dialogOptions={{ escape: false }}
      ariaLabel={`Request a quote from ${company.name}`}
      title={
        <div className="min-w-0">
          <h2 id="request-quote-title" className="text-lg font-bold text-white">
            Request Quote
          </h2>
          <p className="text-xs text-gray-400 mt-0.5 truncate">
            To <span className="text-gray-200 font-medium">{company.name}</span>'s Surveyor Scout inbox
          </p>
        </div>
      }
      footer={isSent ? (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="h-11 md:h-10 px-4 rounded-lg bg-gray-800 hover:bg-gray-700 text-white text-sm font-semibold transition-colors"
          >
            Done
          </button>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
          {mailtoHref ? (
            <a
              href={mailtoHref}
              className="h-11 md:h-10 px-3.5 rounded-lg bg-gray-800 hover:bg-gray-700 border border-gray-700 text-xs font-semibold text-gray-200 inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <MailIcon className="w-3.5 h-3.5 text-brand-accent" />
              Email instead
            </a>
          ) : <span />}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-11 md:h-10 px-4 rounded-lg text-sm font-semibold text-gray-400 hover:text-white transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="request-quote-form"
              disabled={isSubmitting}
              className="h-11 md:h-10 px-5 rounded-lg bg-brand-accent hover:bg-amber-400 text-black font-bold text-sm transition-colors disabled:opacity-50"
            >
              {isSubmitting ? 'Sending...' : 'Send Quote Request'}
            </button>
          </div>
        </div>
      )}
      bodyClassName="p-5"
    >
        {isSent ? (
          <div className="py-4 text-center space-y-4">
            <CheckCircleIcon className="w-12 h-12 text-emerald-400 mx-auto" />
            <div className="space-y-1">
              <h3 className="text-base font-bold text-white">Delivered to {company.name}</h3>
              <p className="text-sm text-gray-400">
                It's in the firm's Surveyor Scout inbox. They can reply to{' '}
                <span className="text-white font-semibold">{senderEmail.trim()}</span>
                {senderPhone.trim() ? ' or call you' : ''}.{company.phone ? ` For anything urgent, call ${company.phone}.` : ''}
              </p>
            </div>
          </div>
        ) : (
          <form id="request-quote-form" onSubmit={handleSubmit} className="space-y-3.5" noValidate>
            {error && (
              <div
                role="alert"
                className="text-xs text-red-200 bg-red-950/60 border border-red-700/70 rounded-lg px-3 py-2"
              >
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="quote-name" className="block text-xs font-semibold text-gray-300 mb-1">
                  Your Name *
                </label>
                <input
                  id="quote-name"
                  type="text"
                  autoComplete="name"
                  required
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder="Alex Morgan"
                  className="w-full h-11 md:h-10 bg-gray-900 border border-gray-700 rounded-lg px-3 text-base md:text-sm text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-brand-accent"
                />
              </div>
              <div>
                <label htmlFor="quote-email" className="block text-xs font-semibold text-gray-300 mb-1">
                  Your Email *
                </label>
                <input
                  id="quote-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={senderEmail}
                  onChange={(e) => setSenderEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full h-11 md:h-10 bg-gray-900 border border-gray-700 rounded-lg px-3 text-base md:text-sm text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-brand-accent"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="quote-type" className="block text-xs font-semibold text-gray-300 mb-1">
                  Survey Type
                </label>
                <select
                  id="quote-type"
                  value={projectType}
                  onChange={(e) => setProjectType(e.target.value)}
                  className="w-full h-11 md:h-10 bg-gray-900 border border-gray-700 rounded-lg px-3 text-base md:text-sm text-white focus:outline-none focus:ring-2 focus:ring-brand-accent"
                >
                  {Array.from(new Set([...(company.services || []), ...SURVEY_TYPES])).map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="quote-phone" className="block text-xs font-semibold text-gray-300 mb-1">
                  Phone (optional)
                </label>
                <input
                  id="quote-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={senderPhone}
                  onChange={(e) => setSenderPhone(e.target.value)}
                  placeholder="(555) 123-4567"
                  className="w-full h-11 md:h-10 bg-gray-900 border border-gray-700 rounded-lg px-3 text-base md:text-sm text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-brand-accent"
                />
              </div>
            </div>

            <div>
              <label htmlFor="quote-location" className="block text-xs font-semibold text-gray-300 mb-1">
                Property Address or Parcel ID (optional)
              </label>
              <input
                id="quote-location"
                type="text"
                autoComplete="street-address"
                value={propertyAddress}
                onChange={(e) => setPropertyAddress(e.target.value)}
                placeholder="e.g., 1420 Oak Ridge Rd, Lot 12"
                className="w-full h-11 md:h-10 bg-gray-900 border border-gray-700 rounded-lg px-3 text-base md:text-sm text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-brand-accent"
              />
            </div>

            <div>
              <label htmlFor="quote-details" className="block text-xs font-semibold text-gray-300 mb-1">
                Project Details & Timeline *
              </label>
              <textarea
                id="quote-details"
                rows={4}
                required
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Describe parcel size, purpose of survey, and target deadline..."
                className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-base md:text-sm text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-brand-accent resize-y"
              />
            </div>
          </form>
        )}
    </Sheet>
  );
};
