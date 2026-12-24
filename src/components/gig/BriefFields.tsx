import React from 'react';
import { X } from 'lucide-react';
import { FilePicker } from './FilePicker';
import '../../redesign/gigpage.css';

const LIMIT = 6;
/** The two things that save a round of changes: what "done" means, and the files volunteers need */
export const BriefFields: React.FC<{ doneWhen: string[]; files: string[]; onDoneWhen: (list: string[]) => void; onFiles: (change: (files: string[]) => string[]) => void }> = ({ doneWhen, files, onDoneWhen, onFiles }) => {
  const rows = doneWhen.length < LIMIT ? [...doneWhen, ''] : doneWhen;
  const set = (i: number, value: string) => onDoneWhen(rows.map((one, n) => (n === i ? value : one)).filter((one, n) => one.trim() || n < i));
  return (
    <div className="gp gp-stack">
      <section className="gp-card">
        <h2>It’s done when</h2>
        <p className="gp-soft">List what you’ll check. Volunteers see it before they send, so you ask for fewer changes.</p>
        {rows.map((one, i) => (
          <div className="gp-say" key={i} style={{ gridTemplateColumns: '20px minmax(0, 1fr) auto', alignItems: 'center' }}>
            <strong>{i + 1}</strong>
            <input type="text" maxLength={160} aria-label={`Done when, ${i + 1}`} value={one} placeholder={i === 0 ? 'It’s one A5 page, as a PDF' : i === 1 ? 'It shows the day and the time' : 'Add another'} onChange={(e) => set(i, e.target.value)} />
            {one ? <button type="button" className="gp-link" aria-label={`Remove ${one}`} onClick={() => onDoneWhen(doneWhen.filter((_, n) => n !== i))}><X size={19} /></button> : <span />}
          </div>
        ))}
      </section>
      <section className="gp-card">
        <h2>Files they’ll need</h2>
        <p className="gp-soft">Your logo, photos or an example. Anyone with a file’s link can open it, so leave out private details.</p>
        <FilePicker files={files} folder="briefs" onChange={onFiles} />
      </section>
    </div>
  );
};
