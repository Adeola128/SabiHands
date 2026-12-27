import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { supabase } from './supabase';
import { plain } from './plain';

/** Runs one of the admin functions in the database. Each one checks that the caller is an admin. */
export const adminCall = async <T = void>(name: string, args: Record<string, unknown> = {}): Promise<T> => {
  const { data, error } = await supabase.rpc(name, args);
  // Messages written for people come through. The server's own don't.
  if (error) throw new Error(plain(error, 'Ralvo’s server didn’t answer. Try again in a moment.'));
  return data as T;
};

export const useAdmin = <T,>(name: string, args: Record<string, unknown> = {}) => {
  const key = JSON.stringify(args);
  const [state, setState] = useState<{ data: T | null; error: string; key: string }>({ data: null, error: '', key });
  const reload = useCallback(async () => {
    try {
      const data = await adminCall<T>(name, JSON.parse(key));
      setState({ data, error: '', key });
    } catch (error) {
      console.error(name, error);
      setState((now) => ({ data: now.key === key ? now.data : null, error: (error as Error).message, key }));
    }
  }, [name, key]);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { data: state.key === key ? state.data : null, error: state.key === key ? state.error : '', reload };
};

/** Does something, says it worked, and refreshes the counts in the side menu. Returns false if it didn't work. */
export const act = async (work: Promise<unknown>, done: string): Promise<boolean> => {
  try {
    await work;
    toast.success(done);
    window.dispatchEvent(new Event('hq-changed'));
    return true;
  } catch (error) {
    toast.error((error as Error).message || 'That didn’t work. Try again.');
    return false;
  }
};

/** One cell of a spreadsheet file. A value that starts like a formula gets a quote mark so Excel doesn't run it. */
export const cell = (value: unknown): string => {
  let text = value === null || value === undefined ? '' : String(value);
  if (typeof value !== 'number' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

const save = (name: string, body: string, type: string) => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([body], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
};

export const downloadList = (name: string, head: string[], rows: unknown[][]) => {
  const today = new Date().toISOString().slice(0, 10);
  save(`ralvo-${name}-${today}.csv`, `\ufeff${[head, ...rows].map((row) => row.map(cell).join(',')).join('\r\n')}`, 'text/csv;charset=utf-8');
  adminCall('admin_exported', { what: name, how_many: rows.length }).catch(console.error);
};

export const downloadPerson = (person: Person) => {
  // Notes and history are Ralvo's own working record, and file paths mean nothing outside the app
  const { notes: _notes, history: _history, files: _files, ...theirs } = person;
  save(`ralvo-data-${person.email}.json`, JSON.stringify(theirs, null, 2), 'application/json');
  adminCall('admin_exported', { what: 'one person’s data', how_many: 1 }).catch(console.error);
};

const TZ = 'Africa/Lagos';
export const day = (at?: string | null) =>
  at ? new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: TZ }) : '';
export const dayTime = (at?: string | null) =>
  at ? `${day(at)}, ${new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: TZ })}` : '';
export const ago = (at?: string | null) => {
  if (!at) return 'Never';
  const mins = Math.floor((Date.now() - new Date(at).getTime()) / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  if (mins < 1440) return `${Math.floor(mins / 60)} hr ago`;
  const days = Math.floor(mins / 1440);
  return days === 1 ? 'Yesterday' : days < 30 ? `${days} days ago` : day(at);
};
/** "3 gigs", "1 gig" */
export const many = (n: number, one: string, more = `${one}s`) => `${n.toLocaleString('en-NG')} ${n === 1 ? one : more}`;
export const percent = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : 'None yet');
export const wait = (hours?: number | null) =>
  hours === null || hours === undefined ? 'None yet' : hours < 48 ? many(Math.round(hours), 'hour') : many(Math.round(hours / 24), 'day');

export interface Note { id: string; body: string; author_email: string; created_at: string }
export interface LogRow { id: string; actor_email: string | null; action: string; target_type?: string; target_id?: string | null; label?: string | null; details: Record<string, any>; created_at: string }
export interface PersonRow {
  id: string; email: string; name: string; avatar: string | null; kind: 'admin' | 'organisation' | 'volunteer'; location: string | null; phone: string | null;
  joined: string; last_seen: string | null; confirmed: boolean; suspended_at: string | null; suspended_reason: string | null; signs_in_with: string;
  profile_done: boolean; org_id: string | null; org_name: string | null; org_status: string | null; applied: number; accepted: number; showed_up: number; handed_in: number; work_approved: number; certificates: number;
}
export interface ApplicationRow {
  id: string; status: string; applied_at: string; decided_at: string | null; pitch: string | null;
  /** Turned up in person. Approved work doesn't count here. */
  came: boolean;
  /** Skilled gigs end with work handed in. Hands-on gigs end with turning up. */
  needs_work: boolean; work: 'pending' | 'approved' | 'rejected' | null; work_id: string | null; submitted_at: string | null; reviewed_at: string | null;
  work_text: string | null; work_link: string | null; work_files: string[] | null; work_feedback: string | null;
  volunteer_id: string; volunteer: string; email: string; gig_id: string; gig: string; gig_state: string; org_id: string; org_name: string;
}
export interface CertificateRow {
  id: string; code: string; issued_at: string; revoked_at: string | null; volunteer_id: string; volunteer: string; gig_id: string; gig: string; org_id: string; org_name: string; hours: number | null;
}
export interface Person extends PersonRow {
  profile: Record<string, any> | null; applications: ApplicationRow[]; certificate_list: CertificateRow[]; posts: number;
  files: { bucket: string; name: string }[]; org_gigs: number; org_applications: number; org_certificates: number; notes: Note[]; history: LogRow[];
}
export interface OrgRow {
  id: string; user_id: string; name: string; slug: string | null; org_type: string | null; cac_number: string | null; checked_as: 'cac' | 'group' | null; proof_at: string | null; proof?: { leader: string; role: string; phone: string; backer: string; link: string | null; sent_at: string } | null; location: string | null; website: string | null; logo_url: string | null;
  focus_area: string | null; email: string; phone: string | null; status: string; verified_at: string | null; rejection_reason: string | null; joined: string; last_seen: string | null;
  suspended_at: string | null; missing: string[]; documents: number; gigs: number; open_gigs: number; followers: number; applied: number; waiting: number; accepted: number; showed_up: number; handed_in: number; to_review: number; work_approved: number; reply_hours: number | null;
}
export interface Org extends OrgRow {
  bio: string | null; gig_list: GigRow[]; team: { email: string; role: string; status: string; user_id: string | null }[]; notes: Note[]; history: LogRow[];
}
export interface GigRow {
  id: string; title: string; slug: string | null; status: string; state: string; rejection_reason: string | null; org_id: string; org_name: string; org_status: string; type: string; needs_work: boolean;
  category: string | null; location: string | null; date_start: string | null; date_end: string | null; hours_required: number | null; volunteers_needed: number | null; created_at: string;
  applied: number; waiting: number; accepted: number; showed_up: number; handed_in: number; to_review: number; work_approved: number; certificates: number;
}
export interface Gig extends GigRow {
  description: string; image_url: string | null; skills_required: string[] | null; applicants: ApplicationRow[]; notes: Note[]; history: LogRow[];
}
export interface Overview {
  people: number; new_week: number; new_before: number; active_week: number; active_month: number; organisations: number; verified: number; open_gigs: number; gigs: number;
  applications: number; showed_up: number; handed_in: number; work_approved: number; certificates: number; hours: number; todo: Record<'verify' | 'inbox' | 'reports' | 'waiting' | 'empty_soon' | 'unmarked' | 'work_late' | 'work_missing', number>;
  signups: { day: string; volunteers: number; organisations: number }[]; latest: { what: string; id: string; page: string; who: string; thing: string; at: string }[];
}
