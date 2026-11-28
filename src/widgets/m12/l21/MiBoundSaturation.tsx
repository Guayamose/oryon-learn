import { useEffect, useRef, useState } from 'react';
import { Widget, LineChart, Slider, Readout, Callout, RichText, ROLE, type Series } from '@/widgets/kit';
import { useNarrow, num, panelTitle, optimalBounds, rhoOf, type BoundStats } from './lib';

/*
  Interactivo «La cota que satura en log N» de m12-l21.
  Pregunta: ¿qué mide InfoNCE cuando la información mutua real supera log N?
  Modelo explícito: X ~ N(0, 1), Y = ρX + √(1 − ρ²) ε, con I(X; Y) = −½ log(1 − ρ²) conocida. Se usa el crítico ÓPTIMO
  (log r exacto, lib.ts: optimalBounds), así que todo lo que falte hasta I es culpa de la cota, no del entrenamiento.
  Por cada punto se promedian B = max(3, ⌈4096/N⌉) lotes de N pares; las bandas son ± una desviación típica entre lotes.
  NWJ con su crítico óptimo 1 + log r usa los N(N − 1) pares cruzados del lote como muestras del producto de marginales.
*/

const NS = [2, 4, 8, 16, 32, 64, 128, 256, 512, 1024];
const IGRID = Array.from({ length: 21 }, (_, k) => k * 0.5);
const batchesFor = (N: number) => Math.max(3, Math.ceil(4096 / N));
const seedFor = (I: number, N: number) => 1 + Math.round(I * 100) * 2003 + N * 7;

function fmtRho(I: number) {
  const r = rhoOf(I);
  if (I === 0) return '0';
  const k = Math.max(2, Math.min(12, Math.ceil(-Math.log10(Math.max(1 - r, 1e-15))) + 1));
  return r.toFixed(k);
}

export default function MiBoundSaturation({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [I, setI] = useState(4);
  const [ni, setNi] = useState(6); // N = 128
  const N = NS[ni];
  const [curve, setCurve] = useState<{ N: number; pts: (BoundStats & { I: number })[] }>({ N: -1, pts: [] });
  const [byN, setByN] = useState<{ I: number; pts: (BoundStats & { N: number })[] }>({ I: -1, pts: [] });
  const raf1 = useRef(0);
  const raf2 = useRef(0);

  // curva frente a I para el N actual, un punto por fotograma
  useEffect(() => {
    let k = 0;
    const acc: (BoundStats & { I: number })[] = [];
    const tick = () => {
      const t0 = performance.now();
      while (k < IGRID.length && performance.now() - t0 < 24) {
        const Ii = IGRID[k++];
        acc.push({ I: Ii, ...optimalBounds(Ii, N, batchesFor(N), seedFor(Ii, N)) });
      }
      setCurve({ N, pts: acc.slice() });
      if (k < IGRID.length) raf1.current = requestAnimationFrame(tick);
    };
    raf1.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf1.current);
  }, [N]);

  // curva frente a N para la I actual
  useEffect(() => {
    let k = 0;
    const acc: (BoundStats & { N: number })[] = [];
    const tick = () => {
      const t0 = performance.now();
      while (k < NS.length && performance.now() - t0 < 24) {
        const Nk = NS[k++];
        acc.push({ N: Nk, ...optimalBounds(I, Nk, batchesFor(Nk), seedFor(I, Nk)) });
      }
      setByN({ I, pts: acc.slice() });
      if (k < NS.length) raf2.current = requestAnimationFrame(tick);
    };
    raf2.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf2.current);
  }, [I]);

  const cur = byN.I === I ? byN.pts.find((p) => p.N === N) : undefined;
  const need = byN.I === I && byN.pts.length === NS.length ? byN.pts.find((p) => p.nceMean >= 0.9 * I) : undefined;
  const clip = (v: number) => Math.max(-3, Math.min(12, v));
  const logN = Math.log(N);

  const s1: Series[] = [
    { name: (en ? "True I" : 'I verdadera'), points: [[0, 0], [10, 10]], color: ROLE.truth, dashed: true },
    { name: 'log N', points: [[0, logN], [10, logN]], color: 'var(--viz-7)', dashed: true },
  ];
  if (curve.N === N && curve.pts.length) {
    s1.push({ name: (en ? "NWJ (optimal critic)" : 'NWJ (crítico óptimo)'), points: curve.pts.map((p) => [p.I, clip(p.nwjMean)]), color: 'var(--viz-2)', band: curve.pts.map((p) => [p.I, clip(p.nwjMean - p.nwjSd), clip(p.nwjMean + p.nwjSd)]) });
    s1.push({ name: (en ? "InfoNCE (optimal critic)" : 'InfoNCE (crítico óptimo)'), points: curve.pts.map((p) => [p.I, p.nceMean]), color: ROLE.u, band: curve.pts.map((p) => [p.I, p.nceMean - p.nceSd, p.nceMean + p.nceSd]) });
  }
  const s2: Series[] = [
    { name: (en ? "True I" : 'I verdadera'), points: [[2, I], [1024, I]], color: ROLE.truth, dashed: true },
    { name: 'log N', points: NS.map((n) => [n, Math.log(n)]), color: 'var(--viz-7)', dashed: true },
  ];
  if (byN.I === I && byN.pts.length) s2.push({ name: 'InfoNCE', points: byN.pts.map((p) => [p.N, p.nceMean]), color: ROLE.u, band: byN.pts.map((p) => [p.N, p.nceMean - p.nceSd, p.nceMean + p.nceSd]) });

  const saturated = I > logN + 0.5;

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setI(4);
        setNi(6);
      }}
      hint={en ? "Increase correlation until true information exceeds log N and see where InfoNCE stops. Then increase N." : "Sube la correlación hasta que la información real pase de log N y mira dónde se queda InfoNCE. Después sube N."}
      controls={
        <>
          <Slider label={en ? "Correlation $\\rho$" : "Correlación $\\rho$"} value={I} min={0} max={10} step={0.1} onChange={setI} format={(v) => fmtRho(v)} />
          <Slider label={en ? "Candidates per batch $N$" : "Candidatos por lote $N$"} value={ni} min={0} max={NS.length - 1} step={1} onChange={(v) => setNi(Math.round(v))} format={(v) => String(NS[Math.round(v)])} />
        </>
      }
      readouts={
        <>
          <Readout label="$I(X;Y) = -\tfrac12\log(1-\rho^2)$" value={`${num(I, 2)} nats`} emphasis />
          <Readout label="$\log N$" value={num(logN, 3)} />
          <Readout label={en ? "InfoNCE (mean ± SD)" : "InfoNCE (media ± desv.)"} value={cur ? `${num(cur.nceMean, 3)} ± ${num(cur.nceSd, 3)}` : '…'} />
          <Readout label={en ? "NWJ (mean ± SD)" : "NWJ (media ± desv.)"} value={cur ? `${num(cur.nwjMean, 2)} ± ${num(cur.nwjSd, 2)}` : '…'} />
          <Readout label={en ? "Smallest $N$ with InfoNCE $\\ge 0.9\\,I$" : "Menor $N$ con InfoNCE $\\ge 0.9\\,I$"} value={byN.I === I && byN.pts.length === NS.length ? (I === 0 ? '—' : need ? String(need.N) : (en ? "more than 1024" : 'más de 1024')) : '…'} />
          {saturated && (
            <Callout tone="warn">
              <RichText text={(en ? `$I = ${num(I, 1)}$ exceeds $\\log N = ${num(logN, 2)}$: with a perfect critic, InfoNCE only certifies about $${cur ? num(cur.nceMean, 2) : '…'}$ nats. It cannot see the rest with $N = ${N}$.` : `$I = ${num(I, 1)}$ supera $\\log N = ${num(logN, 2)}$: con el crítico perfecto, InfoNCE solo certifica unos $${cur ? num(cur.nceMean, 2) : '…'}$ nats. El resto no lo puede ver con $N = ${N}$.`)} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.25fr) minmax(0, 1fr)', gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={(en ? `Estimate versus true information, with $N = ${N}$` : `Estimación frente a la información real, con $N = ${N}$`)} />
          </div>
          <LineChart series={s1} x={{ label: (en ? "True I(X;Y) (nats)" : 'I(X;Y) verdadera (nats)'), domain: [0, 10] }} y={{ label: (en ? "estimate (nats)" : 'estimación (nats)'), domain: [-3, 12] }} height={narrow ? 240 : 290} marker={I} endDots={false} />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={(en ? `InfoNCE versus $N$, with $I = ${num(I, 1)}$` : `InfoNCE frente a $N$, con $I = ${num(I, 1)}$`)} />
          </div>
          <LineChart series={s2} x={{ label: (en ? "N (log scale)" : 'N (escala logarítmica)'), domain: [2, 1024], log: true }} y={{ label: 'nats', domain: [0, 10.5] }} height={narrow ? 220 : 290} marker={N} endDots={false} />
        </div>
      </div>
    </Widget>
  );
}
