import { useCallback, useEffect, useRef, useState } from 'react';
import { Play, Pause, SkipBack, SkipForward, StepBack, StepForward } from 'lucide-react';
import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from './locale';
import styles from './kit.module.css';

/**
 * Estado de una animación por pasos (algoritmos, iteraciones de un optimizador...).
 * step va de 0 a total-1; playing avanza un paso cada `interval` ms.
 */
export function useStepper(total: number, { interval = 600, loop = false, autoplay = false, startAtEnd = false } = {}) {
  const [step, setStep] = useState(startAtEnd ? Math.max(0, total - 1) : 0);
  const [playing, setPlaying] = useState(autoplay);
  const [speed, setSpeed] = useState(1);
  useEffect(() => {
    if (step > total - 1) setStep(Math.max(0, total - 1));
  }, [total, step]);
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setStep((s) => {
        if (s >= total - 1) {
          if (loop) return 0;
          setPlaying(false);
          return s;
        }
        return s + 1;
      });
    }, interval / speed);
    return () => window.clearInterval(id);
  }, [playing, interval, speed, total, loop]);
  const reset = useCallback(() => {
    setPlaying(false);
    setStep(0);
  }, []);
  return { step, setStep, playing, setPlaying, speed, setSpeed, total, reset };
}

export type Stepper = ReturnType<typeof useStepper>;

/** Controles de reproducción para un useStepper. */
export function Player({ stepper, label, locale: localeOverride }: { stepper: Stepper; label?: (step: number) => string; locale?: Locale }) {
  const locale = useWidgetLocale(localeOverride);
  const { step, setStep, playing, setPlaying, speed, setSpeed, total } = stepper;
  const atEnd = step >= total - 1;
  return (
    <div className={styles.player}>
      <button
        type="button"
        className={styles.playBtn}
        onClick={() => {
          if (atEnd) setStep(0);
          setPlaying(!playing);
        }}
        aria-label={locale === 'en' ? (playing ? 'Pause' : 'Play') : (playing ? 'Pausar' : 'Reproducir')}
      >
        {playing ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
      </button>
      <button type="button" className={styles.iconBtn} onClick={() => setStep(0)} disabled={step === 0} aria-label={locale === 'en' ? 'Go to start' : 'Al principio'}>
        <SkipBack size={14} />
      </button>
      <button type="button" className={styles.iconBtn} onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0} aria-label={locale === 'en' ? 'Previous step' : 'Paso anterior'}>
        <StepBack size={14} />
      </button>
      <button type="button" className={styles.iconBtn} onClick={() => setStep(Math.min(total - 1, step + 1))} disabled={atEnd} aria-label={locale === 'en' ? 'Next step' : 'Paso siguiente'}>
        <StepForward size={14} />
      </button>
      <button type="button" className={styles.iconBtn} onClick={() => setStep(total - 1)} disabled={atEnd} aria-label={locale === 'en' ? 'Go to end' : 'Al final'}>
        <SkipForward size={14} />
      </button>
      <input
        className={styles.scrub}
        type="range"
        min={0}
        max={Math.max(0, total - 1)}
        step={1}
        value={step}
        onChange={(e) => {
          setPlaying(false);
          setStep(Number(e.target.value));
        }}
        aria-label={locale === 'en' ? 'Timeline' : 'Línea de tiempo'}
      />
      <button type="button" className={styles.iconBtn} onClick={() => setSpeed(speed >= 4 ? 0.5 : speed * 2)} aria-label={locale === 'en' ? 'Speed' : 'Velocidad'} title={locale === 'en' ? 'Speed' : 'Velocidad'} style={{ width: 'auto', padding: '0 0.45rem', fontSize: '0.72rem', fontWeight: 650 }}>
        {speed}×
      </button>
      <span className={styles.stepLabel}>{label ? label(step) : `${step + 1} / ${total}`}</span>
    </div>
  );
}

/** Bucle de animación continua (requestAnimationFrame) con tiempo transcurrido en segundos. */
export function useAnimationFrame(callback: (t: number, dt: number) => void, running = true) {
  const cb = useRef(callback);
  cb.current = callback;
  useEffect(() => {
    if (!running) return;
    let raf = 0;
    let last = performance.now();
    const start = last;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      cb.current((now - start) / 1000, dt);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [running]);
}

/** Interpolación suave hacia un objetivo (para transiciones de matrices, cámaras...). */
export function useTween(target: number, duration = 450) {
  const [value, setValue] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start = performance.now();
    const v0 = from.current;
    let raf = 0;
    const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const v = v0 + (target - v0) * ease(t);
      from.current = v;
      setValue(v);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return value;
}
