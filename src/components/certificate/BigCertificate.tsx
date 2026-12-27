import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import Certificate from './Certificate';
import type { CertificateWords, Design } from './Certificate';

/** The whole certificate, as big as the screen allows. On an upright phone it turns on its side. */
const BigCertificate: React.FC<{ design: Design; colour?: string | null; words: CertificateWords; onClose: () => void }> = ({ design, colour, words, onClose }) => {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => { const one = box.current; one?.showModal(); return () => one?.close(); }, []);
  return (
    <dialog className="cp-big" ref={box} aria-label="The certificate, big" onClose={onClose} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div onClick={onClose}><Certificate design={design} colour={colour} words={words} /></div>
      <button type="button" aria-label="Close" onClick={onClose}><X size={24} aria-hidden="true" /></button>
    </dialog>
  );
};
export default BigCertificate;
