import React, { useState } from 'react';
import { Company } from '../types.ts';
import { StarIcon, MapPinIcon, CheckBadgeIcon, ChevronDownIcon } from './icons.tsx';
import { motion, AnimatePresence } from 'framer-motion';
import { StateFlag } from './StateFlag.tsx';
import { FirmLogo } from './FirmLogo.tsx';

interface FeaturedSurveyorsProps {
  surveyors: Company[];
  onSelect: (surveyor: Company) => void;
}

export const FeaturedSurveyors: React.FC<FeaturedSurveyorsProps> = ({ surveyors, onSelect }) => {
  const [isCollapsed, setIsCollapsed] = useState(() => {
    try {
      const saved = localStorage.getItem('featured_surveyors_collapsed');
      return saved !== null ? JSON.parse(saved) : true;
    } catch {
      return true;
    }
  });

  const handleToggle = () => {
    setIsCollapsed((prev: boolean) => {
      const next = !prev;
      try {
        localStorage.setItem('featured_surveyors_collapsed', JSON.stringify(next));
      } catch (err) {
        console.error(err);
      }
      return next;
    });
  };

  if (!surveyors || surveyors.length === 0) return null;

  return (
    <section className="bg-gradient-to-br from-brand-secondary to-brand-primary/95 p-3.5 md:p-4 rounded-xl border border-brand-accent/15 shadow-xl mb-6 overflow-hidden relative group transition-all duration-300">
      <div className="absolute top-0 right-0 w-48 h-48 bg-brand-accent/5 rounded-full -translate-y-1/2 translate-x-1/2 blur-2xl pointer-events-none"></div>
      
      {/* Clickable Header Area */}
      <div 
        onClick={handleToggle}
        className="flex items-center justify-between relative z-10 cursor-pointer select-none group/header"
      >
        <div className="flex items-center gap-2.5">
          <span className="w-1 h-5 md:h-5.5 bg-brand-accent rounded-full shrink-0"></span>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base md:text-lg font-bold text-white tracking-tight">
              Featured Surveyors
            </h2>
            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-extrabold tracking-widest uppercase bg-brand-accent/10 text-brand-accent border border-brand-accent/20">
              Top rated
            </span>
          </div>
        </div>
        
        <div className="flex items-center gap-1.5 text-gray-400 group-hover/header:text-white transition-colors">
          <span className="text-xs font-medium hidden sm:inline">
            {isCollapsed ? "Expand" : "Collapse"}
          </span>
          <motion.div
            animate={{ rotate: isCollapsed ? 0 : 180 }}
            transition={{ duration: 0.25, ease: "easeInOut" }}
            className="p-1 rounded-full hover:bg-white/5"
          >
            <ChevronDownIcon className="w-5 h-5 shrink-0" />
          </motion.div>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {!isCollapsed && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeInOut" }}
            className="overflow-hidden"
          >
            {/* Horizontal scroll on mobile/tablet, neat grid on desktop */}
            <div className="flex overflow-x-auto pb-1.5 pt-4 md:pt-3.5 md:grid md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 relative z-10 scrollbar-thin scrollbar-thumb-gray-800 snap-x snap-mandatory scroll-smooth no-scrollbar md:no-scrollbar-none">
              {surveyors.map((surveyor, idx) => (
                <motion.div
                  key={surveyor.id}
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: idx * 0.03 }}
                  onClick={() => onSelect(surveyor)}
                  className="w-[280px] sm:w-[310px] md:w-auto shrink-0 md:shrink snap-start bg-gray-900/40 hover:bg-gray-800/60 border border-gray-700/30 hover:border-brand-accent/40 p-3 md:p-4 rounded-lg cursor-pointer transition-all hover:-translate-y-0.5 active:scale-[0.98] group/card flex flex-col justify-between h-full min-h-[145px]"
                >
                  <div>
                    <div className="flex items-start gap-2.5 mb-2">
                      <div className="relative shrink-0">
                        <FirmLogo
                          name={surveyor.name}
                          logoUrl={surveyor.logoUrl}
                          className="w-10 h-10 md:w-12 md:h-12 rounded border border-gray-800 text-sm"
                        />
                        {surveyor.isVerified && (
                          <div className="absolute -bottom-1 -right-1 bg-brand-primary rounded-full p-0.5 border border-gray-800">
                            <CheckBadgeIcon className="w-3.5 h-3.5 text-blue-400" />
                          </div>
                        )}
                      </div>
                      <div className="flex-grow min-w-0">
                        <h3 className="font-bold text-white text-xs md:text-sm leading-tight truncate group-hover/card:text-brand-accent transition-colors">
                          {surveyor.name}
                        </h3>
                        <div className="flex items-center text-yellow-400 text-xs md:text-xs mt-0.5">
                          <StarIcon className="w-3 h-3 mr-0.5" />
                          <span className="font-semibold">{surveyor.rating.toFixed(1)}</span>
                          <span className="text-gray-400 ml-1">({surveyor.reviewCount})</span>
                        </div>
                        <div className="flex items-center text-gray-400 text-xs mt-0.5">
                          <MapPinIcon className="w-3 h-3 mr-0.5 shrink-0" />
                          <StateFlag state={surveyor.address.state} className="mr-1" />
                          <span className="truncate">{surveyor.address.city}, {surveyor.address.state}</span>
                        </div>
                      </div>
                    </div>
                    
                    <p className="text-gray-400 text-xs md:text-xs line-clamp-2 italic leading-relaxed">
                      "{surveyor.tagline || 'Leading precision in land surveying and consulting services.'}"
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1 pt-2.5 mt-2.5 border-t border-gray-800/40">
                    {surveyor.services.slice(0, 2).map((service, i) => (
                      <span key={i} className="text-xs bg-brand-primary text-gray-400 px-2 py-0.5 rounded border border-gray-800 uppercase tracking-wider font-semibold">
                        {service}
                      </span>
                    ))}
                    {surveyor.yearsInBusiness && (
                      <span className="text-xs bg-brand-accent/5 text-brand-accent px-2 py-0.5 rounded border border-brand-accent/10 uppercase tracking-wider font-bold">
                        {surveyor.yearsInBusiness}Y
                      </span>
                    )}
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};
