import React, { useState } from 'react';
import { Check, Copy, FileText, Upload } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { Broke, asError } from '../lib/plain';
import { sayDay } from '../lib/place';
import Wrong from './help/Wrong';
import '../redesign/gigpage.css';

export interface Proof { leader: string; role: string; phone: string; backer: string; link: string | null; sent_at: string }
const MOST = 10 * 1024 * 1024;
const LETTER = (group: string, leader: string) => `To the Ralvo team,

I know ${group || '[name of the group]'}. They are a real group that [what they do] in [town], and I have known them for [how long].

${leader || '[name of the leader]'} leads the group. You can call me on [your phone number] if you want to ask me anything.

[Your name]
[Your job and where you work]
[Date, and a stamp if you have one]`;

/** For groups that aren't registered: a letter from someone who knows them, then a call from us. */
const GroupProof: React.FC<{ userId: string; name: string; proof?: Proof | null; onSent: (proof: Proof) => void }> = ({ userId, name, proof, onSent }) => {
  const [form, setForm] = useState({ leader: proof?.leader ?? '', role: proof?.role ?? '', phone: proof?.phone ?? '', backer: proof?.backer ?? '', link: proof?.link ?? '' });
  const [file, setFile] = useState<File | null>(null);
  const [sentFile, setSentFile] = useState<File | null>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<unknown>(null);
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(!proof);
  const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: event.target.value });

  const digits = form.phone.replace(/\D/g, '').length;
  const gaps: Record<string, string> = {
    ...(form.leader.trim().length < 3 && { leader: 'Who leads the group?' }),
    ...(form.role.trim().length < 2 && { role: 'For example, president or founder.' }),
    ...((digits < 10 || digits > 15) && { phone: 'Check the number. We call it before we say yes.' }),
    ...(form.backer.trim().length < 3 && { backer: 'Who wrote the letter?' }),
    ...(!file && !proof && { letter: 'Add the letter. A clear photo of it is fine.' }),
  };
  const gap = (key: string) => (tried && gaps[key] ? <small id={`gp-${key}-gap`} style={{ color: '#a11b1b', fontWeight: 700 }}>{gaps[key]}</small> : null);
  const mark = (key: string) => ({ id: `gp-${key}`, 'aria-invalid': tried && !!gaps[key], 'aria-describedby': tried && gaps[key] ? `gp-${key}-gap` : undefined });

  const choose = (event: React.ChangeEvent<HTMLInputElement>) => {
    const next = event.target.files?.[0];
    event.target.value = '';
    if (!next) return;
    if (next.size > MOST) return setProblem(new Error('That file is over 10 MB. Take a photo of the letter instead.'));
    if (!/^image\/|pdf$/.test(next.type)) return setProblem(new Error('Send a photo or a PDF of the letter.'));
    setProblem(null);
    setFile(next);
  };

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const first = Object.keys(gaps)[0];
    if (first) {
      setTried(true);
      document.getElementById(`gp-${first}`)?.focus();
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      if (file && sentFile !== file) {
        const { error } = await supabase.storage.from('verification_documents').upload(`${userId}/letter-${Date.now()}.${file.type === 'application/pdf' ? 'pdf' : file.type.split('/')[1]?.replace(/[^a-z0-9]/g, '') || 'jpg'}`, file, { contentType: file.type });
        if (error) throw new Broke('The letter didn’t upload. Check your network and try again.');
        setSentFile(file);
      }
      const { error } = await supabase.rpc('send_group_proof', { ...form, link: form.link.trim() || null });
      if (error) throw error;
      onSent({ ...form, link: form.link.trim() || null, sent_at: new Date().toISOString() });
      setEditing(false);
    } catch (error) {
      setProblem(asError(error, 'That didn’t send. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  if (!editing && proof) {
    return (
      <div className="gp gp-stack">
        <p className="ap-told" role="status" style={{ display: 'flex', gap: 10, padding: '14px 16px', borderRadius: 16, background: '#c9fae3', fontWeight: 600 }}><Check size={19} strokeWidth={3} aria-hidden="true" />We have your letter, sent {sayDay(proof.sent_at)}. We’ll call {proof.leader} on {proof.phone}.</p>
        <div><button type="button" className="gp-btn small light" onClick={() => setEditing(true)}>Change something</button></div>
      </div>
    );
  }
  return (
    <form className="gp gp-stack" onSubmit={send} noValidate>
      <p>Ask someone who knows your group to write a short letter. It can be a lecturer, a school head, a pastor or imam, a community leader or someone at your local government. We read it, then we call you.</p>
      <details className="gp-card" style={{ padding: '4px 18px' }}>
        <summary>See what the letter can say</summary>
        <div className="gp-stack" style={{ paddingBottom: 16 }}>
          <p className="gp-long">{LETTER(name, form.leader)}</p>
          <div><button type="button" className="gp-btn small light" onClick={() => void navigator.clipboard?.writeText(LETTER(name, form.leader)).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2500); })}><Copy size={17} aria-hidden="true" />{copied ? 'Copied' : 'Copy the words'}</button></div>
        </div>
      </details>
      <div className="gp-field">
        <span>The letter</span>
        <label className="gp-drop">
          <input type="file" accept="image/*,application/pdf" onChange={choose} {...mark('letter')} aria-label="Add the letter" />
          {file ? <FileText size={26} aria-hidden="true" /> : <Upload size={26} aria-hidden="true" />}
          {file ? file.name : proof ? 'Send a new letter' : 'Add a photo or PDF'}
          <small>{file ? 'Tap to choose another' : 'Only the Ralvo team sees it'}</small>
        </label>
        {gap('letter')}
      </div>
      <div className="gp-field"><label htmlFor="gp-backer">Who wrote it?</label><input type="text" value={form.backer} onChange={set('backer')} placeholder="Mrs Adeyemi, head teacher" {...mark('backer')} />{gap('backer')}</div>
      <div className="gp-field"><label htmlFor="gp-leader">Who leads your group?</label><input type="text" value={form.leader} onChange={set('leader')} autoComplete="name" {...mark('leader')} />{gap('leader')}</div>
      <div className="gp-field"><label htmlFor="gp-role">What do they do in the group?</label><input type="text" value={form.role} onChange={set('role')} placeholder="President" {...mark('role')} />{gap('role')}</div>
      <div className="gp-field"><label htmlFor="gp-phone">Their phone number</label><input type="text" inputMode="tel" value={form.phone} onChange={set('phone')} autoComplete="tel" placeholder="0803 000 0000" {...mark('phone')} />{gap('phone')}</div>
      <div className="gp-field"><label htmlFor="gp-link">Your page, if you have one</label><input type="text" inputMode="url" value={form.link} onChange={set('link')} placeholder="instagram.com/yourgroup" id="gp-link" /></div>
      <Wrong error={problem} page="Get checked" saved="What you wrote is still here." />
      <button className="gp-btn wide" disabled={busy}>{busy ? 'Sending' : 'Send it to Ralvo'}</button>
    </form>
  );
};

export default GroupProof;
