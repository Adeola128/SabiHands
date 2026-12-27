import React from 'react';
import QrCode from '../QrCode';
import './Certificate.css';

export const DESIGNS = [
  { id: 'adire', name: 'Adire', about: 'Indigo cloth, Yoruba style' },
  { id: 'engraved', name: 'Engraved', about: 'Fine line work, like a bank note' },
  { id: 'midnight', name: 'Midnight', about: 'Gold on deep blue' },
  { id: 'medal', name: 'Medal', about: 'Satin, gold and a ribbon' },
  { id: 'mosaic', name: 'Mosaic', about: 'Bright and playful' },
  { id: 'gallery', name: 'Gallery', about: 'Quiet, with a pressed seal' },
] as const;
export type Design = (typeof DESIGNS)[number]['id'];
/** Older or unknown designs still open as a proper certificate */
export const asDesign = (value?: string | null): Design => DESIGNS.find((one) => one.id === value)?.id ?? 'engraved';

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

/** The widest space the name has in each design, and the biggest it may be, both in hundredths of the certificate's width */
const NAME: Record<Design, [number, number, number]> = { adire: [66, 7.4, 0.47], engraved: [66, 8.2, 0.42], midnight: [48, 7, 0.46], medal: [60, 5.9, 0.56], mosaic: [62, 6.1, 0.66], gallery: [68, 8.6, 0.51] };
const nameSize = (design: Design, name: string) => {
  const [room, most, wide] = NAME[design];
  const letters = Math.max(1, [...name.normalize('NFC')].length);
  // A very long name takes two lines instead of shrinking until nobody can read it
  const one = room / (letters * wide);
  return Math.min(most, one >= most * 0.58 ? one : Math.max(most * 0.58, 0));
};
/** The handwriting has no ẹ, ọ or ṣ, so those names sign in a typeface that does */
const plainLetters = (name: string) => /^[\u0020-\u00ff’]*$/.test(name.normalize('NFC'));

/** One certificate. Everything is sized from its own width, so it's the same on a phone, on a computer and in the PDF. */
const Certificate: React.FC<{ design: Design; words: CertificateWords; small?: boolean; id?: string }> = ({ design, words, small, id }) => {
  const { name, org, logo, gig, day, hours, code, signer, role } = words;
  const time = hours > 0 ? `${hours} ${hours === 1 ? 'hour' : 'hours'}` : '';
  return (
    <div className="ct">
      <div id={id} className={`ct-in ct-${design}${gig.length > 46 || org.length > 36 ? ' ct-tight' : ''}${/[\u0300-\u036f]/.test(name.normalize('NFC')) ? ' ct-marks' : ''}`} role="img" aria-label={`Certificate for ${name}. Volunteered with ${org}${time ? ` for ${time}` : ''}. ${gig}, ${day}.`}>
        <img className="ct-bg" src={`/images/certificates/${design}${small ? '-small' : ''}.webp`} alt="" loading={small ? 'lazy' : 'eager'} />
        <div className="ct-words" aria-hidden="true">
          <div className="ct-org">{logo && <img src={logo} alt="" crossOrigin="anonymous" />}<span>{org}</span></div>
          <p className="ct-title"><b>Certificate</b> <span>of volunteering</span></p>
          <p className="ct-lead">This certifies that</p>
          <p className="ct-name" style={{ fontSize: `${nameSize(design, name).toFixed(2)}cqw` }}>{name.normalize('NFC')}</p>
          <p className="ct-text">volunteered with <b>{org}</b>{time && <> <span className="ct-time">for <b>{time}</b></span></>}</p>
          <p className="ct-gig"><b>{gig}</b><span>{day}</span></p>
        </div>
        <div className={`ct-sign${signer ? '' : ' none'}`} aria-hidden="true">
          {signer ? <><i className={plainLetters(signer) ? '' : 'type'}>{signer}</i><b>{signer}</b><span>{role || org}</span></> : <><span>Given by</span><b>{org}</b></>}
        </div>
        <div className="ct-proof" aria-hidden="true">
          <QrCode text={`https://www.ralvo.com.ng/verify${code ? `/${code}` : ''}`} label="Scan to check this certificate" />
          <div><b>{code || 'SH-XXXXXXXX'}</b><span>Check it at<br />ralvo.com.ng/verify</span></div>
        </div>
      </div>
    </div>
  );
};
export default Certificate;
