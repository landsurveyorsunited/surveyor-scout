import React, { useRef, useState } from 'react';
import { StarIcon, ShieldCheckIcon } from '../icons.tsx';
import { Review } from '../../types.ts';
import { reviewService, ReviewSubmissionResult } from '../../services/reviewService.ts';

interface ReviewFormProps {
  companyId: string;
  companyName?: string;
  onReviewSubmitted: (result: ReviewSubmissionResult) => void;
  onCancel?: () => void;
  initialAuthor?: string;
  userId?: string;
}

const RATING_LABELS: Record<number, string> = {
  1: 'Poor',
  2: 'Fair',
  3: 'Good',
  4: 'Very Good',
  5: 'Excellent',
};

const PROJECT_TYPES = [
  'Boundary Survey',
  'Topographic Mapping',
  'ALTA / NSPS Land Title',
  'Construction Staking',
  'Drone / UAS Mapping',
  'Elevation Certificate',
  'Subdivision Platting',
  'Other Surveying Service',
];

export const ReviewForm: React.FC<ReviewFormProps> = ({
  companyId,
  companyName,
  onReviewSubmitted,
  onCancel,
  initialAuthor = '',
  userId,
}) => {
  const [rating, setRating] = useState<number>(5);
  const [hoveredRating, setHoveredRating] = useState<number>(0);
  const [author, setAuthor] = useState<string>(initialAuthor);
  const [projectType, setProjectType] = useState<string>('Boundary Survey');
  const [text, setText] = useState<string>('');
  const [confirmedGenuine, setConfirmedGenuine] = useState<boolean>(false);
  const [honeypot, setHoneypot] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Track form open time to flag instant automated bot submissions
  const openedAtRef = useRef<number>(Date.now());

  const trimmedLength = text.trim().length;
  const activeStars = hoveredRating || rating;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!author.trim()) {
      setError('Please enter your name.');
      return;
    }
    if (trimmedLength < 15) {
      setError('Please share at least 15 characters about your experience.');
      return;
    }
    if (!confirmedGenuine) {
      setError('Please confirm that this review reflects your genuine experience.');
      return;
    }

    setIsSubmitting(true);
    try {
      const elapsedMs = Date.now() - openedAtRef.current;
      const result = await reviewService.submitReviewWithModeration(companyId, {
        author: author.trim(),
        authorId: userId || 'guest',
        rating,
        text: text.trim(),
        projectType,
        honeypot,
        elapsedMs,
      });

      if (result.status === 'rejected') {
        setError(result.message);
        return;
      }

      setText('');
      setConfirmedGenuine(false);
      openedAtRef.current = Date.now();
      onReviewSubmitted(result);
    } catch (err) {
      console.error('Failed to submit review:', err);
      setError('Could not submit your review right now. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-gray-900/90 border border-gray-700/80 rounded-xl p-5 space-y-4"
      noValidate
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-base font-bold text-white">
            Write a Review{companyName ? ` for ${companyName}` : ''}
          </h4>
          <p className="text-xs text-gray-400 mt-0.5">
            Help property owners and project managers evaluate accuracy, communication, and turnaround.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
          <ShieldCheckIcon className="w-4 h-4" />
          Spam-protected
        </span>
      </div>

      {error && (
        <div
          role="alert"
          className="text-sm text-red-200 bg-red-950/60 border border-red-700/70 rounded-lg px-3.5 py-2.5"
        >
          {error}
        </div>
      )}

      {/* Hidden honeypot field for automated bots */}
      <div className="sr-only" aria-hidden="true">
        <label htmlFor={`website_hp_${companyId}`}>Leave this field blank</label>
        <input
          id={`website_hp_${companyId}`}
          type="text"
          name="website_hp"
          tabIndex={-1}
          autoComplete="off"
          value={honeypot}
          onChange={(e) => setHoneypot(e.target.value)}
        />
      </div>

      {/* Star Rating Selector */}
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">
          Overall Rating
        </label>
        <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Star rating">
          {[1, 2, 3, 4, 5].map((star) => {
            const isSelected = star <= activeStars;
            return (
              <button
                key={star}
                type="button"
                role="radio"
                aria-checked={rating === star}
                aria-label={`${star} star${star > 1 ? 's' : ''} - ${RATING_LABELS[star]}`}
                onClick={() => setRating(star)}
                onMouseEnter={() => setHoveredRating(star)}
                onMouseLeave={() => setHoveredRating(0)}
                className="p-1.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent transition-transform hover:scale-110 min-w-[40px] min-h-[40px] flex items-center justify-center"
              >
                <StarIcon
                  className={`w-7 h-7 transition-colors ${
                    isSelected ? 'text-brand-accent fill-brand-accent' : 'text-gray-600'
                  }`}
                />
              </button>
            );
          })}
          <span className="ml-2 text-sm font-semibold text-white tabular-nums">
            {activeStars}.0 · <span className="text-brand-accent">{RATING_LABELS[activeStars]}</span>
          </span>
        </div>
      </div>

      {/* Reviewer Name & Project Type */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor={`review-author-${companyId}`} className="block text-xs font-semibold text-gray-300 mb-1.5">
            Your Name
          </label>
          <input
            id={`review-author-${companyId}`}
            type="text"
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            placeholder="e.g., Alex Morgan"
            maxLength={80}
            required
            className="w-full h-10 bg-gray-800 border border-gray-700 rounded-lg px-3 text-sm text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-brand-accent focus:border-brand-accent"
          />
        </div>
        <div>
          <label htmlFor={`review-project-${companyId}`} className="block text-xs font-semibold text-gray-300 mb-1.5">
            Survey / Project Type
          </label>
          <select
            id={`review-project-${companyId}`}
            value={projectType}
            onChange={(e) => setProjectType(e.target.value)}
            className="w-full h-10 bg-gray-800 border border-gray-700 rounded-lg px-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-brand-accent focus:border-brand-accent"
          >
            {PROJECT_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Detailed Comment */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label htmlFor={`review-text-${companyId}`} className="block text-xs font-semibold text-gray-300">
            Detailed Review
          </label>
          <span
            className={`text-xs tabular-nums ${
              trimmedLength < 15 ? 'text-gray-400' : 'text-gray-400'
            }`}
          >
            {trimmedLength} / 2000 {trimmedLength < 15 ? '(min 15)' : ''}
          </span>
        </div>
        <textarea
          id={`review-text-${companyId}`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={4}
          maxLength={2000}
          placeholder="Describe the scope of your survey, deliverables, communication, and timeliness..."
          required
          className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-brand-accent focus:border-brand-accent resize-y"
        />
      </div>

      {/* Authenticity Attestation */}
      <label className="flex items-start gap-2.5 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={confirmedGenuine}
          onChange={(e) => setConfirmedGenuine(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-gray-600 bg-gray-800 text-brand-accent focus:ring-brand-accent"
        />
        <span className="text-xs text-gray-400 leading-relaxed">
          I confirm this review is based on my genuine experience with this surveying firm and contains no promotional links or spam.
        </span>
      </label>

      <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-gray-800">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="h-10 px-4 rounded-lg text-sm font-semibold text-gray-300 hover:text-white hover:bg-gray-800 transition-colors"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={isSubmitting}
          className="h-10 px-5 rounded-lg bg-brand-accent hover:bg-amber-400 text-black font-bold text-sm transition-colors disabled:opacity-50"
        >
          {isSubmitting ? 'Screening & Posting...' : 'Submit Review'}
        </button>
      </div>
    </form>
  );
};
