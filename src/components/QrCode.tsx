import React, { useMemo } from 'react';
import qrcode from 'qrcode-generator';

/** A QR code drawn here, so a certificate never waits for another website to make it. */
const QrCode: React.FC<{ text: string; label: string; style?: React.CSSProperties }> = ({ text, label, style }) => {
  const { size, path } = useMemo(() => {
    const code = qrcode(0, 'M');
    code.addData(text);
    code.make();
    const count = code.getModuleCount();
    let d = '';
    for (let y = 0; y < count; y++) for (let x = 0; x < count; x++) if (code.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
    return { size: count, path: d };
  }, [text]);
  return (
    <svg role="img" aria-label={label} viewBox={`-2 -2 ${size + 4} ${size + 4}`} shapeRendering="crispEdges" style={style}>
      <rect x="-2" y="-2" width={size + 4} height={size + 4} fill="#fff" />
      <path d={path} fill="#0B1238" />
    </svg>
  );
};

export default QrCode;
