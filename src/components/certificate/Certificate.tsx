import React from 'react';
import QrCode from '../QrCode';
import Art from './Art';
import { contrast, paletteFor, useLogoLook } from './colours';
import './Certificate.css';

export const DESIGNS = [
  { id: 'glow', name: 'Glow', about: 'Bright colour through ribbed glass' },
  { id: 'night', name: 'Night', about: 'A ring of light in the dark' },
  { id: 'soft', name: 'Soft', about: 'Calm colour, all in the middle' },
  { id: 'loud', name: 'Loud', about: 'Their name fills the page' },
  { id: 'ticket', name: 'Ticket', about: 'Like a pass to a great event' },
  { id: 'pattern', name: 'Pattern', about: 'A wave of dots' },
] as const;
export type Design = (typeof DESIGNS)[number]['id'];
/** Older or unknown designs still open as a proper certificate */
export const asDesign = (value?: string | null): Design => DESIGNS.find((one) => one.id === value)?.id ?? 'glow';

export interface CertificateWords {
  name: string;
  org: string;
  logo?: string | null;
  gig: string;
  /** The day of the gig, already in words */
  day: string;
  hours: number;
  code?: string | null;
  signer?: string | null;
  role?: string | null;
}

/** The day that goes on it: the gig's own day, or for work people send, the day it was given */
export const certificateDay = (gig: { type?: string | null; date_start?: string | null } | null | undefined, given?: string | null) =>
  new Date((gig?.type !== 'skilled' && gig?.date_start) || given || Date.now()).toLocaleDateString('en-GB', { timeZone: 'Africa/Lagos', day: 'numeric', month: 'long', year: 'numeric' });

/** First name on one line, the rest under it. Longer names are cut where the two lines come out most even. */
export const nameLines = (name: string): string[] => {
  const words = name.normalize('NFC').trim().split(/\s+/);
  if (words.length < 2) return words;
  const cuts = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')]);
  return cuts.reduce((best, one) => (Math.max(...one.map((line) => line.length)) < Math.max(...best.map((line) => line.length)) ? one : best));
};
/** For each design: the room the name has, the biggest it may be, and how wide its letters run. All in hundredths of the certificate's width. */
const NAME: Record<Design, [number, number, number]> = { glow: [51, 12, 0.57], night: [55, 9.6, 0.72], soft: [88, 11, 0.58], loud: [90, 17.4, 0.69], ticket: [64, 11.5, 0.68], pattern: [55, 9.6, 0.72] };
/** The handwriting has no ṣ, so those names sign in a typeface that does */
const canWrite = (name: string) => !/[ṣṢǹḿ\u0300-\u036f]/.test(name.normalize('NFC'));

/** One certificate. Everything is sized from its own width, so it's the same on a phone, on a computer and in the PDF. */
const Certificate: React.FC<{ design: Design; colour?: string | null; words: CertificateWords; size?: 'tiny' | 'small' | 'big' | 'print'; later?: boolean; id?: string }> = ({ design, colour, words, size = 'big', later, id }) => {
  const { name, org, logo, gig, day, hours, code, signer, role } = words;
  const look = useLogoLook(logo);
  const palette = paletteFor(design, colour);
  const time = hours > 0 ? `${hours} ${hours === 1 ? 'hour' : 'hours'}` : '';
  const lines = nameLines(name);
  const [room, most, wide] = NAME[design];
  const type = Math.min(most, room / (Math.max(...lines.map((line) => [...line].length)) * wide));
  const proofInk = design === 'ticket' ? palette.sideInk : palette.ink;
  // The square people scan sits on white, unless what is behind it is light enough already
  const scan = design === 'ticket' ? palette.side : palette.base;
  const tile = contrast(scan, '#0b1238') < 9;
  const ralvo = <img className="ct-ralvo" src={`/images/redesign/ralvo-${proofInk !== '#ffffff' ? 'navy' : colour ? 'white' : 'light'}.svg`} alt="" />;
  return (
    <div className="ct">
      <div id={id} className={`ct-in ct-${design}${gig.length > 40 || org.length > 34 ? ' ct-tight' : ''}${/[\u0300-\u036f]/.test(name.normalize('NFC')) ? ' ct-marks' : ''}${tile ? ' ct-tile' : ''}${look.white ? ' ct-white' : ''}`} style={{ '--ink': palette.ink, '--soft': palette.soft, '--accent': palette.accent, '--side': palette.sideInk, background: palette.base } as React.CSSProperties} role="img" aria-label={`Certificate for ${name}. Volunteered with ${org}${time ? ` for ${time}` : ''}. ${gig}, ${day}. Verified on Ralvo.`}>
        <Art design={design} colour={colour} width={size === 'tiny' ? 300 : size === 'small' ? 760 : size === 'big' ? 1700 : 2600} later={later} />
        <div className="ct-org" aria-hidden="true">{logo && <img src={logo} alt="" crossOrigin="anonymous" />}<span>{org}</span></div>
        <p className="ct-corner" aria-hidden="true">Certificate of<br />volunteering</p>
        <div className="ct-main" aria-hidden="true">
          <p className="ct-title">Certificate of volunteering</p>
          <p className="ct-name" style={{ fontSize: `${type.toFixed(2)}cqw` }}>{lines.map((line) => <span key={line}>{line}</span>)}</p>
          <p className="ct-text">{time ? <>gave <b>{time}</b> as a volunteer</> : 'gave their time as a volunteer'}</p>
        </div>
        <div className="ct-foot" aria-hidden="true">
          {hours > 0 && <div className="ct-big"><b>{hours}</b><span>{hours === 1 ? 'Hour given' : 'Hours given'}</span></div>}
          <dl className="ct-facts"><div><dt>What they did</dt><dd>{gig}</dd></div><div><dt>When</dt><dd>{day}</dd></div></dl>
          <div className="ct-sign">{signer ? <><i className={canWrite(signer) ? '' : 'type'}>{signer}</i><b>{signer}</b><span>{role || org}</span></> : <><span>Given by</span><b>{org}</b></>}</div>
          <div className="ct-proof"><QrCode text={`https://www.ralvo.com.ng/verify${code ? `/${code}` : ''}`} label="Scan to check this certificate" /><div><b>{code || 'SH-XXXXXXXX'}</b><em>Verified on {ralvo}</em></div></div>
        </div>
      </div>
    </div>
  );
};
export default Certificate;
