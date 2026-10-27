import { useCallback, useEffect, useState } from 'react';
import type { Stepper } from '@/widgets/kit';

/**
 * Igual que useStepper del kit, pero con un paso inicial arbitrario (el kit solo admite empezar en 0 o al final).
 * Devuelve un objeto con la misma forma que Stepper, así que funciona con <Player>.
 */
export function useStepperAt(total: number, initial: number, interval = 600): Stepper {
  const [step, setStep] = useState(() => Math.max(0, Math.min(initial, total - 1)));
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  useEffect(() => {
    if (step > total - 1) setStep(Math.max(0, total - 1));
  }, [total, step]);
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setStep((s) => {
        if (s >= total - 1) {
          setPlaying(false);
          return s;
        }
        return s + 1;
      });
    }, interval / speed);
    return () => window.clearInterval(id);
  }, [playing, interval, speed, total]);
  const reset = useCallback(() => {
    setPlaying(false);
    setStep(0);
  }, []);
  return { step, setStep, playing, setPlaying, speed, setSpeed, total, reset };
}
