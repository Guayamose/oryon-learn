import { useEffect, useRef, useState } from 'react';
import type { Tsne } from './tsne';

/*
  Ejecuta un Tsne por trozos con requestAnimationFrame (unos pasos por cuadro, para no bloquear la página) y guarda el
  resultado final en una caché por clave. Mientras corre, devuelve la geometría en vivo.
*/

export interface RunResult {
  Y: Float64Array;
  kl: number;
}

export function useTsneRun(
  key: string,
  build: () => Tsne,
  iters: number,
  cache: Map<string, RunResult>,
  stepsPerFrame = 10,
): { Y: Float64Array | null; iter: number; done: boolean; kl: number | null } {
  const [iter, setIter] = useState(0);
  const [, setTick] = useState(0);
  const [final, setFinal] = useState<RunResult | null>(null);
  const live = useRef<Tsne | null>(null);
  const buildRef = useRef(build);
  buildRef.current = build;

  useEffect(() => {
    const hit = cache.get(key);
    if (hit) {
      live.current = null;
      setFinal(hit);
      setIter(iters);
      return;
    }
    let raf = 0;
    let cancelled = false;
    setFinal(null);
    const start = () => {
      if (cancelled) return;
      const T = buildRef.current();
      live.current = T;
      const loop = () => {
        if (cancelled) return;
        for (let s = 0; s < stepsPerFrame && T.iter < iters; s++) T.step();
        setIter(T.iter);
        setTick((t) => t + 1);
        if (T.iter < iters) raf = requestAnimationFrame(loop);
        else {
          const res = { Y: Float64Array.from(T.Y), kl: T.kl() };
          cache.set(key, res);
          setFinal(res);
        }
      };
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(start);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [key, iters, stepsPerFrame, cache]);

  if (final) return { Y: final.Y, iter, done: true, kl: final.kl };
  return { Y: live.current ? live.current.Y : null, iter, done: false, kl: null };
}
