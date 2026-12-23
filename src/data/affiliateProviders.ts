/**
 * Publisher-program directory for Admin → Affiliate connections. Ids match AFF_P in server.js.
 * Only official entry points that were supplied and checked are listed. A credentials/portal link is shown only after an
 * admin records the one the provider issues.
 * kind: 'application' = publisher application form, 'contact' = partner contact form or team, 'info' = information page.
 */
export interface ProviderInfo {
  id: string;
  name: string;
  signup: { url: string; label: string; kind: 'application' | 'contact' | 'info' };
  docs?: { url: string; label: string }[];
  terms?: { url: string; label: string };
  guidance: string;
  /** Business-development lead only: no integration until an agreement and spec exist. */
  lead?: boolean;
  /** The provider's live search API needs IP allow-listing, which this runtime can't offer. */
  staticIpForLive?: boolean;
}

export const AFTER_APPROVAL = 'Credentials or a private feed URL are issued after approval.';

export const PROVIDERS: ProviderInfo[] = [
  { id: 'jooble', name: 'Jooble', signup: { url: 'https://jooble.org/affiliate/', label: 'Jooble affiliate program', kind: 'application' },
    guidance: 'Request an approved publisher feed filtered by U.S. geography and surveying titles. Use the issued feed URL or credentials. Keep any separate public search API distinct from the approved commission-bearing feed.' },
  { id: 'talent', name: 'Talent.com', signup: { url: 'https://employers.talent.com/publishers', label: 'Talent.com publishers', kind: 'application' },
    guidance: 'Request approved publisher XML or job search API access, plus the tracking and reporting specification.' },
  { id: 'talroo', name: 'Talroo', signup: { url: 'https://docs.talroo.com/docs/guides/publisher-program/how-to-apply', label: 'How to apply (publisher program)', kind: 'application' },
    docs: [{ url: 'https://docs.talroo.com/docs/guides/publisher-program', label: 'Publisher program guide' }],
    guidance: 'Follow the publisher application process. Add the private feed or API credentials after approval.' },
  { id: 'jobg8', name: 'Jobg8', signup: { url: 'https://www.jobg8.com/ReceivingJobs.aspx', label: 'Receiving jobs (partner team)', kind: 'contact' },
    guidance: 'Request access from the partner team. Record the approved feed format, payout event, and any fees.' },
  { id: 'careerjet', name: 'Careerjet', signup: { url: 'https://www.careerjet.com/partners/publishers', label: 'Careerjet publishers', kind: 'application' },
    terms: { url: 'https://www.careerjet.com/partners/api/terms-and-conditions', label: 'API terms and conditions' }, staticIpForLive: true,
    guidance: 'Support approved live search or an official widget. Enable the search API only when its outbound IP requirements are met. Add XML ingestion only when Careerjet provides separate feed access and confirms the applicable storage and display rights.' },
  { id: 'adzuna', name: 'Adzuna', signup: { url: 'https://www.adzuna.com/hire/partners/', label: 'Adzuna partners (sponsored publisher feed)', kind: 'contact' },
    guidance: 'Request a sponsored publisher feed and confirm tracking and payout. The public developer API is a separate connection ("Adzuna Developer API"); developer and paid publisher credentials are never shared.' },
  { id: 'adzuna_dev', name: 'Adzuna Developer API', signup: { url: 'https://developer.adzuna.com/', label: 'Adzuna developer portal', kind: 'application' },
    docs: [{ url: 'https://developer.adzuna.com/', label: 'Public developer API documentation' }],
    guidance: 'Separate from the paid sponsored feed. Use only where its terms permit display on Surveyor Scout. Developer credentials never count as publisher credentials.' },
  { id: 'joblookup', name: 'JobLookup', signup: { url: 'https://joblookup.com/publisher/faq', label: 'Publisher FAQ and application', kind: 'application' },
    guidance: 'Request publisher Feed API access and add the issued credentials and tracking details.' },
  { id: 'whatjobs', name: 'WhatJobs', signup: { url: 'https://www.whatjobs.com/info/legal/publisher-program-terms/', label: 'Publisher contact (listed in the program terms)', kind: 'contact' },
    terms: { url: 'https://www.whatjobs.com/info/legal/publisher-program-terms/', label: 'Publisher program terms' },
    guidance: 'Use the publisher contact listed in the terms and the approved XML or API specification. Record the contractual refresh, attribution, display, redistribution, and structured-data rules.' },
  { id: 'bigjobsite', name: 'The BIG Jobsite', signup: { url: 'https://us.thebigjobsite.com/recruiter-affiliate', label: 'U.S. affiliate request', kind: 'contact' },
    guidance: 'Request a U.S. affiliate content feed, tracking details, and CPC or CPA terms.' },
  { id: 'jobtarget', name: 'JobTarget', signup: { url: 'https://www.jobtarget.com/job-board-partner', label: 'Job board partner onboarding', kind: 'contact' },
    guidance: 'Request partner onboarding, permitted integration methods, and written payout terms.' },
  { id: 'lensa', name: 'Lensa', signup: { url: 'https://lensa.com/affiliate-program-landing', label: 'Publisher form', kind: 'application' },
    guidance: 'Request native listings, widget options, or another approved placement and confirm the payable event.' },
  { id: 'jobtome', name: 'Jobtome', signup: { url: 'https://ads.jobtome.com/affiliates/faq', label: 'Affiliate FAQ and signup', kind: 'application' },
    guidance: 'Request approved publisher API feed or widget access and sponsored-job tracking.' },
  { id: 'quicktojobs', name: 'QuickToJobs', signup: { url: 'https://www.quicktojob.com/marketplace/partner-account', label: 'Partner account request', kind: 'application' },
    guidance: 'Request a filtered feed sample and verify payout terms before activation.' },
  { id: 'realjobs', name: 'RealJobs.Network', signup: { url: 'https://realjobs.net/', label: 'RealJobs.Network (contact for publisher access)', kind: 'contact' },
    guidance: 'Request publisher access and confirm inventory, payout currency, and reporting before activation.' },
  { id: 'joblift', name: 'Joblift', signup: { url: 'https://joblift.com/affiliate/', label: 'Affiliate program page', kind: 'application' },
    guidance: 'Verify U.S. onboarding, supported feed formats, and current commercial terms.' },
  { id: 'jobboardnetwork', name: 'JobBoard.com Network', signup: { url: 'https://www.jobboard.com/network/', label: 'Network information', kind: 'info' },
    guidance: 'Confirm that its network can supply an independently hosted job board before configuring a connection.' },
  { id: 'appcast', name: 'Appcast', signup: { url: 'https://www.appcast.io/partners/', label: 'Partners page (business-development lead)', kind: 'contact' }, lead: true,
    guidance: 'Business-development lead. Enable integration only if Appcast supplies a publisher agreement and technical specification.' },
];
export const providerInfo = (id: string) => PROVIDERS.find((p) => p.id === id);
