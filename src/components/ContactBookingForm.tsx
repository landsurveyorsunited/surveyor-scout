
import React, { useState } from 'react';
import { Company, User, ContactMessage } from '../types.ts';
import { contactService } from '../services/contactService.ts';
import { EnvelopeIcon, PhoneIcon, UserIcon, BriefcaseIcon, MessageSquareIcon } from './icons.tsx';

interface ContactBookingFormProps {
    company: Company;
    user: User | null;
    onSuccess?: () => void;
}

export const ContactBookingForm: React.FC<ContactBookingFormProps> = ({ company, user, onSuccess }) => {
    const [formData, setFormData] = useState({
        name: user?.name || '',
        email: user?.email || '',
        phone: user?.phone || '',
        projectType: '',
        description: ''
    });
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isSuccess, setIsSuccess] = useState(false);

    const projectTypes = [
        'Boundary Survey',
        'Topographic Survey',
        'Construction Staking',
        'ALTA/NSPS Land Title Survey',
        'Elevation Certificate',
        'Subdivision Platting',
        'Site Planning',
        'Expert Witness Testimony',
        'Other'
    ];

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSubmitting(true);
        try {
            const message: Omit<ContactMessage, 'id' | 'createdAt' | 'status'> = {
                companyId: company.id,
                companyName: company.name,
                senderName: formData.name,
                senderEmail: formData.email,
                senderPhone: formData.phone,
                projectType: formData.projectType,
                message: formData.description
            };
            
            // The server saves the inquiry and notifies the firm's owner.
            await contactService.sendMessage(message);

            setIsSuccess(true);
            if (onSuccess) onSuccess();
        } catch (error) {
            console.error('Failed to send message:', error);
            const status = (error as any)?.status;
            alert(status && status < 500 ? (error as Error).message : 'Failed to send message. Please try again.');
        } finally {
            setIsSubmitting(false);
        }
    };

    if (isSuccess) {
        return (
            <div className="bg-green-900/20 border border-green-800 p-8 rounded-xl text-center animate-fade-in">
                <div className="w-16 h-16 bg-green-600 rounded-full flex items-center justify-center mx-auto mb-4">
                    <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" />
                    </svg>
                </div>
                <h3 className="text-xl font-bold text-white mb-2">Message Sent!</h3>
                <p className="text-gray-400">Your inquiry is in {company.name}'s Surveyor Scout inbox. They can reply to {formData.email}.</p>
                <button 
                    onClick={() => setIsSuccess(false)}
                    className="mt-6 text-brand-accent hover:underline font-bold"
                >
                    Send another message
                </button>
            </div>
        );
    }

    return (
        <form onSubmit={handleSubmit} className="space-y-4 bg-gray-800/50 p-6 rounded-xl border border-gray-700">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                    <label htmlFor="name" className="text-xs font-bold text-gray-400 uppercase flex items-center gap-2">
                        <UserIcon className="w-3 h-3" /> Full Name
                    </label>
                    <input 
                        id="name"
                        name="name"
                        type="text"
                        required
                        value={formData.name}
                        onChange={handleChange}
                        placeholder="John Doe"
                        className="w-full bg-gray-900 border border-gray-700 rounded-lg p-3 text-white focus:border-brand-accent outline-none transition-colors"
                    />
                </div>
                <div className="space-y-1">
                    <label htmlFor="email" className="text-xs font-bold text-gray-400 uppercase flex items-center gap-2">
                        <EnvelopeIcon className="w-3 h-3" /> Email Address
                    </label>
                    <input 
                        id="email"
                        name="email"
                        type="email"
                        required
                        value={formData.email}
                        onChange={handleChange}
                        placeholder="john@example.com"
                        className="w-full bg-gray-900 border border-gray-700 rounded-lg p-3 text-white focus:border-brand-accent outline-none transition-colors"
                    />
                </div>
                <div className="space-y-1">
                    <label htmlFor="phone" className="text-xs font-bold text-gray-400 uppercase flex items-center gap-2">
                        <PhoneIcon className="w-3 h-3" /> Phone Number
                    </label>
                    <input 
                        id="phone"
                        name="phone"
                        type="tel"
                        value={formData.phone}
                        onChange={handleChange}
                        placeholder="(555) 000-0000"
                        className="w-full bg-gray-900 border border-gray-700 rounded-lg p-3 text-white focus:border-brand-accent outline-none transition-colors"
                    />
                </div>
                <div className="space-y-1">
                    <label htmlFor="projectType" className="text-xs font-bold text-gray-400 uppercase flex items-center gap-2">
                        <BriefcaseIcon className="w-3 h-3" /> Project Type
                    </label>
                    <select 
                        id="projectType"
                        name="projectType"
                        required
                        value={formData.projectType}
                        onChange={handleChange}
                        className="w-full bg-gray-900 border border-gray-700 rounded-lg p-3 text-white focus:border-brand-accent outline-none transition-colors"
                    >
                        <option value="" disabled>Select project type...</option>
                        {projectTypes.map(type => (
                            <option key={type} value={type}>{type}</option>
                        ))}
                    </select>
                </div>
            </div>
            <div className="space-y-1">
                <label htmlFor="description" className="text-xs font-bold text-gray-400 uppercase flex items-center gap-2">
                    <MessageSquareIcon className="w-3 h-3" /> Description of Needs
                </label>
                <textarea 
                    id="description"
                    name="description"
                    required
                    value={formData.description}
                    onChange={handleChange}
                    placeholder="Tell us about your project..."
                    rows={4}
                    className="w-full bg-gray-900 border border-gray-700 rounded-lg p-3 text-white focus:border-brand-accent outline-none transition-colors resize-none"
                />
            </div>
            <button 
                type="submit"
                disabled={isSubmitting}
                className={`w-full py-4 rounded-xl bg-brand-accent text-black font-bold uppercase tracking-widest shadow-lg shadow-brand-accent/20 transition-all hover:scale-[1.02] active:scale-[0.98] ${isSubmitting ? 'opacity-50 cursor-wait' : 'hover:bg-orange-400'}`}
            >
                {isSubmitting ? 'Sending...' : 'Send Inquiry & Book Consultation'}
            </button>
            <p className="text-xs text-gray-400 text-center italic">
                By submitting this form, you agree to be contacted by {company.name} regarding your project.
            </p>
        </form>
    );
};
