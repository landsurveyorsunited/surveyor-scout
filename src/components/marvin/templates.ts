// Marvin's templates: a few short fields each, turned into a full prompt.
// Empty optional fields are left out, so nobody has to delete [brackets].

export type TemplateField = {
  key: string;
  label: string;
  placeholder?: string;
  multiline?: boolean;
  required?: boolean;
};

export type MarvinTemplate = {
  id: string;
  category: 'For Job Seekers' | 'For Employers';
  title: string;
  intro: string; // what Marvin is asked to do
  fields: TemplateField[];
  outro?: string; // extra instructions after the details
};

export const TEMPLATES: MarvinTemplate[] = [
  {
    id: 'resume-summary',
    category: 'For Job Seekers',
    title: 'Resume summary',
    intro: "Act as a professional resume writer. Write a compelling 3-4 sentence professional summary for a land surveyor's resume that highlights key qualifications.",
    fields: [
      { key: 'years', label: 'Years of experience', placeholder: '6', required: true },
      { key: 'role', label: 'Target role', placeholder: 'Party Chief', required: true },
      { key: 'specialties', label: 'Specializations', placeholder: 'ALTA/NSPS, construction staking, UAS mapping' },
      { key: 'tools', label: 'Software & equipment', placeholder: 'Civil 3D, Trimble Business Center, R12i' },
      { key: 'company', label: 'Kind of company', placeholder: 'Large engineering firm' },
    ],
  },
  {
    id: 'cover-letter',
    category: 'For Job Seekers',
    title: 'Cover letter',
    intro: 'Act as a career coach and draft a professional cover letter. The tone should be enthusiastic but professional.',
    fields: [
      { key: 'job', label: 'Job title', placeholder: 'Survey Technician', required: true },
      { key: 'company', label: 'Company', placeholder: 'Summit Geomatics', required: true },
      { key: 'requirements', label: 'Key requirements from the ad', placeholder: 'Data collector experience, fieldwork in all weather', multiline: true },
      { key: 'experience', label: 'My relevant experience', placeholder: 'Geomatics degree, 2 summers running a total station', multiline: true },
      { key: 'admire', label: 'Something I admire about them', placeholder: 'Their downtown revitalization project' },
    ],
  },
  {
    id: 'thank-you',
    category: 'For Job Seekers',
    title: 'Interview thank-you',
    intro: 'Draft a concise, professional thank-you email to send after a job interview. Reiterate my enthusiasm for the role and the company.',
    fields: [
      { key: 'job', label: 'Position', placeholder: 'Land Surveyor', required: true },
      { key: 'interviewer', label: 'Interviewer', placeholder: 'Jane Doe, Project Manager' },
      { key: 'topic', label: 'A good moment from the interview', placeholder: 'Their use of drones for topo surveys' },
      { key: 'skill', label: 'Skill to re-emphasize', placeholder: 'AutoCAD Civil 3D' },
    ],
  },
  {
    id: 'profile-about',
    category: 'For Job Seekers',
    title: 'Profile "About me"',
    intro: "Write a professional yet approachable 3-5 sentence 'About Me' summary for my Surveyor Scout profile.",
    fields: [
      { key: 'role', label: 'Role / title', placeholder: 'Licensed Professional Surveyor', required: true },
      { key: 'years', label: 'Years of experience', placeholder: '12' },
      { key: 'expertise', label: 'Core expertise', placeholder: 'Boundary analysis, subdivision platting' },
      { key: 'tools', label: 'Technical skills', placeholder: 'Trimble GNSS, drone photogrammetry, GIS' },
      { key: 'goal', label: 'Career goal or passion', placeholder: 'Mentoring the next generation of surveyors' },
    ],
  },
  {
    id: 'career-path',
    category: 'For Job Seekers',
    title: 'Career path advice',
    intro: 'Act as a senior land surveyor and career mentor. Give me advice on career progression in land surveying.',
    fields: [
      { key: 'role', label: 'Current role', placeholder: 'Instrument Operator', required: true },
      { key: 'years', label: 'Years of experience', placeholder: '2' },
      { key: 'state', label: 'State', placeholder: 'Florida' },
      { key: 'goal', label: '5-year goal', placeholder: 'Earn my PLS', required: true },
    ],
    outro: 'What are the next logical steps? Which technical skills, soft skills and certifications (CST, LSIT, PLS) should I focus on? Licensing rules vary by state, so remind me to confirm with my state board.',
  },
  {
    id: 'job-description',
    category: 'For Employers',
    title: 'Improve a job description',
    intro: "Rewrite and improve this job description so it attracts top land surveying talent. Use sections for 'What You'll Do', 'What You'll Bring' and 'Why You'll Love Working Here'.",
    fields: [
      { key: 'role', label: 'Role title', placeholder: 'Professional Land Surveyor', required: true },
      { key: 'duties', label: 'Responsibilities', placeholder: 'Paste the current bullet points', multiline: true },
      { key: 'requirements', label: 'Requirements', placeholder: 'Paste the current bullet points', multiline: true },
      { key: 'benefits', label: 'Benefits to highlight', placeholder: 'LiDAR & drone tech, flexible schedule' },
      { key: 'culture', label: 'Company culture', placeholder: 'Stable, family-owned' },
    ],
  },
  {
    id: 'interview-questions',
    category: 'For Employers',
    title: 'Interview questions',
    intro: 'Generate interview questions that assess technical competence, problem-solving and team leadership: 5 technical, 3 behavioral and 2 situational "what-if" questions.',
    fields: [
      { key: 'role', label: 'Position', placeholder: 'Survey Party Chief', required: true },
      { key: 'technical', label: 'Technical focus', placeholder: 'GNSS network adjustments, boundary resolution' },
      { key: 'behavioral', label: 'Behavioral focus', placeholder: 'Tight deadlines, client communication' },
    ],
  },
  {
    id: 'recruiting-message',
    category: 'For Employers',
    title: 'Recruiting message',
    intro: 'Draft a short, respectful, not-too-salesy LinkedIn message to a potential candidate. End with a low-pressure ask for a brief, confidential conversation.',
    fields: [
      { key: 'candidate', label: "Candidate's name", placeholder: 'Alex' },
      { key: 'role', label: 'Role', placeholder: 'Senior Project Surveyor', required: true },
      { key: 'company', label: 'My company', placeholder: 'Acme Surveying', required: true },
      { key: 'admire', label: 'What stood out on their profile', placeholder: 'Mobile LiDAR work on Highway 101' },
      { key: 'reason', label: 'Reason to join', placeholder: '4-day work week' },
    ],
  },
  {
    id: 'onboarding',
    category: 'For Employers',
    title: '30-day onboarding plan',
    intro: 'Create a structured 30-day onboarding plan for a new surveying hire, by week: week 1 orientation and safety, week 2 hands-on training and shadowing, weeks 3-4 first real tasks with check-ins and goals.',
    fields: [
      { key: 'role', label: 'Role', placeholder: 'Survey Technician', required: true },
      { key: 'software', label: 'Software', placeholder: 'AutoCAD, Trimble Business Center' },
      { key: 'equipment', label: 'Equipment', placeholder: 'Trimble S7, R12i' },
      { key: 'mentor', label: 'Mentor / manager', placeholder: 'Party Chief Dana Ruiz' },
    ],
  },
  {
    id: 'why-work-here',
    category: 'For Employers',
    title: '"Why work here?" blurb',
    intro: "Write an authentic 'Why Work With Us?' section for our careers page, speaking directly to skilled survey professionals.",
    fields: [
      { key: 'tech', label: 'Technology we use', placeholder: 'Drones, LiDAR, fully robotic fleet' },
      { key: 'culture', label: 'Culture & team', placeholder: 'Supportive, invested in development' },
      { key: 'benefits', label: 'Unique benefits', placeholder: 'Paid licensing exam time, profit sharing' },
      { key: 'mission', label: 'Mission', placeholder: 'Precision and integrity in every project' },
    ],
  },
];

export function buildPrompt(t: MarvinTemplate, values: Record<string, string>): string {
  const lines = t.fields
    .map((f) => [f.label, (values[f.key] || '').trim()] as const)
    .filter(([, v]) => v)
    .map(([label, v]) => (v.includes('\n') ? `- ${label}:\n${v}` : `- ${label}: ${v}`));
  return [t.intro, lines.length ? `Details:\n${lines.join('\n')}` : '', t.outro || '']
    .filter(Boolean)
    .join('\n\n');
}

// One-tap questions shown in an empty chat.
export const STARTERS: Record<'seeker' | 'employer', string[]> = {
  seeker: [
    'How do I go from LSIT to PLS?',
    'What does a Party Chief typically earn?',
    'Quiz me on boundary interview questions',
  ],
  employer: [
    'How should I structure pay for a two-person crew?',
    'Where can I find licensed surveyors to hire?',
    'What makes a Party Chief job post stand out?',
  ],
};
