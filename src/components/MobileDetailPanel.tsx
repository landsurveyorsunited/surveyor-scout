
import React from 'react';
import { Company, JobWithCompanyInfo, AppEvent, Location } from '../types.ts';
import { formatEventRange } from '../utils/today.ts';
import { haversineDistance } from '../utils/haversine.ts';
import { MapPinIcon, StarIcon, BriefcaseIcon } from './icons.tsx';
import { Sheet } from './ui/Sheet.tsx';
import { useBreakpoint } from '../hooks/useBreakpoint.ts';

type MapItem = 
  | { type: 'company'; data: Company; location: Location; id: string }
  | { type: 'job'; data: JobWithCompanyInfo; location: Location; id: string }
  | { type: 'event'; data: AppEvent; location: Location; id: string };

interface MobileDetailPanelProps {
    item: MapItem | null;
    onClose: () => void;
    onViewFullDetails: () => void;
    userLocation: Location | null;
}

/**
 * Pin preview over the map on phones/tablets: a non-modal bottom sheet, so the map stays usable.
 * Peek shows name, distance and the main action; drag or tap the handle up for the rest.
 */
export const MobileDetailPanel: React.FC<MobileDetailPanelProps> = ({ item, onClose, onViewFullDetails, userLocation }) => {
    const bp = useBreakpoint();
    // Was lg:hidden: desktop shows details in its own side panel instead.
    if (!item || bp === 'desktop') return null;

    let title = '';
    let subtitle = '';
    let meta = '';
    let buttonLabel = 'View Details';
    let icon = null;

    if (item.type === 'company') {
        title = item.data.name;
        subtitle = `${item.data.address.city}, ${item.data.address.state}`;
        meta = item.data.reviewCount > 0 ? `${item.data.rating.toFixed(1)} ★ (${item.data.reviewCount} Reviews)` : 'No reviews yet';
        buttonLabel = 'View Company';
        icon = <StarIcon className="w-5 h-5 text-yellow-400" />;
    } else if (item.type === 'job') {
        title = item.data.title;
        subtitle = item.data.companyName;
        meta = item.data.salaryRange;
        buttonLabel = 'Quick Apply';
        icon = <BriefcaseIcon className="w-5 h-5 text-blue-400" />;
    } else if (item.type === 'event') {
        title = item.data.title;
        subtitle = formatEventRange(item.data);
        meta = item.data.location;
        buttonLabel = 'RSVP';
        icon = <MapPinIcon className="w-5 h-5 text-purple-400" />;
    }

    let distance = '';
    if (userLocation && item.location) {
        const dist = (haversineDistance(userLocation, item.location) * 0.621371).toFixed(1);
        distance = `${dist} mi`;
    }

    return (
        <Sheet
            key={item.id}
            onClose={onClose}
            modal={false}
            snap="peek"
            size="md"
            zIndex={45}
            ariaLabel={title}
            title={
                <div className="flex gap-3 items-center">
                    <div className="bg-gray-800 p-3 rounded-full border border-gray-600 flex-shrink-0">
                        {icon}
                    </div>
                    <div className="flex-grow min-w-0">
                        <h3 className="font-bold text-white text-lg truncate">{title}</h3>
                        {distance && <span className="text-brand-accent text-xs flex items-center gap-1"><MapPinIcon className="w-3 h-3"/> {distance}</span>}
                    </div>
                </div>
            }
            footer={
                <button 
                    onClick={onViewFullDetails}
                    className={`w-full min-h-[48px] text-black font-bold py-3 rounded-lg shadow-lg active:scale-95 transition-all ${item.type === 'company' ? 'btn-gold-shimmer' : 'bg-brand-accent hover:bg-orange-400'}`}
                >
                    {buttonLabel}
                </button>
            }
            bodyClassName="px-4 py-3 space-y-1"
        >
            <p className="text-gray-300 text-sm break-words">{subtitle}</p>
            {meta && <p className="text-xs text-gray-400 break-words">{meta}</p>}
        </Sheet>
    );
};
