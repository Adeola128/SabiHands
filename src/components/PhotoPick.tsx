import React from 'react';
import './PhotoPick.css';

/** The hidden file box. Put it before the labels that open it, and give them htmlFor={id}. */
export const PhotoInput: React.FC<{ id: string; label: string; busy: boolean; onFile: (file: File) => void }> = ({ id, label, busy, onFile }) => (
  <input id={id} className="photo-input" type="file" accept="image/*" aria-label={label} disabled={busy} onChange={(e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // so the same photo can be tried again
    if (file) onFile(file);
  }} />
);

export const PhotoIcon: React.FC<{ busy?: boolean }> = ({ busy }) => busy ? <span className="photo-spin" aria-hidden="true" /> : (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" /><circle cx="12" cy="13" r="4" /></svg>
);
