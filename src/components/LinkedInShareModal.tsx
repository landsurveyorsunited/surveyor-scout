import { scoutShareLink } from '../utils/scoutRoutes.ts';
import React, { useEffect, useMemo, useState } from 'react';
import { Company } from '../types.ts';
import { CheckIcon, XIcon } from './icons.tsx';
import { useDialog } from '../hooks/useDialog.ts';

interface LinkedInShareModalProps {
  company: Company;
  isOpen: boolean;
  onClose: () => void;
  liveRating?: number;
  liveReviewCount?: number;
}

type PostStyle = 'recommendation' | 'spotlight';

const buildLinkedInPost = (
  company: Company,
  profileUrl: string,
  style: PostStyle,
  rating: number,
  reviewCount: number
): string => {
  const location = [company.address?.city, company.address?.state].filter(Boolean).join(', ');
  const years = company.yearsInBusiness || company.experienceYears;
  const topServices = Array.from(
    new Set([...(company.specialization || []), ...(company.services || [])])
  )
    .filter(Boolean)
    .slice(0, 3);
  const topCreds = Array.from(
    new Set([...(company.certifications || []), ...(company.licenses || [])])
  )
    .filter(Boolean)
    .slice(0, 2);

  const expertisePhrase =
    topServices.length > 0 ? topServices.join(', ') : 'boundary, topographic, and construction surveying';
  const credsPhrase = topCreds.length > 0 ? ` (${topCreds.join(' · ')})` : '';
  const ratingPhrase =
    rating > 0 ? `Rated ${rating.toFixed(1)}/5${reviewCount > 0 ? ` across ${reviewCount} reviews` : ''}. ` : '';
  const expPhrase = years ? `With ${years}+ years in the field, ` : '';

  if (style === 'spotlight') {
    return [
      `Spotlight on ${company.name}${location ? ` in ${location}` : ''}${credsPhrase}.`,
      '',
      `${expPhrase}they bring deep surveying expertise in ${expertisePhrase}. ${ratingPhrase}`.trim(),
      '',
      `View their full credentials, primary service area, and client reviews on Surveyor Scout:`,
      profileUrl,
      '',
      '#LandSurveying #Geomatics #SurveyEngineering #PLS #SurveyorScout',
    ].join('\n');
  }

  return [
    `Looking for a trusted land surveyor${location ? ` in ${location}` : ''}? I recommend checking out ${company.name}${credsPhrase}.`,
    '',
    `Key expertise: ${expertisePhrase}.${years ? ` ${years}+ years of experience.` : ''}${rating > 0 ? ` ${rating.toFixed(1)}/5 client rating.` : ''}`,
    '',
    `Full profile, service area map, and direct contact details:`,
    profileUrl,
    '',
    '#LandSurveying #CivilEngineering #RealEstateDevelopment #Geomatics #SurveyorScout',
  ].join('\n');
};

export const LinkedInShareModal: React.FC<LinkedInShareModalProps> = ({
  company,
  isOpen,
  onClose,
  liveRating = 0,
  liveReviewCount = 0,
}) => {
  const dialogRef = useDialog(onClose);
  const [postStyle, setPostStyle] = useState<PostStyle>('recommendation');
  const [copied, setCopied] = useState(false);

  const profileUrl = useMemo(() => {
    if (typeof window === 'undefined') return `https://surveyorscout.com/surveyor/${company.slug}`;
    return scoutShareLink('company', company.slug);
  }, [company.slug, isOpen]);

  const generatedPost = useMemo(
    () => buildLinkedInPost(company, profileUrl, postStyle, liveRating, liveReviewCount),
    [company, profileUrl, postStyle, liveRating, liveReviewCount]
  );

  const [postText, setPostText] = useState(generatedPost);

  useEffect(() => {
    setPostText(generatedPost);
  }, [generatedPost]);

  if (!isOpen) return null;

  const linkedInFeedHref = `https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(postText)}`;

  const handleCopyPost = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(postText);
        setCopied(true);
        setTimeout(() => setCopied(false), 2200);
        return;
      }
    } catch {
      // Fallback below
    }
    try {
      const textarea = document.createElement('textarea');
      textarea.value = postText;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // ignore
    }
  };

  return (
    <div ref={dialogRef}
      className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="linkedin-share-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-brand-secondary border border-gray-700 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-[#0A66C2] text-white flex items-center justify-center shrink-0">
              <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
              </svg>
            </span>
            <div className="min-w-0">
              <h2 id="linkedin-share-title" className="text-base font-bold text-white truncate">
                Share on LinkedIn
              </h2>
              <p className="text-xs text-gray-400 truncate">
                Pre-filled professional post for {company.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 flex items-center justify-center transition-colors shrink-0"
            aria-label="Close LinkedIn share dialog"
          >
            <XIcon className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-gray-400">Post template</span>
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-gray-900 border border-gray-800">
              <button
                type="button"
                onClick={() => setPostStyle('recommendation')}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  postStyle === 'recommendation'
                    ? 'bg-gray-700 text-white'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                Recommendation
              </button>
              <button
                type="button"
                onClick={() => setPostStyle('spotlight')}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  postStyle === 'spotlight'
                    ? 'bg-gray-700 text-white'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                Expertise Spotlight
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="linkedin-post-editor" className="sr-only">
              LinkedIn post copy
            </label>
            <textarea
              id="linkedin-post-editor"
              rows={8}
              value={postText}
              onChange={(e) => setPostText(e.target.value)}
              className="w-full rounded-xl bg-gray-900 border border-gray-700 focus:border-brand-accent focus:outline-none p-3.5 text-sm text-gray-100 leading-relaxed resize-y"
            />
            <div className="mt-1.5 flex items-center justify-between text-xs text-gray-400 tabular-nums">
              <span>Editable before publishing</span>
              <span>{postText.length} characters</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={handleCopyPost}
              className="h-10 px-4 rounded-xl bg-gray-800 hover:bg-gray-700 border border-gray-700 text-xs font-semibold text-gray-100 inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              {copied ? (
                <>
                  <CheckIcon className="w-4 h-4 text-emerald-400" />
                  <span>Post Copied</span>
                </>
              ) : (
                <span>Copy Post Text</span>
              )}
            </button>

            <a
              href={linkedInFeedHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onClose}
              className="h-10 px-5 rounded-xl bg-[#0A66C2] hover:bg-[#0958A8] text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
              </svg>
              <span>Open in LinkedIn</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
