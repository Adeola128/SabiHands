import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowDown, ArrowLeft, ArrowUp, Download, Search, Trash2 } from 'lucide-react';
import { act, adminCall, ago, dayTime, downloadList } from '../../lib/admin';
import type { LogRow, Note } from '../../lib/admin';

export const Head: React.FC<{ title: string; text?: React.ReactNode; back?: { to: string; label: string }; children?: React.ReactNode }> = ({ title, text, back, children }) => {
  useEffect(() => {
    document.title = `${title} | Ralvo HQ`;
  }, [title]);
  return (
    <header className="hq-head">
      {back && (
        <Link to={back.to} className="hq-back"><ArrowLeft size={18} aria-hidden="true" />{back.label}</Link>
      )}
      <div className="hq-head-row">
        <div>
          <h1>{title}</h1>
          {text && <p>{text}</p>}
        </div>
        {children && <div className="hq-actions">{children}</div>}
      </div>
    </header>
  );
};

/** What to show while a screen loads, or when it couldn't */
export const Wait: React.FC<{ error?: string; retry?: () => void }> = ({ error, retry }) =>
  error ? (
    <div className="hq-card hq-empty" role="alert">
      <h2>This didn’t load</h2>
      <p>{error}</p>
      {retry && <button className="hq-btn" onClick={retry}>Try again</button>}
    </div>
  ) : (
    <div className="hq-wait" role="status" aria-label="Loading"><i /><i /><i /></div>
  );

export const Empty: React.FC<{ title: string; children?: React.ReactNode }> = ({ title, children }) => (
  <div className="hq-empty"><h3>{title}</h3>{children && <p>{children}</p>}</div>
);

const TAGS: Record<string, [string, string]> = {
  verified: ['Verified', 'good'], pending: ['Waiting', 'wait'], rejected: ['Sent back', 'bad'], unverified: ['Not checked', 'wait'],
  open: ['Open', 'good'], ended: ['Ended', 'calm'], closed: ['Closed', 'calm'], completed: ['Completed', 'calm'], draft: ['Draft', 'calm'], taken_down: ['Taken down', 'bad'],
  accepted: ['Accepted', 'good'], declined: ['Declined', 'bad'], withdrawn: ['Withdrawn', 'calm'],
  admin: ['Admin', 'navy'], volunteer: ['Volunteer', 'calm'], organisation: ['Organisation', 'blue'], suspended: ['Suspended', 'bad'],
  came: ['Showed up', 'good'], to_review: ['To review', 'wait'], work_approved: ['Work approved', 'good'], changes: ['Changes asked', 'blue'], not_in: ['Not handed in', 'bad'], working: ['Working on it', 'calm'],
  cancelled: ['Cancelled', 'bad'], valid: ['Valid', 'good'], new: ['New', 'wait'], waiting: ['Waiting', 'blue'], done: ['Done', 'calm'], active: ['Joined', 'good'],
};
export const Tag: React.FC<{ of: string; children?: React.ReactNode }> = ({ of, children }) => {
  const [label, tone] = TAGS[of] ?? [of, 'calm'];
  return <span className={`hq-tag ${tone}`}>{children ?? label}</span>;
};

export const Face: React.FC<{ name: string; src?: string | null; size?: number }> = ({ name, src, size = 38 }) => {
  const [broken, setBroken] = useState(false);
  const letters = name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]?.toUpperCase()).join('');
  return (
    <span className="hq-face" style={{ width: size, height: size, fontSize: size * 0.36 }} aria-hidden="true">
      {src && !broken ? <img src={src} alt="" onError={() => setBroken(true)} loading="lazy" /> : letters || '?'}
    </span>
  );
};

export const Who: React.FC<{ name: string; under?: React.ReactNode; src?: string | null }> = ({ name, under, src }) => (
  <span className="hq-who"><Face name={name} src={src} /><span><b>{name}</b>{under && <small>{under}</small>}</span></span>
);

export interface Column<T> {
  label: string;
  show: (row: T) => React.ReactNode;
  /** Used to sort and for the downloaded file */
  value: (row: T) => string | number | null | undefined;
  number?: boolean;
  /** On a phone each row is a small card. 'corner' sits top right, 'skip' hides on phones and small laptops. */
  phone?: 'corner' | 'skip';
}
export interface Filter<T> { key: string; label: string; test: (row: T) => boolean }

const PAGE = 25;

export function List<T extends { id: string }>({ rows, columns, filters, find, link, file, empty, extra = [] }: {
  rows: T[]; columns: Column<T>[]; filters?: Filter<T>[]; find?: (row: T) => string; link?: (row: T) => string; file?: string; empty: string;
  /** More columns for the downloaded file only */
  extra?: { label: string; value: (row: T) => string | number | null | undefined }[];
}) {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [sort, setSort] = useState<{ at: number; up: boolean } | null>(null);
  const show = filters?.find((one) => one.key === params.get('show')) ?? filters?.[0];
  const q = params.get('q') ?? '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const set = (change: Record<string, string>) =>
    setParams((now) => {
      const next = new URLSearchParams(now);
      next.delete('page');
      Object.entries(change).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
      return next;
    }, { replace: true });

  const found = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const list = rows.filter((row) => (!show || show.test(row)) && (!find || words.every((word) => find(row).toLowerCase().includes(word))));
    if (!sort) return list;
    const value = columns[sort.at].value;
    return [...list].sort((a, b) => {
      const x = value(a), y = value(b);
      if (x === null || x === undefined || x === '') return 1;
      if (y === null || y === undefined || y === '') return -1;
      const order = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
      return sort.up ? order : -order;
    });
  }, [rows, show, q, find, sort, columns]);
  const pages = Math.max(1, Math.ceil(found.length / PAGE));
  const at = Math.min(page, pages);

  return (
    <section className="hq-card hq-list">
      <div className="hq-tools">
        {filters && (
          <div className="hq-chips" role="group" aria-label="Show">
            {filters.map((one) => (
              <button key={one.key} aria-pressed={one === show} onClick={() => set({ show: one === filters[0] ? '' : one.key })}>
                {one.label}<span>{rows.filter(one.test).length.toLocaleString('en-NG')}</span>
              </button>
            ))}
          </div>
        )}
        <div className="hq-tools-end">
          {find && (
            <label className="hq-find"><Search size={18} aria-hidden="true" />
              <input type="search" value={q} onChange={(e) => set({ q: e.target.value })} placeholder="Search this list" aria-label="Search this list" />
            </label>
          )}
          {file && (
            <button className="hq-btn quiet" disabled={!found.length} onClick={() => {
              const all = [...columns.filter((one) => one.label), ...extra];
              downloadList(file, all.map((one) => one.label), found.map((row) => all.map((one) => one.value(row))));
            }}><Download size={18} aria-hidden="true" />Download</button>
          )}
        </div>
      </div>
      {found.length === 0 ? (
        rows.length ? <Empty title="Nothing matches">Try another word, or choose a different group above.</Empty> : <Empty title={empty} />
      ) : (
        <div className="hq-scroll">
          <table>
            <thead>
              <tr>{columns.map((one, i) => (
                <th key={i} className={`${one.number ? 'num' : ''} ${one.phone ?? ''}`} aria-sort={sort?.at === i ? (sort.up ? 'ascending' : 'descending') : undefined}>
                  {one.label ? (
                    <button onClick={() => setSort(sort?.at === i ? { at: i, up: !sort.up } : { at: i, up: !one.number })}>
                      {one.label}{sort?.at === i && (sort.up ? <ArrowUp size={14} aria-hidden="true" /> : <ArrowDown size={14} aria-hidden="true" />)}
                    </button>
                  ) : <span className="hq-hide">Actions</span>}
                </th>
              ))}</tr>
            </thead>
            <tbody>
              {found.slice((at - 1) * PAGE, at * PAGE).map((row) => (
                <tr key={row.id} className={link ? 'go' : ''} onClick={(e) => {
                  if (link && !(e.target as HTMLElement).closest('a,button') && !window.getSelection()?.toString()) navigate(link(row));
                }}>
                  {columns.map((one, i) => (
                    <td key={i} data-label={one.label} className={`${one.number ? 'num' : ''} ${one.phone ?? ''}`}>
                      {i === 0 && link ? <Link to={link(row)}>{one.show(row)}</Link> : one.show(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 && (
        <nav className="hq-pages" aria-label="Pages">
          <span>{((at - 1) * PAGE + 1).toLocaleString('en-NG')} to {Math.min(at * PAGE, found.length).toLocaleString('en-NG')} of {found.length.toLocaleString('en-NG')}</span>
          <button className="hq-btn quiet" disabled={at === 1} onClick={() => set({ page: String(at - 1) })}>Back</button>
          <button className="hq-btn quiet" disabled={at === pages} onClick={() => set({ page: String(at + 1) })}>Next</button>
        </nav>
      )}
    </section>
  );
}

/** Asks before anything serious. Can need a reason, or for something to be typed exactly. */
export const Ask: React.FC<{
  open: boolean; title: string; children?: React.ReactNode; yes: string; danger?: boolean; reason?: { label: string; hint?: string; needed?: boolean }; type?: string;
  onYes: (text: string) => Promise<boolean>; onClose: () => void;
}> = ({ open, title, children, yes, danger, reason, type, onYes, onClose }) => {
  const box = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open && !box.current?.open) {
      setText('');
      box.current?.showModal();
    }
    if (!open && box.current?.open) box.current.close();
  }, [open]);
  const ready = type ? text.trim().toLowerCase() === type.toLowerCase() : !reason?.needed || !!text.trim();
  return (
    <dialog ref={box} className="hq-ask" aria-labelledby={id} onClose={onClose} onCancel={(e) => busy && e.preventDefault()}>
      <form onSubmit={async (e) => {
        e.preventDefault();
        if (!ready || busy) return;
        setBusy(true);
        const ok = await onYes(text.trim());
        setBusy(false);
        if (ok) onClose();
      }}>
        <h2 id={id}>{title}</h2>
        {children && <div className="hq-ask-text">{children}</div>}
        {type && (
          <label><span>Type <b>{type}</b> to confirm</span>
            <input value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} />
          </label>
        )}
        {reason && (
          <label>{reason.label}
            <textarea rows={3} value={text} maxLength={500} onChange={(e) => setText(e.target.value)} />
            {reason.hint && <small>{reason.hint}</small>}
          </label>
        )}
        <div className="hq-ask-end">
          <button type="button" className="hq-btn quiet" onClick={onClose} disabled={busy}>Cancel</button>
          <button className={`hq-btn ${danger ? 'danger' : 'go'}`} disabled={!ready || busy}>{busy ? 'One moment' : yes}</button>
        </div>
      </form>
    </dialog>
  );
};

export const Facts: React.FC<{ rows: [string, React.ReactNode][] }> = ({ rows }) => (
  <dl className="hq-facts">
    {rows.map(([label, value]) => (
      <div key={label}><dt>{label}</dt><dd>{value === null || value === undefined || value === '' ? <span className="hq-none">Not given</span> : value}</dd></div>
    ))}
  </dl>
);

export const Card: React.FC<{ title: string; text?: string; end?: React.ReactNode; children: React.ReactNode; className?: string }> = ({ title, text, end, children, className = '' }) => (
  <section className={`hq-card ${className}`}>
    <div className="hq-card-head"><div><h2>{title}</h2>{text && <p>{text}</p>}</div>{end}</div>
    {children}
  </section>
);

export const Numbers: React.FC<{ of: { label: string; value: React.ReactNode; under?: React.ReactNode; to?: string }[] }> = ({ of }) => (
  <div className="hq-numbers" style={{ '--n': of.length } as React.CSSProperties}>
    {of.map((one) => {
      const inside = <><span>{one.label}</span><b>{one.value}</b>{one.under && <small>{one.under}</small>}</>;
      return one.to ? <Link key={one.label} to={one.to}>{inside}</Link> : <div key={one.label}>{inside}</div>;
    })}
  </div>
);

export const Notes: React.FC<{ about: string; notes: Note[]; reload: () => void }> = ({ about, notes, reload }) => {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Card title="Private notes" text="Only Ralvo admins see these.">
      <form className="hq-note" onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        if (await act(adminCall('admin_note', { subject: about, words: text }), 'Note saved')) {
          setText('');
          reload();
        }
        setBusy(false);
      }}>
        <textarea rows={2} value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} placeholder="What you talked about, or what to remember" aria-label="New note" />
        <button className="hq-btn" disabled={!text.trim() || busy}>Save note</button>
      </form>
      {notes.length > 0 && (
        <ul className="hq-notes">
          {notes.map((note) => (
            <li key={note.id}>
              <p>{note.body}</p>
              <small>{note.author_email}, {ago(note.created_at)}</small>
              <button aria-label="Delete this note" onClick={async () => (await act(adminCall('admin_delete_note', { note: note.id }), 'Note deleted')) && reload()}><Trash2 size={16} aria-hidden="true" /></button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
};

const DID: Record<string, string> = {
  organisation_verified: 'Verified the organisation', organisation_rejected: 'Sent the organisation back', organisation_pending: 'Moved the organisation back to waiting',
  gig_published: 'Put the gig back up', gig_closed: 'Closed the gig', gig_rejected: 'Took the gig down', gig_edited: 'Edited the gig', gig_deleted: 'Deleted the gig',
  application_accepted: 'Accepted an application', application_declined: 'Declined an application', application_pending: 'Moved an application back to waiting',
  work_approved: 'Approved a volunteer’s work', work_returned: 'Asked for changes to work',
  certificate_cancelled: 'Cancelled a certificate', certificate_restored: 'Restored a certificate', post_deleted: 'Deleted a post', comment_deleted: 'Deleted a comment', report_closed: 'Closed a report',
  admin_added: 'Made someone an admin', admin_removed: 'Removed admin access', person_suspended: 'Suspended the account', person_restored: 'Lifted the suspension', person_deleted: 'Deleted the account', list_downloaded: 'Downloaded a list',
};
export const did = (row: LogRow) => DID[row.action] ?? row.action.replace(/_/g, ' ');
const FIELDS: Record<string, string> = { title: 'title', description: 'description', location: 'place', category: 'category', date_start: 'start', date_end: 'end', volunteers_needed: 'places' };
export const why = (row: LogRow) =>
  row.details.reason ?? (row.details.changed ? `Changed the ${row.details.changed.map((one: string) => FIELDS[one] ?? one).join(', ')}` : row.details.rows ? `${row.details.rows} rows` : '');

export const History: React.FC<{ rows: LogRow[] }> = ({ rows }) => (
  <Card title="What admins have done here">
    {rows.length ? (
      <ol className="hq-history">
        {rows.map((row) => (
          <li key={row.id}><b>{did(row)}</b>{why(row) && <p>{why(row)}</p>}<small>{row.actor_email ?? 'Ralvo'}, {dayTime(row.created_at)}</small></li>
        ))}
      </ol>
    ) : <p className="hq-none">Nothing yet.</p>}
  </Card>
);
