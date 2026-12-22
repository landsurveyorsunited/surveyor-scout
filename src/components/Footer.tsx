import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Link } from 'react-router-dom';

/** Thin footer with the legal links; slides up when the pointer reaches the bottom edge. */
export const Footer: React.FC = () => {
  const [isHovered, setIsHovered] = useState(false);
  const link = 'hover:text-white transition-colors';

  // Opens on pointer hover over the small handle or the footer, and on keyboard focus.
  // The container ignores clicks so the map and list along the bottom edge stay usable.
  return (
    <div
      className="hidden md:flex fixed bottom-0 left-0 right-0 z-50 flex-col items-center pointer-events-none"
      onFocus={() => setIsHovered(true)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setIsHovered(false); }}
    >
      <div
        className="h-3 w-40 pointer-events-auto flex items-end justify-center"
        onMouseEnter={() => setIsHovered(true)}
        aria-hidden="true"
      >
        <div className="h-1 w-10 rounded-full bg-white/20 mb-0.5" />
      </div>
      <motion.footer
        initial={{ y: '100%' }}
        animate={{ y: isHovered ? 0 : '100%' }}
        transition={{ type: 'spring', stiffness: 300, damping: 30 }}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className={`w-full bg-black/95 text-gray-300 border-t border-white/10 py-2 px-4 flex flex-wrap justify-center gap-4 text-xs ${isHovered ? 'pointer-events-auto' : 'pointer-events-none'}`}
      >
        <Link to="/privacy" className={`${link} pointer-events-auto`}>Privacy</Link>
        <Link to="/terms" className={`${link} pointer-events-auto`}>Terms</Link>
        <Link to="/sitemap" className={`${link} pointer-events-auto`}>Sitemap</Link>
        <Link to="/shortlist" className={`${link} pointer-events-auto`}>State Shortlist</Link>
        <span>© {new Date().getFullYear()} Surveyor Scout &amp; Land Surveyors United</span>
      </motion.footer>
    </div>
  );
};
