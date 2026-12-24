import React from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronLeft, Download, FileText, Image as ImageIcon, Link2, Star } from 'lucide-react';
import { readFile, sayDay } from '../../lib/place';
import type { PlaceState, Version } from '../../lib/place';
import '../../redesign/gigpage.css';

export const Back: React.FC<{ to: string; children: React.ReactNode }> = ({ to, children }) => <Link className="gp-back" to={to}><ChevronLeft size={20} strokeWidth={2.6} aria-hidden="true" />{children}</Link>;

export const Now: React.FC<{ tone: 'you' | 'them' | 'warn' | 'done'; tag: string; when?: string; title: string; children?: React.ReactNode; actions?: React.ReactNode }> = ({ tone, tag, when, title, children, actions }) => (
  <section className={`gp-now o1 ${tone}${actions ? '' : ' solo'}`} aria-label="What happens now">
    <div>
      <div className="gp-now-top"><span className="gp-tag">{tag}</span>{when && <span>{when}</span>}</div>
      <h2>{title}</h2>
      {children && <div className="gp-now-text">{children}</div>}
    </div>
    {actions && <div className="gp-now-act">{actions}</div>}
  </section>
);

export const Steps: React.FC<{ state: PlaceState; skilled: boolean; org?: boolean }> = ({ state, skilled, org }) => (
  <ol className="gp-steps o2" style={{ listStyle: 'none' }} aria-label="Where this gig is">
    {(org ? (skilled ? ['They’re in', 'They work', 'You check it', 'Certificate'] : ['They’re in', 'Check in', 'You confirm', 'Certificate']) : skilled ? ['You’re in', 'Do the work', 'They check it', 'Certificate'] : ['You’re in', 'Check in', 'They confirm', 'Certificate']).map((label, i) => {
      const done = i + 1 < state.step;
      const on = i + 1 === state.step;
      return <li key={label} className={done ? 'is-done' : on ? 'is-on' : ''} aria-current={on ? 'step' : undefined}><i>{done ? <Check size={16} strokeWidth={3.4} aria-label="Done" /> : i + 1}</i>{label}</li>;
    })}
  </ol>
);

export const Files: React.FC<{ files?: string[] | null; link?: string | null; preview?: boolean }> = ({ files, link, preview }) => {
  const list = (files ?? []).map(readFile).filter((file) => /^https?:\/\//i.test(file.url));
  if (!list.length && !link) return null;
  const photo = preview ? list.find((file) => file.image) : null;
  return (
    <div className="gp-files">
      {photo && <a className="gp-photo" href={photo.url} target="_blank" rel="noreferrer"><img src={photo.url} alt={photo.name} /></a>}
      {list.map((file) => (
        <a key={file.url} className="gp-file" href={file.url} target="_blank" rel="noreferrer">
          {file.image ? <ImageIcon size={19} aria-hidden="true" /> : <FileText size={19} aria-hidden="true" />}<span>{file.name}</span>{file.size && <small>{file.size}</small>}<Download size={18} aria-hidden="true" />
        </a>
      ))}
      {link && (/^https?:\/\//i.test(link) ? <a className="gp-file" href={link} target="_blank" rel="noreferrer nofollow"><Link2 size={19} aria-hidden="true" /><span>{link.replace(/^https?:\/\/(www\.)?/, '')}</span></a> : <p className="gp-long">{link}</p>)}
    </div>
  );
};

const VERSION: Record<Version['status'], [string, string]> = { pending: ['Being checked', ''], replaced: ['You sent a newer one', ''], approved: ['Approved', 'good'], rejected: ['Changes needed', 'warn'] };
export const Versions: React.FC<{ versions: Version[]; mine: boolean }> = ({ versions, mine }) => (
  <>
    {versions.map((one) => {
      const [label, look] = VERSION[one.status];
      return (
        <div className="gp-ver" key={one.id}>
          <div className="gp-ver-top"><strong>Version {one.version}<span className="gp-soft" style={{ fontWeight: 500 }}>, {sayDay(one.sent_at)}</span></strong><span className={`gp-chip ${look}`}>{one.status === 'replaced' && !mine ? 'Replaced' : label}</span></div>
          <Files files={one.file_urls} link={one.drive_link} />
          {one.content && <p className="gp-long">{one.content}</p>}
          {one.feedback && <p className="gp-long gp-soft"><b>{mine ? 'They said:' : 'You said:'}</b> {one.feedback}</p>}
        </div>
      );
    })}
  </>
);

export const Stars: React.FC<{ value: number; onChange: (stars: number) => void; label: string }> = ({ value, onChange, label }) => (
  <div className="gp-stars" role="group" aria-label={label}>
    {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" className={n <= value ? 'on' : ''} aria-pressed={value === n} aria-label={`${n} out of 5`} onClick={() => onChange(n)}><Star size={24} fill={n <= value ? 'currentColor' : 'none'} /></button>)}
  </div>
);

export const Face: React.FC<{ name?: string | null; picture?: string | null }> = ({ name, picture }) => (picture
  ? <img className="gp-face" src={picture} alt="" />
  : <span className="gp-face" aria-hidden="true">{(name ?? '?').split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}</span>);

/** Feedback written one thing per line reads as a list */
export const Asked: React.FC<{ text?: string | null }> = ({ text }) => {
  const lines = (text ?? '').split('\n').map((line) => line.replace(/^\s*(\d+[.)]|[-•*])\s*/, '').trim()).filter(Boolean);
  if (!lines.length) return null;
  return lines.length === 1 ? <p className="gp-long"><b>{lines[0]}</b></p> : <ol>{lines.map((line, i) => <li key={i}>{line}</li>)}</ol>;
};
