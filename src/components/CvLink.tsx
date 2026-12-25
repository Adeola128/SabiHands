import React from 'react';
import { openCv } from '../lib/cv';

/** A CV someone is allowed to open. The link behind it is made at the tap and ends soon after. */
const CvLink: React.FC<{ address: string; className?: string; style?: React.CSSProperties; children: React.ReactNode }> = ({ address, className, style, children }) => (
  <button type="button" className={className} style={{ border: 0, background: 'none', padding: 0, font: 'inherit', textAlign: 'left', cursor: 'pointer', ...style }} onClick={() => void openCv(address)}>{children}</button>
);

export default CvLink;
