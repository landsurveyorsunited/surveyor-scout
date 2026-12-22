
import React, { useState } from 'react';
import { Company, User } from '../types.ts';
import { XIcon, CheckBadgeIcon, ShieldCheckIcon, CameraIcon, LocationArrowIcon, SparkleIcon } from './icons.tsx';
import { companyService } from '../services/companyService.ts';
import { useDialog } from '../hooks/useDialog.ts';

interface VerificationModalProps {
    company: Company;
    user: User | null;
    onClose: () => void;
    onSuccess: () => void;
}

type Step = 'intro' | 'details' | 'upload' | 'review' | 'success';

export const VerificationModal: React.FC<VerificationModalProps> = ({ company, user, onClose, onSuccess }) => {
  const dialogRef = useDialog(onClose);
    const [step, setStep] = useState<Step>('intro');
    const [isVerifying, setIsVerifying] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [formData, setFormData] = useState({
        businessName: company.name,
        licenseNumber: '',
        state: company.address.state || '',
        expiryDate: '',
        documentBase64: ''
    });

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files?.[0]) {
            const file = e.target.files[0];
            const reader = new FileReader();
            reader.onloadend = () => {
                setFormData(prev => ({ ...prev, documentBase64: reader.result as string }));
            };
            reader.readAsDataURL(file);
        }
    };

    const handleVerifySubmit = async () => {
        setIsVerifying(true);
        setError(null);
        try {
            await companyService.submitVerificationRequest(company.id, formData.documentBase64, {
                licenseNumber: formData.licenseNumber,
                state: formData.state,
                expiryDate: formData.expiryDate,
            });
            setStep('success');
            onSuccess();
        } catch (err) {
            console.error(err);
            setError("An error occurred during verification. Please try again.");
        } finally {
            setIsVerifying(false);
        }
    };

    const renderStep = () => {
        switch (step) {
            case 'intro':
                return (
                    <div className="space-y-6 animate-fade-in">
                        <div className="text-center">
                            <div className="w-20 h-20 bg-blue-900/30 text-blue-400 rounded-full flex items-center justify-center mx-auto mb-4 border border-blue-800 shadow-xl shadow-blue-900/20">
                                <ShieldCheckIcon className="w-10 h-10" />
                            </div>
                            <h3 className="text-2xl font-bold text-white mb-2">Get Verified</h3>
                            <p className="text-gray-400">Boost your company's credibility and trust within the community with a license-verified badge, checked by a person against the state board.</p>
                        </div>
                        <button 
                            onClick={() => setStep('details')}
                            className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-4 rounded-xl transition-all shadow-lg shadow-blue-900/20 flex items-center justify-center gap-2"
                        >
                            Start Verification
                            <LocationArrowIcon className="w-5 h-5" />
                        </button>
                    </div>
                );
            case 'details':
                return (
                    <div className="space-y-6 animate-fade-in">
                        <h3 className="text-xl font-bold text-white mb-4">Business Details</h3>
                        <div className="space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Business Name</label>
                                <input 
                                    type="text" 
                                    value={formData.businessName} 
                                    onChange={e => setFormData(prev => ({ ...prev, businessName: e.target.value }))}
                                    className="w-full bg-gray-900 border border-gray-700 rounded-lg p-3 text-white focus:ring-2 focus:ring-blue-500 outline-none"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-bold text-gray-400 uppercase mb-1">License Number</label>
                                    <input 
                                        type="text" 
                                        value={formData.licenseNumber} 
                                        onChange={e => setFormData(prev => ({ ...prev, licenseNumber: e.target.value }))}
                                        placeholder="PLS-12345"
                                        className="w-full bg-gray-900 border border-gray-700 rounded-lg p-3 text-white focus:ring-2 focus:ring-blue-500 outline-none"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-400 uppercase mb-1">State</label>
                                    <input 
                                        type="text" 
                                        value={formData.state} 
                                        onChange={e => setFormData(prev => ({ ...prev, state: e.target.value }))}
                                        className="w-full bg-gray-900 border border-gray-700 rounded-lg p-3 text-white focus:ring-2 focus:ring-blue-500 outline-none"
                                    />
                                </div>
                            </div>
                        </div>
                        <div className="flex gap-3">
                            <button onClick={() => setStep('intro')} className="flex-1 bg-gray-800 text-white font-bold py-3 rounded-xl hover:bg-gray-700 transition-colors">Back</button>
                            <button 
                                onClick={() => setStep('upload')}
                                disabled={!formData.businessName || !formData.licenseNumber}
                                className="flex-1 bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 rounded-xl transition-all disabled:opacity-50"
                            >
                                Next: Upload
                            </button>
                        </div>
                    </div>
                );
            case 'upload':
                return (
                    <div className="space-y-6 animate-fade-in">
                        <h3 className="text-xl font-bold text-white mb-4">Upload Document</h3>
                        <p className="text-sm text-gray-400">Please upload a clear photo or PDF of your professional license or business certification.</p>
                        
                        <label className={`flex flex-col items-center justify-center bg-gray-900 border-2 border-dashed rounded-2xl p-12 cursor-pointer transition-all ${formData.documentBase64 ? 'border-green-500 bg-green-900/10' : 'border-gray-700 hover:border-blue-500 hover:bg-blue-900/10'}`}>
                            {formData.documentBase64 ? (
                                <div className="text-center">
                                    <CheckBadgeIcon className="w-12 h-12 text-green-500 mx-auto mb-2" />
                                    <p className="text-green-400 font-bold">Document Uploaded!</p>
                                    <p className="text-xs text-gray-400 mt-1">Click to replace</p>
                                </div>
                            ) : (
                                <div className="text-center">
                                    <CameraIcon className="w-12 h-12 text-gray-600 mx-auto mb-2" />
                                    <p className="text-gray-400 font-bold">Click to Upload</p>
                                    <p className="text-xs text-gray-400 mt-1">PNG, JPG or PDF (Max 5MB)</p>
                                </div>
                            )}
                            <input type="file" hidden accept="image/*,application/pdf" onChange={handleFileUpload} />
                        </label>

                        <div className="flex gap-3">
                            <button onClick={() => setStep('details')} className="flex-1 bg-gray-800 text-white font-bold py-3 rounded-xl hover:bg-gray-700 transition-colors">Back</button>
                            <button 
                                onClick={() => setStep('review')}
                                disabled={!formData.documentBase64}
                                className="flex-1 bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 rounded-xl transition-all disabled:opacity-50"
                            >
                                Review & Submit
                            </button>
                        </div>
                    </div>
                );
            case 'review':
                return (
                    <div className="space-y-6 animate-fade-in">
                        <h3 className="text-xl font-bold text-white mb-4">Review Submission</h3>
                        <div className="bg-gray-900 p-4 rounded-xl border border-gray-800 space-y-3">
                            <div className="flex justify-between text-sm">
                                <span className="text-gray-400">Business Name:</span>
                                <span className="text-white font-bold">{formData.businessName}</span>
                            </div>
                            <div className="flex justify-between text-sm">
                                <span className="text-gray-400">License Number:</span>
                                <span className="text-white font-bold">{formData.licenseNumber}</span>
                            </div>
                            <div className="flex justify-between text-sm">
                                <span className="text-gray-400">State:</span>
                                <span className="text-white font-bold">{formData.state}</span>
                            </div>
                        </div>

                        {error && (
                            <div className="bg-red-900/20 border border-red-800/50 p-4 rounded-lg text-red-400 text-sm flex items-start gap-3">
                                <XIcon className="w-5 h-5 flex-shrink-0 mt-0.5" />
                                <div>
                                    <p className="font-bold">Verification Failed</p>
                                    <p className="opacity-80">{error}</p>
                                </div>
                            </div>
                        )}

                        <div className="flex gap-3">
                            <button onClick={() => setStep('upload')} className="flex-1 bg-gray-800 text-white font-bold py-3 rounded-xl hover:bg-gray-700 transition-colors" disabled={isVerifying}>Back</button>
                            <button 
                                onClick={handleVerifySubmit}
                                disabled={isVerifying}
                                className="flex-1 bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 rounded-xl transition-all shadow-lg shadow-blue-900/20 flex items-center justify-center gap-2"
                            >
                                {isVerifying ? (
                                    <>
                                        <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                        <span>Sending…</span>
                                    </>
                                ) : (
                                    <>
                                        <ShieldCheckIcon className="w-5 h-5" />
                                        <span>Send for review</span>
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                );
            case 'success':
                return (
                    <div className="text-center py-8 animate-fade-in">
                        <div className="w-20 h-20 bg-green-900/30 text-green-400 rounded-full flex items-center justify-center mx-auto mb-6 border border-green-800 shadow-xl shadow-green-900/20">
                            <CheckBadgeIcon className="w-12 h-12" />
                        </div>
                        <h3 className="text-3xl font-bold text-white mb-2">Sent for review</h3>
                        <p className="text-gray-400 mb-8">An admin will check your license with the state board. The verified badge appears once it's approved.</p>
                        <button 
                            onClick={onClose}
                            className="w-full bg-green-600 hover:bg-green-500 text-white font-bold py-4 rounded-xl transition-all shadow-lg shadow-green-900/20"
                        >
                            Back to Profile
                        </button>
                    </div>
                );
        }
    };

    return (
        <div ref={dialogRef} role="dialog" aria-modal="true" className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={onClose} />
            <div className="relative w-full max-w-lg bg-brand-secondary rounded-3xl shadow-2xl border border-gray-700 overflow-hidden">
                <div className="p-6 border-b border-gray-700 flex justify-between items-center">
                    <div className="flex items-center gap-2">
                        <ShieldCheckIcon className="w-6 h-6 text-blue-400" />
                        <span className="text-white font-bold uppercase tracking-widest text-sm">Verification Portal</span>
                    </div>
                    <button onClick={onClose} className="text-gray-400 hover:text-white transition-colors">
                        <XIcon className="w-6 h-6" />
                    </button>
                </div>
                <div className="p-8">
                    {renderStep()}
                </div>
                <div className="bg-gray-900/50 p-4 border-t border-gray-700 flex justify-center gap-2">
                    {['intro', 'details', 'upload', 'review', 'success'].map((s, i) => (
                        <div 
                            key={s} 
                            className={`h-1.5 rounded-full transition-all ${step === s ? 'w-8 bg-blue-500' : 'w-2 bg-gray-700'}`} 
                        />
                    ))}
                </div>
            </div>
        </div>
    );
};
