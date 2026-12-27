import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Maximize2 } from 'lucide-react';
import { prefersLessMotion } from '../../redesign/helpers';
import BigCertificate from './BigCertificate';
import Certificate, { DESIGNS } from './Certificate';
import type { CertificateWords, Design } from './Certificate';
import './DesignPicker.css';

/** Swipe, and the certificate in front is the one they get. There is no button to confirm it. */
const DesignPicker: React.FC<{ design: Design; words: CertificateWords; onDesign: (design: Design) => void }> = ({ design, words, onDesign }) => {
  const track = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const settle = useRef(0);
  /** Set while a tap is moving the row, so the ones passing by aren't picked */
  const heading = useRef<number | null>(null);
  const [big, setBig] = useState(false);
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
    <section className="cp" aria-label="Choose the design">
      <div className="cp-stage">
        <div className="cp-track" ref={track} onScroll={moved} onPointerDown={() => { heading.current = null; }}>
          {DESIGNS.map((one, i) => (
            <div key={one.id} className={`cp-slide${i === at ? ' on' : ''}`} onClick={() => (i === at ? setBig(true) : pick(i))}><Certificate design={one.id} words={words} small /></div>
          ))}
        </div>
        <button type="button" className="cp-go back" aria-label="The design before" disabled={at === 0} onClick={() => pick(at - 1)}><ChevronLeft size={24} strokeWidth={2.8} aria-hidden="true" /></button>
        <button type="button" className="cp-go" aria-label="The next design" disabled={at === DESIGNS.length - 1} onClick={() => pick(at + 1)}><ChevronRight size={24} strokeWidth={2.8} aria-hidden="true" /></button>
      </div>
      <div className="cp-says"><p role="status"><b>{DESIGNS[at].name}</b><span>{DESIGNS[at].about}</span></p><button type="button" className="gp-btn small light" onClick={() => setBig(true)}><Maximize2 size={17} aria-hidden="true" />See it big</button></div>
      <div className="cp-strip" ref={strip} role="radiogroup" aria-label="Design">
        {DESIGNS.map((one, i) => (
          <button key={one.id} type="button" role="radio" aria-checked={i === at} onClick={() => pick(i)}>
            <span style={{ backgroundImage: `url(/images/certificates/${one.id}-small.webp)` }}>{i === at && <Check size={18} strokeWidth={3.6} aria-hidden="true" />}</span>{one.name}
          </button>
        ))}
      </div>
      {big && <BigCertificate design={design} words={words} onClose={() => setBig(false)} />}
    </section>
  );
};
export default DesignPicker;
