import { useTranslation } from 'react-i18next';
import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ListIcon, BriefcaseIcon, MapIcon, StarIcon, CalendarIcon, CubeIcon } from './icons.tsx';
import { ViewMode } from '../types.ts';

interface FooterNavProps {
  viewMode: ViewMode;
  mobileView: 'list' | 'map';
  onViewModeChange: (mode: ViewMode) => void;
  onMobileViewChange: (view: 'list' | 'map') => void;
  onDashboardClick: () => void;
  favoriteCount?: number;
  /** Company owners get Talent in place of Jobs. */
  isOwner?: boolean;
}

const NavButton: React.FC<{
  icon: React.FC<React.SVGProps<SVGSVGElement>>;
  label: string;
  isActive: boolean;
  badgeCount?: number;
  onClick?: () => void;
  to?: string;
}> = ({ icon: Icon, label, isActive, badgeCount, onClick, to }) => {
  const content = (
    <div className="relative flex flex-col items-center justify-center min-h-[44px] w-full">
      <div className="relative">
        <Icon
          className={`w-5 h-5 mb-0.5 transition-transform duration-150 ${isActive ? 'scale-105' : ''}`}
          aria-hidden="true"
        />
        {badgeCount !== undefined && badgeCount > 0 && (
          <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-brand-accent text-black text-xs font-black flex items-center justify-center tabular-nums leading-none">
            {badgeCount > 99 ? '99+' : badgeCount}
          </span>
        )}
      </div>
      <span
        className={`text-xs leading-tight font-semibold whitespace-nowrap ${
          isActive ? 'font-bold' : 'text-gray-300'
        }`}
      >
        {label}
      </span>
    </div>
  );

  const className = `flex flex-1 items-center justify-center px-1 transition-colors focus-visible:ring-2 focus-visible:ring-brand-accent outline-none ${
    isActive ? 'btn-gold-3d rounded-xl my-1.5 mx-0.5' : 'text-gray-400 hover:text-white active:bg-white/10'
  }`;

  if (to) {
    return (
      <Link
        to={to}
        onClick={onClick}
        className={className}
        aria-label={label}
        aria-current={isActive ? 'page' : undefined}
      >
        {content}
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={className}
      aria-label={label}
      aria-current={isActive ? 'page' : undefined}
    >
      {content}
    </button>
  );
};

export const FooterNav: React.FC<FooterNavProps> = ({
  viewMode,
  mobileView,
  onViewModeChange,
  onMobileViewChange,
  favoriteCount = 0,
  isOwner = false,
}) => {
  const { t } = useTranslation();
  const location = useLocation();
  // The Map tab opens the property search's map (/find?view=map).
  const findMap = viewMode === 'property-search' && new URLSearchParams(location.search).get('view') === 'map';

  return (
    <footer
      className="md:hidden fixed bottom-0 left-0 right-0 bg-brand-secondary/95 backdrop-blur-md border-t border-gray-700/80 shadow-[0_-4px_20px_rgba(0,0,0,0.4)] z-40 pb-[env(safe-area-inset-bottom)]"
      aria-label={t('nav.mobileNav')}
    >
      <nav className="flex justify-around items-stretch h-16 max-w-2xl mx-auto">
        <NavButton
          icon={ListIcon}
          label={t('nav.directory')}
          isActive={(viewMode === 'property-search' && !findMap) || (viewMode === 'directory' && mobileView === 'list')}
          to="/find"
          onClick={() => onMobileViewChange('list')}
        />
        {isOwner ? (
          <NavButton
            icon={BriefcaseIcon}
            label="Talent"
            isActive={viewMode === 'candidates' && mobileView === 'list'}
            to="/talent"
            onClick={() => onMobileViewChange('list')}
          />
        ) : (
          <NavButton
            icon={BriefcaseIcon}
            label={t('nav.jobs')}
            isActive={viewMode === 'jobs' && mobileView === 'list'}
            to="/jobs"
            onClick={() => onMobileViewChange('list')}
          />
        )}
        <NavButton
          icon={MapIcon}
          label={t('nav.map')}
          isActive={findMap}
          to="/find?view=map"
        />
        <NavButton
          icon={StarIcon}
          label={t('nav.saved')}
          isActive={viewMode === 'favorites' && mobileView === 'list'}
          badgeCount={favoriteCount}
          to="/my-favorites"
          onClick={() => onMobileViewChange('list')}
        />
        <NavButton
          icon={CalendarIcon}
          label={t('nav.events')}
          isActive={viewMode === 'events'}
          to="/events"
        />
        <NavButton
          icon={CubeIcon}
          label="Market"
          isActive={viewMode === 'marketplace'}
          to="/marketplace"
        />
      </nav>
    </footer>
  );
};
