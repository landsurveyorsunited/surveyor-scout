import React, { useState, useRef, useMemo } from 'react';
import { JobWithCompanyInfo, User } from '../types.ts';
import { applicationService } from '../services/applicationService.ts';
import { XIcon, SparklesIcon, FileTextIcon, EyeIcon } from './icons.tsx';
import { ResumeProfile } from '../types.ts';
import { useDialog } from '../hooks/useDialog.ts';
import { trackUsage } from '../services/usage.ts';
import { NotifyToggle } from './NotifyToggle.tsx';
import { readStoredResume, hasResume, resumeToFile, resumeToText, versionResume } from '../utils/resume.ts';
import { resumeAi, jobToText } from '../services/resumeAi.ts';

interface ApplicationModalProps {
  job: JobWithCompanyInfo | null;
  user: User | null;
  onClose: () => void;
  onApplicationSuccess: (job: JobWithCompanyInfo) => void;
}

export const ApplicationModal: React.FC<ApplicationModalProps> = ({ job, user, onClose, onApplicationSuccess }) => {
  const dialogRef = useDialog(onClose);
  const [formData, setFormData] = useState({ name: user?.name || '', email: user?.email || '' });
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);
  const [isOfflineSuccess, setIsOfflineSuccess] = useState(false);
  const [receipt, setReceipt] = useState<{ number: string; attachments?: string[] } | null>(null);
  const [coverLetter, setCoverLetter] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const coverLetterRef = useRef<HTMLDivElement>(null);


  const [isCoverLetterHighlighted, setIsCoverLetterHighlighted] = useState(false);
  const [drafting, setDrafting] = useState(false);

  // Scout résumé choices: the main one plus tailored versions. A version made for this job is picked by default.
  const scout = useMemo(() => readStoredResume(), []);
  const scoutOptions = useMemo(() => {
    if (!user || !hasResume(scout)) return [];
    return [
      { id: 'main', label: 'My Scout résumé', body: versionResume(scout, { id: '', jobTitle: '', company: '', createdAt: 0, text: '' }), suffix: '' },
      ...scout.tailored.filter((t) => t.resume).map((t) => ({ id: t.id, label: t.name || `${t.jobTitle}${t.company ? ` — ${t.company}` : ''}`, body: versionResume(scout, t), suffix: t.company || t.jobTitle, jobId: t.jobId })),
    ];
  }, [scout, user]);
  const defaultScoutId = (job && scoutOptions.find((o: any) => o.jobId === job.id)?.id) || (scoutOptions.length ? 'main' : '');
  const [scoutId, setScoutId] = useState<string>(defaultScoutId);
  const scoutChoice = scoutOptions.find((o) => o.id === scoutId);

  if (!job) return null;

  const draftCoverLetter = async () => {
    const body = (scoutChoice || scoutOptions[0])?.body;
    if (!body) return;
    if (coverLetter.trim() && !window.confirm('Replace your cover letter with a new draft?')) return;
    setDrafting(true); setError('');
    try {
      const text = await resumeAi.coverLetter(resumeToText(body), jobToText(job));
      if (text) { setCoverLetter(text); setIsCoverLetterHighlighted(true); setTimeout(() => setIsCoverLetterHighlighted(false), 1200); }
    } catch (err: any) {
      setError(err?.message || 'Could not draft a cover letter.');
    } finally {
      setDrafting(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setResumeFile(e.target.files[0]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    const resumeToSubmit: File | null = resumeFile || (scoutChoice ? resumeToFile(scoutChoice.body, scoutChoice.suffix) : null);

    if (!resumeToSubmit) {
      setError('Please upload or select a resume.');
      return;
    }

    setError('');
    setIsSubmitting(true);
    try {
      const result = await applicationService.submitApplication(job, { 
        ...formData, 
        resume: resumeToSubmit,
        coverLetter: coverLetter || undefined,
        userId: user?.id
      });
      setReceipt((result.application as any)?.receipt || null);
      onApplicationSuccess(job); // Track application and trigger review prompt
      if (result.offline) {
        setIsOfflineSuccess(true);
      }
      setIsSuccess(true);
    } catch (err: any) {
      setError(err?.message || 'Failed to submit application. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    // Reset state on close
    setFormData({ name: user?.name || '', email: user?.email || '' });
    setResumeFile(null);
    setIsSubmitting(false);
    setError('');
    setIsSuccess(false);
    setIsOfflineSuccess(false);
    if(fileInputRef.current) {
        fileInputRef.current.value = '';
    }
    onClose();
  }

  // A stray click outside shouldn't throw away a cover letter or picked file.
  const handleBackdropClick = () => {
    const typed = !isSuccess && (coverLetter.trim() || resumeFile);
    if (typed && !window.confirm('Discard this application? Your cover letter will be lost.')) return;
    handleClose();
  };

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" className="fixed inset-0 bg-black bg-opacity-75 flex justify-center items-center z-50 p-4" onClick={handleBackdropClick}>
      <div className="bg-brand-secondary rounded-xl shadow-2xl w-full max-w-lg transform transition-all animate-fade-in-up" onClick={(e) => e.stopPropagation()}>
        <div className="p-6">
          <div className="flex justify-between items-center mb-4">
            <div>
                <h2 className="text-2xl font-bold text-brand-accent">Apply for {job.title}</h2>
                <p className="text-gray-300">at {job.companyName}</p>
            </div>
            <button onClick={handleClose} aria-label="Close" className="text-gray-400 hover:text-white"><XIcon className="w-6 h-6" /></button>
          </div>

          {job.imported ? (
            <div className="py-4 space-y-4">
              <p className="text-gray-200">
                This job was posted on <strong>{job.source?.sourceName || 'another job board'}</strong>. The employer takes applications there, so apply on the original posting.
              </p>
              {job.employerHidden && <p className="text-sm text-gray-400">The original post doesn't name the employer.</p>}
              <div className="flex flex-col sm:flex-row gap-2">
                <a
                  href={job.applyUrl || job.source?.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => { trackUsage('imported_apply',{jobId:job.id}); onClose(); }}
                  className="flex-1 text-center bg-brand-accent text-black font-bold py-3 px-6 rounded-lg hover:bg-orange-400 transition-colors"
                >
                  Apply on original site ↗
                </a>
                <button type="button" onClick={handleClose} className="py-3 px-6 rounded-lg bg-gray-700 text-white font-bold">Cancel</button>
              </div>
            </div>
          ) : isSuccess ? (
            <div className="text-center py-8">
              {isOfflineSuccess ? (
                <>
                  <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-yellow-100 text-yellow-600 mb-4 animate-bounce">
                    <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364-6.364l-.707.707M6.343 17.657l-.707.707m12.728 0l-.707-.707M6.343 6.343l-.707-.707M14 12a2 2 0 11-4 0 2 2 0 014 0z" />
                    </svg>
                  </div>
                  <h3 className="text-2xl font-bold text-yellow-400 mb-2">Saved Offline!</h3>
                  <p className="text-gray-300 mb-6 px-4">
                    You are currently offline. Your application for <strong>{job.title}</strong> has been saved locally and will automatically submit once your internet connection is restored.
                  </p>
                </>
              ) : (
                <>
                  <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-green-100 text-green-600 mb-4">
                    <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <h3 className="text-2xl font-bold text-green-400 mb-2">Application Sent!</h3>
                  <p className="text-gray-300 mb-4">Your application has been successfully submitted and is now being tracked. {job.companyName} will be in touch if they are interested.</p>
                  {receipt && <p className="text-sm text-gray-200 mb-4">Receipt <span className="font-mono font-bold">{receipt.number}</span>{receipt.attachments?.length ? ` · ${receipt.attachments.join(', ')}` : ''}. Track it under <a href="#/my-jobs?tab=applications" className="underline text-brand-accent">My jobs → Applications</a>.</p>}
                  <div className="mb-6 flex justify-center"><NotifyToggle label={`Notify me when ${job.companyName} responds`} /></div>
                </>
              )}
              <button onClick={handleClose} className="bg-brand-accent text-black font-bold py-2 px-6 rounded-md hover:bg-orange-400 transition-colors">Close</button>
            </div>
          ) : (
            <div className="space-y-6">
              <form onSubmit={handleSubmit} className="space-y-4">
              <input type="text" name="name" value={formData.name} onChange={handleInputChange} placeholder="Full Name" aria-label="Full name" required className="w-full bg-gray-800 text-white p-2 rounded-md border border-gray-700"/>
              <input type="email" name="email" autoComplete="email" value={formData.email} onChange={handleInputChange} placeholder="Email Address" aria-label="Email address" required className="w-full bg-gray-800 text-white p-2 rounded-md border border-gray-700"/>
              <div>
                    <div>
                        <label htmlFor="apply-resume-file" className="text-gray-400 mb-1 block">Resume (PDF, DOCX)</label>
                        {scoutOptions.length > 0 && (
                          <select value={resumeFile ? '' : scoutId} onChange={(e) => { setScoutId(e.target.value); setResumeFile(null); if (fileInputRef.current) fileInputRef.current.value = ''; }}
                            aria-label="Scout résumé to attach"
                            className="mb-2 w-full bg-gray-800 text-white p-2 rounded-md border border-brand-accent/50 text-sm">
                            {scoutOptions.map((o) => <option key={o.id} value={o.id}>{o.label} (PDF)</option>)}
                            <option value="">Upload a file instead</option>
                          </select>
                        )}
                        <input id="apply-resume-file" type="file" ref={fileInputRef} onChange={handleFileChange} accept=".pdf,.doc,.docx" required={!resumeFile && !scoutChoice} className="w-full text-sm text-gray-400 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-gray-700 file:text-white hover:file:bg-gray-600"/>
                        {resumeFile && <p className="text-xs text-green-400 mt-1">Selected: {resumeFile.name}</p>}
                    </div>
              </div>

              <div className="space-y-2" ref={coverLetterRef}>
                <div className="flex justify-between items-center">
                    <label htmlFor="apply-cover-letter" className="text-gray-400 text-sm">Cover Letter (Optional)</label>
                    {scoutOptions.length > 0 && (
                      <button type="button" onClick={draftCoverLetter} disabled={drafting}
                        className="inline-flex items-center gap-1 text-xs font-bold text-brand-accent hover:text-orange-300 disabled:opacity-50">
                        <SparklesIcon className="w-3.5 h-3.5" /> {drafting ? 'Drafting…' : 'Draft with AI'}
                      </button>
                    )}
                </div>
                <div className="relative group">
                    <textarea 
                        id="apply-cover-letter"
                        value={coverLetter}
                        onChange={(e) => setCoverLetter(e.target.value)}
                        placeholder="Tell the employer why you are a great fit..."
                        className={`w-full bg-gray-800 text-white p-3 rounded-md border h-40 resize-y focus:border-brand-accent outline-none transition-all ${isCoverLetterHighlighted ? 'ring-2 ring-brand-accent border-brand-accent shadow-[0_0_15px_rgba(255,153,0,0.3)]' : (coverLetter ? 'border-brand-accent/50' : 'border-gray-700')}`}
                    />
                </div>
              </div>
              {error && <p className="text-red-400 text-sm">{error}</p>}
              <button type="submit" disabled={isSubmitting} className="w-full bg-brand-accent text-black font-bold py-3 rounded-md hover:bg-orange-400 disabled:bg-gray-500 disabled:cursor-not-allowed transition-colors">
                {isSubmitting ? 'Submitting...' : 'Submit Application'}
              </button>
            </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
