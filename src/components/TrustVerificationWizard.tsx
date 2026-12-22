import React, { useState } from 'react';
import { User, Company } from '../types.ts';
import { ShieldCheckIcon, XIcon } from './icons.tsx';
import { toast } from 'sonner';
import { authService } from '../services/authService.ts';
import { fileToDataUrl, MAX_UPLOAD_BYTES } from '../services/api.ts';
import { US_STATES } from '../utils/usStates.ts';
import { readStoredResume } from '../utils/resume.ts';

interface TrustVerificationWizardProps {
  user: User;
  company?: Company;
  onClose: () => void;
  onComplete: () => void;
}

/** Personal license verification. A person reviews it; nothing is automatic. */
export const TrustVerificationWizard: React.FC<TrustVerificationWizardProps> = ({ user, onClose, onComplete }) => {
  // Start from the first résumé license that has a number, so it only has to be typed once.
  const [fromResume] = useState(() => readStoredResume().licenses.find((l) => l.number && l.state));
  const [licenseNumber, setLicenseNumber] = useState(user.licenseNumber || fromResume?.number || '');
  const [state, setState] = useState(user.licenseState || fromResume?.state || user.state || '');
  const [expiryDate, setExpiryDate] = useState(fromResume?.expiry || '');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const pending = user.verificationRequest?.status === 'pending';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!licenseNumber.trim() || !state) {
      setError('License number and state are required.');
      return;
    }
    if (file && file.size > MAX_UPLOAD_BYTES) {
      setError('Document is too large (max 2 MB).');
      return;
    }
    setIsSubmitting(true);
    try {
      const document = file ? { name: file.name, type: file.type, dataUrl: await fileToDataUrl(file) } : undefined;
      await authService.submitUserVerification(user.id, '', { licenseNumber: licenseNumber.trim(), state, expiryDate }, document);
      toast.success('License sent for review.');
      onComplete();
    } catch (err: any) {
      setError(err.message || 'Could not send your license for review.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const input = 'mt-1 w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:border-brand-accent focus:outline-none';

  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center sm:p-4 bg-black/80 backdrop-blur-sm" onClick={onClose}>
      <div
        className="relative w-full max-w-md bg-brand-secondary rounded-t-2xl sm:rounded-2xl border border-white/10 shadow-2xl p-6"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="verify-title"
      >
        <button onClick={onClose} aria-label="Close" className="absolute top-3 right-3 p-2 text-gray-400 hover:text-white rounded-full hover:bg-white/5">
          <XIcon className="w-5 h-5" />
        </button>
        <div className="flex items-start gap-3 pr-8 mb-4">
          <ShieldCheckIcon className="w-7 h-7 text-brand-accent shrink-0" />
          <div>
            <h2 id="verify-title" className="text-lg font-bold text-white">Verify your license</h2>
            <p className="text-xs text-gray-400 mt-1">An admin checks it with your state board, then a verified badge appears on your profile.</p>
          </div>
        </div>

        {user.isVerified ? (
          <p className="text-sm text-emerald-400">Your license is verified.</p>
        ) : pending ? (
          <p className="text-sm text-gray-300 bg-gray-900/60 border border-gray-700 rounded-lg p-3">Your license is waiting for review.</p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-semibold text-gray-300">
                License number
                <input className={input} value={licenseNumber} onChange={(e) => setLicenseNumber(e.target.value)} maxLength={40} required />
              </label>
              <label className="block text-xs font-semibold text-gray-300">
                State
                <select className={input} value={state} onChange={(e) => setState(e.target.value)} required>
                  <option value="">Select…</option>
                  {US_STATES.map((s) => (
                    <option key={s.abbr} value={s.abbr}>{s.name}</option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block text-xs font-semibold text-gray-300">
              Expiry date (optional)
              <input type="date" className={input} value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />
            </label>
            <label className="block text-xs font-semibold text-gray-300">
              License card or certificate (optional)
              <input
                type="file"
                accept="image/*,application/pdf"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="mt-1 block w-full text-xs text-gray-400 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:bg-gray-700 file:text-white"
              />
              <span className="block text-xs text-gray-400 mt-1">Only admins can see this file. Max 2 MB.</span>
            </label>
            {error && <p className="text-sm text-red-400" role="alert">{error}</p>}
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full bg-brand-accent text-black font-bold py-3 rounded-xl hover:bg-orange-400 disabled:opacity-60"
            >
              {isSubmitting ? 'Sending…' : 'Send for review'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
