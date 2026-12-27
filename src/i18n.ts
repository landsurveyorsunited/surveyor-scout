import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

/**
 * UI strings. English is the source; Spanish is offered automatically to visitors whose
 * browser prefers it (many US field crews do). Components call `t('key')`; a missing
 * Spanish string falls back to English. Add new keys to both languages.
 */
const en = {
  nav: {
    directory: 'Surveyors', jobs: 'Jobs', map: 'Map', saved: 'Saved', events: 'Events', mobileNav: 'Mobile Navigation',
  },
  menu: {
    myProfile: 'My profile', myApplications: 'My applications', myFirm: 'My company', postJob: 'Post a job',
    listFirm: 'List a Survey Company', askMarvin: 'Ask Marvin', admin: 'Admin', signIn: 'Sign in', signOut: 'Sign out',
    inbox: 'Inbox', resume: 'Resume', pdh: 'PDH hours', talent: 'Talent', mentorship: 'Mentorship', pinproof: 'PinProof', boundaryAi: 'Boundary AI', portals: 'Role portals', installApp: 'Install app',
  },
  common: {
    loading: 'Loading…', close: 'Close', beFirstReview: 'Be the first to review',
  },
  directory: {
    searchPlaceholder: 'Search name, company, or keywords...', filters: 'Filters', hideFilters: 'Hide Filters',
    sortRating: 'Sort: Highest Rating', sortName: 'Sort: Name (A-Z)', sortState: 'Sort: State', sortDistance: 'Sort: Nearest First', sortRelevance: 'Sort: Relevance',
    showing: 'Showing', exportPdf: 'Export PDF', contact: 'Contact', viewProfile: 'View Profile', viewProfileReviews: 'View Profile & Reviews',
    claimListing: 'Claim listing', noReviews: 'No reviews yet',
  },
  jobs: {
    searchPlaceholder: 'Search PLS, Party Chief, firm, or ask AI...',
  },
};

const es: typeof en = {
  nav: {
    directory: 'Directorio', jobs: 'Empleos', map: 'Mapa', saved: 'Guardados', events: 'Eventos', mobileNav: 'Navegación móvil',
  },
  menu: {
    myProfile: 'Mi perfil', myApplications: 'Mis solicitudes', myFirm: 'Mi empresa', postJob: 'Publicar empleo',
    listFirm: 'Registrar tu empresa', askMarvin: 'Preguntar a Marvin', admin: 'Administración', signIn: 'Iniciar sesión', signOut: 'Cerrar sesión',
    inbox: 'Bandeja', resume: 'Currículum', pdh: 'Horas PDH', talent: 'Talento', mentorship: 'Mentoría', pinproof: 'PinProof', boundaryAi: 'IA de linderos', portals: 'Portales por rol', installApp: 'Instalar app',
  },
  common: {
    loading: 'Cargando…', close: 'Cerrar', beFirstReview: 'Sé el primero en opinar',
  },
  directory: {
    searchPlaceholder: 'Buscar nombre, empresa o palabras clave...', filters: 'Filtros', hideFilters: 'Ocultar filtros',
    sortRating: 'Orden: Mejor calificación', sortName: 'Orden: Nombre (A-Z)', sortState: 'Orden: Estado', sortDistance: 'Orden: Más cercano', sortRelevance: 'Orden: Relevancia',
    showing: 'Mostrando', exportPdf: 'Exportar PDF', contact: 'Contactar', viewProfile: 'Ver perfil', viewProfileReviews: 'Ver perfil y opiniones',
    claimListing: 'Reclamar ficha', noReviews: 'Sin opiniones aún',
  },
  jobs: {
    searchPlaceholder: 'Buscar PLS, jefe de cuadrilla, empresa o pregunta a la IA...',
  },
};

const browserLang = typeof navigator !== 'undefined' && /^es\b/i.test(navigator.language || '') ? 'es' : 'en';

i18n
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: en },
      es: { translation: es },
    },
    lng: browserLang,
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false
    }
  });

// The page stays lang="en": only a handful of strings are translated, so announcing another
// language would mislead screen readers and search engines.

export default i18n;
