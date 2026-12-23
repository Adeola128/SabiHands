import React from 'react';
import qrcode from 'qrcode-generator';
import { Logo } from './parts';
import './certificate.css';

export const SITE = 'https://www.ralvo.com.ng';

/** The public page that proves a certificate is real. The QR code and every shared link use it. */
export const certificateLink = (code: string) => `${SITE}/verify/${encodeURIComponent(code)}`;

const QrCode: React.FC<{ value: string }> = ({ value }) => {
  const qr = qrcode(0, 'M');
  qr.addData(value);
  qr.make();
  const size = qr.getModuleCount();
  let path = '';
  for (let row = 0; row < size; row++) for (let col = 0; col < size; col++) if (qr.isDark(row, col)) path += `M${col} ${row}h1v1h-1z`;
  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label="QR code that opens this certificate on Ralvo" shapeRendering="crispEdges">
      <path d={path} fill="#0B1238" />
    </svg>
  );
};

interface CertificateSheetProps {
  id?: string;
  name: string;
  gig: string;
  org: string;
  orgLogo?: string | null;
  hours?: number;
  date: string;
  /** Left out in a preview, before the certificate has been given. */
  code?: string;
}

/** The certificate itself. Every size inside is relative to its width, so it looks the same on a phone and in the PDF. */
export const CertificateSheet: React.FC<CertificateSheetProps> = ({ id, name, gig, org, orgLogo, hours = 0, date, code }) => (
  <div className="crt-sheet" id={id}>
    <div className="crt-in">
      <div className="crt-left">
        <Logo tone="light" />
        <div className="crt-door">
          <div>{code ? <QrCode value={certificateLink(code)} /> : <span>QR code</span>}</div>
          <p>Scan to check</p>
        </div>
      </div>
      <div className="crt-right">
        <div className="crt-org">
          {orgLogo ? <img src={orgLogo} alt="" crossOrigin="anonymous" /> : <i aria-hidden="true">{org.trim().charAt(0)}</i>}
          <span>{org}</span>
        </div>
        <div className="crt-main">
          <p>Certificate of volunteering</p>
          <div className={`crt-name${name.length > 22 ? ' is-long' : ''}`}>{name}</div>
          <p>
            {hours > 0 ? `gave ${hours} ${hours === 1 ? 'hour' : 'hours'} to` : 'volunteered for'}
          </p>
          <div className="crt-gig">{gig}</div>
        </div>
        <dl>
          <div>
            <dt>Given on</dt>
            <dd>{date}</dd>
          </div>
          <div>
            <dt>Code</dt>
            <dd>{code ?? 'Added when you issue it'}</dd>
          </div>
          <div>
            <dt>Check it at</dt>
            <dd>ralvo.com.ng/verify</dd>
          </div>
        </dl>
      </div>
    </div>
  </div>
);
