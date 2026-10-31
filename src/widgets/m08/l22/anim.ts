import { useEffect, useRef, useState } from 'react';

export type Pt = [number, number];

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const r2 = (x: number) => Math.round(x * 100) / 100;

/**
 * Interpola posiciones de vértices cuando cambia la disposición (por ejemplo, de la vista bipartita a la
 * vista por capas). Las aristas se dibujan con las posiciones interpoladas, así que se mueven con los
 * vértices. Si cambia el número de puntos, salta sin animar. En el servidor devuelve el destino.
 */
export function useAnimatedPoints(target: Pt[], duration = 520): Pt[] {
  const [shown, setShown] = useState<Pt[]>(target);
  const shownRef = useRef<Pt[]>(target);
  const key = target.map((p) => `${p[0]},${p[1]}`).join(';');
  useEffect(() => {
    const from = shownRef.current;
    if (from.length !== target.length || typeof window === 'undefined') {
      shownRef.current = target;
      setShown(target);
      return;
    }
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      shownRef.current = target;
      setShown(target);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / duration);
      const e = ease(t);
      const cur = target.map((p, i): Pt => [r2(from[i][0] + (p[0] - from[i][0]) * e), r2(from[i][1] + (p[1] - from[i][1]) * e)]);
      shownRef.current = cur;
      setShown(cur);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return shown.length === target.length ? shown : target;
}
