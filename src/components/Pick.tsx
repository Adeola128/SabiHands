import React, { useEffect, useId, useRef, useState } from 'react';
import { withTyped } from '../lib/choices';
import type { Choice } from '../lib/choices';
import './Pick.css';

/** What is chosen, and what is still being typed. Read `all` when saving, so typed words count even if they never pressed Add. */
export const usePick = (options: Choice[], start: string[] = [], one = false) => {
  const [picked, setPicked] = useState<string[]>(start);
  const [typing, setTyping] = useState('');
  return { options, one, picked, setPicked, typing, setTyping, all: withTyped(picked, typing, options, one) };
};

interface Props {
  label: string;
  pick: ReturnType<typeof usePick>;
  /** The question the box asks */
  ask?: string;
  placeholder?: string;
  other?: string;
}

/** Answers to tap, with room for one that isn't on the list */
export const Pick: React.FC<Props> = ({ label, pick, ask = 'Type your own', placeholder, other = 'Something else' }) => {
  const { options, one, picked, setPicked, typing, setTyping, all } = pick;
  const [open, setOpen] = useState(!!typing);
  const box = useRef<HTMLInputElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  // They pressed “Something else”, so the box takes the cursor
  const asked = useRef(false);
  useEffect(() => { if (open && asked.current) box.current?.focus(); }, [open]);
  const own = picked.filter((value) => !options.some((option) => option.value === value));

  const toggle = (value: string) => {
    if (one) setTyping('');
    setPicked(picked.includes(value) ? picked.filter((other) => other !== value) : one ? [value] : [...picked, value]);
  };
  const add = () => {
    if (!typing.trim()) return box.current?.focus();
    setPicked(all);
    setTyping('');
    if (one) { setOpen(false); button.current?.focus(); } else box.current?.focus();
  };

  return (
    <div className="pk">
      <div className="pk-all" role="group" aria-label={label}>
        {options.map((option) => (
          <button key={option.value} type="button" aria-pressed={picked.includes(option.value) && !(one && !!typing.trim())} onClick={() => toggle(option.value)}>{option.label}</button>
        ))}
        {own.map((value) => (
          <button key={value} type="button" className="pk-own" aria-pressed="true" aria-label={`${value}. Take it off`} onClick={() => toggle(value)}>
            {value}<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        ))}
        <button ref={button} type="button" className="pk-more" aria-expanded={open} aria-controls={id} onClick={() => { asked.current = !open; setOpen(!open); }}>
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>{other}
        </button>
      </div>
      <div className="pk-box" id={id} hidden={!open}>
        <label htmlFor={`${id}-own`}>{ask}</label>
        <div>
          <input
            ref={box}
            id={`${id}-own`}
            value={typing}
            maxLength={one ? 60 : 200}
            placeholder={placeholder}
            autoComplete="off"
            enterKeyHint="done"
            onChange={(event) => setTyping(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); add(); } }}
          />
          <button type="button" onClick={add}>Add</button>
        </div>
      </div>
    </div>
  );
};
