import React, { useState } from 'react';

/** The box that opens when nothing on a dropdown fits. Goes right under the select. */
export const useOwnChoice = (value: string, options: string[]) => {
  const [asked, setAsked] = useState(false);
  const own = !!value && value !== 'Other' && !options.includes(value);
  const open = own || asked || value === 'Other';
  return {
    open,
    /** What the select should show */
    shown: open ? OWN : value,
    /** Give this what the select changed to. It returns what to save. */
    choose: (picked: string) => { setAsked(picked === OWN); return picked === OWN ? '' : picked; },
    text: value === 'Other' ? '' : value,
  };
};
export const OWN = '__own';

export const OwnChoice: React.FC<{ own: ReturnType<typeof useOwnChoice>; label: string; placeholder: string; onChange: (value: string) => void }> = ({ own, label, placeholder, onChange }) =>
  own.open ? (
    <label style={{ display: 'block', marginTop: '12px', fontSize: '16px', fontWeight: 700, color: 'var(--ink)' }}>
      {label}
      <input
        value={own.text}
        maxLength={60}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        onBlur={(event) => onChange(event.target.value.trim())}
        style={{ display: 'block', boxSizing: 'border-box', width: '100%', marginTop: '6px', padding: '14px 18px', borderRadius: '12px', border: '2px solid #0B1238', fontSize: '16px', fontWeight: 600, color: 'var(--ink)', background: 'var(--white)', fontFamily: 'var(--sans)' }}
      />
    </label>
  ) : null;
