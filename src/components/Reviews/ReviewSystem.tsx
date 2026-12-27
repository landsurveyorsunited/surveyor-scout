import React, { useEffect, useMemo, useState } from 'react';
import { StarIcon, FlagIcon, ShieldCheckIcon, CheckCircleIcon } from '../icons.tsx';
import { Review, User } from '../../types.ts';
import { reviewService, ReviewSubmissionResult } from '../../services/reviewService.ts';
import { ReviewForm } from './ReviewForm.tsx';
import { NotifyToggle } from '../NotifyToggle.tsx';

interface ReviewSystemProps {
  companyId: string;
  companyName?: string;
  initialReviews?: Review[];
  currentUser?: User | null;
  defaultOpenForm?: boolean;
  onReviewsChanged?: (reviews: Review[], averageRating: number) => void;
}

const REPORT_REASONS = [
  'Spam or fake review',
  'Conflict of interest / competitor',
  'Abusive or inappropriate language',
  'Wrong company or off-topic',
];

export const ReviewSystem: React.FC<ReviewSystemProps> = ({
  companyId,
  companyName,
  initialReviews = [],
  currentUser,
  defaultOpenForm = false,
  onReviewsChanged,
}) => {
  const [reviews, setReviews] = useState<Review[]>(initialReviews);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string>('');
  const [reloadTick, setReloadTick] = useState(0);
  const [reportError, setReportError] = useState<string>('');
  const [showForm, setShowForm] = useState<boolean>(defaultOpenForm);
  const [sortBy, setSortBy] = useState<'newest' | 'highest' | 'lowest'>('newest');
  const [starFilter, setStarFilter] = useState<number>(0);
  const [submissionNotice, setSubmissionNotice] = useState<{
    type: 'published' | 'flagged';
    text: string;
  } | null>(null);

  // Per-review reporting UI state
  const [reportingReviewId, setReportingReviewId] = useState<string | null>(null);
  const [selectedReportReason, setSelectedReportReason] = useState<string>(REPORT_REASONS[0]);
  const [reportedIds, setReportedIds] = useState<Set<string>>(new Set());
  const [isSubmittingReport, setIsSubmittingReport] = useState<boolean>(false);

  // Owner replies
  const canReply = !!currentUser && (currentUser.role === 'admin' || ((currentUser as any).ownedCompanyIds || []).includes(companyId));
  const [replyingId, setReplyingId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [replyBusy, setReplyBusy] = useState(false);
  const [replyError, setReplyError] = useState('');
  const saveReply = async (reviewId: string) => {
    setReplyBusy(true);
    setReplyError('');
    try {
      const ownerReply = await reviewService.replyToReview(reviewId, replyDraft.trim());
      setReviews(prev => prev.map(r => (r.id === reviewId ? { ...r, ownerReply: ownerReply || undefined } : r)));
      setReplyingId(null);
    } catch (e) {
      setReplyError((e as Error).message || 'Could not save your reply.');
    } finally {
      setReplyBusy(false);
    }
  };

  useEffect(() => {
    setShowForm(defaultOpenForm);
  }, [defaultOpenForm, companyId]);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setLoadError('');
    reviewService
      .getReviews(companyId, { throwOnError: true })
      .then((fetched) => {
        if (!active) return;
        setReviews(fetched);
      })
      .catch((e) => {
        if (active) setLoadError((e as Error)?.message || 'Could not load reviews.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [companyId, reloadTick]);

  const averageRating = useMemo(() => {
    if (reviews.length === 0) return 0;
    const sum = reviews.reduce((acc, r) => acc + Number(r.rating || 0), 0);
    return Number((sum / reviews.length).toFixed(1));
  }, [reviews]);

  const ratingDistribution = useMemo(() => {
    const counts = [0, 0, 0, 0, 0, 0];
    reviews.forEach((r) => {
      const rounded = Math.max(1, Math.min(5, Math.round(Number(r.rating) || 0)));
      counts[rounded] += 1;
    });
    return [5, 4, 3, 2, 1].map((stars) => ({
      stars,
      count: counts[stars],
      percent: reviews.length > 0 ? Math.round((counts[stars] / reviews.length) * 100) : 0,
    }));
  }, [reviews]);

  const visibleReviews = useMemo(() => {
    let list = [...reviews];
    if (starFilter > 0) {
      list = list.filter((r) => Math.round(Number(r.rating)) === starFilter);
    }
    if (sortBy === 'highest') {
      list.sort((a, b) => Number(b.rating) - Number(a.rating));
    } else if (sortBy === 'lowest') {
      list.sort((a, b) => Number(a.rating) - Number(b.rating));
    } else {
      list.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    }
    return list;
  }, [reviews, starFilter, sortBy]);

  const handleReviewSubmitted = (result: ReviewSubmissionResult) => {
    if (result.status === 'published' && result.review) {
      const updated = [result.review, ...reviews.filter((r) => r.id !== result.review!.id)];
      setReviews(updated);
      const newAvg =
        updated.length > 0
          ? Number(
              (updated.reduce((acc, r) => acc + Number(r.rating || 0), 0) / updated.length).toFixed(1)
            )
          : 0;
      onReviewsChanged?.(updated, newAvg);
      setSubmissionNotice({ type: 'published', text: result.message });
    } else if (result.status === 'flagged_for_moderation') {
      setSubmissionNotice({ type: 'flagged', text: result.message });
    }
    setShowForm(false);
  };

  const handleSubmitReport = async (review: Review) => {
    setIsSubmittingReport(true);
    setReportError('');
    try {
      await reviewService.reportReview(
        companyId,
        review.id,
        selectedReportReason,
        review.text,
        companyName,
        { authorName: review.author, rating: review.rating }
      );
      setReportedIds((prev) => new Set(prev).add(review.id));
      setReportingReviewId(null);
    } catch (e) {
      setReportError((e as Error)?.message || 'Could not send your report. Please try again.');
    } finally {
      setIsSubmittingReport(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Summary & Distribution Card */}
      <div className="bg-gray-900/70 border border-gray-800 rounded-xl p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          {/* Score readout */}
          <div className="flex items-center gap-4">
            <div className="text-center min-w-[80px]">
              <div className="text-4xl font-black text-white tabular-nums leading-none">
                {reviews.length > 0 ? averageRating.toFixed(1) : '—'}
              </div>
              <div className="flex items-center justify-center gap-0.5 mt-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <StarIcon
                    key={star}
                    className={`w-4 h-4 ${
                      star <= Math.round(averageRating)
                        ? 'text-brand-accent fill-brand-accent'
                        : 'text-gray-700'
                    }`}
                  />
                ))}
              </div>
              <p className="text-xs text-gray-400 mt-1.5 tabular-nums">
                {reviews.length} {reviews.length === 1 ? 'review' : 'reviews'}
              </p>
            </div>

            {/* Clickable 5-to-1 distribution */}
            <div className="flex-1 min-w-[180px] sm:min-w-[240px] space-y-1.5">
              {ratingDistribution.map((row) => {
                const isSelected = starFilter === row.stars;
                return (
                  <button
                    key={row.stars}
                    type="button"
                    onClick={() => setStarFilter(isSelected ? 0 : row.stars)}
                    className={`w-full flex items-center gap-2.5 text-xs group rounded px-1 py-0.5 transition-colors ${
                      isSelected ? 'bg-brand-accent/15 text-brand-accent' : 'text-gray-400 hover:text-white'
                    }`}
                  >
                    <span className="w-8 text-right font-semibold tabular-nums">{row.stars}★</span>
                    <div className="flex-1 h-2 bg-gray-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isSelected ? 'bg-brand-accent' : 'bg-brand-accent/80 group-hover:bg-brand-accent'
                        }`}
                        style={{ width: `${row.percent}%` }}
                      />
                    </div>
                    <span className="w-7 text-right tabular-nums">{row.count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row md:flex-col items-stretch sm:items-center md:items-end gap-2">
            <button
              type="button"
              onClick={() => {
                setSubmissionNotice(null);
                setShowForm((prev) => !prev);
              }}
              className="h-10 px-5 rounded-lg bg-brand-accent hover:bg-amber-400 text-black font-bold text-sm transition-colors whitespace-nowrap"
            >
              {showForm ? 'Close Review Form' : 'Write a Review'}
            </button>
            <span className="text-xs text-gray-400 inline-flex items-center gap-1">
              <ShieldCheckIcon className="w-3.5 h-3.5 text-emerald-400" />
              Automated anti-spam & moderation
            </span>
          </div>
        </div>
      </div>

      {/* Post-submission status banner */}
      {submissionNotice && (
        <div
          role="status"
          className={`flex items-start gap-3 rounded-xl px-4 py-3 text-sm border ${
            submissionNotice.type === 'published'
              ? 'bg-emerald-950/50 border-emerald-700/70 text-emerald-200'
              : 'bg-amber-950/50 border-amber-700/70 text-amber-200'
          }`}
        >
          <CheckCircleIcon className="w-5 h-5 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-semibold">{submissionNotice.text}</p>
            <NotifyToggle label={`Notify me when ${companyName || 'the firm'} replies`} className="mt-2 h-8 text-xs" />
          </div>
          <button
            type="button"
            onClick={() => setSubmissionNotice(null)}
            className="text-xs underline opacity-80 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Review Form */}
      {showForm && (
        <ReviewForm
          companyId={companyId}
          companyName={companyName}
          initialAuthor={currentUser?.name || ''}
          userId={currentUser?.id}
          onReviewSubmitted={handleReviewSubmitted}
          onCancel={() => setShowForm(false)}
        />
      )}

      {/* Sort & Active Filter Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-gray-400">
          <span className="font-semibold text-gray-200 tabular-nums">
            Showing {visibleReviews.length} of {reviews.length}
          </span>
          {starFilter > 0 && (
            <button
              type="button"
              onClick={() => setStarFilter(0)}
              className="text-brand-accent hover:underline font-semibold"
            >
              Clear {starFilter}-star filter
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor={`review-sort-${companyId}`} className="text-xs text-gray-400">
            Sort by
          </label>
          <select
            id={`review-sort-${companyId}`}
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'newest' | 'highest' | 'lowest')}
            className="h-9 bg-gray-800 border border-gray-700 rounded-lg px-2.5 text-xs font-medium text-white focus:outline-none focus:ring-2 focus:ring-brand-accent"
          >
            <option value="newest">Most Recent</option>
            <option value="highest">Highest Rated</option>
            <option value="lowest">Lowest Rated</option>
          </select>
        </div>
      </div>

      {/* Review List */}
      {loadError && !isLoading && (
        <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-red-950/50 border border-red-700/60 text-red-200 text-sm" role="alert">
          <span className="flex-1">Could not load reviews: {loadError}</span>
          <button type="button" onClick={() => setReloadTick((t) => t + 1)} className="underline font-bold">Retry</button>
        </div>
      )}
      {isLoading && reviews.length === 0 ? (
        <div className="py-10 text-center text-sm text-gray-400">Loading reviews...</div>
      ) : loadError && reviews.length === 0 ? null : visibleReviews.length === 0 ? (
        <div className="bg-gray-900/50 border border-gray-800 rounded-xl p-8 text-center">
          <p className="text-gray-300 font-semibold">
            {starFilter > 0
              ? `No ${starFilter}-star reviews yet.`
              : 'No reviews yet for this surveyor.'}
          </p>
          <p className="text-xs text-gray-400 mt-1">
            Have you worked with {companyName || 'this firm'}? Share your experience above.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-gray-800 border border-gray-800 rounded-xl bg-gray-900/40 overflow-hidden">
          {visibleReviews.map((review) => {
            const isReported = reportedIds.has(review.id);
            const isReporting = reportingReviewId === review.id;
            return (
              <article key={review.id} className="p-5 space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-bold text-white">{review.author}</span>
                      {review.verifiedClient && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-bold">Verified client</span>
                      )}
                      {review.projectType && (
                        <span className="text-xs text-gray-400">· {review.projectType}</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <div className="flex items-center gap-0.5" aria-label={`${review.rating} out of 5 stars`}>
                        {[1, 2, 3, 4, 5].map((star) => (
                          <StarIcon
                            key={star}
                            className={`w-3.5 h-3.5 ${
                              star <= Math.round(Number(review.rating))
                                ? 'text-brand-accent fill-brand-accent'
                                : 'text-gray-700'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-xs text-gray-400 tabular-nums">{review.date}</span>
                    </div>
                  </div>

                  {/* Report / Flag Button */}
                  {isReported ? (
                    <span className="text-xs text-amber-400 font-medium">Reported for review</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setReportingReviewId(isReporting ? null : review.id); setReportError('');
                        setSelectedReportReason(REPORT_REASONS[0]);
                      }}
                      className="inline-flex items-center gap-1 text-xs text-gray-400 hover:text-amber-400 transition-colors px-2 py-1 rounded-md hover:bg-gray-800/80"
                      title="Report spam or fake review"
                    >
                      <FlagIcon className="w-3.5 h-3.5" />
                      <span>Report</span>
                    </button>
                  )}
                </div>

                <p className="text-sm text-gray-300 leading-relaxed whitespace-pre-line">
                  {review.text}
                </p>

                {/* Owner's public reply */}
                {review.ownerReply && replyingId !== review.id && (
                  <div className="mt-3 ml-3 pl-3 border-l-2 border-brand-accent/60">
                    <p className="text-xs font-bold text-brand-accent">
                      Response from {companyName || 'the firm'}
                      {review.ownerReply.date && <span className="font-normal text-gray-400"> · {review.ownerReply.date}</span>}
                    </p>
                    <p className="text-sm text-gray-300 whitespace-pre-line mt-0.5">{review.ownerReply.text}</p>
                  </div>
                )}
                {canReply && replyingId !== review.id && (
                  <button
                    type="button"
                    onClick={() => { setReplyingId(review.id); setReplyDraft(review.ownerReply?.text || ''); setReplyError(''); }}
                    className="mt-2 text-xs font-semibold text-brand-accent hover:underline"
                  >
                    {review.ownerReply ? 'Edit reply' : 'Reply publicly'}
                  </button>
                )}
                {canReply && replyingId === review.id && (
                  <div className="mt-3 space-y-2">
                    <label htmlFor={`reply-${review.id}`} className="sr-only">Your public reply</label>
                    <textarea
                      id={`reply-${review.id}`}
                      value={replyDraft}
                      onChange={(e) => setReplyDraft(e.target.value)}
                      rows={3}
                      maxLength={2000}
                      placeholder="Thank the client or address their feedback. Your reply is public."
                      className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-brand-accent"
                    />
                    {replyError && <p className="text-xs text-red-400" role="alert">{replyError}</p>}
                    <div className="flex gap-2">
                      <button type="button" disabled={replyBusy} onClick={() => saveReply(review.id)} className="h-9 px-3.5 rounded-lg bg-brand-accent text-black text-xs font-bold disabled:opacity-50">
                        {replyBusy ? 'Saving…' : replyDraft.trim() ? 'Post reply' : review.ownerReply ? 'Remove reply' : 'Post reply'}
                      </button>
                      <button type="button" onClick={() => setReplyingId(null)} className="h-9 px-3 rounded-lg text-xs text-gray-300 hover:text-white">Cancel</button>
                    </div>
                  </div>
                )}

                {/* Inline Report Form */}
                {isReporting && (
                  <div className="mt-3 p-3.5 rounded-lg bg-gray-800/80 border border-gray-700 space-y-2.5">
                    <p className="text-xs font-semibold text-gray-200">
                      Why are you reporting this review?
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <select
                        value={selectedReportReason}
                        onChange={(e) => setSelectedReportReason(e.target.value)}
                        className="flex-1 h-9 bg-gray-900 border border-gray-700 rounded-lg px-2.5 text-xs text-white focus:outline-none focus:ring-2 focus:ring-brand-accent"
                      >
                        {REPORT_REASONS.map((reason) => (
                          <option key={reason} value={reason}>
                            {reason}
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleSubmitReport(review)}
                          disabled={isSubmittingReport}
                          className="h-9 px-3.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold transition-colors disabled:opacity-50"
                        >
                          {isSubmittingReport ? 'Sending...' : 'Submit Flag'}
                        </button>
                        <button
                          type="button"
                          onClick={() => { setReportingReviewId(null); setReportError(''); }}
                          className="h-9 px-3 rounded-lg text-xs text-gray-400 hover:text-white"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                    {reportError && <p className="text-xs text-red-400" role="alert">{reportError}</p>}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
