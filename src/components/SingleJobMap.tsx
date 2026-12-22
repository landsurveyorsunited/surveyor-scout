
import React, { useEffect, useRef, useState } from 'react';
import { ensureGoogleMaps } from '../utils/googleMapsLoader.ts';
import { Location } from '../types.ts';
import { MapControls } from './MapControls.tsx';
import { TopoFallbackMap } from './TopoFallbackMap.tsx';

declare global {
  interface Window {
    google: any;
  }
}

interface SingleJobMapProps {
  location: Location;
}

export const SingleJobMap: React.FC<SingleJobMapProps> = ({ location }) => {
    const mapRef = useRef<HTMLDivElement>(null);
    const mapInstance = useRef<any>(null);
    const [mapReady, setMapReady] = useState(false);
    const markerInstance = useRef<any>(null);
    const [useTopo, setUseTopo] = useState(false);

    const handleZoom = (direction: 'in' | 'out') => {
        if (mapInstance.current) {
            const currentZoom = mapInstance.current.getZoom();
            mapInstance.current.setZoom(direction === 'in' ? currentZoom + 1 : currentZoom - 1);
        }
    };

    useEffect(() => {
        let active = true;
        ensureGoogleMaps().then(() => {
            if (!active || !mapRef.current || mapInstance.current) return;
            {
            const map = new window.google.maps.Map(mapRef.current, {
                center: location,
                zoom: 14,
                mapId: 'SURVEYOR_SCOUT_SINGLE_JOB_MAP',
                mapTypeId: 'hybrid',
                tilt: 45,
                disableDefaultUI: true,
                zoomControl: false,
            });
            mapInstance.current = map;
            setMapReady(true);
            }
        }).catch((e) => { console.warn('Job map could not load, using OpenTopoMap:', e); if (active) setUseTopo(true); });
        return () => { active = false; };
    }, []); // Only run once on mount

    useEffect(() => {
        if (mapInstance.current && window.google) {
            // Pan to new location if it changes
            mapInstance.current.panTo(location);
            
            // Clear old marker
            if (markerInstance.current) {
                markerInstance.current.map = null;
            }

            // Add new marker
            const markerElement = document.createElement('div');
            markerElement.className = `h-8 w-8 text-brand-accent`;
            markerElement.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path fill-rule="evenodd" d="M11.54 22.351l.07.04.028.016a.76.76 0 00.723 0l.028-.015.071-.041a16.975 16.975 0 005.16-4.057l-1.18-1.18a15.475 15.475 0 01-4.04 3.064.75.75 0 01-.84.002 15.475 15.475 0 01-4.04-3.064l-1.18 1.18a16.975 16.975 0 005.16 4.057zM12 1.5a6.75 6.75 0 00-6.75 6.75c0 3.866 4.12 9.47 6.135 11.186a.75.75 0 001.23 0C14.63 17.72 18.75 12.116 18.75 8.25A6.75 6.75 0 0012 1.5zm0 9a2.25 2.25 0 100-4.5 2.25 2.5 0 000 4.5z" clip-rule="evenodd" /></svg>`;

            const marker = new window.google.maps.marker.AdvancedMarkerElement({
                position: location,
                map: mapInstance.current,
                content: markerElement,
            });
            markerInstance.current = marker;
        }
    }, [location, mapReady]);

    return (
        <div className="w-full h-full relative">
            <div ref={mapRef} className="w-full h-full" />
            {useTopo ? (
                <div className="absolute inset-0">
                    <TopoFallbackMap points={[{ id: 'job', lat: Number(location.lat), lng: Number(location.lng), label: 'Job location' }]} center={location} zoom={14} />
                </div>
            ) : (
                <MapControls 
                    onZoomIn={() => handleZoom('in')}
                    onZoomOut={() => handleZoom('out')}
                    className="absolute bottom-4 right-4"
                />
            )}
        </div>
    );
};
