import { useState, useMemo, useCallback, useEffect } from 'react';
import { companies as initialCompanies, COMPANIES_EVENT } from '../services/database.ts';
import { Company, Location } from '../types.ts';
import { haversineDistance } from '../utils/haversine.ts';
import { favoritesService, FAVORITES_EVENT } from '../services/favoritesService.ts';
import { onUserDataChange } from '../services/userSync.ts';
import { searchService } from '../services/searchService.ts';
import { companyService } from '../services/companyService.ts';
import { validators } from '../utils/validators.ts';
import {
  cacheCompaniesInIndexedDB,
  getCachedCompaniesFromIndexedDB,
} from '../services/indexedDbUtils.ts';
import { matchesStateFilter, normalizeStateToName } from '../utils/usStates.ts';

const CERT_ALIAS_TOKENS: Record<string, string[]> = {
  'Professional Land Surveyor (PLS)': ['pls', 'professional land surveyor'],
  'Registered Professional Land Surveyor (RPLS)': ['rpls', 'registered professional land surveyor'],
  'Certified Federal Surveyor (CFedS)': ['cfeds', 'certified federal surveyor'],
  'FAA Part 107 Remote Pilot': ['part 107', 'faa', 'remote pilot'],
  'Certified Survey Technician (CST)': ['cst', 'certified survey technician'],
  'GIS Professional (GISP)': ['gisp', 'gis professional'],
  'Certified Photogrammetrist': ['photogrammetrist'],
};

const localSearchCompanies = (query: string, source: Company[]): Company[] => {
  const q = query.trim().toLowerCase();
  if (!q) return source;
  const terms = q.split(/\s+/).filter(Boolean);
  return source
    .map((company) => {
      const fullStateName = normalizeStateToName(company.address.state);
      const haystack = [
        company.name,
        ...(company.aliases || []),
        company.contactPerson || '',
        company.tagline,
        company.address.street,
        company.address.city,
        company.address.state,
        fullStateName,
        company.address.zip,
        ...company.services,
        ...(company.specialization || []),
        ...(company.certifications || []),
        ...(company.licenses || []),
      ]
        .join(' ')
        .toLowerCase();

      // Require every search term to match somewhere in the company record for accurate keyword narrowing
      const matchesAllTerms = terms.every((t) => haystack.includes(t));
      if (!matchesAllTerms) return { company, score: 0 };

      let score = 0;
      for (const t of terms) {
        if (company.name.toLowerCase().includes(t) || (company.aliases || []).some((a) => a.toLowerCase().includes(t))) score += 0.5;
        if ((company.contactPerson || '').toLowerCase().includes(t)) score += 0.4;
        if (
          company.address.city.toLowerCase().includes(t) ||
          company.address.state.toLowerCase().includes(t) ||
          fullStateName.toLowerCase().includes(t)
        ) {
          score += 0.3;
        }
        if (
          company.services.some((s) => s.toLowerCase().includes(t)) ||
          (company.specialization || []).some((sp) => sp.toLowerCase().includes(t))
        ) {
          score += 0.25;
        }
        if ((company.certifications || []).some((c) => c.toLowerCase().includes(t))) score += 0.2;
        if (haystack.includes(t)) score += 0.1;
      }
      return { company, score };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ company, score }) => ({ ...company, relevanceScore: Math.min(0.99, score) }));
};

export const useSurveyors = (favoritesRoute = false) => {
  const [isOffline, setIsOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [isUsingOfflineCache, setIsUsingOfflineCache] = useState<boolean>(false);
  const [baseCompanies, setBaseCompanies] = useState<Company[]>(initialCompanies);
  const [searchTerm, setSearchTerm] = useState('');
  const [userLocation, setUserLocation] = useState<Location | null>(null);
  const [sortBy, setSortBy] = useState<'rating' | 'name' | 'distance' | 'state' | 'relevance'>('rating');
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [favoritesFilter, setShowFavoritesOnly] = useState(false);
  const showFavoritesOnly = favoritesRoute || favoritesFilter;

  // Track online/offline transitions and hydrate from IndexedDB when offline
  useEffect(() => {
    let isMounted = true;

    const hydrateOfflineData = async () => {
      const cached = await getCachedCompaniesFromIndexedDB();
      if (isMounted && !navigator.onLine && cached && cached.length > 0) {
        setBaseCompanies(cached);
        setIsUsingOfflineCache(true);
      }
    };

    const syncOnlineData = async () => {
      const fresh = [...initialCompanies];
      if (isMounted) {
        setBaseCompanies(fresh);
        setIsUsingOfflineCache(false);
      }
      if (fresh.length > 0) await cacheCompaniesInIndexedDB(fresh);
    };

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setIsOffline(true);
      hydrateOfflineData();
    } else {
      syncOnlineData();
    }

    const handleOnline = () => {
      setIsOffline(false);
      syncOnlineData();
    };

    const handleOffline = () => {
      setIsOffline(true);
      hydrateOfflineData();
    };

    const handleServerUpdate = () => { syncOnlineData(); };

    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
      window.addEventListener(COMPANIES_EVENT, handleServerUpdate);
    }

    return () => {
      isMounted = false;
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
        window.removeEventListener(COMPANIES_EVENT, handleServerUpdate);
      }
    };
  }, []);

  const [stateFilter, setStateFilter] = useState('all');
  const [cityFilter, setCityFilter] = useState('');
  const [zipFilter, setZipFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('all');
  const [ratingFilter, setRatingFilter] = useState<number>(0);
  const [hiringFilter, setHiringFilter] = useState<'all' | 'hiring' | 'not-hiring'>('all');
  const [experienceFilter, setExperienceFilter] = useState<'all' | '0-5' | '5-10' | '10+' | '15+' | '20+' | '25+' | string>('all');
  const [specializationFilter, setSpecializationFilter] = useState('all');
  const [servicesFilter, setServicesFilter] = useState('all');
  const [certificationFilter, setCertificationFilter] = useState('all');
  const [availabilityFilter, setAvailabilityFilter] = useState<'all' | 'available' | 'busy' | 'unavailable'>('all');
  const [firmSizeFilter, setFirmSizeFilter] = useState<'all' | 'small' | 'medium' | 'large'>('all');
  const [radiusFilter, setRadiusFilter] = useState<number | 'all'>('all');

  const [page, setPage] = useState(1);
  const ITEMS_PER_PAGE = 12;

  const allTags = useMemo(() => {
    const tags = new Set<string>();
    const standardServices = [
      'Boundary Surveys',
      'Topographic Surveys',
      'ALTA/NSPS Land Title Surveys',
      'Construction Staking',
      'Subdivision Planning',
      'FEMA Elevation Certificates',
      'Drone/UAS Photogrammetry',
      'GPS/GNSS Services',
      'Hydrographic Surveys',
      'As-Built Surveys',
      'Site Plans',
    ];
    standardServices.forEach((s) => tags.add(s));
    baseCompanies.forEach((c) => c.services.forEach((s) => tags.add(s)));
    return Array.from(tags).sort();
  }, [baseCompanies]);

  const allCertifications = useMemo(() => {
    const certs = new Set<string>();
    const standardCerts = [
      'Professional Land Surveyor (PLS)',
      'Registered Professional Land Surveyor (RPLS)',
      'Certified Federal Surveyor (CFedS)',
      'FAA Part 107 Remote Pilot',
      'Certified Survey Technician (CST)',
      'GIS Professional (GISP)',
    ];
    standardCerts.forEach((c) => certs.add(c));
    baseCompanies.forEach((c) => {
      (c.certifications || []).forEach((cert) => certs.add(cert));
      (c.licenses || []).forEach((lic) => certs.add(lic));
    });
    return Array.from(certs).sort();
  }, [baseCompanies]);

  const refreshData = useCallback(() => {
    const updated = [...initialCompanies];
    setBaseCompanies(updated);
    cacheCompaniesInIndexedDB(updated);
  }, []);

  useEffect(() => {
    setFavoriteIds(favoritesService.getFavorites());
    const sync = () => setFavoriteIds(favoritesService.getFavorites());
    window.addEventListener(FAVORITES_EVENT, sync);
    const off = onUserDataChange('surveyorScoutFavorites', sync);
    return () => { off(); window.removeEventListener(FAVORITES_EVENT, sync); };
  }, []);

  const cleanSearch = validators.sanitizeSearchQuery(searchTerm);
  const localResults = useMemo(() => localSearchCompanies(cleanSearch, baseCompanies), [cleanSearch, baseCompanies]);
  const [semanticResults, setSemanticResults] = useState<{ query: string; source: Company[]; results: Company[] } | null>(null);
  const companies = !isOffline && semanticResults?.query === cleanSearch && semanticResults.source === baseCompanies
    ? semanticResults.results
    : localResults;

  useEffect(() => {
    setPage(1);
    setSortBy(current => cleanSearch ? 'relevance' : current === 'relevance' ? 'rating' : current);
  }, [cleanSearch]);

  useEffect(() => {
    if (isOffline || cleanSearch.length <= 4 || localResults.length > 0) return;

    let active = true;
    const timer = setTimeout(async () => {
      try {
        const results = await searchService.semanticSearchCompanies(cleanSearch, baseCompanies);
        if (active && results.length > 0) setSemanticResults({ query: cleanSearch, source: baseCompanies, results });
      } catch {
        // Keep the local results.
      }
    }, 350);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [cleanSearch, baseCompanies, localResults, isOffline]);

  const toggleFavorite = useCallback((companyId: string) => {
    const currentFavorites = favoritesService.getFavorites();
    if (currentFavorites.includes(companyId)) {
      favoritesService.removeFavorite(companyId);
    } else {
      favoritesService.addFavorite(companyId);
    }
    setFavoriteIds(favoritesService.getFavorites());
  }, []);

  const filteredAndSortedCompanies = useMemo(() => {
    let baseList = showFavoritesOnly
      ? companies.filter((c) => favoriteIds.includes(c.id))
      : companies;

    // Filter out held pending companies scraped via bookmarklet from main directory listing
    baseList = baseList.filter((c) => !c.isPendingApproval && !c.hiddenFromDirectory);

    const filtered = baseList.filter((company) => {
      const matchesState = matchesStateFilter(company.address.state, stateFilter);
      const matchesCity = cityFilter
        ? company.address.city.toLowerCase().includes(cityFilter.trim().toLowerCase())
        : true;
      const matchesZip = zipFilter ? company.address.zip.includes(zipFilter.trim()) : true;

      // Tag/Specialty filter
      const matchesTag =
        tagFilter !== 'all'
          ? company.services.some((s) => s.toLowerCase().includes(tagFilter.toLowerCase())) ||
            (company.specialization || []).some((sp) => sp.toLowerCase().includes(tagFilter.toLowerCase()))
          : true;

      const matchesSpecialization =
        specializationFilter !== 'all'
          ? (company.specialization || []).some((sp) => sp.toLowerCase().includes(specializationFilter.toLowerCase())) ||
            company.services.some((s) => s.toLowerCase().includes(specializationFilter.toLowerCase()))
          : true;

      // Specialty / Services filter (matches both services & specialization fields)
      const matchesServices =
        servicesFilter !== 'all'
          ? [...company.services, ...(company.specialization || [])].some((s) => {
              const sLower = s.toLowerCase();
              const fLower = servicesFilter.toLowerCase();
              if (sLower.includes(fLower)) return true;
              if (fLower.includes('boundary') && sLower.includes('boundar')) return true;
              if (fLower.includes('topographic') && (sLower.includes('topograph') || sLower.includes('topo'))) return true;
              if (fLower.includes('alta') && sLower.includes('alta')) return true;
              if (fLower.includes('drone') && (sLower.includes('drone') || sLower.includes('uas') || sLower.includes('photogramm'))) return true;
              if (fLower.includes('construction') && sLower.includes('construct')) return true;
              if (fLower.includes('subdivision') && sLower.includes('subdivision')) return true;
              if (fLower.includes('fema') && (sLower.includes('fema') || sLower.includes('elevation'))) return true;
              if (fLower.includes('gps') && (sLower.includes('gps') || sLower.includes('gnss') || sLower.includes('gis'))) return true;
              if (fLower.includes('geodetic') && sLower.includes('geodet')) return true;
              if (fLower.includes('hydrographic') && sLower.includes('hydro')) return true;
              if (fLower.includes('as-built') && sLower.includes('built')) return true;
              return false;
            })
          : true;

      // Star Rating filter
      const matchesRating = ratingFilter > 0 ? company.rating >= ratingFilter : true;
      const matchesHiring =
        hiringFilter !== 'all'
          ? hiringFilter === 'hiring'
            ? (company.activeJobCount??company.jobs.length) > 0
            : (company.activeJobCount??company.jobs.length) === 0
          : true;

      // Years in business / Experience filter
      const companyYears = company.yearsInBusiness ?? company.experienceYears ?? 0;
      const matchesExperience =
        experienceFilter !== 'all'
          ? experienceFilter === '0-5'
            ? companyYears < 5
            : experienceFilter === '5-10'
              ? companyYears >= 5 && companyYears < 10
              : experienceFilter === '5+'
                ? companyYears >= 5
                : experienceFilter === '10+'
                  ? companyYears >= 10
                  : experienceFilter === '15+'
                    ? companyYears >= 15
                    : experienceFilter === '20+'
                      ? companyYears >= 20
                      : experienceFilter === '25+'
                        ? companyYears >= 25
                        : !isNaN(Number(experienceFilter))
                          ? companyYears >= Number(experienceFilter)
                          : true
          : true;

      // Professional certifications filter (PLS, RPLS, CFedS, FAA Part 107, CST, GISP, etc.)
      const allCompanyCerts = [...(company.certifications || []), ...(company.licenses || [])];
      const matchesCertification =
        certificationFilter !== 'all'
          ? (() => {
              const targetLower = certificationFilter.toLowerCase();
              const aliases = CERT_ALIAS_TOKENS[certificationFilter] || [targetLower];
              return allCompanyCerts.some((c) => {
                const cLower = c.toLowerCase();
                if (cLower.includes(targetLower)) return true;
                return aliases.some((token) => cLower.includes(token));
              });
            })()
          : true;

      const matchesAvailability = availabilityFilter !== 'all' ? company.availability === availabilityFilter : true;

      const matchesFirmSize =
        firmSizeFilter !== 'all'
          ? firmSizeFilter === 'small'
            ? (company.employeeCount || 0) < 10
            : firmSizeFilter === 'medium'
              ? (company.employeeCount || 0) >= 10 && (company.employeeCount || 0) < 50
              : firmSizeFilter === 'large'
                ? (company.employeeCount || 0) >= 50
                : true
          : true;

      const matchesRadius =
        radiusFilter !== 'all' && userLocation
          ? haversineDistance(userLocation, company.location) <= (radiusFilter as number)
          : true;

      return (
        matchesState &&
        matchesCity &&
        matchesZip &&
        matchesTag &&
        matchesSpecialization &&
        matchesServices &&
        matchesRating &&
        matchesHiring &&
        matchesExperience &&
        matchesCertification &&
        matchesAvailability &&
        matchesFirmSize &&
        matchesRadius
      );
    });

    // Apply sorting
    if (sortBy === 'relevance') {
      filtered.sort((a, b) => (b.relevanceScore || 0) - (a.relevanceScore || 0));
    } else if (sortBy === 'distance' && userLocation) {
      filtered.sort((a, b) => haversineDistance(userLocation, a.location) - haversineDistance(userLocation, b.location));
    } else if (sortBy === 'name') {
      filtered.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortBy === 'state') {
      filtered.sort((a, b) => a.address.state.localeCompare(b.address.state));
    } else {
      filtered.sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
    }

    return filtered;
  }, [
    companies,
    userLocation,
    sortBy,
    favoriteIds,
    showFavoritesOnly,
    stateFilter,
    cityFilter,
    zipFilter,
    tagFilter,
    servicesFilter,
    specializationFilter,
    ratingFilter,
    hiringFilter,
    experienceFilter,
    certificationFilter,
    availabilityFilter,
    firmSizeFilter,
    radiusFilter,
  ]);

  const paginatedCompanies = useMemo(() => {
    return filteredAndSortedCompanies.slice(0, page * ITEMS_PER_PAGE);
  }, [filteredAndSortedCompanies, page]);

  const loadMore = useCallback(() => {
    if (paginatedCompanies.length < filteredAndSortedCompanies.length) {
      setPage((prev) => prev + 1);
    }
  }, [paginatedCompanies.length, filteredAndSortedCompanies.length]);

  const allDirectoryCompanies = useMemo(() => {
    const base = showFavoritesOnly
      ? companies.filter((c) => favoriteIds.includes(c.id))
      : companies;
    return base.filter((c) => !c.isPendingApproval && !c.hiddenFromDirectory);
  }, [companies, showFavoritesOnly, favoriteIds]);

  const allFilteredCompanies = filteredAndSortedCompanies;

  return {
    companies: paginatedCompanies,
    baseCompanies,
    allDirectoryCompanies,
    allFilteredCompanies,
    totalCount: filteredAndSortedCompanies.length,
    loadMore,
    hasMore: paginatedCompanies.length < filteredAndSortedCompanies.length,
    isOffline,
    isUsingOfflineCache,
    searchTerm,
    setSearchTerm,
    userLocation,
    setUserLocation,
    sortBy,
    setSortBy,
    refreshData,
    favoriteIds,
    toggleFavorite,
    showFavoritesOnly,
    setShowFavoritesOnly,
    allTags,
    allCertifications,
    stateFilter,
    setStateFilter,
    cityFilter,
    setCityFilter,
    zipFilter,
    setZipFilter,
    tagFilter,
    setTagFilter,
    ratingFilter,
    setRatingFilter,
    hiringFilter,
    setHiringFilter,
    experienceFilter,
    setExperienceFilter,
    specializationFilter,
    setSpecializationFilter,
    servicesFilter,
    setServicesFilter,
    certificationFilter,
    setCertificationFilter,
    availabilityFilter,
    setAvailabilityFilter,
    firmSizeFilter,
    setFirmSizeFilter,
    radiusFilter,
    setRadiusFilter,
  };
};
