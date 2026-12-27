/** Anonymous, per-day usage counters for the admin dashboard (no user ids, no search text). */
type UsageType = 'search_directory' | 'search_jobs' | 'profile_view' | 'job_view' | 'apply_click' | 'imported_apply' | 'market_view' | 'market_share'
  | 'onboard_start' | 'onboard_search' | 'onboard_details' | 'onboard_signin' | 'onboard_submit';

export function trackUsage(type: UsageType, details: {companyId?:string;jobId?:string;source?:'academy';src?:string}={}) {
  try {
    fetch('/api/usage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type,...details }), keepalive: true }).catch(() => {});
  } catch { /* never let analytics break the app */ }
}
