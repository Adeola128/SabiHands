import { coverForCategory } from './gigCovers';
import type { Repeat } from './gigs';

export interface GigForm {
  title: string; type: string; category: string; description: string;
  location: string; date: string; time: string; duration: string; volunteers: string; skills: string; remote: boolean;
  coverImage: string; coverPicked: boolean;
  requireResume: string; requireLinkedin: string; requirePortfolio: string; requirePitch: string;
  submissionFormats: string[]; submissionNotes: string; doneWhen: string[]; briefFiles: string[];
  withChildren?: boolean; repeat?: Repeat; times?: string;
}

export interface GigQuestion { id: string; text: string; required: boolean }

export interface KeptGig { form: GigForm; questions: GigQuestion[]; step: number }

const key = (userId: string, draftId: string | null) => `ralvo:gig:${userId}:${draftId ?? 'new'}`;

/** True once they have typed something worth keeping. */
export const hasContent = (form: GigForm) =>
  [form.title, form.description, form.category, form.location, form.date, form.time, form.duration, form.volunteers, form.skills, form.submissionNotes].some((value) => value.trim() !== '');

export const keepGig = (userId: string, draftId: string | null, gig: KeptGig) => {
  try {
    localStorage.setItem(key(userId, draftId), JSON.stringify(gig));
  } catch {
    // Storage is full or switched off. They can still save a draft.
  }
};

export const readKeptGig = (userId: string, draftId: string | null): KeptGig | null => {
  try {
    const kept = JSON.parse(localStorage.getItem(key(userId, draftId)) ?? 'null');
    if (!kept?.form || !hasContent({ ...EMPTY_TEXT, ...kept.form })) return null;
    return { form: kept.form, questions: Array.isArray(kept.questions) ? kept.questions : [], step: [1, 2, 3, 4, 5].includes(kept.step) ? kept.step : 1 };
  } catch {
    return null;
  }
};

export const clearKeptGig = (userId: string, draftId: string | null) => {
  try {
    localStorage.removeItem(key(userId, draftId));
  } catch {
    // Nothing was kept
  }
};

const EMPTY_TEXT = { title: '', description: '', category: '', location: '', date: '', time: '', duration: '', volunteers: '', skills: '', submissionNotes: '' } as GigForm;

/** Fills the form from a draft saved in the database. */
export const fromGigRow = (row: Record<string, any>): Partial<GigForm> => {
  const start = row.date_start ? new Date(row.date_start) : null;
  const two = (value: number) => String(value).padStart(2, '0');
  const remote = row.location === 'Remote';
  return {
    title: row.title === 'Untitled gig' ? '' : row.title ?? '',
    type: row.type ?? 'skilled',
    category: row.category ?? '',
    description: row.description ?? '',
    location: remote ? '' : row.location ?? '',
    remote,
    date: start ? `${start.getFullYear()}-${two(start.getMonth() + 1)}-${two(start.getDate())}` : '',
    time: start ? `${two(start.getHours())}:${two(start.getMinutes())}` : '',
    duration: row.hours_required ? String(row.hours_required) : '',
    volunteers: row.volunteers_needed ? String(row.volunteers_needed) : '',
    skills: (row.skills_required ?? []).join(', '),
    coverImage: row.image_url || coverForCategory(row.category ?? ''),
    coverPicked: !!row.image_url && row.image_url !== coverForCategory(row.category ?? ''),
    requireResume: row.resume_requirement ?? 'optional',
    requireLinkedin: row.linkedin_requirement ?? 'optional',
    requirePortfolio: row.portfolio_requirement ?? 'optional',
    requirePitch: row.pitch_requirement ?? 'optional',
    submissionFormats: row.submission_formats?.length ? row.submission_formats : ['text'],
    submissionNotes: row.submission_notes ?? '',
    doneWhen: row.done_when ?? [],
    briefFiles: row.brief_files ?? [],
    withChildren: !!row.with_children,
  };
};
