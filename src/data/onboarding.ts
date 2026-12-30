/** Choices shared by sign-up and the claim-or-list wizard, so the same words land in the data. */

/** A person's role at their surveying firm. */
export const FIRM_ROLES = ['Owner', 'Partner', 'Office manager', 'Surveyor in responsible charge', 'Other'];

/** The services homeowners and clients search for most. */
export const SURVEY_SERVICES = [
  'Boundary', 'ALTA/NSPS', 'Topographic', 'Construction staking', 'Elevation certificate',
  'Subdivision', 'Mortgage / loan', 'As-built', 'Easement', 'Drone / UAV',
];

/** Firm size choices. Each saves a head count that lands in the directory's small / medium / large filter. */
export const FIRM_SIZES = [
  { label: 'Just me', count: 1 },
  { label: '2–9 people', count: 5 },
  { label: '10–49 people', count: 25 },
  { label: '50+ people', count: 50 },
];
