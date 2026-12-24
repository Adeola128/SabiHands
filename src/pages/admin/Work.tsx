import React, { useEffect, useRef, useState } from 'react';
import { FileText, Link2 } from 'lucide-react';
import { act, adminCall, dayTime } from '../../lib/admin';
import type { ApplicationRow } from '../../lib/admin';
import { readFile } from '../../lib/place';
import { Tag } from './ui';

const safe = (url: string) => /^https?:\/\//i.test(url);

/** What a volunteer handed in, with the two answers an organisation can give */
export const WorkBox: React.FC<{ work: ApplicationRow | null; onClose: () => void; onDone: () => void }> = ({ work, onClose, onDone }) => {
  const box = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [text, setText] = useState('');
  useEffect(() => {
    if (work && !box.current?.open) {
      setAsking(false);
      setText('');
      box.current?.showModal();
    }
    if (!work && box.current?.open) box.current.close();
  }, [work]);
  const answer = async (approve: boolean) => {
    setBusy(true);
    const ok = await act(adminCall('review_work', { submission: work?.work_id, approve, comments: approve ? null : text }), approve ? 'Approved. They have the certificate.' : 'Sent back for changes');
    setBusy(false);
    if (ok) {
      onDone();
      onClose();
    }
  };
  return (
    <dialog ref={box} className="hq-ask big" aria-labelledby="hq-work" onClose={onClose}>
      {work && (
        <form onSubmit={(e) => { e.preventDefault(); void answer(false); }}>
          <div>
            <h2 id="hq-work">{work.volunteer}’s work</h2>
            <p className="hq-soft">For {work.gig}, with {work.org_name}. Handed in {dayTime(work.submitted_at)}.</p>
          </div>
          {work.work_text && <div className="hq-work hq-long">{work.work_text}</div>}
          {(work.work_link || !!work.work_files?.length) && (
            <ul className="hq-docs">
              {work.work_link && <li>{safe(work.work_link) ? <a href={work.work_link} target="_blank" rel="noreferrer nofollow"><Link2 size={20} aria-hidden="true" />{work.work_link}</a> : work.work_link}</li>}
              {work.work_files?.filter(safe).map(readFile).map((file) => <li key={file.url}><a href={file.url} target="_blank" rel="noreferrer"><FileText size={20} aria-hidden="true" />{file.name}{file.size && ` (${file.size})`}</a></li>)}
            </ul>
          )}
          {work.work_feedback && <p className="hq-tell"><b>{work.work === 'rejected' ? 'Changes asked for:' : 'Said last time:'}</b> {work.work_feedback}</p>}
          {asking && <label>What needs to change?<textarea rows={3} value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} autoFocus /><small>They’ll read this in an email, and can send the work again.</small></label>}
          <div className="hq-ask-end">
            <button type="button" className="hq-btn quiet" onClick={onClose}>Close</button>
            {work.work === 'approved' ? <Tag of="work_approved" /> : asking ? (
              <button className="hq-btn danger" disabled={!text.trim() || busy}>Send back</button>
            ) : (
              <>
                {work.work === 'pending' && <button type="button" className="hq-btn" onClick={() => setAsking(true)}>Ask for changes</button>}
                <button type="button" className="hq-btn go" disabled={busy} onClick={() => answer(true)}>Approve and give certificate</button>
              </>
            )}
          </div>
          {work.work === 'pending' && !asking && <p className="hq-soft">{work.org_name} usually decides this. If you approve it, the volunteer gets the certificate straight away.</p>}
        </form>
      )}
    </dialog>
  );
};
