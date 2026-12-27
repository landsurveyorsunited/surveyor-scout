import { Review } from '../types.ts';
import { api } from './api.ts';
import { loadCompanies } from './database.ts';

export interface ReviewSubmissionInput extends Omit<Review, 'id' | 'date'> {
  honeypot?: string;
  elapsedMs?: number;
  projectType?: string;
}

export interface ReviewSubmissionResult {
  review: Review | null;
  status: 'published' | 'flagged_for_moderation' | 'rejected';
  message: string;
  moderationReason?: string;
}

/**
 * Reviews are stored on the server, one per signed-in account per firm. The
 * server computes each firm's rating from published reviews only, holds
 * suspicious text for moderation, and blocks owners from reviewing their own firm.
 */
export const reviewService = {
  submitReviewWithModeration: async (companyId: string, input: ReviewSubmissionInput): Promise<ReviewSubmissionResult> => {
    if (input.honeypot) return { review: null, status: 'rejected', message: 'Submission blocked.' };
    if ((input.elapsedMs ?? 10000) < 3000) {
      return { review: null, status: 'rejected', message: 'That was quick — please take a moment to write your review.' };
    }
    try {
      const res = await api<{ review: Review; status: 'published' | 'pending' }>(`/api/companies/${encodeURIComponent(companyId)}/reviews`, {
        body: { rating: input.rating, text: input.text },
      });
      await loadCompanies(true);
      if (res.status === 'published') {
        return { review: res.review, status: 'published', message: 'Thanks! Your review is live.' };
      }
      return {
        review: res.review,
        status: 'flagged_for_moderation',
        message: 'Thanks! Your review will appear after a quick moderator check.',
        moderationReason: 'Held for review',
      };
    } catch (err: any) {
      return { review: null, status: 'rejected', message: err.message || 'Could not submit your review.' };
    }
  },

  addReview: async (companyId: string, review: ReviewSubmissionInput): Promise<Review | null> => {
    const result = await reviewService.submitReviewWithModeration(companyId, review);
    return result.status === 'published' ? result.review : null;
  },

  /**
   * Published reviews for a firm (plus the visitor's own pending one).
   * Pass `throwOnError` to tell a failed load apart from "no reviews"; otherwise a failure resolves to [].
   */
  getReviews: async (companyId: string, opts: { throwOnError?: boolean } = {}): Promise<Review[]> => {
    try {
      const res = await api<{ reviews: Review[] }>(`/api/companies/${encodeURIComponent(companyId)}/reviews`);
      return res.reviews.map((r) => ({ ...r, status: r.status === 'pending' ? 'pending_manual_review' : 'published' }));
    } catch (err) {
      if (opts.throwOnError) throw err;
      return [];
    }
  },

  /** Admin: reviews held by the spam check or reported by visitors. */
  getPendingModerationReviews: async (): Promise<Review[]> => {
    const res = await api<{ reviews: Review[] }>('/api/reviews/moderation');
    return res.reviews.map((r: any) => ({
      ...r,
      status: r.status === 'pending' ? 'pending_manual_review' : 'flagged_for_moderation',
      flagCount: r.reports,
      moderationReason: r.status === 'pending' ? 'Held by spam check' : `Reported ${r.reports} time(s)`,
    }));
  },

  getPublishedReviewCount: async (): Promise<number> => {
    try {
      return (await api<{ publishedCount: number }>('/api/reviews/moderation')).publishedCount;
    } catch {
      return 0;
    }
  },

  approveReview: async (_companyId: string, reviewId: string): Promise<void> => {
    await api(`/api/reviews/${encodeURIComponent(reviewId)}/approve`, { body: {} });
    await loadCompanies(true);
  },

  removeReview: async (_companyId: string, reviewId: string): Promise<void> => {
    await api(`/api/reviews/${encodeURIComponent(reviewId)}`, { method: 'DELETE' });
    await loadCompanies(true);
  },

  /** Firm owner / admin: post, edit or (with empty text) remove the public reply to a review. */
  replyToReview: async (reviewId: string, text: string): Promise<Review['ownerReply'] | null> => {
    const res = await api<{ ownerReply: Review['ownerReply'] | null }>(`/api/reviews/${encodeURIComponent(reviewId)}/reply`, { body: { text } });
    return res.ownerReply;
  },

  reportReview: async (
    companyId: string,
    reviewId: string,
    reason: string,
    reviewText?: string,
    companyName?: string,
    metadata?: { authorName?: string; rating?: number }
  ): Promise<void> => {
    // Reports are stored on the server only; the admin Reviews tab reads them from there.
    await api(`/api/reviews/${encodeURIComponent(reviewId)}/report`, { body: { reason } });
  },
};
