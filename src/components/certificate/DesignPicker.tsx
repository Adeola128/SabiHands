import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Maximize2 } from 'lucide-react';
import { prefersLessMotion } from '../../redesign/helpers';
import Art from './Art';
import BigCertificate from './BigCertificate';
import Certificate, { DESIGNS } from './Certificate';
import type { CertificateWords, Design } from './Certificate';
import { COLOURS, contrast, useLogoLook } from './colours';
import './DesignPicker.css';

/** What the chosen colour is called, in the picker and beside the Give button */
export const colourName = (colour: string | null, fromLogo: string | null) => (!colour ? 'Original' : colour === fromLogo ? 'Your logo’s colour' : COLOURS.find((one) => one.hex === colour)?.name ?? 'Your own colour');

interface Props { design: Design; colour: string | null; words: CertificateWords; onDesign: (design: Design) => void; onColour: (colour: string | null) => void }
/** Swipe for the design, tap for the colour. The certificate in front is the one they get, so there is nothing to confirm. */
const DesignPicker: React.FC<Props> = ({ design, colour, words, onDesign, onColour }) => {
  const track = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const settle = useRef(0);
  /** Set while a tap is moving the row, so the ones passing by aren't picked */
  const heading = useRef<number | null>(null);
  const [big, setBig] = useState(false);
  const fromLogo = useLogoLook(words.logo).colour;
  const own = !!colour && colour !== fromLogo && !COLOURS.some((one) => one.hex === colour);
  const at = DESIGNS.findIndex((one) => one.id === design);

  const slide = (i: number, smooth: boolean) => {
    const row = track.current;
    const one = row?.children[i] as HTMLElement | undefined;
    if (row && one) row.scrollTo({ left: one.offsetLeft - (row.clientWidth - one.clientWidth) / 2, behavior: smooth && !prefersLessMotion() ? 'smooth' : 'instant' });
  };
  // Open on the one they used last time
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => slide(at, false), []);
  useEffect(() => {
    const row = strip.current;
    const one = row?.children[at] as HTMLElement | undefined;
    if (row && one) row.scrollTo({ left: one.offsetLeft - (row.clientWidth - one.clientWidth) / 2, behavior: prefersLessMotion() ? 'instant' : 'smooth' });
  }, [at]);
  useEffect(() => {
    const keep = () => slide(DESIGNS.findIndex((one) => one.id === design), false);
    window.addEventListener('resize', keep);
    return () => { window.removeEventListener('resize', keep); };
  }, [design]);

  const pick = (i: number) => {
    if (i < 0 || i >= DESIGNS.length) return;
    heading.current = i;
    onDesign(DESIGNS[i].id);
    slide(i, true);
  };
  const moved = () => {
    const row = track.current;
    if (!row) return;
    const middle = row.scrollLeft + row.clientWidth / 2;
    const near = [...row.children].reduce((best, one, i) => {
      const gap = Math.abs((one as HTMLElement).offsetLeft + (one as HTMLElement).clientWidth / 2 - middle);
      return gap < best.gap ? { i, gap } : best;
    }, { i: 0, gap: Infinity }).i;
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => { heading.current = null; }, 160);
    if (heading.current === null) { if (DESIGNS[near].id !== design) onDesign(DESIGNS[near].id); }
  };
  useEffect(() => () => window.clearTimeout(settle.current), []);

  return (
    <section className="cp" aria-labelledby="cp-title">
      <header><h2 id="cp-title">Choose the design</h2><button type="button" onClick={() => setBig(true)}><Maximize2 size={18} strokeWidth={2.6} aria-hidden="true" />See it big</button></header>
      <div className="cp-stage">
        <div className="cp-track" ref={track} onScroll={moved} onPointerDown={() => { heading.current = null; }}>
          {DESIGNS.map((one, i) => (
            <div key={one.id} className={`cp-slide${i === at ? ' on' : ''}`} onClick={() => (i === at ? setBig(true) : pick(i))}><Certificate design={one.id} colour={colour} words={words} size="small" later={i !== at} /></div>
          ))}
        </div>
        <button type="button" className="cp-go back" aria-label="The design before" disabled={at === 0} onClick={() => pick(at - 1)}><ChevronLeft size={24} strokeWidth={2.8} aria-hidden="true" /></button>
        <button type="button" className="cp-go" aria-label="The next design" disabled={at === DESIGNS.length - 1} onClick={() => pick(at + 1)}><ChevronRight size={24} strokeWidth={2.8} aria-hidden="true" /></button>
      </div>
      <div className="cp-strip" ref={strip} role="radiogroup" aria-label="Design">
        {DESIGNS.map((one, i) => (
          <button key={one.id} type="button" role="radio" aria-checked={i === at} onClick={() => pick(i)}>
            <span aria-hidden="true"><Certificate design={one.id} colour={colour} words={words} size="tiny" later />{i === at && <Check size={14} strokeWidth={4.4} />}</span>{one.name}
          </button>
        ))}
      </div>
      <div className="cp-colour">
        <p id="cp-colour"><b>Colour</b><span role="status">{colourName(colour, fromLogo)}</span></p>
        <div role="radiogroup" aria-labelledby="cp-colour">
          <button type="button" role="radio" aria-checked={!colour} aria-label="Original colours" onClick={() => onColour(null)}><i className="cp-first"><Art design={design} width={90} /></i></button>
          {fromLogo && <button type="button" role="radio" aria-checked={colour === fromLogo} aria-label="The colour from your logo" onClick={() => onColour(fromLogo)}><i style={{ background: fromLogo }}><img src={words.logo!} alt="" /></i></button>}
          {COLOURS.map((one) => <button key={one.hex} type="button" role="radio" aria-checked={colour === one.hex} aria-label={one.name} onClick={() => onColour(one.hex)}><i style={{ background: one.hex }}>{colour === one.hex && <Check size={18} strokeWidth={3.8} aria-hidden="true" />}</i></button>)}
          <label className={own ? 'on' : ''}><i className="cp-any" style={own ? { background: colour!, color: contrast(colour!, '#ffffff') > 3 ? '#fff' : '#0b1238' } : undefined}>{own && <Check size={18} strokeWidth={3.8} aria-hidden="true" />}</i><input type="color" aria-label="Pick any colour" value={colour ?? '#2457f5'} onChange={(e) => onColour(e.target.value.toLowerCase())} /></label>
        </div>
      </div>
      {big && <BigCertificate design={design} colour={colour} words={words} onClose={() => setBig(false)} />}
    </section>
  );
};
export default DesignPicker;
