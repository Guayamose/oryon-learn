// Ganchos de tamaño para widgets con SVG propio (lo que no dibuja Plot ni Charts).
import { useCallback, useEffect, useState } from 'react';

/** Coordenada de SVG redondeada a centésimas: servidor y navegador coinciden y no hay fallo de hidratación. */
export const r2 = (x: number) => Math.round(x * 100) / 100;

/**
 * Ancho del contenedor en píxeles. Devuelve una ref de callback para el elemento y el ancho medido.
 *
 *   const [ref, w] = useWidth<HTMLDivElement>();
 *   <div ref={ref}><svg width={w} ... /></div>
 *
 * Mide al montar, en el siguiente fotograma y con ResizeObserver: con una ref de objeto y useLayoutEffect, una isla
 * client:visible que se hidrata durante un desplazamiento rápido podía quedarse con el ancho inicial.
 */
export function useWidth<T extends HTMLElement>(initial = 640, min = 260): [(el: T | null) => void, number] {
  const [el, setEl] = useState<T | null>(null);
  const [w, setW] = useState(initial);
  useEffect(() => {
    if (!el) return;
    const measure = () => {
      const width = el.getBoundingClientRect().width;
      if (width > 0) setW(Math.max(min, Math.round(width)));
    };
    measure();
    const raf = requestAnimationFrame(measure);
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    ro?.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [el, min]);
  return [useCallback((node: T | null) => setEl(node), []), w];
}

/** true si la pantalla es estrecha (por defecto, 560 px o menos). En SSR devuelve false. */
export function useNarrow(query = '(max-width: 560px)'): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia(query);
    const f = () => setNarrow(mq.matches);
    f();
    mq.addEventListener?.('change', f);
    return () => mq.removeEventListener?.('change', f);
  }, [query]);
  return narrow;
}
