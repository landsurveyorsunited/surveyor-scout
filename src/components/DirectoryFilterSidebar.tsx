import React, { useMemo, useState } from 'react';
import { Company } from '../types.ts';
import { US_STATES, matchesStateFilter, normalizeStateToAbbr } from '../utils/usStates.ts';
import { StarIcon, XIcon } from './icons.tsx';
import { StateFlag } from './StateFlag.tsx';
import { ChevronsLeft, ChevronsRight, SlidersHorizontal } from 'lucide-react';

interface DirectoryFilterSidebarProps {
  /** All directory companies (prior to applying state/cert/rating/etc. filters) for live facet counts */
  allDirectoryCompanies: Company[];
  /** Real-time count of currently matched companies after all filters */
  filteredCount: number;
  stateFilter: string;
  onStateFilterChange: (state: string) => void;
  cityFilter: string;
  onCityFilterChange: (city: string) => void;
  certificationFilter: string;
  onCertificationFilterChange: (cert: string) => void;
  allCertifications: string[];
  ratingFilter: number;
  onRatingFilterChange: (rating: number) => void;
  servicesFilter: string;
  onServicesFilterChange: (service: string) => void;
  experienceFilter: string;
  onExperienceFilterChange: (exp: string) => void;
  hiringFilter: 'all' | 'hiring' | 'not-hiring';
  onHiringFilterChange: (status: 'all' | 'hiring' | 'not-hiring') => void;
  showFavoritesOnly: boolean;
  onShowFavoritesChange: (show: boolean) => void;
  favoriteCount: number;
  onResetAll: () => void;
  isOpen: boolean;
  onCloseMobile: () => void;
  /** Opens the sidebar again from the collapsed rail (desktop). */
  onOpen?: () => void;
}

const LICENSE_TYPES: Array<{ value: string; shortLabel: string; aliases: string[] }> = [
  {
    value: 'Professional Land Surveyor (PLS)',
    shortLabel: 'PLS — Professional Land Surveyor',
    aliases: ['pls', 'professional land surveyor'],
  },
  {
    value: 'Registered Professional Land Surveyor (RPLS)',
    shortLabel: 'RPLS — Registered Professional',
    aliases: ['rpls', 'registered professional land surveyor'],
  },
  {
    value: 'Certified Federal Surveyor (CFedS)',
    shortLabel: 'CFedS — Federal Surveyor',
    aliases: ['cfeds', 'certified federal surveyor'],
  },
  {
    value: 'FAA Part 107 Remote Pilot',
    shortLabel: 'FAA Part 107 — Drone / UAS',
    aliases: ['part 107', 'faa', 'remote pilot'],
  },
  {
    value: 'Certified Survey Technician (CST)',
    shortLabel: 'CST — Survey Technician',
    aliases: ['cst', 'certified survey technician'],
  },
  {
    value: 'GIS Professional (GISP)',
    shortLabel: 'GISP — GIS Professional',
    aliases: ['gisp', 'gis professional'],
  },
];

const RATING_TIERS = [
  { value: 0, label: 'Any rating', stars: 0 },
  { value: 4.5, label: '4.5 & up', stars: 5 },
  { value: 4, label: '4.0 & up', stars: 4 },
  { value: 3.5, label: '3.5 & up', stars: 4 },
  { value: 3, label: '3.0 & up', stars: 3 },
];

const SERVICE_OPTIONS = [
  'Boundary Surveys',
  'Topographic Surveys',
  'ALTA/NSPS Land Title Surveys',
  'Construction Staking',
  'Drone/UAS Mapping',
  'Subdivision Planning',
  'FEMA Elevation Certificates',
  'Hydrographic',
  'Geodetic',
  'GPS / GIS',
  'As-Built Surveys',
];

const matchesLicenseType = (company: Company, certValue: string, aliases?: string[]): boolean => {
  if (!certValue || certValue === 'all') return true;
  const allCreds = [...(company.certifications || []), ...(company.licenses || [])];
  const targetLower = certValue.toLowerCase();
  const tokens = aliases || [targetLower];
  return allCreds.some((c) => {
    const lower = c.toLowerCase();
    return lower.includes(targetLower) || tokens.some((t) => lower.includes(t));
  });
};

const matchesService = (company: Company, servicesFilter: string): boolean => {
  if (!servicesFilter || servicesFilter === 'all') return true;
  const fLower = servicesFilter.toLowerCase();
  return [...company.services, ...(company.specialization || [])].some((s) => {
    const sLower = s.toLowerCase();
    if (sLower.includes(fLower)) return true;
    if (fLower.includes('boundary') && sLower.includes('boundar')) return true;
    if (fLower.includes('topographic') && (sLower.includes('topograph') || sLower.includes('topo'))) return true;
    if (fLower.includes('alta') && sLower.includes('alta')) return true;
    if (fLower.includes('drone') && (sLower.includes('drone') || sLower.includes('uas') || sLower.includes('photogramm'))) return true;
    if (fLower.includes('construction') && sLower.includes('construct')) return true;
    if (fLower.includes('fema') && (sLower.includes('fema') || sLower.includes('elevation'))) return true;
    if (fLower.includes('gps') && (sLower.includes('gps') || sLower.includes('gnss') || sLower.includes('gis'))) return true;
    if (fLower.includes('geodetic') && sLower.includes('geodet')) return true;
    if (fLower.includes('hydrographic') && sLower.includes('hydro')) return true;
    if (fLower.includes('as-built') && sLower.includes('built')) return true;
    return false;
  });
};

export const DirectoryFilterSidebar: React.FC<DirectoryFilterSidebarProps> = ({
  allDirectoryCompanies,
  filteredCount,
  stateFilter,
  onStateFilterChange,
  cityFilter,
  onCityFilterChange,
  certificationFilter,
  onCertificationFilterChange,
  allCertifications,
  ratingFilter,
  onRatingFilterChange,
  servicesFilter,
  onServicesFilterChange,
  experienceFilter,
  onExperienceFilterChange,
  hiringFilter,
  onHiringFilterChange,
  showFavoritesOnly,
  onShowFavoritesChange,
  favoriteCount,
  onResetAll,
  isOpen,
  onCloseMobile,
  onOpen,
}) => {
  const [showMoreOptions, setShowMoreOptions] = useState(false);

  const activeFilterCount = [
    stateFilter !== 'all',
    Boolean(cityFilter.trim()),
    certificationFilter !== 'all',
    ratingFilter > 0,
    servicesFilter !== 'all',
    experienceFilter !== 'all',
    hiringFilter !== 'all',
    showFavoritesOnly,
  ].filter(Boolean).length;

  // Cross-filtered live counts: each facet reflects all OTHER active filters
  const stateCounts = useMemo(() => {
    const map = new Map<string, number>();
    const pool = allDirectoryCompanies.filter(
      (c) =>
        matchesLicenseType(c, certificationFilter) &&
        (ratingFilter > 0 ? c.rating >= ratingFilter : true) &&
        matchesService(c, servicesFilter)
    );
    pool.forEach((c) => {
      const abbr = normalizeStateToAbbr(c.address?.state || '');
      if (abbr) map.set(abbr, (map.get(abbr) || 0) + 1);
    });
    return map;
  }, [allDirectoryCompanies, certificationFilter, ratingFilter, servicesFilter]);

  const topStates = useMemo(() => {
    return US_STATES.map((st) => ({ ...st, count: stateCounts.get(st.abbr) || 0 }))
      .filter((st) => st.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [stateCounts]);

  const licenseCounts = useMemo(() => {
    const pool = allDirectoryCompanies.filter(
      (c) =>
        matchesStateFilter(c.address?.state || '', stateFilter) &&
        (ratingFilter > 0 ? c.rating >= ratingFilter : true) &&
        matchesService(c, servicesFilter)
    );
    const counts: Record<string, number> = { all: pool.length };
    LICENSE_TYPES.forEach((lic) => {
      counts[lic.value] = pool.filter((c) => matchesLicenseType(c, lic.value, lic.aliases)).length;
    });
    return counts;
  }, [allDirectoryCompanies, stateFilter, ratingFilter, servicesFilter]);

  const ratingCounts = useMemo(() => {
    const pool = allDirectoryCompanies.filter(
      (c) =>
        matchesStateFilter(c.address?.state || '', stateFilter) &&
        matchesLicenseType(c, certificationFilter) &&
        matchesService(c, servicesFilter)
    );
    const counts: Record<number, number> = { 0: pool.length };
    [4.5, 4, 3.5, 3].forEach((min) => {
      counts[min] = pool.filter((c) => c.rating >= min).length;
    });
    return counts;
  }, [allDirectoryCompanies, stateFilter, certificationFilter, servicesFilter]);

  const extraCertifications = useMemo(() => {
    const known = new Set(LICENSE_TYPES.map((l) => l.value.toLowerCase()));
    return allCertifications.filter((c) => !known.has(c.toLowerCase()));
  }, [allCertifications]);

  const sidebarContent = (
    <div className="h-full flex flex-col bg-brand-secondary text-gray-100 select-none">
      {/* Live Result Count Header */}
      <div className="px-4 py-3.5 border-b border-gray-800 flex items-start justify-between gap-2 shrink-0">
        <div aria-live="polite" className="min-w-0">
          <div className="flex items-baseline gap-1.5">
            <span className="text-xl font-black text-white tabular-nums leading-none">
              {filteredCount.toLocaleString()}
            </span>
            <span className="text-xs font-medium text-gray-400 tabular-nums">
              {filteredCount === 1 ? 'surveyor' : 'surveyors'}
            </span>
          </div>
          <p className="text-xs text-gray-400 mt-1 tabular-nums">
            of {allDirectoryCompanies.length.toLocaleString()} directory firms
            {activeFilterCount > 0 ? ` · ${activeFilterCount} active` : ''}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={onResetAll}
              className="h-8 px-2.5 rounded-lg text-xs font-semibold text-brand-accent hover:bg-gray-800 transition-colors whitespace-nowrap"
            >
              Reset
            </button>
          )}
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden w-8 h-8 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 flex items-center justify-center transition-colors"
            aria-label="Close filters"
          >
            <XIcon className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            className="hidden lg:flex w-8 h-8 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 items-center justify-center transition-colors"
            aria-label="Collapse filters"
            title="Collapse filters"
          >
            <ChevronsLeft className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Filter Sections */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
        {/* 1. State Filter */}
        <section aria-labelledby="filter-state-heading" className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 id="filter-state-heading" className="text-xs font-bold text-gray-300 tracking-wide">
              State
            </h3>
            {stateFilter !== 'all' && (
              <button
                type="button"
                onClick={() => onStateFilterChange('all')}
                className="text-xs font-semibold text-brand-accent hover:underline"
              >
                Clear
              </button>
            )}
          </div>

          <select
            aria-label="Filter surveyors by state"
            value={stateFilter}
            onChange={(e) => onStateFilterChange(e.target.value)}
            className="w-full h-9 rounded-lg bg-gray-900 border border-gray-700 focus:border-brand-accent focus:outline-none px-2.5 text-xs text-white"
          >
            <option value="all">All States ({allDirectoryCompanies.length})</option>
            {US_STATES.map((st) => {
              const count = stateCounts.get(st.abbr) || 0;
              return (
                <option key={st.abbr} value={st.abbr}>
                  {st.name} ({st.abbr}) — {count}
                </option>
              );
            })}
          </select>

          {topStates.length > 0 && (
            <div className="space-y-1 pt-0.5">
              {topStates.map((st) => {
                const isSelected = stateFilter === st.abbr;
                return (
                  <button
                    key={st.abbr}
                    type="button"
                    onClick={() => onStateFilterChange(isSelected ? 'all' : st.abbr)}
                    className={`w-full h-8 px-2.5 rounded-lg text-xs flex items-center justify-between transition-colors ${
                      isSelected
                        ? 'bg-brand-accent/15 text-brand-accent font-semibold'
                        : 'text-gray-300 hover:bg-gray-800/80 hover:text-white'
                    }`}
                  >
                    <span className="truncate flex items-center gap-2">
                      <StateFlag state={st.abbr} />
                      {st.name}
                    </span>
                    <span className="text-xs tabular-nums text-gray-400">{st.count}</span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <div className="border-t border-gray-800" />

        {/* 2. License & Certification Type */}
        <section aria-labelledby="filter-license-heading" className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 id="filter-license-heading" className="text-xs font-bold text-gray-300 tracking-wide">
              License &amp; Certification
            </h3>
            {certificationFilter !== 'all' && (
              <button
                type="button"
                onClick={() => onCertificationFilterChange('all')}
                className="text-xs font-semibold text-brand-accent hover:underline"
              >
                Clear
              </button>
            )}
          </div>

          <div className="space-y-1" role="radiogroup" aria-label="License certification type">
            <button
              type="button"
              role="radio"
              aria-checked={certificationFilter === 'all'}
              onClick={() => onCertificationFilterChange('all')}
              className={`w-full min-h-[34px] px-2.5 py-1.5 rounded-lg text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                certificationFilter === 'all'
                  ? 'bg-brand-accent/15 text-brand-accent font-semibold'
                  : 'text-gray-300 hover:bg-gray-800/80 hover:text-white'
              }`}
            >
              <span className="truncate">All Licenses</span>
              <span className="text-xs tabular-nums text-gray-400 shrink-0">
                {licenseCounts.all ?? 0}
              </span>
            </button>

            {LICENSE_TYPES.map((lic) => {
              const isSelected = certificationFilter === lic.value;
              const count = licenseCounts[lic.value] ?? 0;
              return (
                <button
                  key={lic.value}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => onCertificationFilterChange(isSelected ? 'all' : lic.value)}
                  className={`w-full min-h-[34px] px-2.5 py-1.5 rounded-lg text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                    isSelected
                      ? 'bg-brand-accent/15 text-brand-accent font-semibold'
                      : 'text-gray-300 hover:bg-gray-800/80 hover:text-white'
                  }`}
                >
                  <span className="truncate">{lic.shortLabel}</span>
                  <span className="text-xs tabular-nums text-gray-400 shrink-0">{count}</span>
                </button>
              );
            })}
          </div>

          {extraCertifications.length > 0 && (
            <select
              aria-label="Other certifications"
              value={extraCertifications.includes(certificationFilter) ? certificationFilter : 'all'}
              onChange={(e) => onCertificationFilterChange(e.target.value)}
              className="w-full h-9 rounded-lg bg-gray-900 border border-gray-700 focus:border-brand-accent focus:outline-none px-2.5 text-xs text-gray-200 mt-1.5"
            >
              <option value="all">Other certifications...</option>
              {extraCertifications.map((cert) => (
                <option key={cert} value={cert}>
                  {cert}
                </option>
              ))}
            </select>
          )}
        </section>

        <div className="border-t border-gray-800" />

        {/* 3. Star Rating Filter */}
        <section aria-labelledby="filter-rating-heading" className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 id="filter-rating-heading" className="text-xs font-bold text-gray-300 tracking-wide">
              Star Rating
            </h3>
            {ratingFilter > 0 && (
              <button
                type="button"
                onClick={() => onRatingFilterChange(0)}
                className="text-xs font-semibold text-brand-accent hover:underline"
              >
                Clear
              </button>
            )}
          </div>

          <div className="space-y-1" role="radiogroup" aria-label="Minimum star rating">
            {RATING_TIERS.map((tier) => {
              const isSelected = ratingFilter === tier.value;
              const count = ratingCounts[tier.value] ?? 0;
              return (
                <button
                  key={tier.value}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => onRatingFilterChange(isSelected && tier.value > 0 ? 0 : tier.value)}
                  className={`w-full min-h-[34px] px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between gap-2 transition-colors ${
                    isSelected
                      ? 'bg-brand-accent/15 text-brand-accent font-semibold'
                      : 'text-gray-300 hover:bg-gray-800/80 hover:text-white'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    {tier.stars > 0 ? (
                      <span className="inline-flex items-center gap-0.5 text-brand-accent" aria-hidden="true">
                        {Array.from({ length: tier.stars }).map((_, idx) => (
                          <StarIcon key={idx} className="w-3 h-3 fill-brand-accent text-brand-accent" />
                        ))}
                      </span>
                    ) : null}
                    <span className="truncate">{tier.label}</span>
                  </span>
                  <span className="text-xs tabular-nums text-gray-400 shrink-0">{count}</span>
                </button>
              );
            })}
          </div>
        </section>

        <div className="border-t border-gray-800" />

        {/* 4. Additional Refinements (Collapsible) */}
        <section className="space-y-3">
          <button
            type="button"
            onClick={() => setShowMoreOptions((prev) => !prev)}
            aria-expanded={showMoreOptions}
            className="w-full flex items-center justify-between text-xs font-bold text-gray-300 hover:text-white py-0.5"
          >
            <span>More Refinements</span>
            <span className="text-gray-400 text-xs">{showMoreOptions ? 'Hide' : 'Show'}</span>
          </button>

          {showMoreOptions && (
            <div className="space-y-3 pt-1">
              <div className="space-y-1">
                <label htmlFor="sidebar-city-filter" className="text-xs font-medium text-gray-400">
                  City
                </label>
                <input
                  id="sidebar-city-filter"
                  type="text"
                  placeholder="Filter by city..."
                  value={cityFilter}
                  onChange={(e) => onCityFilterChange(e.target.value)}
                  className="w-full h-9 rounded-lg bg-gray-900 border border-gray-700 focus:border-brand-accent focus:outline-none px-2.5 text-xs text-white placeholder-gray-500"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="sidebar-service-filter" className="text-xs font-medium text-gray-400">
                  Specialty / Service
                </label>
                <select
                  id="sidebar-service-filter"
                  value={servicesFilter}
                  onChange={(e) => onServicesFilterChange(e.target.value)}
                  className="w-full h-9 rounded-lg bg-gray-900 border border-gray-700 focus:border-brand-accent focus:outline-none px-2.5 text-xs text-white"
                >
                  <option value="all">All Specialties</option>
                  {SERVICE_OPTIONS.map((svc) => (
                    <option key={svc} value={svc}>
                      {svc}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="sidebar-exp-filter" className="text-xs font-medium text-gray-400">
                  Years in Business
                </label>
                <select
                  id="sidebar-exp-filter"
                  value={experienceFilter}
                  onChange={(e) => onExperienceFilterChange(e.target.value)}
                  className="w-full h-9 rounded-lg bg-gray-900 border border-gray-700 focus:border-brand-accent focus:outline-none px-2.5 text-xs text-white"
                >
                  <option value="all">Any Experience</option>
                  <option value="0-5">0-5 Years</option>
                  <option value="5-10">5-10 Years</option>
                  <option value="10+">10+ Years</option>
                  <option value="15+">15+ Years</option>
                  <option value="20+">20+ Years</option>
                  <option value="25+">25+ Years</option>
                </select>
              </div>

              <div className="space-y-1.5 pt-1">
                <label className="flex items-center justify-between gap-2 text-xs text-gray-300 cursor-pointer py-1">
                  <span>Saved favorites only ({favoriteCount})</span>
                  <input
                    type="checkbox"
                    checked={showFavoritesOnly}
                    onChange={(e) => onShowFavoritesChange(e.target.checked)}
                    className="w-4 h-4 rounded border-gray-600 bg-gray-900 accent-[#ff9900]"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 text-xs text-gray-300 cursor-pointer py-1">
                  <span>Actively hiring only</span>
                  <input
                    type="checkbox"
                    checked={hiringFilter === 'hiring'}
                    onChange={(e) => onHiringFilterChange(e.target.checked ? 'hiring' : 'all')}
                    className="w-4 h-4 rounded border-gray-600 bg-gray-900 accent-[#ff9900]"
                  />
                </label>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Collapsible Filter Sidebar */}
      {isOpen && (
        <aside
          aria-label="Directory Filters"
          className="hidden lg:block w-[264px] xl:w-[276px] h-full border-r border-gray-800 flex-shrink-0"
        >
          {sidebarContent}
        </aside>
      )}

      {/* Desktop collapsed rail: one click opens the filters again */}
      {!isOpen && onOpen && (
        <aside aria-label="Directory Filters (collapsed)" className="hidden lg:flex w-12 h-full flex-col items-center gap-3 py-3 border-r border-gray-800 bg-brand-secondary flex-shrink-0">
          <button
            type="button"
            onClick={onOpen}
            className="w-9 h-9 rounded-lg text-gray-300 hover:text-white hover:bg-gray-800 flex items-center justify-center transition-colors"
            aria-label="Expand filters"
            aria-expanded={false}
            title="Expand filters"
          >
            <ChevronsRight className="w-4 h-4" />
          </button>
          <button type="button" onClick={onOpen} className="relative flex flex-col items-center gap-2 text-gray-400 hover:text-white" aria-hidden="true" tabIndex={-1}>
            <SlidersHorizontal className="w-4 h-4" />
            {activeFilterCount > 0 && (
              <span className="absolute -top-2 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-brand-accent text-black text-xs font-black flex items-center justify-center tabular-nums">{activeFilterCount}</span>
            )}
            <span className="text-xs font-bold tracking-wider uppercase [writing-mode:vertical-rl] rotate-180">Filters</span>
          </button>
        </aside>
      )}

      {/* Mobile / Tablet Slide-Over Drawer */}
      {isOpen && (
        <div className="lg:hidden fixed inset-0 z-[90] flex" role="dialog" aria-modal="true" aria-label="Directory Filters">
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-[300px] max-w-[85vw] h-full shadow-2xl border-r border-gray-800 z-10">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
};
