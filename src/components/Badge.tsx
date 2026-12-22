import React from 'react';
import { 
  CheckBadgeIcon, 
  ShieldCheckIcon, 
  StarIcon, 
  SparklesIcon,
  BriefcaseIcon,
  BuildingIcon,
  UserCircleIcon
} from './icons.tsx';
import { Badge as BadgeType } from '../types.ts';

interface BadgeProps {
  badge: BadgeType;
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
}

const Badge: React.FC<BadgeProps> = ({ badge, size = 'md', showLabel = false }) => {
  const getIcon = () => {
    switch (badge.icon) {
      case 'check-badge': return <CheckBadgeIcon className={iconSize} />;
      case 'shield-check': return <ShieldCheckIcon className={iconSize} />;
      case 'star': return <StarIcon className={iconSize} />;
      case 'sparkles': return <SparklesIcon className={iconSize} />;
      case 'briefcase': return <BriefcaseIcon className={iconSize} />;
      case 'building': return <BuildingIcon className={iconSize} />;
      default: return <UserCircleIcon className={iconSize} />;
    }
  };

  const iconSize = size === 'sm' ? 'w-3 h-3' : size === 'md' ? 'w-4 h-4' : 'w-6 h-6';
  
  const tierColors = {
    1: 'text-amber-600 bg-amber-50 border-amber-200', // Bronze
    2: 'text-slate-400 bg-slate-50 border-slate-200', // Silver
    3: 'text-yellow-500 bg-yellow-50 border-yellow-200', // Gold
  };

  const categoryColors = {
    Identity: 'text-blue-600 bg-blue-50 border-blue-200',
    Licensure: 'text-emerald-600 bg-emerald-50 border-emerald-200',
    LEARN: 'text-purple-600 bg-purple-50 border-purple-200',
    Skill: 'text-indigo-600 bg-indigo-50 border-indigo-200',
    Reputation: 'text-orange-600 bg-orange-50 border-orange-200',
  };

  const colorClass = badge.category === 'Licensure' ? categoryColors.Licensure : tierColors[badge.tier];

  return (
    <div 
      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border text-xs font-medium ${colorClass} transition-all hover:scale-105 cursor-help`}
      title={`${badge.label}: ${badge.description}`}
    >
      {getIcon()}
      {showLabel && <span>{badge.label}</span>}
    </div>
  );
};

export default Badge;
