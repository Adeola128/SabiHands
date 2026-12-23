import React, { useRef, useState } from 'react';
import { Tick } from './parts';
import { suggestEmail } from './validation';

interface FieldProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> {
  id: string;
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  /** Returns what is wrong, or '' */
  check?: (value: string) => string;
  /** Set once the person has tried to send the form */
  sent?: boolean;
}

export const Field: React.FC<FieldProps> = ({ id, label, hint, value, onChange, check, sent, type = 'text', ...rest }) => {
  const [left, setLeft] = useState(false);
  const [visible, setVisible] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const isPassword = type === 'password';
  const wrong = check?.(value) ?? '';
  const problem = sent || (left && value) ? wrong : '';
  const better = type === 'email' && left ? suggestEmail(value) : '';
  const classes = ['r-f', isPassword && 'r-pw', check && !wrong && 'r-ok', problem && 'r-bad', problem && sent && 'r-now'];

  return (
    <div className={classes.filter(Boolean).join(' ')}>
      <label htmlFor={id}>
        {label}
        {hint && <small>{hint}</small>}
      </label>
      <div className="r-bx">
        <input
          {...rest}
          id={id}
          name={id}
          ref={input}
          type={isPassword && visible ? 'text' : type}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onBlur={() => setLeft(true)}
          aria-invalid={!!problem}
          aria-describedby={problem ? `${id}-problem` : undefined}
        />
        <Tick />
        {isPassword && (
          <button
            type="button"
            className="r-sh"
            aria-label={visible ? 'Hide password' : 'Show password'}
            onClick={() => setVisible(!visible)}
          >
            {visible ? 'Hide' : 'Show'}
          </button>
        )}
      </div>
      {problem && (
        <p className="r-er" id={`${id}-problem`}>
          {problem}
        </p>
      )}
      {better && (
        <button
          type="button"
          className="r-hintb r-on"
          onClick={() => {
            onChange(better);
            input.current?.focus();
          }}
        >
          Did you mean {better}?
        </button>
      )}
    </div>
  );
};

/** A row of answers to tap. */
export const Choices: React.FC<{
  label: string;
  options: { value: string; label: string }[];
  chosen: string[];
  onToggle: (value: string) => void;
}> = ({ label, options, chosen, onToggle }) => (
  <div className="r-cp" role="group" aria-label={label}>
    {options.map((option) => (
      <button key={option.value} type="button" aria-pressed={chosen.includes(option.value)} onClick={() => onToggle(option.value)}>
        {option.label}
      </button>
    ))}
  </div>
);

export const Problem: React.FC<{ children?: React.ReactNode }> = ({ children }) =>
  children ? (
    <div className="r-al r-on" role="alert">
      {children}
    </div>
  ) : null;

/** The main button. It can't be pressed twice while it is working. */
export const Send: React.FC<{ busy: boolean; busyLabel: string; children: React.ReactNode }> = ({ busy, busyLabel, children }) => (
  <button type="submit" className="r-b r-pr" disabled={busy} aria-busy={busy}>
    {busy ? busyLabel : children}
  </button>
);
