
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { JobWithCompanyInfo, Location } from '../types.ts';
import { MapControls } from './MapControls.tsx';
import { TopoFallbackMap } from './TopoFallbackMap.tsx';
import { useLibreMap } from '../hooks/useLibreMap.ts';
import { esc } from '../utils/libreMap.ts';

interface Cluster {
  id: string;
  location: Location;
  count: number;
  jobs: JobWithCompanyInfo[];
}

interface JobMapProps {
  jobs: JobWithCompanyInfo[];
  hoveredJobId: string | null;
  selectedJobId?: string | null;
  onJobSelect: (job: JobWithCompanyInfo | null) => void;
  onJobHover: (jobId: string | null) => void;
  center: Location;
  zoom: number;
  userLocation?: Location | null;
  onToggleMobileView?: () => void;
  onMyLocationClick?: () => void;
  isLocating?: boolean;
}

const distanceInDegrees = (p1: Location, p2: Location) => {
    return Math.sqrt(Math.pow(p1.lat - p2.lat, 2) + Math.pow(p1.lng - p2.lng, 2));
};

const getClusterRadiusForZoom = (zoom: number): number => {
    if (zoom <= 4) return 3.0; 
    if (zoom <= 6) return 1.5; 
    if (zoom <= 8) return 0.8;
    if (zoom <= 10) return 0.4; 
    if (zoom <= 12) return 0.1; 
    if (zoom <= 14) return 0.02;
    if (zoom <= 16) return 0.005;
    return 0.0001;
};

const clusterJobs = (jobs: JobWithCompanyInfo[], zoom: number): (Cluster | JobWithCompanyInfo)[] => {
    const radius = getClusterRadiusForZoom(zoom);
    const clusters: Cluster[] = [];

    for (const job of jobs) {
        let addedToCluster = false;
        for (const cluster of clusters) {
            if (distanceInDegrees(job.companyLocation, cluster.location) < radius) {
                const totalLat = cluster.jobs.reduce((sum, j) => sum + j.companyLocation.lat, 0) + job.companyLocation.lat;
                const totalLng = cluster.jobs.reduce((sum, j) => sum + j.companyLocation.lng, 0) + job.companyLocation.lng;
                cluster.count++;
                cluster.jobs.push(job);
                cluster.location = { lat: totalLat / cluster.count, lng: totalLng / cluster.count };
                addedToCluster = true;
                break;
            }
        }
        if (!addedToCluster) {
            clusters.push({
                id: `cluster-${job.id}`,
                location: { ...job.companyLocation },
                count: 1,
                jobs: [job],
            });
        }
    }

    const result: (Cluster | JobWithCompanyInfo)[] = [];
    clusters.forEach(cluster => {
        if (cluster.count > 1) result.push(cluster);
        else result.push(cluster.jobs[0]);
    });
    return result;
};

export const JobMap: React.FC<JobMapProps> = ({ jobs, hoveredJobId, selectedJobId, onJobSelect, onJobHover, center, zoom }) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const markersRef = useRef<{ [key: string]: { marker: any; el: HTMLElement; wrap: HTMLElement } }>({});
    const popupRef = useRef<any>(null);
    const [currentClusters, setCurrentClusters] = useState<(Cluster | JobWithCompanyInfo)[]>([]);
    const handlers = useRef({ onJobSelect, onJobHover });
    useEffect(() => { handlers.current = { onJobSelect, onJobHover }; }, [onJobSelect, onJobHover]);

    const { mapRef, libRef, ready, failed, base, setBase, is3D, toggle3D, zoomBy, fitTo } = useLibreMap(containerRef, { center, zoom });

    const updateClusters = useCallback(() => {
        const map = mapRef.current;
        if (!map) return;
        const bounds = map.getBounds();
        const visibleJobs = jobs.filter(j => Number.isFinite(j.companyLocation?.lat) && bounds.contains([j.companyLocation.lng, j.companyLocation.lat]));
        const next = clusterJobs(visibleJobs, Math.round(map.getZoom()));
        setCurrentClusters(previous => (
            previous.length === next.length && previous.every((item, index) => {
                const candidate = next[index];
                if ('jobs' in item && 'jobs' in candidate) {
                    return item.jobs.length === candidate.jobs.length && item.jobs.every((job, jobIndex) => job === candidate.jobs[jobIndex]);
                }
                return item === candidate;
            }) ? previous : next
        ));
    }, [jobs, mapRef]);

    // Recluster after every move; clicking empty map clears the selection.
    useEffect(() => {
        const map = mapRef.current;
        if (!ready || !map) return;
        const onClick = () => { popupRef.current?.remove(); handlers.current.onJobSelect(null); };
        const onZoomStart = () => popupRef.current?.remove();
        map.on('moveend', updateClusters);
        map.on('click', onClick);
        map.on('zoomstart', onZoomStart);
        updateClusters();
        return () => { map.off('moveend', updateClusters); map.off('click', onClick); map.off('zoomstart', onZoomStart); };
    }, [ready, updateClusters, mapRef]);

    // Follow the camera the page asks for (search, "near me", selected job).
    useEffect(() => {
        const map = mapRef.current;
        if (!ready || !map) return;
        const c = map.getCenter();
        if (Math.abs(c.lat - center.lat) > 1e-6 || Math.abs(c.lng - center.lng) > 1e-6 || Math.round(map.getZoom()) !== zoom) {
            map.flyTo({ center: [center.lng, center.lat], zoom, duration: 1200, essential: true });
        }
    }, [center.lat, center.lng, zoom, ready, mapRef]);

    const openPopup = (lngLat: [number, number], content: HTMLElement) => {
        const lib = libRef.current, map = mapRef.current;
        if (!lib || !map) return;
        popupRef.current?.remove();
        popupRef.current = new lib.Popup({ offset: 24, className: 'job-popup', maxWidth: '300px', focusAfterOpen: false })
            .setLngLat(lngLat).setDOMContent(content).addTo(map);
    };

    useEffect(() => {
        const map = mapRef.current, lib = libRef.current;
        if (!ready || !map || !lib) return;
        Object.values(markersRef.current).forEach(m => m.marker.remove());
        markersRef.current = {};

        currentClusters.forEach(item => {
            if ('count' in item && item.count > 1) {
                const cluster = item as Cluster;
                const sortedJobs = [...cluster.jobs].sort((a, b) => (b.relevanceScore || 0) - (a.relevanceScore || 0));
                const topJob = sortedJobs[0];
                const el = document.createElement('div');
                if ((topJob.relevanceScore || 0) > 20) {
                    el.className = 'cluster-marker cluster-relevant-pill';
                    el.innerHTML = `<div class="cluster-count-badge">${cluster.count}</div><div class="cluster-text-content"><div class="top-job-title">${esc(topJob.title)}</div><div class="top-job-company">${esc(topJob.companyName)}</div></div>`;
                    el.title = `${cluster.count} jobs. Top match: ${topJob.title}`;
                } else {
                    const avg = cluster.jobs.reduce((sum, job) => sum + (job.companyRating || 0), 0) / cluster.count;
                    const size = cluster.count >= 25 ? 'cluster-marker-large' : cluster.count >= 10 ? 'cluster-marker-medium' : 'cluster-marker-small';
                    const rating = avg >= 4.5 ? 'cluster-rating-high' : avg >= 4.0 ? 'cluster-rating-mid' : 'cluster-rating-low';
                    el.className = `cluster-marker ${size} ${rating}`;
                    el.innerHTML = `<span>${cluster.count}</span>`;
                    el.title = `${cluster.count} jobs`;
                }
                const lngLat: [number, number] = [cluster.location.lng, cluster.location.lat];
                const wrap = document.createElement('div');
                wrap.appendChild(el);
                const marker = new lib.Marker({ element: wrap }).setLngLat(lngLat).addTo(map);
                el.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const z = map.getZoom();
                    if (z >= 16) {
                        const div = document.createElement('div');
                        div.className = 'infobubble-content cluster-list-bubble';
                        div.innerHTML = `<div class="bubble-header"><h3>${cluster.count} Jobs Here</h3><p>Select one to Quick Apply</p></div><div class="cluster-list-scroll">${sortedJobs.map(job => `
                            <div class="cluster-list-item" data-id="${esc(job.id)}">
                                <div class="item-name">${esc(job.title)} ${(job.relevanceScore || 0) > 20 ? '<span style="color:#FF9900;">★</span>' : ''}</div>
                                <div class="item-rating">${esc(job.companyName)}</div>
                            </div>`).join('')}</div>`;
                        div.querySelectorAll<HTMLElement>('.cluster-list-item').forEach(row => {
                            row.onclick = (evt) => { evt.stopPropagation(); const job = cluster.jobs.find(j => j.id === row.dataset.id); if (job) handlers.current.onJobSelect(job); };
                        });
                        openPopup(lngLat, div);
                    } else {
                        map.flyTo({ center: lngLat, zoom: Math.min(18, z + 3), duration: 900 });
                        handlers.current.onJobHover(topJob.id);
                    }
                });
                markersRef.current[cluster.id] = { marker, el, wrap };
            } else {
                const job = item as JobWithCompanyInfo;
                const el = document.createElement('div');
                el.className = 'job-map-marker-container';
                el.title = job.title;
                el.innerHTML = `
                    <div class="marker-info-wrapper"><div class="marker-info"><div class="marker-name">${esc(job.title)}</div><div class="marker-address">${esc(job.companyName)}</div></div></div>
                    <div class="job-map-marker-icon"><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M20.25 14.15v4.075c0 1.313-.972 2.4-2.227 2.525a17.96 17.96 0 01-4.025.15A17.96 17.96 0 019 20.85a17.96 17.96 0 01-4.025-.15C3.723 20.525 2.75 19.525 2.75 18.225V14.15M3 10.152V7.125A2.125 2.125 0 015.125 5h13.75A2.125 2.125 0 0121 7.125v3.027m-18 3.027h18"></path></svg></div>`;
                const lngLat: [number, number] = [job.companyLocation.lng, job.companyLocation.lat];
                const wrap = document.createElement('div');
                wrap.appendChild(el);
                const marker = new lib.Marker({ element: wrap, anchor: 'bottom' }).setLngLat(lngLat).addTo(map);
                el.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const div = document.createElement('div');
                    div.className = 'infobubble-content';
                    div.innerHTML = `<div class="bubble-header"><h3>${esc(job.title)}</h3><p>${esc(job.companyName)}</p></div>
                        <div class="bubble-tags" style="margin-top:8px;">${[job.employmentType, job.salaryRange].filter(Boolean).map(t => `<span>${esc(t)}</span>`).join('')}</div>
                        <button class="bubble-btn btn-gold-3d">Quick Apply</button>`;
                    (div.querySelector('.bubble-btn') as HTMLElement).onclick = (evt) => { evt.stopPropagation(); handlers.current.onJobSelect(job); };
                    openPopup(lngLat, div);
                });
                el.addEventListener('mouseenter', () => handlers.current.onJobHover(job.id));
                el.addEventListener('mouseleave', () => handlers.current.onJobHover(null));
                markersRef.current[job.id] = { marker, el, wrap };
            }
        });
    }, [currentClusters, ready, mapRef, libRef]);

    useEffect(() => {
        Object.values(markersRef.current).forEach(({ el, wrap }) => { el.classList.remove('hovered', 'selected'); wrap.style.zIndex = '1'; });
        const h = hoveredJobId && markersRef.current[hoveredJobId];
        if (h) { h.el.classList.add('hovered'); h.wrap.style.zIndex = '100'; }
        const s = selectedJobId && markersRef.current[selectedJobId];
        if (s) { s.el.classList.add('selected'); s.wrap.style.zIndex = '200'; }
    }, [hoveredJobId, selectedJobId, currentClusters, ready]);

    const handleFitAll = useCallback(() => fitTo(jobs.map(j => j.companyLocation)), [jobs, fitTo]);

    return (
        <div className="w-full h-full bg-gray-900 relative">
            <style>{`
                @keyframes marker-bounce {
                    0%, 100% { transform: translateY(0); }
                    50% { transform: translateY(-10px); }
                }
                .job-map-marker-container { position: relative; display: flex; flex-direction: column; align-items: center; cursor: pointer; transition: transform 0.2s ease-out; pointer-events: auto; }
                .job-map-marker-container:hover .job-map-marker-icon { animation: marker-bounce 0.5s ease-in-out infinite; }
                .job-map-marker-container.hovered { transform: scale(1.2); z-index: 20; }
                .job-map-marker-container.selected { transform: scale(1.4); z-index: 30; }
                .job-map-marker-container.selected .job-map-marker-icon { border-color: #fff; background: #FF9900; color: #000; box-shadow: 0 0 15px #FF9900; }
                .job-map-marker-icon { display:flex; align-items:center; justify-content:center; width: 36px; height: 36px; border-radius: 50%; background: #1F2937; border: 2px solid #ff9900; color: #ff9900; box-shadow: 0 2px 10px rgba(0,0,0,0.5); transition: all 0.2s; }
                .job-map-marker-icon svg { width: 20px; height: 20px; }
                .marker-info-wrapper { position: absolute; bottom: 40px; display: flex; justify-content: center; }
                .marker-info { background: rgba(255, 255, 255, 0.9); color: #111827; padding: 4px 8px; border-radius: 6px; box-shadow: 0 1px 5px rgba(0,0,0,0.4); font-size: 12px; font-weight: 600; text-align: center; white-space: nowrap; opacity: 0; transform: translateY(8px); transition: opacity 0.2s ease-out, transform 0.2s ease-out; pointer-events: none; }
                .job-map-marker-container.hovered .marker-info { opacity: 1; transform: translateY(0); }
                .marker-name { color: #000; } .marker-address { font-size: 10px; color: #4B5563; }
                
                /* Standard Cluster Styles */
                .cluster-marker { display: flex; justify-content: center; align-items: center; border-radius: 50%; color: white; font-weight: bold; font-size: 14px; cursor: pointer; box-shadow: 0 4px 12px rgba(0,0,0,0.6); transition: transform 0.2s ease-out; backdrop-filter: blur(5px); pointer-events: auto; }
                .cluster-marker:hover { transform: scale(1.1); }
                .cluster-marker-small { width: 40px; height: 40px; }
                .cluster-marker-medium { width: 50px; height: 50px; font-size: 16px; }
                .cluster-marker-large { width: 60px; height: 60px; font-size: 18px; }

                .cluster-rating-low { background: rgba(37, 99, 235, 0.8); border: 2px solid rgba(96, 165, 250, 0.9); }
                .cluster-rating-mid { background: rgba(255, 153, 0, 0.8); border: 2px solid rgba(255, 178, 51, 0.9); }
                .cluster-rating-high { background: rgba(234, 179, 8, 0.8); border: 2px solid rgba(250, 204, 21, 0.9); }

                /* NEW: Relevant Cluster Pill Styles */
                .cluster-relevant-pill {
                    display: flex;
                    align-items: center;
                    border-radius: 24px;
                    padding: 4px 8px 4px 4px;
                    background: rgba(31, 41, 55, 0.95);
                    border: 2px solid #FF9900;
                    box-shadow: 0 4px 15px rgba(0,0,0,0.5);
                    min-width: 140px;
                    max-width: 220px;
                    backdrop-filter: blur(8px);
                    transition: transform 0.2s;
                }
                .cluster-relevant-pill:hover { transform: scale(1.05); z-index: 50; }
                .cluster-count-badge {
                    background: #FF9900;
                    color: black;
                    font-weight: bold;
                    border-radius: 50%;
                    width: 28px;
                    height: 28px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    margin-right: 8px;
                    font-size: 12px;
                    flex-shrink: 0;
                }
                .cluster-text-content {
                    display: flex;
                    flex-direction: column;
                    overflow: hidden;
                    text-align: left;
                }
                .top-job-title {
                    color: white;
                    font-size: 11px;
                    font-weight: 700;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .top-job-company {
                    color: #9CA3AF;
                    font-size: 9px;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }

                /* MapLibre popup: let the bubble provide the look */
                .job-popup .maplibregl-popup-content { background: transparent; box-shadow: none; padding: 0; }
                .job-popup .maplibregl-popup-tip { border-top-color: #1F2937; border-bottom-color: #1F2937; }
                .job-popup .maplibregl-popup-close-button { color: #fff; font-size: 18px; right: 6px; top: 4px; z-index: 2; }
                .maplibregl-ctrl-attrib { font-size: 10px; }
                .infobubble-content {
                    background: linear-gradient(135deg, rgba(31, 41, 55, 0.95), rgba(17, 24, 39, 0.98));
                    backdrop-filter: blur(12px);
                    border: 1px solid rgba(255, 255, 255, 0.1);
                    border-radius: 12px;
                    padding: 16px;
                    min-width: 240px;
                    max-width: 280px;
                    color: white;
                    font-family: 'Inter', sans-serif;
                    box-shadow: 0 10px 25px rgba(0,0,0,0.5);
                }
                .bubble-header h3 { font-size: 16px; font-weight: 700; margin: 0; color: white; }
                .bubble-header p { font-size: 12px; color: #9CA3AF; margin: 2px 0 8px 0; }
                .bubble-tags { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 12px; }
                .bubble-tags span { background: rgba(255, 255, 255, 0.1); padding: 2px 6px; border-radius: 4px; font-size: 10px; color: #E5E7EB; }
                .bubble-btn { width: 100%; background: linear-gradient(90deg, #ff9900, #ffb347); border: none; border-radius: 6px; padding: 8px 0; color: black; font-weight: 700; font-size: 13px; cursor: pointer; transition: all 0.2s; }
                .bubble-btn:hover { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(255, 153, 0, 0.3); }

                .cluster-list-bubble { padding: 0; min-width: 260px; overflow: hidden; }
                .cluster-list-bubble .bubble-header { padding: 12px 16px; background: rgba(255,255,255,0.05); border-bottom: 1px solid rgba(255,255,255,0.1); }
                .cluster-list-scroll { max-height: 200px; overflow-y: auto; padding: 8px; }
                .cluster-list-item { display: flex; justify-content: space-between; align-items: center; padding: 8px 12px; border-radius: 6px; cursor: pointer; transition: background 0.2s; }
                .cluster-list-item:hover { background: rgba(255, 153, 0, 0.15); }
                .cluster-list-item .item-name { font-size: 13px; font-weight: 600; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 160px; }
                .cluster-list-item .item-rating { font-size: 11px; color: #aaa; }
            `}</style>
            <div ref={containerRef} className="w-full h-full" />

            {failed && (
                <div className="absolute inset-0 z-40">
                    <TopoFallbackMap
                        points={jobs.map(j => ({ id: j.id, lat: Number(j.companyLocation?.lat), lng: Number(j.companyLocation?.lng), label: `${j.title} · ${j.companyName}` }))}
                        center={center}
                        zoom={zoom}
                        selectedId={selectedJobId}
                        onSelect={(id) => handlers.current.onJobSelect(jobs.find(j => j.id === id) || null)}
                    />
                </div>
            )}

            {!ready && !failed && (
                <div className="absolute inset-0 flex items-center justify-center bg-gray-900 text-white z-50">
                    <div className="text-center p-6 bg-gray-800 rounded-xl border border-gray-700 shadow-2xl">
                        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-brand-accent mx-auto mb-4"></div>
                        <p className="text-lg font-medium">Loading Job Map...</p>
                    </div>
                </div>
            )}

            {!failed && <MapControls
                onZoomIn={() => zoomBy(1)}
                onZoomOut={() => zoomBy(-1)}
                onFitAll={handleFitAll}
                onToggle3D={toggle3D}
                onToggleMapType={() => setBase(base === 'satellite' ? 'roadmap' : base === 'roadmap' ? 'topo' : 'satellite')}
                is3D={is3D}
                mapType={base === 'satellite' ? 'satellite' : 'roadmap'}
            />}
        </div>
    );
};
