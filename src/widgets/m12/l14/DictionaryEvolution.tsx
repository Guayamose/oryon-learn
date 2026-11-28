import type { Locale } from '@/lib/i18n';
import { useEffect, useRef, useState } from 'react';
import { Widget, Player, useStepper, Segmented, Readout, RichText, rng } from '@/widgets/kit';
import { ChartFrame, useChart, pathOf } from './chart';
import { DIM, makeLearner, objective, refScale, samplePatches, stepBatch, image, type Learner } from './dictlearn';
import { IMG_H, IMG_W } from './imageData';
import { PixelImg, grey } from './Img';
import { fx, panelTitle, useNarrow } from './lib';

/*
  Interactivo 4 de m12-l14: nacen los detectores de bordes.
  Aprendizaje online de un diccionario de 36 átomos sobre parches 8x8 de una foto (china.jpg de scikit-learn, en gris
  y reducida por 3). Todo se calcula en el navegador con el algoritmo de dictlearn.ts, a partir de átomos de ruido
  gaussiano (semilla fija). Cada fotograma guarda una copia del diccionario; el coste se mide en 100 parches reservados. Mientras calcula, la figura sigue el último fotograma.
*/

const K = 36;
const BATCH = 32;
const FRAMES = 60;
/** Minilotes acumulados al llegar al fotograma f: uno por fotograma al principio y cada vez más después. */
const cum = (f: number) => Math.max(f, Math.round(600 * (f / FRAMES) ** 3));
const LAMS = ['0.5', '1.5', '3'] as const;
type Lam = (typeof LAMS)[number];

interface Snap {
  D: Float64Array;
  seen: number;
  f: number;
  nnz: number;
}

function Thumb({ locale }: { locale: Locale }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const im = image();
    const data = ctx.createImageData(IMG_W, IMG_H);
    for (let i = 0; i < im.length; i++) {
      const v = Math.round(im[i] * 255);
      data.data[4 * i] = v;
      data.data[4 * i + 1] = v;
      data.data[4 * i + 2] = v;
      data.data[4 * i + 3] = 255;
    }
    ctx.putImageData(data, 0, 0);
  }, []);
  return (
    <canvas
      ref={ref}
      width={IMG_W}
      height={IMG_H}
      role="img"
      aria-label={locale === 'en' ? 'Training image of a Chinese temple in grayscale' : 'Imagen de entrenamiento: un templo chino en gris'}
      style={{ display: 'block', width: '100%', maxWidth: 260, height: 'auto', aspectRatio: `${IMG_W} / ${IMG_H}`, borderRadius: 4, background: 'var(--viz-grid)' }}
    />
  );
}

export default function DictionaryEvolution({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [lam, setLam] = useState<Lam>('1.5');
  const [snaps, setSnaps] = useState<Snap[]>([]);
  const touched = useRef(false);
  const stepper = useStepper(FRAMES + 1, { interval: 140 });
  const narrow = useNarrow();

  useEffect(() => {
    let cancelled = false;
    const l = Number(lam);
    const s = refScale();
    const held = samplePatches(100, rng(3));
    for (let i = 0; i < held.length; i++) held[i] /= s;
    const L: Learner = makeLearner(K, l, s);
    const list: Snap[] = [];
    const record = (f: number) => {
      const o = objective(L.D, K, held, 100, l);
      list.push({ D: L.D.slice(), seen: L.seen, f: o.f, nnz: o.nnz });
    };
    record(0);
    setSnaps(list.slice());
    let frame = 0;
    const tick = () => {
      if (cancelled) return;
      frame++;
      const need = cum(frame) - cum(frame - 1);
      for (let b = 0; b < need; b++) stepBatch(L, BATCH);
      record(frame);
      setSnaps(list.slice());
      if (!touched.current) stepper.setStep(frame);
      if (frame < FRAMES) window.setTimeout(tick, 0);
    };
    const id = window.setTimeout(tick, 30);
    return () => {
      cancelled = true;
      window.clearTimeout(id);
    };
  }, [lam]); // eslint-disable-line react-hooks/exhaustive-deps

  const ready = snaps.length;
  const idx = Math.min(stepper.step, Math.max(0, ready - 1));
  const cur = snaps[idx];
  const first = snaps[0];

  const pts = snaps.map((s) => [Math.log10(Math.max(s.seen, BATCH / 2)), s.f] as [number, number]);
  const fs = snaps.map((s) => s.f);
  const yHi = fs.length ? Math.max(...fs) * 1.03 : 30;
  const yLo = fs.length ? Math.min(...fs) * 0.97 : 0;
  const c1 = useChart([Math.log10(BATCH / 2), Math.log10(cum(FRAMES) * BATCH)], [yLo, yHi], narrow ? 180 : 190, { l: 44, r: 10, t: 8, b: 30 });

  const atomGrid = (D: Float64Array | undefined, small = false) => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: small ? '0.12rem' : '0.25rem', maxWidth: small ? 150 : 360 }}>
      {Array.from({ length: K }, (_, j) => {
        const v = new Array(DIM).fill(0);
        let m = 1e-12;
        if (D) for (let p = 0; p < DIM; p++) {
          v[p] = D[p * K + j];
          m = Math.max(m, Math.abs(v[p]));
        }
        return <PixelImg key={j} vals={v.map((x) => 0.5 - 0.5 * (x / m))} w={8} h={8} fill={grey} label={(en ? `Atom ${j + 1}` : `Átomo ${j + 1}`)} />;
      })}
    </div>
  );

  const userStepper = {
    ...stepper,
    setStep: (s: Parameters<typeof stepper.setStep>[0]) => {
      touched.current = true;
      stepper.setStep(s);
    },
    setPlaying: (p: Parameters<typeof stepper.setPlaying>[0]) => {
      touched.current = true;
      stepper.setPlaying(p);
    },
  };

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        touched.current = false;
        stepper.setPlaying(false);
        stepper.setStep(Math.max(0, ready - 1));
        setLam('1.5');
      }}
      hint={en ? "The figure shows learning in real time when opened. Press play to replay it from noise. Change λ and compare the shape of the atoms and how many each patch uses." : "Al abrir la figura, el aprendizaje se ve en directo; después pulsa reproducir para verlo otra vez desde el ruido. Cambia λ y compara cuántos átomos usa cada parche y la forma de los átomos."}
      controls={
        <>
          <Player locale={locale} stepper={userStepper} label={(s) => `${(snaps[Math.min(s, ready - 1)]?.seen ?? 0).toLocaleString(en ? 'en-US' : 'es-ES')} ${en ? 'patches seen' : 'parches vistos'}`} />
          <Segmented label={en ? "Penalty $\\lambda$" : "Penalización $\\lambda$"} value={lam} options={LAMS.map((v) => ({ value: v, label: v }))} onChange={(v) => { touched.current = false; stepper.reset(); setLam(v); }} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Patches seen" : "Parches vistos"} value={cur ? cur.seen.toLocaleString(en ? 'en-US' : 'es-ES') : '0'} />
          <Readout label={en ? "Mean cost $\\tfrac12\\lVert\\mathbf{x}-\\mathbf{D}\\mathbf{z}\\rVert^2 + \\lambda\\lVert\\mathbf{z}\\rVert_1$ (100 held-out patches)" : "Coste medio $\\tfrac12\\lVert\\mathbf{x}-\\mathbf{D}\\mathbf{z}\\rVert^2 + \\lambda\\lVert\\mathbf{z}\\rVert_1$ (100 parches reservados)"} value={cur ? `${fx(first.f, 2)} → ${fx(cur.f, 2)}` : (en ? "n/a" : 'n/d')} emphasis />
          <Readout label={en ? "Active atoms per patch (mean across 36)" : "Átomos activos por parche (media de 36)"} value={cur ? fx(cur.nnz, 2) : (en ? "n/a" : 'n/d')} />
          <Readout label={en ? "Computation" : "Cálculo"} value={ready <= FRAMES ? `${Math.round(((ready - 1) / FRAMES) * 100)} %` : (en ? "complete" : 'completo')} />
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '1rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `The 36 atoms of $\\mathbf{D}$ (8×8) after ${cur ? cur.seen.toLocaleString('en-US') : 0} patches` : `Los 36 átomos de $\\mathbf{D}$ (8×8) tras ${cur ? cur.seen.toLocaleString('es-ES') : 0} parches`} />
          </div>
          {atomGrid(cur?.D)}
        </div>
        <div style={{ minWidth: 0, display: 'grid', gap: '0.7rem' }}>
          <div>
            <div style={panelTitle}>{en ? 'Source image for the patches' : 'Imagen de la que salen los parches'}</div>
            <Thumb locale={locale} />
          </div>
          <div>
            <div style={panelTitle}>{en ? 'Initial state: normalized Gaussian noise' : 'Al empezar: ruido gaussiano normalizado'}</div>
            {atomGrid(first?.D, true)}
          </div>
          <div>
            <div style={panelTitle}>
              <RichText text={en ? "Mean cost on held-out patches versus patches seen (log scale)" : "Coste medio en parches reservados frente a parches vistos (escala log)"} />
            </div>
            <ChartFrame c={c1} xLabel={en ? "log₁₀ of patches seen" : "log₁₀ de los parches vistos"} xTicks={[2, 3, 4]} fmtY={(v) => v.toFixed(0)} ariaLabel={en ? "Cost on held-out patches versus the number of patches seen" : "Coste en parches reservados frente al número de parches vistos"}>
              <path d={pathOf(pts.slice(1), c1.sx, c1.sy)} fill="none" stroke="var(--viz-1)" strokeWidth={2.2} />
              {cur && idx > 0 && <circle cx={c1.sx(Math.log10(cur.seen))} cy={c1.sy(cur.f)} r={5} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={1.5} />}
            </ChartFrame>
          </div>
        </div>
      </div>
    </Widget>
  );
}
