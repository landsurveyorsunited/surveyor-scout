import { scoutShareLink } from '../utils/scoutRoutes.ts';
import React, { useState, useEffect } from 'react';
import Badge from './Badge.tsx';
import { Company, Location, User } from '../types.ts';
import {
  StarIcon,
  StarOutlineIcon,
  MapPinIcon,
  CheckBadgeIcon,
  LocationArrowIcon,
  MapIcon,
  EnvelopeIcon,
  ListIcon,
  LayoutGridIcon,
} from './icons.tsx';
import { getCardStyle } from '../utils/gradients.ts';
import { ContactSurveyorModal } from './ContactSurveyorModal.tsx';
import { QuoteRequestDialog } from './Directory/QuoteRequestDialog.tsx';
import { FeaturedSurveyors } from './FeaturedSurveyors.tsx';
import { US_STATES } from '../utils/usStates.ts';
import { FirmLogo } from './FirmLogo.tsx';
import { StateFlag } from './StateFlag.tsx';
import i18n from '../i18n.ts';

const t = (key: string) => i18n.t(key);

interface SurveyorListProps {
  companies: Company[];
  /** Opens sign-in; quote requests from claimed firms need an account so replies can be tracked. */
  onSignIn?: () => void;
  isLoading?: boolean;
  featuredSurveyors?: Company[];
  searchTerm: string;
  onSearchTermChange: (term: string) => void;
  sortBy: 'rating' | 'name' | 'distance' | 'state' | 'relevance';
  onSortChange: (sortBy: 'rating' | 'name' | 'distance' | 'state' | 'relevance') => void;
  onCompanySelect: (company: Company) => void;
  onCompanyCardClick: (company: Company) => void;
  activeCompanyId: string | null;
  onCompanyHover: (companyId: string | null) => void;
  userLocation: Location | null;
  hasUserLocation: boolean;
  favoriteIds: string[];
  toggleFavorite: (companyId: string) => void;
  showFavoritesOnly: boolean;
  onShowFavoritesChange: (show: boolean) => void;
  onClaimCompany: (company: Company) => void;
  allTags: string[];
  stateFilter: string;
  onStateFilterChange: (state: string) => void;
  tagFilter: string;
  onTagFilterChange: (tag: string) => void;
  ratingFilter: number;
  onRatingFilterChange: (rating: number) => void;
  hiringFilter: 'all' | 'hiring' | 'not-hiring';
  onHiringFilterChange: (status: 'all' | 'hiring' | 'not-hiring') => void;
  experienceFilter: 'all' | '0-5' | '5-10' | '10+' | '15+' | '20+' | '25+' | string;
  onExperienceFilterChange: (value: 'all' | '0-5' | '5-10' | '10+' | '15+' | '20+' | '25+' | string) => void;
  specializationFilter: string;
  onSpecializationFilterChange: (value: string) => void;
  servicesFilter: string;
  onServicesFilterChange: (value: string) => void;
  certificationFilter: string;
  onCertificationFilterChange: (value: string) => void;
  availabilityFilter: 'all' | 'available' | 'busy' | 'unavailable';
  onAvailabilityFilterChange: (value: 'all' | 'available' | 'busy' | 'unavailable') => void;
  allCertifications: string[];
  onMyLocationClick: () => void;
  isLocating: boolean;
  firmSizeFilter: 'all' | 'small' | 'medium' | 'large';
  onFirmSizeFilterChange: (value: 'all' | 'small' | 'medium' | 'large') => void;
  radiusFilter: number | 'all';
  onRadiusFilterChange: (value: number | 'all') => void;
  cityFilter: string;
  onCityFilterChange: (city: string) => void;
  zipFilter: string;
  onZipFilterChange: (zip: string) => void;
  locationSearchTerm: string;
  onLocationSearch: (term: string) => void;
  loadMore: () => void;
  hasMore: boolean;
  isMapVisible: boolean;
  onToggleMap: () => void;
  isOffline?: boolean;
  isUsingOfflineCache?: boolean;
  totalCount?: number;
  user?: User | null;
  isFilterSidebarOpen?: boolean;
  onToggleFilterSidebar?: () => void;
}

const PRIMARY_SERVICES_OPTIONS = [
  { value: 'Boundary Surveys', label: 'Boundary Surveys' },
  { value: 'Topographic Surveys', label: 'Topographic Surveys' },
  { value: 'Construction Staking', label: 'Construction Staking' },
  { value: 'ALTA/NSPS Land Title Surveys', label: 'ALTA/NSPS Title Surveys' },
  { value: 'Drone/UAS Mapping', label: 'Drone / UAS & Photogrammetry' },
  { value: 'Subdivision Planning', label: 'Subdivision Planning' },
  { value: 'FEMA Elevation Certificates', label: 'FEMA Elevation Certificates' },
  { value: 'Hydrographic', label: 'Hydrographic Surveys' },
  { value: 'Geodetic', label: 'Geodetic Control' },
  { value: 'GPS / GIS', label: 'GPS / GIS Mapping' },
  { value: 'As-Built Surveys', label: 'As-Built Surveys' },
  { value: 'Site Plans', label: 'Site Plans' },
  { value: 'Expert Witness', label: 'Expert Witness' },
];

const PLS_CANONICAL = 'Professional Land Surveyor (PLS)';

const SurveyorCard: React.FC<{
  company: Company;
  isFavorite: boolean;
  isActive: boolean;
  onSelect: () => void;
  onCardClick: () => void;
  onHover: (id: string | null) => void;
  onToggleFavorite: (id: string) => void;
  onClaimCompany: (company: Company) => void;
  onContactClick: (company: Company) => void;
  userLocation: Location | null;
  viewMode: 'card' | 'list';
}> = ({
  company,
  isFavorite,
  isActive,
  onSelect,
  onCardClick,
  onHover,
  onToggleFavorite,
  onClaimCompany,
  onContactClick,
  viewMode,
}) => {
  const jobCount = company.activeJobCount??company.jobs.length;
  const isHiring = jobCount > 0;

  const handleFavoriteClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onToggleFavorite(company.id);
  };

  const handleClaimClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onClaimCompany(company);
  };

  const handleContactClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onContactClick(company);
  };

  const handleViewDetailsClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onSelect();
  };

  const handleCardClick = () => {
    if (isActive) {
      onSelect();
    } else {
      onCardClick();
    }
  };

  const cardStyle = getCardStyle(company.address.state);

  if (viewMode === 'list') {
    return (
      <div
        role="article"
        data-scout-card
        aria-labelledby={`company-name-${company.id}`}
        className={`group p-3 rounded-lg cursor-pointer hover:bg-gray-800 hover:border-[#ff9900] transition-all flex items-center justify-between gap-2 border border-gray-700/50 focus-within:ring-2 focus-within:ring-brand-accent ${
          isActive ? 'ring-2 ring-brand-accent' : ''
        }`}
        onClick={handleCardClick}
        onMouseEnter={() => onHover(company.id)}
        onMouseLeave={() => onHover(null)}
        tabIndex={0}
        onKeyDown={(e) => e.key === 'Enter' && handleCardClick()}
      >
        <div className="flex items-center gap-3 min-w-0">
          <FirmLogo name={company.name} logoUrl={company.logoUrl} className="w-10 h-10 rounded flex-shrink-0 text-sm" />
          <div className="min-w-0">
            <h3 id={`company-name-${company.id}`} className="font-bold text-white text-sm flex items-center gap-1 truncate">
              <a href={scoutShareLink('company', company.slug)} onClick={(e) => e.preventDefault()} className="truncate">{company.name}</a>
              {company.isVerified && <CheckBadgeIcon className="w-4 h-4 text-blue-400 shrink-0" aria-label="Verified Company" />}
            </h3>
            <p className="text-xs text-gray-400 truncate flex items-center gap-1.5">
              <StateFlag state={company.address.state} />
              <span className="truncate">
                {company.address.city}, {company.address.state}
                {company.yearsInBusiness ? ` · ${company.yearsInBusiness} yrs` : ''}
              </span>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <div
            className="flex items-center text-yellow-400 text-xs font-bold tabular-nums"
            aria-label={company.reviewCount > 0 ? `Rating: ${company.rating.toFixed(1)} stars` : 'No reviews yet'}
          >
            {company.reviewCount > 0 ? (<><StarIcon className="w-3.5 h-3.5 mr-0.5" aria-hidden="true" />{company.rating.toFixed(1)}</>) : <span className="text-gray-400 font-normal">{t('directory.noReviews')}</span>}
          </div>
          <button
            type="button"
            onClick={handleContactClick}
            className="min-h-[36px] text-xs btn-gold-3d font-bold px-2.5 py-1.5 rounded-lg flex items-center gap-1 whitespace-nowrap"
            title="Contact Surveyor"
          >
            <EnvelopeIcon className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t('directory.contact')}</span>
          </button>
          <button
            type="button"
            onClick={handleViewDetailsClick}
            className="min-h-[36px] text-xs bg-brand-accent text-black font-bold px-2.5 py-1.5 rounded-lg hover:bg-orange-400 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white whitespace-nowrap"
          >
            Profile
          </button>
          <button
            type="button"
            onClick={handleFavoriteClick}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center text-yellow-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent rounded-full"
            aria-label={isFavorite ? `Remove ${company.name} from favorites` : `Add ${company.name} to favorites`}
          >
            {isFavorite ? <StarIcon className="w-5 h-5" aria-hidden="true" /> : <StarOutlineIcon className="w-5 h-5" aria-hidden="true" />}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      role="article"
      data-scout-card
      aria-labelledby={`company-name-${company.id}`}
      className={`group p-3.5 sm:p-4 rounded-xl cursor-pointer hover:shadow-2xl hover:border-[#ff9900] transition-all relative overflow-hidden focus-within:ring-2 focus-within:ring-brand-accent outline-none ${cardStyle} ${
        isActive ? 'ring-2 ring-brand-accent' : ''
      }`}
      onClick={handleCardClick}
      onMouseEnter={() => onHover(company.id)}
      onMouseLeave={() => onHover(null)}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleCardClick();
        }
      }}
    >
      <div className="flex justify-between items-start gap-2.5">
        <div className="flex-grow flex items-start gap-3 min-w-0">
          <FirmLogo name={company.name} logoUrl={company.logoUrl} className="w-11 h-11 sm:w-12 sm:h-12 rounded-lg flex-shrink-0 text-base" />
          <div className="min-w-0 flex-1">
            <h3 id={`company-name-${company.id}`} className="font-bold text-white text-base sm:text-lg flex items-center gap-1.5 leading-snug">
              <a href={scoutShareLink('company', company.slug)} onClick={(e) => e.preventDefault()} className="truncate">{company.name}</a>
              {company.isVerified && <CheckBadgeIcon className="w-4 h-4 sm:w-5 sm:h-5 text-blue-400 shrink-0" aria-label="Verified Company" />}
            </h3>
            {company.contactChangedSinceVerification&&<p className="text-xs text-amber-300">Contact changed since verification</p>}
            {company.topBadges && company.topBadges.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-1">
                {company.topBadges.map((badge) => (
                  <Badge key={badge.id} badge={badge} size="sm" />
                ))}
              </div>
            )}
            <p className="text-xs sm:text-sm text-gray-300/90 line-clamp-1 mt-0.5">{company.tagline}</p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-300 mt-1.5">
              <span className="inline-flex items-center">
                <MapPinIcon className="w-3.5 h-3.5 mr-1 text-gray-400 shrink-0" aria-hidden="true" />
                <StateFlag state={company.address.state} className="mr-1.5" />
                {company.address.city}, {company.address.state}
              </span>
              {company.yearsInBusiness && company.yearsInBusiness > 0 && (
                <span className="text-brand-accent font-semibold tabular-nums">{company.yearsInBusiness} yrs exp</span>
              )}
              {isHiring && (
                <span className="text-emerald-400 font-semibold tabular-nums">
                  {jobCount} open {jobCount === 1 ? 'role' : 'roles'}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col items-end justify-start gap-1.5 flex-shrink-0">
          <div
            className="flex items-center space-x-1 text-yellow-400 text-xs sm:text-sm tabular-nums"
            aria-label={company.reviewCount > 0 ? `Rating: ${company.rating.toFixed(1)} stars from ${company.reviewCount} reviews` : 'No reviews yet'}
          >
            {company.reviewCount > 0 ? (<>
            <StarIcon className="w-4 h-4" aria-hidden="true" />
            <span className="font-bold">{company.rating.toFixed(1)}</span>
            <span className="text-gray-400">({company.reviewCount})</span>
            </>) : <span className="text-gray-400 font-normal">{t('directory.noReviews')}</span>}
          </div>
          <button
            type="button"
            onClick={handleFavoriteClick}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-yellow-400 hover:text-yellow-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent rounded-full -mr-1.5"
            aria-label={isFavorite ? `Remove ${company.name} from favorites` : `Add ${company.name} to favorites`}
          >
            {isFavorite ? <StarIcon className="w-5 h-5" aria-hidden="true" /> : <StarOutlineIcon className="w-5 h-5" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* Services & Certifications Summary */}
      <div className="mt-2.5 space-y-1 text-xs text-gray-300">
        {company.services.length > 0 && (
          <p className="line-clamp-1">
            <span className="text-gray-400 font-medium">Services: </span>
            {company.services.slice(0, 3).join(' · ')}
            {company.services.length > 3 ? ` +${company.services.length - 3}` : ''}
          </p>
        )}
        {company.certifications && company.certifications.length > 0 && (
          <p className="line-clamp-1 text-gray-400">
            <span className="font-medium text-gray-400">Credentials: </span>
            <span className="text-gray-300">{company.certifications.slice(0, 2).join(' · ')}</span>
          </p>
        )}
      </div>

      {/* Action Footer */}
      <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {!company.claimedByUserId && !company.isVerified ? (
            <button
              type="button"
              onClick={handleClaimClick}
              className="text-xs link-gold rounded py-1 truncate focus:outline-none focus-visible:ring-1 focus-visible:ring-[#d4af37]"
            >
              {t('directory.claimListing')}
            </button>
          ) : (
            <span className="text-xs text-blue-300 font-semibold">Verified Firm</span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleContactClick}
            className="min-h-[38px] btn-gold-3d text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
            title="Send direct message or view contact details"
          >
            <EnvelopeIcon className="w-3.5 h-3.5" />
            <span>{t('directory.contact')}</span>
          </button>
          <button
            type="button"
            onClick={handleViewDetailsClick}
            className="min-h-[38px] bg-gray-800/90 hover:bg-gray-700 border border-gray-600 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap"
          >
            {t('directory.viewProfile')}
          </button>
        </div>
      </div>

      {/* Quick Look Overlay - Desktop Only */}
      {isActive && (
        <div className="hidden lg:flex absolute inset-0 bg-gray-900/90 backdrop-blur-sm items-center justify-center gap-3 p-4 transition-opacity duration-200 z-20">
          <button
            type="button"
            onClick={handleViewDetailsClick}
            className="btn-gold-shimmer font-bold py-2.5 px-5 rounded-lg hover:scale-105 transition-transform focus-visible:ring-2 focus-visible:ring-black text-sm"
          >
            {t('directory.viewProfileReviews')}
          </button>
          <button
            type="button"
            onClick={handleContactClick}
            className="btn-gold-3d font-bold py-2.5 px-4 rounded-lg text-sm flex items-center gap-1.5"
          >
            <EnvelopeIcon className="w-4 h-4" />
            Contact
          </button>
        </div>
      )}
    </div>
  );
};

export const SurveyorList: React.FC<SurveyorListProps> = ({
  companies,
  onSignIn,
  isLoading,
  featuredSurveyors,
  searchTerm,
  onSearchTermChange,
  sortBy,
  onSortChange,
  onCompanySelect,
  onCompanyCardClick,
  activeCompanyId,
  onCompanyHover,
  userLocation,
  hasUserLocation,
  favoriteIds,
  toggleFavorite,
  showFavoritesOnly,
  onShowFavoritesChange,
  onClaimCompany,
  allTags,
  stateFilter,
  onStateFilterChange,
  cityFilter,
  onCityFilterChange,
  zipFilter,
  onZipFilterChange,
  tagFilter,
  onTagFilterChange,
  specializationFilter,
  onSpecializationFilterChange,
  servicesFilter,
  onServicesFilterChange,
  ratingFilter,
  onRatingFilterChange,
  hiringFilter,
  onHiringFilterChange,
  experienceFilter,
  onExperienceFilterChange,
  certificationFilter,
  onCertificationFilterChange,
  availabilityFilter,
  onAvailabilityFilterChange,
  allCertifications,
  onMyLocationClick,
  isLocating,
  firmSizeFilter,
  onFirmSizeFilterChange,
  radiusFilter,
  onRadiusFilterChange,
  locationSearchTerm,
  onLocationSearch,
  loadMore,
  hasMore,
  isMapVisible,
  onToggleMap,
  isOffline = false,
  totalCount,
  user,
  isFilterSidebarOpen = false,
  onToggleFilterSidebar,
}) => {
  const [viewMode, setViewMode] = useState<'card' | 'list'>('card');
  const [contactCompany, setContactCompany] = useState<Company | null>(null);
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const observerTarget = React.useRef<HTMLDivElement | null>(null);

  const secondaryFilterCount = [
    experienceFilter !== 'all',
    certificationFilter !== 'all',
    ratingFilter > 0,
    Boolean(zipFilter),
    firmSizeFilter !== 'all',
    hiringFilter !== 'all',
    specializationFilter !== 'all',
    tagFilter !== 'all',
    availabilityFilter !== 'all',
    radiusFilter !== 'all',
  ].filter(Boolean).length;

  const hasAnyActiveFilter =
    secondaryFilterCount > 0 ||
    stateFilter !== 'all' ||
    Boolean(cityFilter) ||
    servicesFilter !== 'all' ||
    Boolean(searchTerm.trim()) ||
    showFavoritesOnly;

  const resetAllFilters = () => {
    onSearchTermChange('');
    onShowFavoritesChange(false);
    onServicesFilterChange('all');
    onExperienceFilterChange('all');
    onCertificationFilterChange('all');
    onRatingFilterChange(0);
    onStateFilterChange('all');
    onCityFilterChange('');
    onZipFilterChange('');
    onTagFilterChange('all');
    onSpecializationFilterChange('all');
    onFirmSizeFilterChange('all');
    onHiringFilterChange('all');
    onAvailabilityFilterChange('all');
    onRadiusFilterChange('all');
  };

  const handleDownloadPDF = async () => {
    // The PDF library is large, so it loads only when someone exports.
    const { exportSurveyorsToPDF } = await import('../utils/pdfExport.ts');
    exportSurveyorsToPDF(companies, {
      searchTerm,
      stateFilter,
      specializationFilter,
      servicesFilter,
      experienceFilter,
      ratingFilter,
    });
  };

  useEffect(() => {
    const target = observerTarget.current;
    if (!target) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore) {
          loadMore();
        }
      },
      { threshold: 0.5 }
    );

    observer.observe(target);
    return () => {
      observer.unobserve(target);
    };
  }, [hasMore, loadMore]);

  return (
    <div className="w-full h-full flex flex-col bg-brand-primary" role="region" aria-label="Surveyor Directory">
      {/* Search & Directly Accessible Filter Header */}
      <div className="p-3 sm:p-4 border-b border-gray-700/80 flex-shrink-0 space-y-2.5 bg-brand-primary">
        {isOffline && (
          <div className="px-3 py-2 rounded-lg bg-amber-950/50 border border-amber-700/60 text-amber-200 text-xs flex items-center justify-between gap-2">
            <span>Offline mode — browsing surveyors from IndexedDB cache.</span>
            <span className="font-bold uppercase tracking-wider text-xs text-amber-300 shrink-0">Offline</span>
          </div>
        )}

        {/* Primary Search & View Controls */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <div className="flex-grow flex items-center bg-gray-800 rounded-lg border border-gray-600 focus-within:ring-2 focus-within:ring-brand-accent min-w-0">
              <label htmlFor="directory-search" className="sr-only">
                Search surveyor name, company, or keywords
              </label>
              <input
                id="directory-search"
                type="text"
                placeholder={t('directory.searchPlaceholder')}
                value={searchTerm}
                onChange={(e) => onSearchTermChange(e.target.value)}
                className="flex-grow min-w-0 min-h-[40px] bg-transparent px-3 py-1.5 text-sm text-white placeholder-gray-400 focus:outline-none"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => onSearchTermChange('')}
                  className="px-2.5 text-xs text-gray-400 hover:text-white min-h-[38px] shrink-0"
                  aria-label="Clear search"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={onMyLocationClick}
                className="min-h-[38px] min-w-[36px] flex items-center justify-center text-gray-400 hover:text-brand-accent focus-visible:text-brand-accent focus-visible:outline-none transition-colors rounded-md shrink-0"
                aria-label={isLocating ? 'Locating...' : 'Use my location'}
                title="Use my location"
                disabled={isLocating}
              >
                {isLocating ? (
                  <svg className="animate-spin h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" aria-hidden="true">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                ) : (
                  <LocationArrowIcon className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>

            <div className="flex bg-gray-800 rounded-lg border border-gray-600 p-0.5 shrink-0" role="tablist" aria-label="View Mode">
              <button
                type="button"
                role="tab"
                onClick={() => setViewMode('card')}
                className={`min-h-[36px] min-w-[34px] flex items-center justify-center rounded focus-visible:ring-2 focus-visible:ring-brand-accent outline-none transition-colors ${
                  viewMode === 'card' ? 'bg-gray-700 text-brand-accent' : 'text-gray-400 hover:text-white'
                }`}
                aria-label="Card View"
                aria-selected={viewMode === 'card'}
              >
                <LayoutGridIcon className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                role="tab"
                onClick={() => setViewMode('list')}
                className={`min-h-[36px] min-w-[34px] flex items-center justify-center rounded focus-visible:ring-2 focus-visible:ring-brand-accent outline-none transition-colors ${
                  viewMode === 'list' ? 'bg-gray-700 text-brand-accent' : 'text-gray-400 hover:text-white'
                }`}
                aria-label="Compact List View"
                aria-selected={viewMode === 'list'}
              >
                <ListIcon className="w-4 h-4" aria-hidden="true" />
              </button>
              <div className="hidden md:block w-px h-5 bg-gray-700 mx-0.5 self-center" />
              <button
                type="button"
                onClick={onToggleMap}
                className={`hidden md:flex min-h-[36px] min-w-[34px] items-center justify-center rounded focus-visible:ring-2 focus-visible:ring-brand-accent outline-none transition-colors ${
                  isMapVisible ? 'bg-brand-accent text-black' : 'text-gray-400 hover:text-white'
                }`}
                aria-label={isMapVisible ? 'Hide Map' : 'Show Map'}
                aria-pressed={isMapVisible}
              >
                <MapIcon className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* Compact Toolbar when Dedicated Filter Sidebar is Active */}
        {onToggleFilterSidebar ? (
          <div className="flex items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={onToggleFilterSidebar}
              aria-expanded={isFilterSidebarOpen}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                isFilterSidebarOpen || hasAnyActiveFilter
                  ? 'bg-brand-accent/15 border-brand-accent/60 text-brand-accent'
                  : 'bg-gray-800 border-gray-600 text-gray-200 hover:bg-gray-700'
              }`}
            >
              <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
              </svg>
              <span>{isFilterSidebarOpen ? t('directory.hideFilters') : t('directory.filters')}</span>
              {(secondaryFilterCount + (stateFilter !== 'all' ? 1 : 0) + (cityFilter ? 1 : 0) + (servicesFilter !== 'all' ? 1 : 0)) > 0 && (
                <span className="tabular-nums font-bold">
                  ({secondaryFilterCount + (stateFilter !== 'all' ? 1 : 0) + (cityFilter ? 1 : 0) + (servicesFilter !== 'all' ? 1 : 0)})
                </span>
              )}
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <label htmlFor="primary-sort" className="sr-only">
                Sort surveyors
              </label>
              <select
                id="primary-sort"
                value={sortBy}
                onChange={(e) => onSortChange(e.target.value as any)}
                className="min-h-[36px] bg-gray-800 text-white rounded-lg px-2.5 py-1 border border-gray-600 text-xs focus:ring-1 focus:ring-brand-accent outline-none"
              >
                <option value="rating">{t('directory.sortRating')}</option>
                <option value="name">{t('directory.sortName')}</option>
                <option value="state">{t('directory.sortState')}</option>
                {hasUserLocation && <option value="distance">{t('directory.sortDistance')}</option>}
                {searchTerm && <option value="relevance">{t('directory.sortRelevance')}</option>}
              </select>

              {hasAnyActiveFilter && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="text-xs font-semibold text-brand-accent hover:underline px-1 py-1 whitespace-nowrap shrink-0"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Always-Visible Primary Filters: State, City, Specialty, Sort */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="flex flex-col gap-1">
                <label htmlFor="primary-state-filter" className="text-xs font-bold text-gray-400 uppercase px-0.5">
                  State
                </label>
                <select
                  id="primary-state-filter"
                  value={stateFilter}
                  onChange={(e) => onStateFilterChange(e.target.value)}
                  className="min-h-[36px] bg-gray-800 text-white rounded-lg px-2 py-1 border border-gray-600 w-full focus:ring-1 focus:ring-brand-accent outline-none"
                >
                  <option value="all">All States</option>
                  {US_STATES.map((st) => (
                    <option key={st.abbr} value={st.abbr}>
                      {st.name} ({st.abbr})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="primary-city-filter" className="text-xs font-bold text-gray-400 uppercase px-0.5">
                  City
                </label>
                <input
                  id="primary-city-filter"
                  type="text"
                  placeholder="Filter by city..."
                  value={cityFilter}
                  onChange={(e) => onCityFilterChange(e.target.value)}
                  className="min-h-[36px] bg-gray-800 text-white rounded-lg px-2.5 py-1 border border-gray-600 w-full placeholder-gray-500 focus:outline-none focus:ring-1 focus:ring-brand-accent"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="primary-services-filter" className="text-xs font-bold text-gray-400 uppercase px-0.5">
                  Specialty
                </label>
                <select
                  id="primary-services-filter"
                  value={servicesFilter}
                  onChange={(e) => onServicesFilterChange(e.target.value)}
                  className="min-h-[36px] bg-gray-800 text-white rounded-lg px-2 py-1 border border-gray-600 w-full focus:ring-1 focus:ring-brand-accent outline-none"
                >
                  <option value="all">All Specialties</option>
                  {PRIMARY_SERVICES_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="primary-sort" className="text-xs font-bold text-gray-400 uppercase px-0.5">
                  Sort By
                </label>
                <select
                  id="primary-sort"
                  value={sortBy}
                  onChange={(e) => onSortChange(e.target.value as any)}
                  className="min-h-[36px] bg-gray-800 text-white rounded-lg px-2 py-1 border border-gray-600 w-full focus:ring-1 focus:ring-brand-accent outline-none"
                >
                  <option value="rating">Highest Rating</option>
                  <option value="name">Name (A-Z)</option>
                  <option value="state">State</option>
                  {hasUserLocation && <option value="distance">Nearest First</option>}
                  {searchTerm && <option value="relevance">Relevance</option>}
                </select>
              </div>
            </div>

            {/* Collapsible Secondary Filters Trigger Row */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowMoreFilters((prev) => !prev)}
                aria-expanded={showMoreFilters}
                className={`min-h-[34px] px-3 py-1 rounded-lg border text-xs font-semibold transition-colors inline-flex items-center gap-1.5 ${
                  showMoreFilters || secondaryFilterCount > 0
                    ? 'bg-brand-accent/15 border-brand-accent/50 text-brand-accent'
                    : 'bg-gray-800 border-gray-600 text-gray-200 hover:bg-gray-700'
                }`}
              >
                <span>{showMoreFilters ? 'Hide Extra Filters' : 'More Filters (Rating, Certs, Exp)'}</span>
                {secondaryFilterCount > 0 && (
                  <span className="bg-brand-accent text-black text-xs font-black px-1.5 py-0.5 rounded-full tabular-nums leading-none">
                    {secondaryFilterCount}
                  </span>
                )}
              </button>

              {hasAnyActiveFilter && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="text-xs font-semibold text-brand-accent hover:underline px-1.5 py-1"
                >
                  Reset all
                </button>
              )}
            </div>
          </>
        )}

        {/* Collapsible Secondary Filters (only when sidebar is not mounted) */}
        {!onToggleFilterSidebar && showMoreFilters && (
          <fieldset className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-gray-700/70">
            <legend className="sr-only">Additional Directory Filters</legend>
            <div className="flex flex-col gap-1">
              <label htmlFor="primary-experience-filter" className="text-xs font-bold text-gray-400 uppercase px-0.5">
                Experience
              </label>
              <select
                id="primary-experience-filter"
                value={experienceFilter}
                onChange={(e) => onExperienceFilterChange(e.target.value)}
                className="min-h-[36px] bg-gray-800 text-white rounded-lg px-2 py-1 border border-gray-600 w-full focus:ring-1 focus:ring-brand-accent outline-none"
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
            <div className="flex flex-col gap-1">
              <label htmlFor="primary-certification-filter" className="text-xs font-bold text-gray-400 uppercase px-0.5">
                Certification
              </label>
              <select
                id="primary-certification-filter"
                value={certificationFilter}
                onChange={(e) => onCertificationFilterChange(e.target.value)}
                className="min-h-[36px] bg-gray-800 text-white rounded-lg px-2 py-1 border border-gray-600 w-full focus:ring-1 focus:ring-brand-accent outline-none"
              >
                <option value="all">All Certifications</option>
                {allCertifications.map((cert) => (
                  <option key={cert} value={cert}>
                    {cert}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="primary-rating-filter" className="text-xs font-bold text-gray-400 uppercase px-0.5">
                Min Rating
              </label>
              <select
                id="primary-rating-filter"
                value={ratingFilter}
                onChange={(e) => onRatingFilterChange(Number(e.target.value))}
                className="min-h-[36px] bg-gray-800 text-white rounded-lg px-2 py-1 border border-gray-600 w-full focus:ring-1 focus:ring-brand-accent outline-none"
              >
                <option value={0}>Any Rating</option>
                <option value={4.5}>4.5+ Stars</option>
                <option value={4}>4.0+ Stars</option>
                <option value={3.5}>3.5+ Stars</option>
                <option value={3}>3.0+ Stars</option>
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="location-filter" className="text-xs font-bold text-gray-400 uppercase px-0.5">
                Map Geocode Search
              </label>
              <input
                id="location-filter"
                type="text"
                placeholder="Center map on place..."
                value={locationSearchTerm}
                onChange={(e) => onLocationSearch(e.target.value)}
                className="min-h-[36px] bg-gray-800 text-white rounded-lg px-2 py-1 border border-gray-600 w-full focus:outline-none focus:ring-1 focus:ring-brand-accent"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="zip-filter" className="text-xs font-bold text-gray-400 uppercase px-0.5">
                ZIP Code
              </label>
              <input
                id="zip-filter"
                type="text"
                placeholder="ZIP Code..."
                value={zipFilter}
                onChange={(e) => onZipFilterChange(e.target.value)}
                className="min-h-[38px] bg-gray-800 text-white rounded-lg p-2 border border-gray-600 w-full focus:outline-none focus:ring-1 focus:ring-brand-accent"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="firm-size-filter" className="text-xs font-bold text-gray-400 uppercase px-0.5">
                Firm Size
              </label>
              <select
                id="firm-size-filter"
                value={firmSizeFilter}
                onChange={(e) => onFirmSizeFilterChange(e.target.value as any)}
                className="min-h-[38px] bg-gray-800 text-white rounded-lg p-2 border border-gray-600 w-full focus:ring-1 focus:ring-brand-accent outline-none"
              >
                <option value="all">Any Size</option>
                <option value="small">Small (&lt;10 employees)</option>
                <option value="medium">Medium (10-50 employees)</option>
                <option value="large">Large (50+ employees)</option>
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="tag-filter" className="text-xs font-bold text-gray-400 uppercase px-0.5">
                Directory Tag
              </label>
              <select
                id="tag-filter"
                value={tagFilter}
                onChange={(e) => onTagFilterChange(e.target.value)}
                className="min-h-[38px] bg-gray-800 text-white rounded-lg p-2 border border-gray-600 w-full focus:ring-1 focus:ring-brand-accent outline-none"
              >
                <option value="all">All Tags</option>
                {allTags.map((tag) => (
                  <option key={tag} value={tag}>
                    {tag}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="hiring-filter" className="text-xs font-bold text-gray-400 uppercase px-0.5">
                Hiring Status
              </label>
              <select
                id="hiring-filter"
                value={hiringFilter}
                onChange={(e) => onHiringFilterChange(e.target.value as any)}
                className="min-h-[38px] bg-gray-800 text-white rounded-lg p-2 border border-gray-600 w-full focus:ring-1 focus:ring-brand-accent outline-none"
              >
                <option value="all">All Statuses</option>
                <option value="hiring">Actively Hiring</option>
                <option value="not-hiring">Not Hiring</option>
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="specialization-filter" className="text-xs font-bold text-gray-400 uppercase px-0.5">
                Specialization
              </label>
              <select
                id="specialization-filter"
                value={specializationFilter}
                onChange={(e) => onSpecializationFilterChange(e.target.value)}
                className="min-h-[38px] bg-gray-800 text-white rounded-lg p-2 border border-gray-600 w-full focus:ring-1 focus:ring-brand-accent outline-none"
              >
                <option value="all">All Specializations</option>
                <option value="Boundary">Boundary</option>
                <option value="Topographic">Topographic</option>
                <option value="Construction">Construction</option>
                <option value="Hydrographic">Hydrographic</option>
                <option value="Geodetic">Geodetic</option>
                <option value="Photogrammetry">Photogrammetry</option>
                <option value="Geographic Information Systems">GIS</option>
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="availability-filter" className="text-xs font-bold text-gray-400 uppercase px-0.5">
                Availability
              </label>
              <select
                id="availability-filter"
                value={availabilityFilter}
                onChange={(e) => onAvailabilityFilterChange(e.target.value as any)}
                className="min-h-[38px] bg-gray-800 text-white rounded-lg p-2 border border-gray-600 w-full focus:ring-1 focus:ring-brand-accent outline-none"
              >
                <option value="all">Any Availability</option>
                <option value="available">Available Now</option>
                <option value="busy">Busy</option>
                <option value="unavailable">Unavailable</option>
              </select>
            </div>
            <div className="flex flex-col gap-1 col-span-2">
              <label htmlFor="radius-filter" className="text-xs font-bold text-gray-400 uppercase px-0.5">
                Search Radius {!hasUserLocation ? '(Enable Location to Use)' : ''}
              </label>
              <select
                id="radius-filter"
                value={radiusFilter}
                onChange={(e) => onRadiusFilterChange(e.target.value === 'all' ? 'all' : Number(e.target.value))}
                className="min-h-[38px] bg-gray-800 text-white rounded-lg p-2 border border-gray-600 w-full focus:ring-1 focus:ring-brand-accent outline-none disabled:opacity-50"
                disabled={!hasUserLocation}
              >
                <option value="all">Any Distance</option>
                <option value="10">10 Miles</option>
                <option value="25">25 Miles</option>
                <option value="50">50 Miles</option>
                <option value="100">100 Miles</option>
              </select>
            </div>
          </fieldset>
        )}

        {/* Quick Toggle Filter Bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5 text-xs">
          <button
            type="button"
            onClick={() => onShowFavoritesChange(!showFavoritesOnly)}
            className={`min-h-[34px] flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-semibold transition-all whitespace-nowrap border ${
              showFavoritesOnly
                ? 'bg-yellow-400 text-black border-yellow-400 font-bold'
                : 'bg-gray-800/90 text-gray-300 hover:text-white border-gray-700 hover:border-gray-500'
            }`}
          >
            <StarIcon className={`w-3.5 h-3.5 ${showFavoritesOnly ? 'text-black' : 'text-yellow-400'}`} />
            <span>Favorites {favoriteIds.length > 0 ? `(${favoriteIds.length})` : ''}</span>
          </button>

          <button
            type="button"
            onClick={() => onServicesFilterChange(servicesFilter === 'Boundary Surveys' ? 'all' : 'Boundary Surveys')}
            className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold transition-all whitespace-nowrap border ${
              servicesFilter === 'Boundary Surveys'
                ? 'bg-brand-accent text-black border-brand-accent font-bold'
                : 'bg-gray-800/90 text-gray-300 hover:text-white border-gray-700 hover:border-gray-500'
            }`}
          >
            Boundary
          </button>

          <button
            type="button"
            onClick={() => onServicesFilterChange(servicesFilter === 'Topographic Surveys' ? 'all' : 'Topographic Surveys')}
            className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold transition-all whitespace-nowrap border ${
              servicesFilter === 'Topographic Surveys'
                ? 'bg-brand-accent text-black border-brand-accent font-bold'
                : 'bg-gray-800/90 text-gray-300 hover:text-white border-gray-700 hover:border-gray-500'
            }`}
          >
            Topographic
          </button>

          <button
            type="button"
            onClick={() => onExperienceFilterChange(experienceFilter === '10+' ? 'all' : '10+')}
            className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold transition-all whitespace-nowrap border ${
              experienceFilter === '10+'
                ? 'bg-brand-accent text-black border-brand-accent font-bold'
                : 'bg-gray-800/90 text-gray-300 hover:text-white border-gray-700 hover:border-gray-500'
            }`}
          >
            10+ Yrs
          </button>

          <button
            type="button"
            onClick={() => onCertificationFilterChange(certificationFilter === PLS_CANONICAL ? 'all' : PLS_CANONICAL)}
            className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold transition-all whitespace-nowrap border ${
              certificationFilter === PLS_CANONICAL
                ? 'bg-brand-accent text-black border-brand-accent font-bold'
                : 'bg-gray-800/90 text-gray-300 hover:text-white border-gray-700 hover:border-gray-500'
            }`}
          >
            PLS Certified
          </button>

          <button
            type="button"
            onClick={() => onRatingFilterChange(ratingFilter === 4 ? 0 : 4)}
            className={`min-h-[34px] flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-semibold transition-all whitespace-nowrap border ${
              ratingFilter === 4
                ? 'bg-yellow-400 text-black border-yellow-400 font-bold'
                : 'bg-gray-800/90 text-gray-300 hover:text-white border-gray-700 hover:border-gray-500'
            }`}
          >
            <StarIcon className={`w-3 h-3 ${ratingFilter === 4 ? 'text-black' : 'text-yellow-400'}`} />
            <span>4.0+</span>
          </button>

          {hasAnyActiveFilter && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="min-h-[34px] px-2.5 py-1 text-xs text-red-300 hover:text-white underline font-semibold whitespace-nowrap"
            >
              Reset All
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Directory Results */}
      <div className="flex-grow overflow-y-auto p-3 sm:p-4 pb-24 lg:pb-6 space-y-3">
        {showFavoritesOnly && (
          <div className="bg-gradient-to-r from-amber-500/20 via-brand-accent/15 to-gray-900 border border-brand-accent/30 rounded-2xl p-4 flex items-center justify-between gap-3 shadow-lg">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-yellow-400/20 border border-yellow-400/40 flex items-center justify-center text-yellow-400 shrink-0">
                <StarIcon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-white font-black text-base flex items-center gap-2">
                  <span>Saved Surveyors</span>
                  <span className="text-xs bg-yellow-400 text-black px-2 py-0.5 rounded-md font-bold tabular-nums">
                    {favoriteIds.length}
                  </span>
                </h2>
                <p className="text-xs text-gray-300 truncate">Your bookmarked firms for quick contact and quotes.</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onShowFavoritesChange(false)}
              className="min-h-[38px] text-xs bg-gray-800 hover:bg-gray-700 text-brand-accent hover:text-white font-bold px-3 py-1.5 rounded-xl border border-gray-700 transition-colors whitespace-nowrap shrink-0"
            >
              Browse All
            </button>
          </div>
        )}

        {isLoading && <p className="px-0.5 text-sm text-gray-400" role="status">Loading surveyors…</p>}

        {!isLoading && showFavoritesOnly && companies.length === 0 && (
          <div className="bg-gray-800/80 border border-gray-700/80 rounded-2xl p-8 text-center my-4">
            <div className="w-14 h-14 mx-auto rounded-full bg-yellow-500/10 border border-yellow-500/30 flex items-center justify-center text-yellow-400 mb-3">
              <StarOutlineIcon className="w-8 h-8" />
            </div>
            <h3 className="text-white font-black text-lg mb-1.5">No Saved Surveyors Yet</h3>
            <p className="text-gray-400 text-xs sm:text-sm max-w-md mx-auto mb-5 leading-relaxed">
              Tap the star icon on any surveying firm to save them for quick access and direct contact.
            </p>
            <button
              type="button"
              onClick={() => onShowFavoritesChange(false)}
              className="btn-gold-shimmer min-h-[44px] py-2.5 px-6 rounded-xl text-black font-black text-xs uppercase tracking-wider inline-flex items-center gap-2"
            >
              <MapPinIcon className="w-4 h-4" />
              Browse Land Surveyor Directory
            </button>
          </div>
        )}

        {!isLoading && !showFavoritesOnly && companies.length === 0 && (
          <div className="bg-gray-800/60 border border-gray-700 rounded-2xl p-8 text-center my-4 space-y-3">
            <h3 className="text-white font-bold text-base sm:text-lg">No Surveyors Match Your Filters</h3>
            <p className="text-gray-400 text-xs sm:text-sm max-w-sm mx-auto">
              Try broadening your service, experience, certification, or rating filters to see more firms.
            </p>
            {hasAnyActiveFilter && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="min-h-[42px] px-5 py-2 bg-brand-accent hover:bg-orange-400 text-black font-bold text-xs uppercase tracking-wider rounded-xl transition-colors"
              >
                Reset All Filters
              </button>
            )}
          </div>
        )}

        {featuredSurveyors && featuredSurveyors.length > 0 && !searchTerm && !hasAnyActiveFilter && (
          <FeaturedSurveyors surveyors={featuredSurveyors} onSelect={onCompanySelect} />
        )}

        <div className={isLoading ? 'hidden' : 'px-0.5 flex items-center justify-between flex-wrap gap-2'} aria-live="polite">
          <div>
            <p className="text-gray-300 text-xs sm:text-sm font-semibold tabular-nums">
              {t('directory.showing')} {companies.length}
              {totalCount && totalCount > companies.length ? ` of ${totalCount}` : ''} surveying firms
            </p>
            {searchTerm && <p className="text-xs text-brand-accent mt-0.5">Matches for &ldquo;{searchTerm}&rdquo;</p>}
          </div>
          {companies.length > 0 && (
            <button
              type="button"
              onClick={handleDownloadPDF}
              className="min-h-[36px] px-3 py-1.5 bg-brand-accent hover:bg-orange-400 text-black text-xs font-black uppercase tracking-wider rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap"
              title="Download PDF report of current search results"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                />
              </svg>
              <span>{t('directory.exportPdf')}</span>
            </button>
          )}
        </div>

        <div
          className={
            viewMode === 'card'
              ? `grid gap-3 ${!isMapVisible ? 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3' : 'grid-cols-1'}`
              : 'space-y-2'
          }
        >
          {companies.map((company) => (
            <SurveyorCard
              key={company.id}
              company={company}
              isFavorite={favoriteIds.includes(company.id)}
              isActive={activeCompanyId === company.id}
              onSelect={() => onCompanySelect(company)}
              onCardClick={() => onCompanyCardClick(company)}
              onHover={onCompanyHover}
              onToggleFavorite={toggleFavorite}
              onClaimCompany={onClaimCompany}
              onContactClick={(c) => setContactCompany(c)}
              userLocation={userLocation}
              viewMode={viewMode}
            />
          ))}
        </div>

        {hasMore && (
          <div ref={observerTarget} className="py-4 flex justify-center">
            <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-brand-accent"></div>
          </div>
        )}

        {/* Firms that take requests get the tracked quote flow (it shows up in My requests);
            the others keep the contact sheet, which explains they haven't claimed their listing yet. */}
        {contactCompany?.inquiryDelivery === 'inbox' ? (
          <QuoteRequestDialog firm={{ id: contactCompany.id, name: contactCompany.name }} onClose={() => setContactCompany(null)} onSignIn={onSignIn || (() => {})} />
        ) : (
          <ContactSurveyorModal
            company={contactCompany}
            isOpen={!!contactCompany}
            onClose={() => setContactCompany(null)}
            user={user}
          />
        )}
      </div>
    </div>
  );
};
