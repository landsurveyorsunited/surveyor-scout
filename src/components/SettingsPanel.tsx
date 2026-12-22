import React, { useState, useRef } from 'react';
import { User } from '../types.ts';
import { authService } from '../services/authService.ts';
import { UserCircleIcon, EditIcon } from './icons.tsx';

export const SettingsPanel: React.FC<{ user: User; onUpdate: (data: Partial<User>) => Promise<User | null | undefined> }> = ({ user, onUpdate }) => {
    const [isSaving, setIsSaving] = useState(false);
    const [isUploading, setIsUploading] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [profileData, setProfileData] = useState({
        name: user.name || '',
        email: user.email || '',
        bio: user.bio || '',
        location: user.location || '',
        phone: user.phone || '',
        licenseNumber: user.licenseNumber || '',
        licenseState: user.licenseState || '',
        website: user.website || '',
        linkedinProfile: user.linkedinProfile || '',
        desiredRole: user.desiredRole || '',
        firmSize: user.firmSize || '',
        specialization: user.specialization || []
    });

    const handleAvatarClick = () => {
        fileInputRef.current?.click();
    };

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        // Basic validation
        if (!file.type.startsWith('image/')) {
            alert('Please upload an image file.');
            return;
        }
        if (file.size > 2 * 1024 * 1024) { // 2MB limit
            alert('Image size should be less than 2MB.');
            return;
        }

        setIsUploading(true);
        try {
            const avatarUrl = await authService.uploadAvatar(user.id, file);
            if (avatarUrl) {
                await onUpdate({ avatarUrl });
            }
        } catch (err) {
            console.error(err);
            alert('Failed to upload avatar.');
        } finally {
            setIsUploading(false);
        }
    };

    const handleSaveProfile = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSaving(true);
        try {
            await onUpdate(profileData);
            alert("Profile updated successfully!");
        } catch (err) {
            console.error(err);
            alert("Failed to update profile.");
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="space-y-8 max-w-4xl">
            <div className="bg-gray-800 p-6 rounded-lg border border-gray-700 shadow-xl">
                <h3 className="text-xl font-bold text-white mb-6 flex items-center gap-2">
                    <span className="w-1 h-6 bg-brand-accent rounded-full"></span>
                    Personal Profile
                </h3>

                <div className="flex flex-col sm:flex-row items-center gap-6 mb-8 pb-8 border-b border-gray-700">
                    <div className="relative group cursor-pointer" onClick={handleAvatarClick}>
                        <div className="w-24 h-24 rounded-full overflow-hidden border-2 border-brand-accent shadow-lg bg-gray-900 flex items-center justify-center">
                            {isUploading ? (
                                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand-accent"></div>
                            ) : user.avatarUrl ? (
                                <img src={user.avatarUrl} alt={user.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                            ) : (
                                <UserCircleIcon className="w-16 h-16 text-gray-600" />
                            )}
                        </div>
                        <div className="absolute bottom-0 right-0 bg-brand-accent p-1.5 rounded-full shadow-md group-hover:scale-110 transition-transform">
                            <EditIcon className="w-4 h-4 text-black" />
                        </div>
                        <input 
                            type="file" 
                            ref={fileInputRef} 
                            onChange={handleFileChange} 
                            className="hidden" 
                            accept="image/*"
                        />
                    </div>
                    <div className="text-center sm:text-left">
                        <h4 className="text-lg font-bold text-white">{user.name}</h4>
                        <p className="text-gray-400 text-sm">{user.email}</p>
                        <p className="text-xs text-brand-accent mt-1 uppercase font-bold tracking-wider">
                            {user.role || 'Surveyor'}
                        </p>
                    </div>
                </div>

                <form onSubmit={handleSaveProfile} className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Full Name</label>
                            <input 
                                type="text" 
                                value={profileData.name} 
                                onChange={e => setProfileData({...profileData, name: e.target.value})}
                                className="w-full bg-gray-900 border border-gray-700 rounded p-2 text-white focus:border-brand-accent outline-none"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Email Address</label>
                            <input 
                                type="email" 
                                value={profileData.email} 
                                onChange={e => setProfileData({...profileData, email: e.target.value})}
                                className="w-full bg-gray-900 border border-gray-700 rounded p-2 text-white focus:border-brand-accent outline-none"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Phone Number</label>
                            <input 
                                type="tel" 
                                value={profileData.phone} 
                                onChange={e => setProfileData({...profileData, phone: e.target.value})}
                                placeholder="(555) 000-0000"
                                className="w-full bg-gray-900 border border-gray-700 rounded p-2 text-white focus:border-brand-accent outline-none"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Location</label>
                            <input 
                                type="text" 
                                value={profileData.location} 
                                onChange={e => setProfileData({...profileData, location: e.target.value})}
                                placeholder="City, State"
                                className="w-full bg-gray-900 border border-gray-700 rounded p-2 text-white focus:border-brand-accent outline-none"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="md:col-span-2">
                            <label className="block text-xs font-bold text-gray-400 uppercase mb-1">License Number</label>
                            <input 
                                type="text" 
                                value={profileData.licenseNumber} 
                                onChange={e => setProfileData({...profileData, licenseNumber: e.target.value})}
                                placeholder="e.g. LS-12345"
                                className="w-full bg-gray-900 border border-gray-700 rounded p-2 text-white focus:border-brand-accent outline-none"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-gray-400 uppercase mb-1">License State</label>
                            <input 
                                type="text" 
                                value={profileData.licenseState} 
                                onChange={e => setProfileData({...profileData, licenseState: e.target.value})}
                                placeholder="e.g. TX"
                                className="w-full bg-gray-900 border border-gray-700 rounded p-2 text-white focus:border-brand-accent outline-none"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Website URL</label>
                            <input 
                                type="url" 
                                value={profileData.website} 
                                onChange={e => setProfileData({...profileData, website: e.target.value})}
                                placeholder="https://..."
                                className="w-full bg-gray-900 border border-gray-700 rounded p-2 text-white focus:border-brand-accent outline-none"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-gray-400 uppercase mb-1">LinkedIn Profile</label>
                            <input 
                                type="url" 
                                value={profileData.linkedinProfile} 
                                onChange={e => setProfileData({...profileData, linkedinProfile: e.target.value})}
                                placeholder="https://linkedin.com/in/..."
                                className="w-full bg-gray-900 border border-gray-700 rounded p-2 text-white focus:border-brand-accent outline-none"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Desired Role</label>
                            <select 
                                value={profileData.desiredRole} 
                                onChange={e => setProfileData({...profileData, desiredRole: e.target.value})}
                                className="w-full bg-gray-900 border border-gray-700 rounded p-2 text-white focus:border-brand-accent outline-none"
                            >
                                <option value="">Select Role</option>
                                <option value="Party Chief">Party Chief</option>
                                <option value="Instrument Man">Instrument Man</option>
                                <option value="Rodman">Rodman</option>
                                <option value="Project Manager">Project Manager</option>
                                <option value="LSIT">LSIT</option>
                                <option value="RPLS">RPLS</option>
                                <option value="Draftsman">Draftsman</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Preferred Firm Size</label>
                            <select 
                                value={profileData.firmSize} 
                                onChange={e => setProfileData({...profileData, firmSize: e.target.value})}
                                className="w-full bg-gray-900 border border-gray-700 rounded p-2 text-white focus:border-brand-accent outline-none"
                            >
                                <option value="">Select Size</option>
                                <option value="1-5 employees">1-5 employees</option>
                                <option value="6-20 employees">6-20 employees</option>
                                <option value="21-50 employees">21-50 employees</option>
                                <option value="51-200 employees">51-200 employees</option>
                                <option value="200+ employees">200+ employees</option>
                            </select>
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Specializations (comma separated)</label>
                        <input 
                            type="text" 
                            value={profileData.specialization.join(', ')} 
                            onChange={e => setProfileData({...profileData, specialization: e.target.value.split(',').map(s => s.trim()).filter(s => s !== '')})}
                            placeholder="Boundary, Topo, ALTA, Construction Staking..."
                            className="w-full bg-gray-900 border border-gray-700 rounded p-2 text-white focus:border-brand-accent outline-none"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Professional Bio</label>
                        <textarea 
                            value={profileData.bio} 
                            onChange={e => setProfileData({...profileData, bio: e.target.value})}
                            rows={4}
                            placeholder="Tell us about your experience..."
                            className="w-full bg-gray-900 border border-gray-700 rounded p-2 text-white focus:border-brand-accent outline-none resize-none"
                        />
                    </div>
                    <div className="flex justify-end">
                        <button 
                            type="submit" 
                            disabled={isSaving}
                            className={`bg-brand-accent text-black font-bold py-2 px-8 rounded-md hover:bg-orange-400 transition-all ${isSaving ? 'opacity-50 cursor-wait' : ''}`}
                        >
                            {isSaving ? 'Saving...' : 'Save Profile Changes'}
                        </button>
                    </div>
                </form>
            </div>

        </div>
    );
};
