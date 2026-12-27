import { scoutShareLink } from '../utils/scoutRoutes.ts';
import { getMapsKey } from '../services/appConfig.ts';
import React, { useState, useEffect } from 'react';
import Badge from './Badge.tsx';
import { Company, Job, User, Badge as BadgeType, Review } from '../types.ts';
import { ContactBookingForm } from './ContactBookingForm.tsx';
import { reviewService } from '../services/reviewService.ts';
import { companyService } from '../services/companyService.ts';
import { SocialShare } from './SocialShare.tsx';
import { XIcon, StarIcon, StarOutlineIcon, MapPinIcon, GlobeAltIcon, PhoneIcon, CheckBadgeIcon, PlusIcon, LocationArrowIcon, PhotoIcon, EnvelopeIcon, EditIcon, CameraIcon, FlagIcon, CalendarIcon, ClockIcon, SparkleIcon, ShareIcon, BriefcaseIcon, ShieldCheckIcon, TwitterIcon, LinkedinIcon } from './icons.tsx';
import { JobManagerPanel } from './JobManagerPanel.tsx';
import { bookingService } from '../services/bookingService.ts';
import { contactService } from '../services/contactService.ts';
import { VerificationModal } from './VerificationModal.tsx';
import { ContactSurveyorModal } from './ContactSurveyorModal.tsx';
import { QuoteRequestDialog } from './Directory/QuoteRequestDialog.tsx';
import { FirmLogo, logoToDataUrl } from './FirmLogo.tsx';
import { Sheet } from './ui/Sheet.tsx';
import { useIsPhone } from '../hooks/useBreakpoint.ts';
import { notify } from '../services/notify.ts';
import { StateFlag } from './StateFlag.tsx';

const ShareMenu: React.FC<{ company: Company; onClose: () => void; up?: boolean }> = ({ company, onClose, up }) => {
    const [copied, setCopied] = useState(false);
    const shareUrl = scoutShareLink('company', company.slug);
    const shareText = `Check out ${company.name} on Surveyor Scout!`;

    const handleCopyLink = async () => {
        try {
            await navigator.clipboard.writeText(shareUrl);
            setCopied(true);
            setTimeout(() => {
                setCopied(false);
                onClose();
            }, 900);
        } catch {
            onClose();
        }
    };

    return (
        <div className={`absolute ${up ? 'bottom-full mb-2' : 'top-full mt-2'} right-0 w-52 bg-gray-900 border border-gray-700 rounded-xl shadow-2xl z-[100] p-2 animate-fade-in`}>
            <div className="text-xs font-bold text-gray-400 uppercase tracking-widest px-3 py-2 border-b border-gray-800 mb-1">Share Profile</div>
            <button
                type="button"
                onClick={handleCopyLink}
                className="w-full min-h-[40px] flex items-center gap-3 px-3 py-2 text-sm text-gray-200 hover:bg-gray-800 hover:text-white rounded-lg transition-colors text-left"
            >
                <ShareIcon className="w-4 h-4 shrink-0" />
                <span>{copied ? 'Link Copied!' : 'Copy Link'}</span>
            </button>
            <a
                href={`mailto:?subject=${encodeURIComponent(shareText)}&body=${encodeURIComponent(shareUrl)}`}
                onClick={onClose}
                className="w-full min-h-[40px] flex items-center gap-3 px-3 py-2 text-sm text-gray-200 hover:bg-gray-800 hover:text-white rounded-lg transition-colors text-left"
            >
                <EnvelopeIcon className="w-4 h-4 shrink-0" />
                <span>Email Link</span>
            </a>
            <a
                href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl)}`}
                target="_blank"
                rel="noreferrer"
                onClick={onClose}
                className="w-full min-h-[40px] flex items-center gap-3 px-3 py-2 text-sm text-gray-200 hover:bg-gray-800 hover:text-white rounded-lg transition-colors text-left"
            >
                <TwitterIcon className="w-4 h-4 shrink-0" />
                <span>Twitter / X</span>
            </a>
            <a
                href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`}
                target="_blank"
                rel="noreferrer"
                onClick={onClose}
                className="w-full min-h-[40px] flex items-center gap-3 px-3 py-2 text-sm text-gray-200 hover:bg-gray-800 hover:text-white rounded-lg transition-colors text-left"
            >
                <LinkedinIcon className="w-4 h-4 shrink-0" />
                <span>LinkedIn</span>
            </a>
        </div>
    );
};

interface CompanyModalProps {
  company: Company | null;
  onSignIn?: () => void;
  user: User | null;
  onClose: () => void;
  onDataChange: () => void;
  isFavorite: boolean;
  onToggleFavorite: (id: string) => void;
  onClaimCompany: (company: Company) => void;
  onApply: (job: Job) => void;
  onVerifyClick?: () => void;
  onViewJobs?: () => void;
  defaultTab?: string;
  showReviewFormOnLoad?: boolean;
  hasInteracted?: boolean;
}

import { ReviewSystem } from './Reviews/ReviewSystem.tsx';


const TabButton: React.FC<{ 
    label: string; 
    isActive: boolean; 
    onClick: () => void;
    id: string;
    ariaControls: string;
}> = ({ label, isActive, onClick, id, ariaControls }) => (
    <button
        id={id}
        role="tab"
        aria-selected={isActive}
        aria-controls={ariaControls}
        tabIndex={isActive ? 0 : -1}
        onClick={onClick}
        className={`py-3 px-3.5 min-h-[44px] text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-colors border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent rounded-t-lg ${
            isActive ? 'border-brand-accent text-brand-accent' : 'border-transparent text-gray-400 hover:text-white'
        }`}
    >
        {label}
    </button>
);

// Helper to convert file to base64
const handleImageUpload = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
};

const InfoTab: React.FC<{
    company: Company;
    onDataChange: () => void;
    showReviewFormOnLoad?: boolean;
    user: User | null;
    isEditable: boolean;
    onUpdate: (data: Partial<Company>) => void;
    hasInteracted?: boolean;
    onVerifyClick?: () => void;
    onOpenContactModal: () => void;
    onReviewsUpdated?: (avgRating: number, count: number) => void;
}> = ({ company, onDataChange, showReviewFormOnLoad, user, isEditable, onUpdate, hasInteracted, onVerifyClick, onOpenContactModal, onReviewsUpdated }) => {
    const [isEditing, setIsEditing] = useState(false);
    const [isVerifying, setIsVerifying] = useState(false);
    const [reviews, setReviews] = useState<Review[]>(company.reviews || []);
    const [reviewError, setReviewError] = useState<string | null>(null);
    const [openReviewFormNow, setOpenReviewFormNow] = useState<boolean>(Boolean(showReviewFormOnLoad));
    const reviewSectionRef = React.useRef<HTMLDivElement | null>(null);
    const [verificationResult, setVerificationResult] = useState<{ isVerified: boolean; reason: string; licenseNumber?: string; state?: string; expiryDate?: string } | null>(null);

    useEffect(() => {
        let isMounted = true;
        const fetchReviews = async () => {
            try {
                const fetchedReviews = await reviewService.getReviews(company.id);
                if (!isMounted) return;
                setReviews(fetchedReviews);
                if (fetchedReviews.length > 0 && onReviewsUpdated) {
                    const total = fetchedReviews.reduce((acc, r) => acc + r.rating, 0);
                    onReviewsUpdated(parseFloat((total / fetchedReviews.length).toFixed(1)), fetchedReviews.length);
                }
            } catch (error) {
                console.error('Failed to fetch reviews:', error);
            }
        };
        fetchReviews();
        return () => {
            isMounted = false;
        };
    }, [company.id, onReviewsUpdated]);

    const [editData, setEditData] = useState({
        name: company.name,
        tagline: company.tagline,
        website: company.website,
        logoUrl: company.logoUrl || '',
        phone: company.phone,
        contactPerson: company.contactPerson || '',
        email: company.email || '',
        address: { ...company.address },
        services: company.services.join(', '),
        licenses: (company.licenses || []).join(', ')
    });

    const handleEditChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        if (name.startsWith('address.')) {
            const field = name.split('.')[1];
            setEditData(prev => ({
                ...prev,
                address: { ...prev.address, [field]: value }
            }));
        } else {
            setEditData(prev => ({ ...prev, [name]: value }));
        }
    };

    const handleSaveEdit = async () => {
        try {
        await onUpdate({
            name: editData.name,
            tagline: editData.tagline,
            website: editData.website,
            logoUrl: editData.logoUrl,
            phone: editData.phone,
            contactPerson: editData.contactPerson,
            email: editData.email,
            address: editData.address,
            services: editData.services.split(',').map(s => s.trim()).filter(Boolean),
            licenses: editData.licenses.split(',').map(s => s.trim()).filter(Boolean)
        });
        setIsEditing(false);
        } catch (error: any) { notify(error?.message || 'Could not save the profile.', 'error'); }
    };

    const handleVerify = async () => {
        if (window.confirm(`Are you sure you want to ${company.isVerified ? 'unverify' : 'verify'} this company?`)) {
            try {
                await companyService.verifyCompany(company.id);
                onDataChange();
            } catch (error) {
                console.error('Failed to verify company:', error);
                alert('Failed to update verification status.');
            }
        }
    };


    const getDirections = () => {
        if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition((position) => {
                const url = `https://www.google.com/maps/dir/?api=1&origin=${position.coords.latitude},${position.coords.longitude}&destination=${company.location.lat},${company.location.lng}`;
                window.open(url, '_blank');
            }, () => alert("Could not get location"));
        }
    };

    if (isEditable && isEditing) {
        return (
            <div className="space-y-6 animate-fade-in">
                <div className="flex justify-between items-center border-b border-gray-700 pb-2">
                    <h3 className="text-xl font-semibold text-white">Edit Company Profile</h3>
                    <div className="flex gap-2">
                        <button onClick={() => setIsEditing(false)} className="px-4 py-2 text-gray-400 hover:text-white text-sm">Cancel</button>
                        <button onClick={handleSaveEdit} className="bg-green-600 hover:bg-green-500 text-white px-6 py-2 rounded font-bold text-sm transition-colors">Save Profile</button>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-4">
                        <div>
                            <label htmlFor="company-name" className="block text-xs font-bold text-gray-400 uppercase mb-1">Company Name</label>
                            <input id="company-name" name="name" value={editData.name} onChange={handleEditChange} className="w-full bg-gray-800 border border-gray-700 rounded p-2 text-white focus:border-brand-accent focus:ring-1 focus:ring-brand-accent outline-none" />
                        </div>
                        <div>
                            <label htmlFor="tagline" className="block text-xs font-bold text-gray-400 uppercase mb-1">Tagline</label>
                            <input id="tagline" name="tagline" value={editData.tagline} onChange={handleEditChange} className="w-full bg-gray-800 border border-gray-700 rounded p-2 text-white focus:border-brand-accent focus:ring-1 focus:ring-brand-accent outline-none" />
                        </div>
                        <div>
                            <label htmlFor="website" className="block text-xs font-bold text-gray-400 uppercase mb-1">Website URL</label>
                            <input id="website" name="website" type="url" inputMode="url" autoComplete="url" value={editData.website} onChange={handleEditChange} className="w-full bg-gray-800 border border-gray-700 rounded p-2 text-white focus:border-brand-accent focus:ring-1 focus:ring-brand-accent outline-none" />
                        </div>
                        <div>
                            <label htmlFor="logo-url" className="block text-xs font-bold text-gray-400 uppercase mb-1">Logo URL (Import from URL)</label>
                            <input id="logo-url" name="logoUrl" value={editData.logoUrl} onChange={handleEditChange} placeholder="https://example.com/logo.png" className="w-full bg-gray-800 border border-gray-700 rounded p-2 text-white focus:border-brand-accent focus:ring-1 focus:ring-brand-accent outline-none" />
                        </div>
                        <div>
                            <label htmlFor="phone" className="block text-xs font-bold text-gray-400 uppercase mb-1">Phone Number</label>
                            <input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" value={editData.phone} onChange={handleEditChange} className="w-full bg-gray-800 border border-gray-700 rounded p-2 text-white focus:border-brand-accent focus:ring-1 focus:ring-brand-accent outline-none" />
                        </div>
                        <div>
                            <label htmlFor="contact-person" className="block text-xs font-bold text-gray-400 uppercase mb-1">Contact Person</label>
                            <input id="contact-person" name="contactPerson" autoComplete="name" value={editData.contactPerson} onChange={handleEditChange} className="w-full bg-gray-800 border border-gray-700 rounded p-2 text-white focus:border-brand-accent focus:ring-1 focus:ring-brand-accent outline-none" />
                        </div>
                        <div>
                            <label htmlFor="contact-email" className="block text-xs font-bold text-gray-400 uppercase mb-1">Contact Email</label>
                            <input id="contact-email" name="email" type="email" autoComplete="email" value={editData.email} onChange={handleEditChange} className="w-full bg-gray-800 border border-gray-700 rounded p-2 text-white focus:border-brand-accent focus:ring-1 focus:ring-brand-accent outline-none" />
                        </div>
                    </div>
                    <div className="space-y-4">
                        <div>
                            <label htmlFor="address-street" className="block text-xs font-bold text-gray-400 uppercase mb-1">Street Address</label>
                            <input id="address-street" name="address.street" autoComplete="street-address" value={editData.address.street} onChange={handleEditChange} className="w-full bg-gray-800 border border-gray-700 rounded p-2 text-white focus:border-brand-accent focus:ring-1 focus:ring-brand-accent outline-none" />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <label htmlFor="address-city" className="block text-xs font-bold text-gray-400 uppercase mb-1">City</label>
                                <input id="address-city" name="address.city" autoComplete="address-level2" value={editData.address.city} onChange={handleEditChange} className="w-full bg-gray-800 border border-gray-700 rounded p-2 text-white focus:border-brand-accent focus:ring-1 focus:ring-brand-accent outline-none" />
                            </div>
                            <div>
                                <label htmlFor="address-state" className="block text-xs font-bold text-gray-400 uppercase mb-1">State</label>
                                <input id="address-state" name="address.state" value={editData.address.state} onChange={handleEditChange} className="w-full bg-gray-800 border border-gray-700 rounded p-2 text-white focus:border-brand-accent focus:ring-1 focus:ring-brand-accent outline-none" />
                            </div>
                        </div>
                        <div>
                            <label htmlFor="services-edit" className="block text-xs font-bold text-gray-400 uppercase mb-1">Services (comma separated)</label>
                            <textarea id="services-edit" name="services" value={editData.services} onChange={handleEditChange} rows={3} className="w-full bg-gray-800 border border-gray-700 rounded p-2 text-white focus:border-brand-accent focus:ring-1 focus:ring-brand-accent outline-none resize-none" />
                        </div>
                        <div>
                            <label htmlFor="licenses-edit" className="block text-xs font-bold text-gray-400 uppercase mb-1">Professional Licenses (comma separated)</label>
                            <textarea id="licenses-edit" name="licenses" value={editData.licenses} onChange={handleEditChange} rows={2} className="w-full bg-gray-800 border border-gray-700 rounded p-2 text-white focus:border-brand-accent focus:ring-1 focus:ring-brand-accent outline-none resize-none" />
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            {hasInteracted && !reviews.some(r => r.author === user?.name) && (
                <div className="bg-brand-accent/10 border border-brand-accent/30 p-4 rounded-xl flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <StarIcon className="w-6 h-6 text-brand-accent shrink-0" />
                        <div>
                            <p className="text-white font-bold text-sm">How was your experience with {company.name}?</p>
                            <p className="text-gray-300 text-xs">Your feedback helps other property owners and surveyors.</p>
                        </div>
                    </div>
                    <button 
                        type="button"
                        onClick={() => {
                            setOpenReviewFormNow(true);
                            reviewSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }}
                        className="min-h-[40px] bg-brand-accent text-black text-xs font-bold py-2 px-4 rounded-lg hover:bg-orange-400 transition-colors whitespace-nowrap"
                    >
                        Leave a Review
                    </button>
                </div>
            )}

             <div className="flex justify-between items-start border-b border-gray-700 pb-2">
                <h3 className="text-xl font-semibold text-white">Contact & Location</h3>
                <div className="flex gap-2">
                    {user?.role === 'admin' && (
                        <button onClick={handleVerify} className={`text-xs min-h-[44px] md:min-h-0 px-3 py-1 rounded flex items-center gap-1 border transition-colors ${company.isVerified ? 'bg-blue-900/30 text-blue-400 border-blue-800' : 'bg-gray-800 text-gray-400 border-gray-700 hover:text-blue-400 hover:border-blue-800'}`}>
                            <CheckBadgeIcon className="w-4 h-4"/> {company.isVerified ? 'Verified' : 'Verify Company'}
                        </button>
                    )}
                    {isEditable && (
                        <div className="flex gap-2">
                            <button onClick={() => setIsEditing(true)} className="text-xs bg-gray-800 text-brand-accent hover:text-orange-400 min-h-[44px] md:min-h-0 px-3 py-1 rounded flex items-center gap-1 border border-gray-700">
                                <EditIcon className="w-4 h-4"/> Edit Profile
                            </button>
                            {!company.isVerified && onVerifyClick && (
                                <button onClick={onVerifyClick} className="text-xs bg-blue-900/30 text-blue-400 hover:text-blue-300 min-h-[44px] md:min-h-0 px-3 py-1 rounded flex items-center gap-1 border border-blue-800">
                                    <ShieldCheckIcon className="w-4 h-4"/> Verify Company
                                </button>
                            )}
                        </div>
                    )}
                </div>
            </div>

             <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="bg-gray-800/50 border border-gray-700/80 rounded-xl p-4 sm:p-5 space-y-3">
                    <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider">Direct Contact &amp; Office</h4>
                    <div className="flex items-start text-gray-200 text-sm">
                        <MapPinIcon className="w-5 h-5 mr-3 flex-shrink-0 text-brand-accent mt-0.5" />
                        <StateFlag state={company.address.state} className="mr-2 mt-1" />
                        <span>{[company.address.street, company.address.city, company.address.state, company.address.zip].filter(Boolean).join(', ')}</span>
                    </div>
                    {company.phone && (
                        <div className="flex items-center text-gray-200 text-sm">
                            <PhoneIcon className="w-5 h-5 mr-3 flex-shrink-0 text-emerald-400" />
                            <a href={`tel:${company.phone}`} className="font-mono font-semibold text-emerald-400 hover:underline tabular-nums">
                                {company.phone}
                            </a>
                        </div>
                    )}
                    {company.contactPerson && (
                        <div className="flex items-center text-gray-200 text-sm">
                            <EditIcon className="w-5 h-5 mr-3 flex-shrink-0 text-gray-400" />
                            <span>Primary Contact: {company.contactPerson}</span>
                        </div>
                    )}
                    {company.email && (
                        <div className="flex items-center text-gray-200 text-sm">
                            <EnvelopeIcon className="w-5 h-5 mr-3 flex-shrink-0 text-blue-400" />
                            <a
                                href={`mailto:${company.email}?subject=${encodeURIComponent(`Survey Inquiry - ${company.name}`)}&body=${encodeURIComponent(`Hello ${company.contactPerson || company.name},\n\nI found your firm on Surveyor Scout and would like to request information regarding surveying services.\n\nThank you,`)}`}
                                className="text-blue-400 hover:underline break-all"
                            >
                                {company.email}
                            </a>
                        </div>
                    )}
                    {company.website && (
                        <div className="flex items-center text-gray-200 text-sm">
                            <GlobeAltIcon className="w-5 h-5 mr-3 flex-shrink-0 text-purple-400" />
                            <a href={company.website.startsWith('http') ? company.website : `https://${company.website}`} target="_blank" rel="noreferrer" className="text-blue-400 hover:underline break-all">
                                {company.website}
                            </a>
                        </div>
                    )}
                    {company.yearsInBusiness && company.yearsInBusiness > 0 && (
                        <div className="flex items-center text-gray-200 text-sm pt-1">
                            <span className="font-semibold mr-2 text-brand-accent">Experience:</span>
                            <span className="tabular-nums">{company.yearsInBusiness} Years in Business</span>
                        </div>
                    )}
                    <div className="pt-2 flex flex-wrap gap-2">
                        <button
                            type="button"
                            onClick={onOpenContactModal}
                            className="flex-1 sm:flex-none min-h-[44px] inline-flex items-center justify-center gap-2 bg-brand-accent hover:bg-orange-400 text-black font-bold text-xs uppercase tracking-wider py-2 px-4 rounded-lg transition-colors whitespace-nowrap"
                        >
                            <EnvelopeIcon className="w-4 h-4" />
                            Contact Surveyor
                        </button>
                        {company.email && (
                            <a
                                href={`mailto:${company.email}?subject=${encodeURIComponent(`Survey Inquiry - ${company.name}`)}&body=${encodeURIComponent(`Hello ${company.contactPerson || company.name},\n\nI found your firm on Surveyor Scout and would like to inquire about surveying services.\n`)}`}
                                className="flex-1 sm:flex-none min-h-[44px] inline-flex items-center justify-center gap-1.5 bg-gray-700 hover:bg-gray-600 text-white font-semibold text-xs py-2 px-3.5 rounded-lg transition-colors whitespace-nowrap"
                            >
                                <EnvelopeIcon className="w-4 h-4 text-blue-300" />
                                Pre-Filled Email
                            </a>
                        )}
                        {company.phone && (
                            <a
                                href={`tel:${company.phone}`}
                                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-semibold text-xs py-2 px-3.5 rounded-lg transition-colors whitespace-nowrap"
                            >
                                <PhoneIcon className="w-4 h-4" />
                                Call
                            </a>
                        )}
                        <button
                            type="button"
                            onClick={getDirections}
                            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 text-xs bg-gray-700 hover:bg-gray-600 text-white py-2 px-3.5 rounded-lg transition-colors whitespace-nowrap"
                        >
                            <LocationArrowIcon className="w-4 h-4" /> Directions
                        </button>
                    </div>
                </div>
                <div className="bg-gray-800/50 border border-gray-700/80 rounded-xl p-4 sm:p-5 space-y-3">
                    <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider">Services &amp; Certifications</h4>
                    <ul className="list-disc list-inside text-gray-200 text-sm space-y-1">
                        {company.services.map(service => <li key={service}>{service}</li>)}
                    </ul>
                    {company.certifications && company.certifications.length > 0 && (
                        <div className="mt-4">
                            <h4 className="text-sm font-semibold text-gray-400 mb-2">Certifications</h4>
                            <div className="flex flex-wrap gap-2">
                                {company.certifications.map(cert => (
                                    <span key={cert} className="bg-gray-700 text-xs px-2 py-1 rounded text-gray-300 border border-gray-600">{cert}</span>
                                ))}
                            </div>
                        </div>
                    )}
                    {company.licenses && company.licenses.length > 0 && (
                        <div className="mt-4">
                            <h4 className="text-sm font-semibold text-gray-400 mb-2">Professional Licenses</h4>
                            <div className="flex flex-wrap gap-2">
                                {company.licenses.map(license => (
                                    <span key={license} className="bg-blue-900/30 text-xs px-2 py-1 rounded text-blue-300 border border-blue-800">{license}</span>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Service Area Map */}
            <div className="bg-gray-800 p-4 rounded-xl border border-gray-700">
                <h4 className="text-white font-bold mb-3 flex items-center gap-2">
                    <MapPinIcon className="w-5 h-5 text-brand-accent" />
                    Primary Service Area
                </h4>
                <div className="aspect-video w-full bg-gray-900 rounded-lg overflow-hidden relative">
                    <iframe 
                        width="100%" 
                        height="100%" 
                        frameBorder="0" 
                        style={{ border: 0 }} 
                        src={`https://www.google.com/maps/embed/v1/place?key=${getMapsKey()}&q=${company.location.lat},${company.location.lng}&zoom=10`} 
                        allowFullScreen
                    ></iframe>
                    {company.serviceRadius ? (
                        <div className="absolute top-4 right-4 bg-black/60 backdrop-blur-md p-2 rounded text-xs text-white border border-white/10">
                            Serving {company.address.city} and surrounding areas within {company.serviceRadius} miles.
                        </div>
                    ) : null}
                </div>
            </div>

            {/* Social Sharing Section */}
            <div className="bg-gray-800/50 p-6 rounded-xl border border-gray-700">
                <h4 className="text-white font-bold mb-4 flex items-center gap-2">
                    <ShareIcon className="w-5 h-5 text-brand-accent" />
                    Share this Company
                </h4>
                <div className="flex flex-wrap gap-3">
                    <SocialShare 
                        url={scoutShareLink('company', company.slug)}
                        title={`Check out ${company.name} on Surveyor Scout!`}
                        description={company.tagline || `Professional surveying services by ${company.name}`}
                    />
                </div>
            </div>

            {/* Review System Section */}
            <div ref={reviewSectionRef}>
            {reviewError && (
                <div className="mb-3 p-3 rounded-lg bg-red-950/50 border border-red-700/60 text-red-200 text-xs sm:text-sm">
                    {reviewError}
                </div>
            )}
            <ReviewSystem 
                companyId={company.id}
                companyName={company.name}
                initialReviews={reviews}
                currentUser={user}
                defaultOpenForm={showReviewFormOnLoad || openReviewFormNow}
                onReviewsChanged={(updatedList, newAvg) => {
                    setReviews(updatedList);
                    onReviewsUpdated?.(newAvg, updatedList.length);
                    onDataChange();
                }}
            />
            </div>
        </div>
    );
};

const PortfolioTab: React.FC<{ company: Company; isEditable: boolean; onUpdate: (data: Partial<Company>) => void }> = ({ company, isEditable, onUpdate }) => {
    const [isEditing, setIsEditing] = useState(false);
    const [projects, setProjects] = useState<any[]>(company.portfolio || []);

    const handleSave = async () => {
        try {
        await onUpdate({ portfolio: projects });
        setIsEditing(false);
        } catch (error: any) { notify(error?.message || 'Could not save the portfolio.', 'error'); }
    };

    const handlePhotoAdd = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files?.[0]) {
            try {
                const base64 = await handleImageUpload(e.target.files[0]);
                setProjects([...projects, { id: Date.now().toString(), title: '', description: '', imageUrl: base64 }]);
            } catch (error) {
                console.error('Failed to upload photo:', error);
                alert('Failed to upload photo.');
            }
        }
    };

    const handleProjectChange = (id: string, field: string, value: string) => {
        setProjects(projects.map(p => p.id === id ? { ...p, [field]: value } : p));
    };

    if (isEditable && isEditing) {
        return (
            <div className="space-y-4">
                <h3 className="text-xl font-semibold text-white mb-2">Edit Portfolio</h3>
                <div className="space-y-6">
                    {projects.map((p, i) => (
                        <div key={p.id} className="bg-gray-800 p-4 rounded-lg border border-gray-700 space-y-3">
                            <div className="flex justify-between items-start">
                                <div className="w-24 h-24 rounded overflow-hidden flex-shrink-0">
                                    <img src={p.imageUrl} className="w-full h-full object-cover" alt="Project" />
                                </div>
                                <button onClick={() => setProjects(projects.filter(proj => proj.id !== p.id))} className="min-h-[44px] min-w-[44px] md:min-h-0 md:min-w-0 flex items-center justify-center text-red-400 hover:text-red-300" aria-label="Remove project">
                                    <XIcon className="w-5 h-5"/>
                                </button>
                            </div>
                            <input 
                                placeholder="Project Title" 
                                value={p.title} 
                                onChange={e => handleProjectChange(p.id, 'title', e.target.value)}
                                className="w-full bg-gray-900 border border-gray-700 rounded p-2 text-white focus:border-brand-accent outline-none"
                            />
                            <textarea 
                                placeholder="Project Description" 
                                value={p.description} 
                                onChange={e => handleProjectChange(p.id, 'description', e.target.value)}
                                rows={2}
                                className="w-full bg-gray-900 border border-gray-700 rounded p-2 text-white focus:border-brand-accent outline-none resize-none"
                            />
                        </div>
                    ))}
                    <label className="flex flex-col items-center justify-center bg-gray-800 border-2 border-dashed border-gray-600 rounded cursor-pointer p-8 hover:bg-gray-700 hover:border-gray-500 transition-colors">
                        <PlusIcon className="w-8 h-8 text-gray-400"/>
                        <span className="text-sm text-gray-400 mt-2">Add New Project</span>
                        <input type="file" hidden accept="image/*" onChange={handlePhotoAdd} />
                    </label>
                </div>
                <div className="flex justify-end gap-3 pt-4 border-t border-gray-700">
                    <button onClick={() => setIsEditing(false)} className="px-4 py-2 text-gray-400 hover:text-white">Cancel</button>
                    <button onClick={handleSave} className="bg-green-600 hover:bg-green-500 text-white px-6 py-2 rounded font-bold transition-colors">Save Portfolio</button>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-start border-b border-gray-700 pb-2">
                <h3 className="text-xl font-semibold text-white">Project Portfolio</h3>
                {isEditable && (
                    <button onClick={() => setIsEditing(true)} className="text-sm bg-gray-800 text-blue-400 hover:text-blue-300 min-h-[44px] md:min-h-0 px-3 py-1 rounded flex items-center gap-2 border border-gray-700">
                        <EditIcon className="w-4 h-4"/> Edit Portfolio
                    </button>
                )}
            </div>
            
            {company.portfolio && company.portfolio.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    {company.portfolio.map((project: any) => (
                        <div key={project.id} className="bg-gray-800 rounded-xl overflow-hidden border border-gray-700 shadow-lg group">
                            <div className="h-48 overflow-hidden">
                                <img src={project.imageUrl} alt={project.title} className="w-full h-full object-cover transition-transform group-hover:scale-105"/>
                            </div>
                            <div className="p-4">
                                <h4 className="text-white font-bold text-lg">{project.title || 'Untitled Project'}</h4>
                                <p className="text-gray-400 text-sm mt-1">{project.description || 'No description provided.'}</p>
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                <div className="text-center py-12 bg-gray-800/30 rounded-xl border border-dashed border-gray-700">
                    <PhotoIcon className="w-12 h-12 text-gray-600 mx-auto mb-3" />
                    <p className="text-gray-400 italic">No portfolio projects showcased yet.</p>
                    {isEditable && <button onClick={() => setIsEditing(true)} className="text-brand-accent hover:underline text-sm mt-2">Add your first project</button>}
                </div>
            )}
        </div>
    );
};

const CultureTab: React.FC<{ company: Company; isEditable: boolean; onUpdate: (data: Partial<Company>) => void }> = ({ company, isEditable, onUpdate }) => {
    const [isEditing, setIsEditing] = useState(false);
    const [description, setDescription] = useState(company.cultureDescription || '');
    const [photos, setPhotos] = useState<string[]>(company.culturePhotos || []);

    const handleSave = async () => {
        try {
        await onUpdate({ cultureDescription: description, culturePhotos: photos });
        setIsEditing(false);
        } catch (error: any) { notify(error?.message || 'Could not save your changes.', 'error'); }
    };

    const handlePhotoAdd = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files?.[0]) {
            try {
                const base64 = await handleImageUpload(e.target.files[0]);
                setPhotos([...photos, base64]);
            } catch (error) {
                console.error('Failed to upload photo:', error);
                alert('Failed to upload photo.');
            }
        }
    };

    if (isEditable && isEditing) {
        return (
            <div className="space-y-4">
                <h3 className="text-xl font-semibold text-white mb-2">Edit Company Culture</h3>
                <div>
                    <label className="text-sm text-gray-400 mb-1 block">Description</label>
                    <textarea 
                        className="w-full bg-gray-800 p-3 rounded text-white border border-gray-700 focus:border-brand-accent outline-none" 
                        value={description} 
                        onChange={e => setDescription(e.target.value)} 
                        placeholder="Describe your company culture, values, and work environment..." 
                        rows={6} 
                    />
                </div>
                <div>
                    <label className="text-sm text-gray-400 mb-2 block">Team Photos & Media</label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {photos.map((p, i) => (
                            <div key={i} className="relative aspect-square rounded overflow-hidden border border-gray-700 group">
                                <img src={p} className="w-full h-full object-cover" alt="Culture" />
                                <button onClick={() => setPhotos(photos.filter((_, idx) => idx !== i))} aria-label="Remove photo" className="absolute top-0 right-0 md:top-1 md:right-1 min-h-[44px] min-w-[44px] md:min-h-0 md:min-w-0 flex items-center justify-center md:bg-red-600 md:rounded-full md:p-1 md:shadow-lg md:hover:bg-red-500 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                                    <span className="bg-red-600 md:bg-transparent rounded-full p-1 md:p-0 shadow-lg md:shadow-none flex"><XIcon className="w-3 h-3 text-white"/></span>
                                </button>
                            </div>
                        ))}
                        <label className="flex flex-col items-center justify-center bg-gray-800 border-2 border-dashed border-gray-600 rounded cursor-pointer aspect-square hover:bg-gray-700 hover:border-gray-500 transition-colors">
                            <PlusIcon className="w-8 h-8 text-gray-400"/>
                            <span className="text-xs text-gray-400 mt-1">Add Photo</span>
                            <input type="file" hidden accept="image/*" onChange={handlePhotoAdd} />
                        </label>
                    </div>
                </div>
                <div className="flex justify-end gap-3 pt-2">
                    <button onClick={() => setIsEditing(false)} className="px-4 py-2 text-gray-400 hover:text-white">Cancel</button>
                    <button onClick={handleSave} className="bg-green-600 hover:bg-green-500 text-white px-6 py-2 rounded font-bold transition-colors">Save Changes</button>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-start border-b border-gray-700 pb-2">
                <h3 className="text-xl font-semibold text-white">Life at {company.name}</h3>
                {isEditable && (
                    <button onClick={() => setIsEditing(true)} className="text-sm bg-gray-800 text-blue-400 hover:text-blue-300 min-h-[44px] md:min-h-0 px-3 py-1 rounded flex items-center gap-2 border border-gray-700">
                        <EditIcon className="w-4 h-4"/> Edit Culture
                    </button>
                )}
            </div>
            
            {company.cultureDescription ? (
                <p className="text-gray-300 whitespace-pre-wrap leading-relaxed">{company.cultureDescription}</p>
            ) : (
                <div className="text-center py-8 bg-gray-800/30 rounded-lg">
                    <p className="text-gray-400 italic">No culture description provided yet.</p>
                    {isEditable && <button onClick={() => setIsEditing(true)} className="text-brand-accent hover:underline text-sm mt-2">Add one now</button>}
                </div>
            )}
            
            {company.culturePhotos && company.culturePhotos.length > 0 && (
                <div>
                    <h4 className="text-lg font-semibold text-gray-300 mb-3 flex items-center gap-2"><PhotoIcon className="w-5 h-5"/> Team Photos</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {company.culturePhotos.map((url, i) => (
                            <div key={i} className="rounded-lg overflow-hidden h-48 border border-gray-700 shadow-lg">
                                <img src={url} alt={`Culture ${i}`} className="w-full h-full object-cover transition-transform hover:scale-105"/>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
};

const JobsTab: React.FC<{ jobs: Job[]; onApply: (job: Job) => void }> = ({ jobs, onApply }) => (
    <div role="tabpanel" aria-label="Job Openings">
        {jobs.length > 0 ? (
            <div className="space-y-3">
                {jobs.map(job => (
                    <div key={job.id} className="bg-gray-800 p-4 rounded-lg border border-gray-700 hover:border-brand-accent transition-colors" role="article" aria-labelledby={`job-title-${job.id}`}>
                        <div className="flex justify-between items-start gap-4">
                            <div className="flex-grow">
                                <p id={`job-title-${job.id}`} className="font-bold text-lg text-white">{job.title}</p>
                                <p className="text-sm text-gray-400">
                                    <span className="sr-only">Location: </span>{job.location} &bull; 
                                    <span className="sr-only"> Employment Type: </span>{job.employmentType}
                                </p>
                                <p className="text-sm text-gray-300 mt-1">
                                    <span className="sr-only">Salary Range: </span>{job.salaryRange} &bull; 
                                    <span className="sr-only"> Experience Level: </span>{job.experienceLevel} Level
                                </p>
                            </div>
                            <button 
                              onClick={() => onApply(job)}
                              className="bg-brand-accent text-black font-bold py-1.5 px-4 rounded-md text-sm hover:bg-orange-400 transition-colors flex-shrink-0 mt-1 focus:ring-2 focus:ring-offset-2 focus:ring-brand-accent"
                              aria-label={`Quick apply for ${job.title}`}
                            >
                              Quick Apply
                            </button>
                        </div>
                    </div>
                ))}
            </div>
        ) : (
            <p className="text-center text-gray-400 py-8 italic">This company has no open job positions at the moment.</p>
        )}
    </div>
);

const ContactTab: React.FC<{ company: Company; user: User | null }> = ({ company, user }) => {
    return (
        <div className="animate-fade-in">
            <div className="mb-6">
                <h3 className="text-xl font-bold text-white mb-2">Contact & Booking</h3>
                <p className="text-gray-400 text-sm">Fill out the form below to inquire about services or book a consultation with {company.name}.</p>
            </div>
            <ContactBookingForm company={company} user={user} />
        </div>
    );
};

const BookingTab: React.FC<{ company: Company; user: User | null; onBack: () => void }> = ({ company, user, onBack }) => {
    const [bookingData, setBookingData] = useState({
        date: '',
        time: '',
        service: company.services[0] || 'General Consultation',
        notes: ''
    });
    const [isBooking, setIsBooking] = useState(false);
    const [bookingSuccess, setBookingSuccess] = useState(false);

    const handleBookingSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!user) {
            alert('Please log in to book an appointment.');
            return;
        }
        setIsBooking(true);
        try {
            await bookingService.requestAppointment({
                companyId: company.id,
                companyName: company.name,
                userId: user.id,
                userName: user.name,
                userEmail: user.email,
                ...bookingData
            });
            setBookingSuccess(true);
        } catch (err) {
            console.error(err);
            alert('Failed to request appointment.');
        } finally {
            setIsBooking(false);
        }
    };

    return (
        <div className="space-y-6 animate-fade-in">
            <div className="bg-gray-800 p-6 rounded-xl border border-gray-700 shadow-xl">
                <div className="flex items-center gap-4 mb-6">
                    <button 
                        onClick={onBack} 
                        className="p-2 min-h-[44px] min-w-[44px] md:min-h-0 md:min-w-0 flex items-center justify-center hover:bg-gray-700 rounded-full text-gray-400 hover:text-white transition-colors focus:ring-2 focus:ring-brand-accent"
                        aria-label="Go back to company info"
                    >
                        <LocationArrowIcon className="w-6 h-6 rotate-180" aria-hidden="true" />
                    </button>
                    <h3 className="text-xl font-bold text-white flex items-center gap-2">
                        <CalendarIcon className="w-6 h-6 text-brand-accent" aria-hidden="true" />
                        Book an Appointment
                    </h3>
                </div>
                
                {bookingSuccess ? (
                    <div className="bg-green-900/20 border border-green-800/50 p-8 rounded-lg text-center" role="alert">
                        <div className="w-16 h-16 bg-green-600 text-white rounded-full flex items-center justify-center mx-auto mb-4 shadow-lg shadow-green-900/20">
                            <CheckBadgeIcon className="w-10 h-10" aria-hidden="true" />
                        </div>
                        <h4 className="text-2xl font-bold text-white mb-2">Request Sent!</h4>
                        <p className="text-gray-300 leading-relaxed">
                            Your appointment request for <span className="text-white font-semibold">{bookingData.date}</span> at <span className="text-white font-semibold">{bookingData.time}</span> has been sent to {company.name}. 
                            They will contact you shortly to confirm.
                        </p>
                        <button 
                            onClick={onBack}
                            className="mt-8 bg-gray-700 text-white font-bold py-3 px-8 rounded-lg hover:bg-gray-600 transition-colors focus:ring-2 focus:ring-gray-500"
                        >
                            Back to Profile
                        </button>
                    </div>
                ) : (
                    <form onSubmit={handleBookingSubmit} className="space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div>
                                <label htmlFor="booking-date" className="block text-xs font-bold text-gray-400 uppercase mb-1">Select Date</label>
                                <input 
                                    id="booking-date"
                                    type="date" 
                                    required
                                    min={new Date().toISOString().split('T')[0]}
                                    value={bookingData.date}
                                    onChange={(e) => setBookingData(prev => ({ ...prev, date: e.target.value }))}
                                    className="w-full bg-gray-900 border border-gray-700 rounded-lg py-2.5 px-4 text-white focus:ring-2 focus:ring-brand-accent outline-none"
                                />
                            </div>
                            <div>
                                <label htmlFor="booking-time" className="block text-xs font-bold text-gray-400 uppercase mb-1">Select Time</label>
                                <input 
                                    id="booking-time"
                                    type="time" 
                                    required
                                    value={bookingData.time}
                                    onChange={(e) => setBookingData(prev => ({ ...prev, time: e.target.value }))}
                                    className="w-full bg-gray-900 border border-gray-700 rounded-lg py-2.5 px-4 text-white focus:ring-2 focus:ring-brand-accent outline-none"
                                />
                            </div>
                        </div>

                        <div>
                            <label htmlFor="booking-service" className="block text-xs font-bold text-gray-400 uppercase mb-1">Service Type</label>
                            <select 
                                id="booking-service"
                                value={bookingData.service}
                                onChange={(e) => setBookingData(prev => ({ ...prev, service: e.target.value }))}
                                className="w-full bg-gray-900 border border-gray-700 rounded-lg py-2.5 px-4 text-white focus:ring-2 focus:ring-brand-accent outline-none"
                            >
                                {company.services.map(service => (
                                    <option key={service} value={service}>{service}</option>
                                ))}
                                <option value="Other">Other / General Inquiry</option>
                            </select>
                        </div>

                        <div>
                            <label htmlFor="booking-notes" className="block text-xs font-bold text-gray-400 uppercase mb-1">Project Notes</label>
                            <textarea 
                                id="booking-notes"
                                value={bookingData.notes}
                                onChange={(e) => setBookingData(prev => ({ ...prev, notes: e.target.value }))}
                                rows={4}
                                placeholder="Describe your project needs, specific location, or any questions you have..."
                                className="w-full bg-gray-900 border border-gray-700 rounded-lg py-3 px-4 text-white focus:ring-2 focus:ring-brand-accent outline-none resize-none"
                            />
                        </div>

                        <button 
                            type="submit"
                            disabled={isBooking}
                            className="w-full bg-brand-accent text-black font-black uppercase tracking-widest py-4 rounded-lg hover:bg-orange-400 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-lg shadow-orange-500/20 focus:ring-2 focus:ring-offset-2 focus:ring-brand-accent"
                        >
                            {isBooking ? (
                                <>
                                    <div className="w-5 h-5 border-2 border-black border-t-transparent rounded-full animate-spin" aria-hidden="true" />
                                    <span>Processing...</span>
                                </>
                            ) : (
                                <>
                                    <CalendarIcon className="w-5 h-5" aria-hidden="true" />
                                    <span>Request Appointment</span>
                                </>
                            )}
                        </button>
                        {!user && (
                            <p className="text-xs text-center text-red-400 mt-2 font-semibold" role="alert">
                                You must be signed in to book an appointment.
                            </p>
                        )}
                    </form>
                )}
            </div>
        </div>
    );
};

const AboutUsTab: React.FC<{ company: Company; isEditable: boolean; onUpdate: (data: Partial<Company>) => void }> = ({ company, isEditable, onUpdate }) => {
    const [isEditing, setIsEditing] = useState(false);
    const [editData, setEditData] = useState({
        mission: company.mission || '',
        history: company.history || '',
        values: company.values || ''
    });

    const handleSave = async () => {
        try {
        await onUpdate(editData);
        setIsEditing(false);
        } catch (error: any) { notify(error?.message || 'Could not save your changes.', 'error'); }
    };

    if (isEditable && isEditing) {
        return (
            <div className="space-y-6 animate-fade-in">
                <div className="flex justify-between items-center border-b border-gray-700 pb-2">
                    <h3 className="text-xl font-semibold text-white">Edit About Us</h3>
                    <div className="flex gap-2">
                        <button onClick={() => setIsEditing(false)} className="px-4 py-2 text-gray-400 hover:text-white text-sm">Cancel</button>
                        <button onClick={handleSave} className="bg-green-600 hover:bg-green-500 text-white px-6 py-2 rounded font-bold text-sm transition-colors">Save About Us</button>
                    </div>
                </div>

                <div className="space-y-4">
                    <div>
                        <label htmlFor="mission-edit" className="block text-xs font-bold text-gray-400 uppercase mb-1">Our Mission</label>
                        <textarea 
                            id="mission-edit"
                            value={editData.mission} 
                            onChange={e => setEditData(prev => ({ ...prev, mission: e.target.value }))} 
                            className="w-full bg-gray-800 border border-gray-700 rounded p-3 text-white focus:border-brand-accent focus:ring-1 focus:ring-brand-accent outline-none resize-none" 
                            rows={4}
                            placeholder="What is your company's core purpose?"
                        />
                    </div>
                    <div>
                        <label htmlFor="history-edit" className="block text-xs font-bold text-gray-400 uppercase mb-1">Our History</label>
                        <textarea 
                            id="history-edit"
                            value={editData.history} 
                            onChange={e => setEditData(prev => ({ ...prev, history: e.target.value }))} 
                            className="w-full bg-gray-800 border border-gray-700 rounded p-3 text-white focus:border-brand-accent focus:ring-1 focus:ring-brand-accent outline-none resize-none" 
                            rows={6}
                            placeholder="Tell the story of how your company started and evolved..."
                        />
                    </div>
                    <div>
                        <label htmlFor="values-edit" className="block text-xs font-bold text-gray-400 uppercase mb-1">Our Values</label>
                        <textarea 
                            id="values-edit"
                            value={editData.values} 
                            onChange={e => setEditData(prev => ({ ...prev, values: e.target.value }))} 
                            className="w-full bg-gray-800 border border-gray-700 rounded p-3 text-white focus:border-brand-accent focus:ring-1 focus:ring-brand-accent outline-none resize-none" 
                            rows={4}
                            placeholder="What principles guide your company's work and culture?"
                        />
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-8 animate-fade-in">
            <div className="flex justify-between items-start border-b border-gray-700 pb-2">
                <h3 className="text-xl font-semibold text-white">About {company.name}</h3>
                {isEditable && (
                    <button onClick={() => setIsEditing(true)} className="text-xs bg-gray-800 text-brand-accent hover:text-orange-400 min-h-[44px] md:min-h-0 px-3 py-1 rounded flex items-center gap-1 border border-gray-700">
                        <EditIcon className="w-4 h-4"/> Edit About Us
                    </button>
                )}
            </div>

            <div className="grid grid-cols-1 gap-8">
                {company.mission && (
                    <section className="bg-gray-800/30 p-6 rounded-xl border border-gray-700/50">
                        <h4 className="text-brand-accent font-black uppercase tracking-widest text-xs mb-3">Our Mission</h4>
                        <p className="text-gray-200 leading-relaxed italic text-lg">"{company.mission}"</p>
                    </section>
                )}

                {company.history && (
                    <section>
                        <h4 className="text-brand-accent font-black uppercase tracking-widest text-xs mb-3">Our History</h4>
                        <p className="text-gray-300 leading-relaxed whitespace-pre-wrap">{company.history}</p>
                    </section>
                )}

                {company.values && (
                    <section>
                        <h4 className="text-brand-accent font-black uppercase tracking-widest text-xs mb-3">Our Values</h4>
                        <p className="text-gray-300 leading-relaxed whitespace-pre-wrap">{company.values}</p>
                    </section>
                )}

                {!company.mission && !company.history && !company.values && (
                    <div className="text-center py-12 bg-gray-800/30 rounded-xl border border-dashed border-gray-700">
                        <SparkleIcon className="w-12 h-12 text-gray-600 mx-auto mb-3" />
                        <p className="text-gray-400 italic">No "About Us" information provided yet.</p>
                        {isEditable && <button onClick={() => setIsEditing(true)} className="text-brand-accent hover:underline text-sm mt-2">Share your company's story</button>}
                    </div>
                )}
            </div>
        </div>
    );
};

export const CompanyModal: React.FC<CompanyModalProps> = ({ company, user, onClose, onSignIn, onDataChange, isFavorite, onToggleFavorite, onClaimCompany, onApply, onViewJobs, defaultTab, showReviewFormOnLoad }) => {
  const isPhone = useIsPhone();
  const [activeTab, setActiveTab] = useState<any>(defaultTab || 'info');
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [showVerificationModal, setShowVerificationModal] = useState(false);
  const [showContactModal, setShowContactModal] = useState(false);
  const [liveRating, setLiveRating] = useState<number>(company?.rating || 0);
  const [liveReviewCount, setLiveReviewCount] = useState<number>(company?.reviewCount || 0);

  useEffect(() => {
    if (company) {
      setLiveRating(company.rating);
      setLiveReviewCount(company.reviewCount);
    }
  }, [company]);

  const handleReviewsUpdated = React.useCallback((avg: number, count: number) => {
    setLiveRating(avg);
    setLiveReviewCount(count);
  }, []);

  // Escape closes the profile unless the Contact Surveyor dialog is on top (it handles its own Escape).
  // Focus trap, focus restore and Back are handled by the Sheet's useDialog.
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !showContactModal) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, showContactModal]);

  if (!company) return null;
  
  const isOwnerOrAdmin = user?.id === company.claimedByUserId || user?.role === 'admin' || company.capabilities?.includes('profile');

  const handleUpdate = async (updatedData: Partial<Company>) => {
      const saved = await companyService.updateCompany(company.id, updatedData);
      if (!saved) throw new Error('Firm not found. Please refresh and try again.');
      onDataChange();
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      try {
          await handleUpdate({ logoUrl: await logoToDataUrl(file) });
      } catch (error: any) {
          notify(error?.message || 'Could not use that logo.', 'error');
      }
  };

  const renderContent = () => {
    switch (activeTab) {
        case 'info': return (
            <InfoTab
                company={company}
                onDataChange={onDataChange}
                showReviewFormOnLoad={showReviewFormOnLoad}
                user={user}
                isEditable={isOwnerOrAdmin}
                onUpdate={handleUpdate}
                onVerifyClick={() => setShowVerificationModal(true)}
                onOpenContactModal={() => setShowContactModal(true)}
                onReviewsUpdated={handleReviewsUpdated}
            />
        );
        case 'about': return <AboutUsTab company={company} isEditable={isOwnerOrAdmin} onUpdate={handleUpdate} />;
        case 'jobs': return <JobsTab jobs={company.jobs} onApply={onApply} />;
        case 'portfolio': return <PortfolioTab company={company} isEditable={isOwnerOrAdmin} onUpdate={handleUpdate} />;
        case 'culture': return <CultureTab company={company} isEditable={isOwnerOrAdmin} onUpdate={handleUpdate} />;
        case 'contact': return <ContactTab company={company} user={user} />;
        case 'booking': return <ContactTab company={company} user={user} />;
        case 'admin': return isOwnerOrAdmin ? <JobManagerPanel companyId={company.id} onDataChange={onDataChange} /> : <p>Access Denied</p>;
        default: return null;
    }
  };

  // Quick actions: in the header on tablet/desktop, pinned in the footer on phones.
  const quickActions = (
      <div className="flex flex-wrap items-center gap-2 md:pt-1">
          <button
              type="button"
              onClick={() => setShowContactModal(true)}
              className="min-h-[44px] md:min-h-[40px] bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-black uppercase tracking-wider py-2 px-4 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm whitespace-nowrap"
          >
              <EnvelopeIcon className="w-4 h-4" aria-hidden="true" />
              <span>Contact Surveyor</span>
          </button>
          {company.phone && (
              <a
                  href={`tel:${company.phone}`}
                  className="min-h-[44px] md:min-h-[40px] bg-gray-800 hover:bg-gray-700 border border-gray-600 text-emerald-400 text-xs font-bold py-2 px-3 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap tabular-nums"
              >
                  <PhoneIcon className="w-4 h-4" aria-hidden="true" />
                  <span className="hidden sm:inline">{company.phone}</span>
                  <span className="sm:hidden">Call</span>
              </a>
          )}
          {company.jobs && company.jobs.length > 0 && onViewJobs && (
              <button 
                  type="button"
                  onClick={onViewJobs}
                  className="min-h-[44px] md:min-h-[40px] bg-brand-accent text-black text-xs font-black uppercase tracking-wider py-2 px-3.5 rounded-lg hover:bg-orange-400 transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                  <BriefcaseIcon className="w-4 h-4" aria-hidden="true" />
                  <span>Jobs ({company.jobs.length})</span>
              </button>
          )}
          <div className="relative ml-auto">
              <button 
                  type="button"
                  onClick={() => setShowShareMenu(!showShareMenu)}
                  className="min-h-[44px] md:min-h-[40px] flex bg-gray-700 hover:bg-gray-600 text-white text-xs font-bold py-2 px-3 rounded-lg items-center gap-1.5 transition-colors whitespace-nowrap"
                  title="Share Company"
                  aria-label="Share Company Profile"
              >
                  <ShareIcon className="w-4 h-4" aria-hidden="true" />
                  <span>Share</span>
              </button>
              {showShareMenu && <ShareMenu company={company} up={isPhone} onClose={() => setShowShareMenu(false)} />}
          </div>
      </div>
  );

  return (
    <>
      <Sheet
        onClose={onClose}
        size="5xl"
        zIndex={50}
        ariaLabel={company.name}
        dialogOptions={{ escape: false }}
        title={
          <div className="space-y-3">
            <div className="flex justify-between items-start gap-3">
                <div className="flex items-start gap-3 sm:gap-4 min-w-0">
                    <div className="relative group shrink-0">
                        <FirmLogo name={company.name} logoUrl={company.logoUrl} alt={`${company.name} logo`} className="w-12 h-12 sm:w-16 sm:h-16 rounded-lg flex-shrink-0 border border-gray-600 text-lg sm:text-xl" />
                        {isOwnerOrAdmin && (
                            <label className="absolute inset-0 bg-black/60 flex items-center justify-center rounded-lg opacity-0 group-hover:opacity-100 cursor-pointer transition-opacity focus-within:opacity-100">
                                <CameraIcon className="w-6 h-6 text-white" aria-hidden="true" />
                                <span className="sr-only">Upload new logo</span>
                                <input type="file" className="sr-only" accept="image/*" onChange={handleLogoUpload} />
                            </label>
                        )}
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <h2 id="modal-title" className="text-lg sm:text-2xl font-bold text-white flex items-center gap-1.5 leading-tight">
                                <span className="break-words">{company.name}</span>
                                {company.contactChangedSinceVerification&&<span className="text-xs font-normal text-amber-300">Contact changed since verification</span>}
                                {company.isVerified && <CheckBadgeIcon className="w-5 h-5 sm:w-6 sm:h-6 text-blue-400 shrink-0" aria-label="Verified Company" />}
                            </h2>
                            <div className="flex items-center gap-1 bg-gray-800 px-2 py-0.5 rounded border border-gray-700 tabular-nums">
                                {liveReviewCount > 0 ? (<>
                                <StarIcon className="w-4 h-4 text-yellow-400" />
                                <span className="text-sm font-bold text-white">{liveRating.toFixed(1)}</span>
                                <span className="text-xs text-gray-400">({liveReviewCount})</span>
                                </>) : <span className="text-xs text-gray-400">No reviews yet · be the first</span>}
                            </div>
                            {!company.claimedByUserId && !company.isVerified && (
                                <button type="button" onClick={() => onClaimCompany(company)} className="min-h-[44px] md:min-h-0 text-xs font-bold btn-gold-shimmer text-black py-1 px-2.5 rounded-md hover:opacity-90 transition-opacity focus:ring-2 focus:ring-offset-2 focus:ring-yellow-500">
                                    Claim
                                </button>
                            )}
                        </div>
                        <div className="flex flex-wrap gap-1 mt-1">
                            {company.topBadges?.map(badge => (
                                <Badge key={badge.id} badge={badge} size="sm" />
                            ))}
                        </div>
                        {(company.address?.city || company.address?.state) && (
                            <p className="text-xs sm:text-sm text-gray-300 mt-1 flex items-center gap-1.5">
                                <StateFlag state={company.address.state} size="md" />
                                <span>{[company.address.city, company.address.state].filter(Boolean).join(', ')}</span>
                            </p>
                        )}
                        {company.importedNote && !company.claimedByUserId && (
                            <p className="text-xs text-purple-200 mt-1">{company.importedNote}. Work here? Claim this listing to manage it.</p>
                        )}
                        {company.memberEvidence && (company.memberEvidence.publicMembers > 0 || company.memberEvidence.localServicesYes > 0) && (
                            <p className="text-xs text-gray-400 mt-1">
                                {[
                                    company.memberEvidence.publicMembers > 0 && `${company.memberEvidence.publicMembers} member${company.memberEvidence.publicMembers === 1 ? '' : 's'} list this firm`,
                                    company.memberEvidence.localServicesYes > 0 && `${company.memberEvidence.localServicesYes} report it offers local services`,
                                ].filter(Boolean).join(' · ')} <span className="text-gray-400">(member-reported)</span>
                            </p>
                        )}
                        <p className="text-xs sm:text-sm text-gray-400 mt-1 line-clamp-2">{company.tagline}</p>
                    </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                    <button
                        type="button"
                        onClick={() => onToggleFavorite(company.id)}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center text-yellow-400 hover:text-yellow-300 hover:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-yellow-500 rounded-full transition-colors"
                        aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
                    >
                        {isFavorite ? <StarIcon className="w-6 h-6" /> : <StarOutlineIcon className="w-6 h-6" />}
                    </button>
                </div>
            </div>
            {!isPhone && quickActions}
            <div className="-mb-3">
              <nav className="flex space-x-1 overflow-x-auto no-scrollbar" role="tablist" aria-label="Company navigation tabs">
                  <TabButton id="tab-info" ariaControls="panel-info" label="Overview & Reviews" isActive={activeTab === 'info'} onClick={() => setActiveTab('info')} />
                  <TabButton id="tab-about" ariaControls="panel-about" label="About Us" isActive={activeTab === 'about'} onClick={() => setActiveTab('about')} />
                  <TabButton id="tab-jobs" ariaControls="panel-jobs" label={`Jobs (${company.jobs.length})`} isActive={activeTab === 'jobs'} onClick={() => setActiveTab('jobs')} />
                  <TabButton id="tab-portfolio" ariaControls="panel-portfolio" label="Portfolio" isActive={activeTab === 'portfolio'} onClick={() => setActiveTab('portfolio')} />
                  <TabButton id="tab-culture" ariaControls="panel-culture" label="Culture" isActive={activeTab === 'culture'} onClick={() => setActiveTab('culture')} />
                  <TabButton id="tab-contact" ariaControls="panel-contact" label="Book / Inquiry" isActive={activeTab === 'contact' || activeTab === 'booking'} onClick={() => setActiveTab('contact')} />
                  {isOwnerOrAdmin && <TabButton id="tab-admin" ariaControls="panel-admin" label="Admin" isActive={activeTab === 'admin'} onClick={() => setActiveTab('admin')} />}
              </nav>
            </div>
          </div>
        }
        footer={isPhone ? quickActions : undefined}
      >
        {/* Content */}
        <div 
          className="p-4 sm:p-6 pb-8" 
          role="tabpanel" 
          id={`panel-${activeTab}`} 
          aria-labelledby={`tab-${activeTab}`}
          tabIndex={0}
        >
            {renderContent()}
        </div>
      </Sheet>

      {showVerificationModal && (
          <VerificationModal 
              company={company} 
              user={user} 
              onClose={() => setShowVerificationModal(false)} 
              onSuccess={() => {
                  onDataChange();
                  setShowVerificationModal(false);
              }}
          />
      )}

      {/* Firms that take requests get the tracked quote flow; others keep the contact sheet. */}
      {showContactModal && company?.inquiryDelivery === 'inbox' ? (
        <QuoteRequestDialog firm={{ id: company.id, name: company.name }} onClose={() => setShowContactModal(false)} onSignIn={onSignIn || (() => {})} />
      ) : (
        <ContactSurveyorModal
          company={company}
          isOpen={showContactModal}
          onClose={() => setShowContactModal(false)}
          user={user}
        />
      )}
    </>
  );
};
