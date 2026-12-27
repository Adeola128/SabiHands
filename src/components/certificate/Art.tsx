import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { paletteFor } from './colours';
import type { DesignId } from './colours';
import { paint } from './paint';

/** The picture behind the words. The one in front is painted at once; the others wait for a quiet moment. */
const Art: React.FC<{ design: DesignId; colour?: string | null; width: number; later?: boolean }> = ({ design, colour, width, later }) => {
  const box = useRef<HTMLCanvasElement>(null);
  const palette = useMemo(() => paletteFor(design, colour), [design, colour]);
  const draw = () => { if (box.current) paint(box.current, design, palette, width); };
  useLayoutEffect(() => { if (!later) draw(); });
  useEffect(() => {
    if (!later) return;
    const wait = window.setTimeout(draw, 140 + Math.random() * 160);
    return () => window.clearTimeout(wait);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [design, palette, width, later]);
  return <canvas ref={box} className="ct-bg" aria-hidden="true" style={{ background: palette.base }} />;
};
/** Typing a name must not paint the picture again */
export default React.memo(Art);
