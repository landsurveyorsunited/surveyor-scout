
import React from 'react';
import { CubeIcon, PlusIcon, MapIcon, ArrowsExpandIcon } from './icons.tsx';

interface MapControlsProps {
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitAll?: () => void;
  onToggle3D?: () => void;
  onToggleMapType?: () => void;
  onMyLocationClick?: () => void;
  isLocating?: boolean;
  is3D?: boolean;
  mapType?: 'roadmap' | 'satellite' | 'terrain' | 'hybrid';
  className?: string;
}

const MinusIcon = (props: React.SVGProps<SVGSVGElement>) => (
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" {...props}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 12h-15" />
    </svg>
);

export const MapControls: React.FC<MapControlsProps> = ({ 
    onZoomIn, onZoomOut, onFitAll, onToggle3D, onToggleMapType, onMyLocationClick, isLocating, is3D, mapType, className 
}) => {
    return (
        <div className={`corner-clear flex flex-col gap-2 z-20 ${className || 'absolute bottom-24 right-4 lg:bottom-8 lg:right-4'}`}>
            {onMyLocationClick && (
                <button
                    onClick={() => {
                        try {
                            onMyLocationClick?.();
                        } catch (err) {
                            console.error('Error in onMyLocationClick:', err);
                        }
                    }}
                    className={`p-3 rounded-full shadow-lg transition-colors border border-gray-700 bg-gray-900/90 text-blue-400 hover:bg-gray-800 ${isLocating ? 'animate-pulse text-yellow-400' : ''}`}
                    title="Center on My Location"
                    aria-label="Center on My Location"
                >
                    <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                        <path d="M12 8c-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4-1.79-4-4-4zm8.94 3A8.994 8.994 0 0 0 13 3.06V1h-2v2.06A8.994 8.994 0 0 0 3.06 11H1v2h2.06A8.994 8.994 0 0 0 11 20.94V23h2v-2.06A8.994 8.994 0 0 0 20.94 13H23v-2h-2.06zM12 19c-3.87 0-7-3.13-7-7s3.13-7 7-7 7 3.13 7 7-3.13 7-7 7z"/>
                    </svg>
                </button>
            )}

            {onFitAll && (
                <button 
                    onClick={() => {
                        try {
                            onFitAll?.();
                        } catch (err) {
                            console.error('Error in onFitAll:', err);
                        }
                    }}
                    className="p-3 rounded-full shadow-lg transition-colors border border-gray-700 bg-gray-900/90 text-white hover:bg-gray-800"
                    title="Fit All Markers"
                >
                    <ArrowsExpandIcon className="w-5 h-5" />
                </button>
            )}
            
            {onToggleMapType && (
                <button 
                    onClick={() => {
                        try {
                            onToggleMapType?.();
                        } catch (err) {
                            console.error('Error in onToggleMapType:', err);
                        }
                    }}
                    className={`p-3 rounded-full shadow-lg transition-colors border border-gray-700 bg-gray-900/90 text-white hover:bg-gray-800`}
                    title="Toggle Map Type"
                >
                    <MapIcon className={`w-5 h-5 ${mapType === 'satellite' ? 'text-brand-accent' : 'text-gray-300'}`} />
                </button>
            )}
            
            {onToggle3D && (
                <button 
                    onClick={() => {
                        try {
                            onToggle3D?.();
                        } catch (err) {
                            console.error('Error in onToggle3D:', err);
                        }
                    }} 
                    className={`p-3 rounded-full shadow-lg transition-colors border border-gray-700 ${is3D ? 'bg-brand-accent text-black' : 'bg-gray-900/90 text-white hover:bg-gray-800'}`}
                    title="Toggle 3D View"
                >
                    <CubeIcon className="w-5 h-5" />
                </button>
            )}

            <div className="flex flex-col rounded-full shadow-lg border border-gray-700 bg-gray-900/90 overflow-hidden">
                <button 
                    onClick={() => {
                        try {
                            onZoomIn();
                        } catch (err) {
                            console.error('Error in onZoomIn:', err);
                        }
                    }} 
                    className="p-3 text-white hover:bg-gray-800 border-b border-gray-700"
                    title="Zoom In"
                >
                    <PlusIcon className="w-5 h-5" />
                </button>
                <button 
                    onClick={() => {
                        try {
                            onZoomOut();
                        } catch (err) {
                            console.error('Error in onZoomOut:', err);
                        }
                    }} 
                    className="p-3 text-white hover:bg-gray-800"
                    title="Zoom Out"
                >
                    <MinusIcon className="w-5 h-5" />
                </button>
            </div>
        </div>
    );
};
