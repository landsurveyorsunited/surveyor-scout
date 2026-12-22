import { api } from './api.ts';
import { ResumeLicense } from '../utils/resume.ts';

/** Résumé tools on the server (count toward the shared hourly AI limit). */
export interface ImportedResume {
  name: string; headline: string; email: string; phone: string; city: string; state: string; summary: string;
  licenses: Omit<ResumeLicense, 'id'>[]; skills: string[]; equipment: string[]; software: string[]; certifications: string[];
  experienceYears: string;
  experience: { title: string; company: string; location: string; start: string; end: string; details: string }[];
  education: { school: string; degree: string; year: string }[];
}
export interface TailorResult { summary: string; experience: { id: string; details: string }[]; keywords: string[]; missing: string[] }

const assist = <T,>(body: Record<string, unknown>) => api<T>('/api/resume/assist', { body });

export const resumeAi = {
  importText: (text: string) => assist<{ resume: ImportedResume }>({ task: 'import', text }).then((r) => r.resume),
  bullets: (notes: string, title: string, company: string) => assist<{ bullets: string[] }>({ task: 'bullets', notes, title, company }).then((r) => r.bullets),
  tailor: (resumeText: string, jobText: string, experience: { id: string; title: string; details: string }[]) =>
    assist<TailorResult>({ task: 'tailor', resumeText, jobText, experience }),
  coverLetter: (resumeText: string, jobText: string) => assist<{ text: string }>({ task: 'cover', resumeText, jobText }).then((r) => r.text),
};

export const jobToText = (j: { title: string; companyName?: string; location?: string; description?: string; requirements?: string[]; licenseRequired?: string }) =>
  [`${j.title}${j.companyName ? ` at ${j.companyName}` : ''}${j.location ? ` (${j.location})` : ''}`, j.licenseRequired ? `License: ${j.licenseRequired}` : '',
    j.description || '', (j.requirements || []).join('\n')].filter(Boolean).join('\n');
