import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Legend, RichText, Callout } from '@/widgets/kit';
import {
  Frame,
  SvgText,
  useNarrow,
  useWidth,
  panelTitle,
  twoCols,
  scaleOf,
  linearTicks,
  linePath,
  histDensity,
  symEigvals,
  sampler,
  semicircle,
  sig,
  fix,
  CATALAN,
  type EntryLaw,
} from './lib';

/*
  Interactivo 1 de m04-l24: emerge el semicírculo.
  Pregunta: ¿qué forma tiene el espectro de una matriz simétrica con entradas independientes, y de qué depende?
  Se muestrean matrices W = X/√N con X simétrica de entradas independientes de media 0 y varianza 1 y se dibuja el
  histograma de sus autovalores (agregando varias matrices cuando N es pequeño, para tener unos 1600 autovalores) junto
  a la densidad √(4 − x²)/2π. El lector cambia N, la ley de las entradas (gaussiana, Rademacher, uniforme: el límite no
  cambia; colas de varianza infinita: sí) y la normalización (1/√N frente a 1/N o nada). A la derecha, los momentos
  pares (1/N) tr W^{2k} divididos por el número de Catalan C_k: el método de los momentos dice que todos tienden a 1.
*/

const SIZES = [5, 10, 20, 50, 100, 200, 400];
const TARGET = 1600;
type Scaling = 'sqrt' | 'n' | 'none';
const LAW_LABEL: Record<EntryLaw, string> = { gauss: 'gaussianas', rad: 'de Rademacher', unif: 'uniformes', heavy: 'de colas pesadas' };

interface Result {
  key: string;
  eig: Float64Array; // ya escalados según la normalización elegida
  reps: number;
  lmax: number; // media del mayor |λ| por matriz
  mom: number[]; // m2, m4, m6, m8
}

function simulate(N: number, law: EntryLaw, scaling: Scaling, seed: number): Omit<Result, 'key'> {
  const reps = Math.max(1, Math.round(TARGET / N));
  const draw = sampler(law, seed * 7919 + N * 31 + (law === 'gauss' ? 1 : law === 'rad' ? 2 : law === 'unif' ? 3 : 4));
  const c = scaling === 'sqrt' ? 1 / Math.sqrt(N) : scaling === 'n' ? 1 / N : 1;
  const all = new Float64Array(reps * N);
  let lmaxSum = 0;
  const mom = [0, 0, 0, 0];
  for (let r = 0; r < reps; r++) {
    const A = new Float64Array(N * N);
    for (let i = 0; i < N; i++)
      for (let j = 0; j <= i; j++) {
        const v = draw() * c;
        A[i * N + j] = v;
        A[j * N + i] = v;
      }
    const e = symEigvals(A, N);
    let mx = 0;
    for (let i = 0; i < N; i++) {
      const x = e[i];
      all[r * N + i] = x;
      mx = Math.max(mx, Math.abs(x));
      const x2 = x * x;
      mom[0] += x2;
      mom[1] += x2 * x2;
      mom[2] += x2 * x2 * x2;
      mom[3] += x2 * x2 * x2 * x2;
    }
    lmaxSum += mx;
  }
  const tot = reps * N;
  return { eig: all, reps, lmax: lmaxSum / reps, mom: mom.map((m) => m / tot) };
}

const XS = Array.from({ length: 241 }, (_, i) => -3 + (6 * i) / 240);
const SC = XS.map(semicircle);
const LO = -3;
const HI = 3;
const BINS = 60;

export default function SemicircleEmergence({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const LAW_LABEL_EN: Record<EntryLaw, string> = { gauss: "Gaussian", rad: "Rademacher", unif: "uniform", heavy: "heavy-tailed" };
  const narrow = useNarrow();
  const [si, setSi] = useState(4); // N = 100
  const [law, setLaw] = useState<EntryLaw>('gauss');
  const [scaling, setScaling] = useState<Scaling>('sqrt');
  const [seed, setSeed] = useState(1);
  const [res, setRes] = useState<Result | null>(null);
  const [refA, wA] = useWidth<HTMLDivElement>(470, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(260, 220);
  const N = SIZES[si];
  const key = `${N}-${law}-${scaling}-${seed}`;

  useEffect(() => {
    if (res?.key === key) return;
    const id = window.setTimeout(() => setRes({ key, ...simulate(N, law, scaling, seed) }), 20);
    return () => window.clearTimeout(id);
  }, [key, res, N, law, scaling, seed]);

  const ready = res?.key === key ? res : null;
  const hist = useMemo(() => (ready ? histDensity(ready.eig, LO, HI, BINS) : null), [ready]);
  const outside = hist ? (hist.below + hist.above) / ready!.eig.length : 0;

  /* ---------- panel A: histograma ---------- */
  const hA = narrow ? 250 : 300;
  const mA = { l: 36, r: 10, t: 14, b: 34 };
  const yMax = 0.62;
  const sxA = scaleOf(LO, HI, mA.l, wA - mA.r);
  const syA = scaleOf(0, yMax, hA - mA.b, mA.t);

  /* ---------- panel B: momentos / Catalan ---------- */
  const hB = narrow ? 190 : 300;
  const mB = { l: 34, r: 10, t: 14, b: 34 };
  const sxB = scaleOf(0.4, 4.6, mB.l, wB - mB.r);
  const syB = scaleOf(0, 2, hB - mB.b, mB.t);
  const ratios = ready ? ready.mom.map((m, k) => m / CATALAN[k + 1]) : [NaN, NaN, NaN, NaN];

  const reset = () => {
    setSi(4);
    setLaw('gauss');
    setScaling('sqrt');
  };

  const status = (() => {
    if (!ready) return null;
    if (scaling === 'n') return { tone: 'warn' as const, text: en ? `With $1/N$ the spectrum collapses to 0: its width is $4/\\sqrt{N} = ${fix(4 / Math.sqrt(N), 2)}$. Eigenvalues are order $\\sqrt{N}$ before normalization, not order $N$.` : `Con $1/N$ el espectro se desploma en el 0: su anchura es $4/\\sqrt{N} = ${fix(4 / Math.sqrt(N), 2)}$. Los autovalores son de orden $\\sqrt{N}$ antes de normalizar, no de orden $N$.` };
    if (scaling === 'none') return { tone: 'warn' as const, text: en ? `Without normalization the spectrum occupies $[-2\\sqrt{N}, 2\\sqrt{N}] \\approx [-${fix(2 * Math.sqrt(N), 1)}, ${fix(2 * Math.sqrt(N), 1)}]$ and does not converge.` : `Sin normalizar, el espectro ocupa $[-2\\sqrt{N}, 2\\sqrt{N}] \\approx [-${fix(2 * Math.sqrt(N), 1)}, ${fix(2 * Math.sqrt(N), 1)}]$ y no converge a nada.` };
    if (law === 'heavy') return { tone: 'warn' as const, text: (en ? "With infinite variance the theorem's assumption fails: a few huge eigenvalues escape and the rest do not form a semicircle. Raise $N$: the largest grows without bound." : 'Con varianza infinita falla la hipótesis del teorema: unos pocos autovalores enormes escapan y el resto no dibuja un semicírculo. Sube $N$: el mayor crece sin límite.') };
    if (N >= 100) return { tone: 'good' as const, text: en ? `Only entry variance matters: with ${LAW_LABEL_EN[law]} entries the histogram approaches the semicircle and moment/Catalan ratios approach 1.` : `Solo importa la varianza de las entradas: con entradas ${LAW_LABEL[law]} el histograma se pega al semicírculo y los cocientes momento/Catalan rondan 1.` };
    return null;
  })();

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={reset}
      hint={en ? "Raise $N$ and change the entry distribution: Gaussian, Rademacher and uniform give the same limit. Then try heavy tails and incorrect normalizations." : "Sube $N$ y cambia la ley de las entradas: gaussiana, Rademacher y uniforme dan el mismo límite. Después prueba las colas pesadas y las normalizaciones equivocadas."}
      controls={
        <>
          <Slider label={en ? "Size $N$" : "Tamaño $N$"} value={si} min={0} max={SIZES.length - 1} step={1} onChange={setSi} format={() => String(N)} />
          <Segmented
            label={en ? "Entries" : "Entradas"}
            value={law}
            options={[
              { value: 'gauss', label: (en ? "Gaussian" : 'Gaussiana') },
              { value: 'rad', label: 'Rademacher' },
              { value: 'unif', label: (en ? "Uniform" : 'Uniforme') },
              { value: 'heavy', label: (en ? "Heavy tails" : 'Colas pesadas') },
            ]}
            onChange={setLaw}
          />
          <Segmented
            label={en ? "Normalization" : "Normalización"}
            value={scaling}
            options={[
              { value: 'sqrt', label: '1/√N' },
              { value: 'n', label: '1/N' },
              { value: 'none', label: (en ? "none" : 'ninguna') },
            ]}
            onChange={setScaling}
          />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? "New sample" : "Otra muestra"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Matrices averaged" : "Matrices promediadas"} value={ready ? `${ready.reps} ${en ? "of" : "de"} ${N}×${N}` : (en ? "calculating…" : 'calculando…')} />
          <Readout label={en ? "Largest $\\abs{\\lambda}$ (mean per matrix); limit 2" : "Mayor $\\abs{\\lambda}$ (media por matriz); límite 2"} value={ready ? sig(ready.lmax, 4) : '…'} emphasis color="var(--viz-1)" />
          <Readout label={en ? "$\\tfrac1N\\tr\\mat{W}^2$; limit $C_1 = 1$" : "$\\tfrac1N\\tr\\mat{W}^2$; límite $C_1 = 1$"} value={ready ? sig(ready.mom[0], 4) : '…'} />
          <Readout label={en ? "$\\tfrac1N\\tr\\mat{W}^4$; limit $C_2 = 2$" : "$\\tfrac1N\\tr\\mat{W}^4$; límite $C_2 = 2$"} value={ready ? sig(ready.mom[1], 4) : '…'} />
          <Readout label={en ? "$\\tfrac1N\\tr\\mat{W}^6$; limit $C_3 = 5$" : "$\\tfrac1N\\tr\\mat{W}^6$; límite $C_3 = 5$"} value={ready ? sig(ready.mom[2], 4) : '…'} />
          <Readout label={en ? "Outside axis $[-3, 3]$" : "Fuera del eje $[-3, 3]$"} value={ready ? `${fix(100 * outside, 1)} %` : '…'} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={twoCols(narrow, 1.7)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Eigenvalues of $\\mat{W}$ (${N}×${N}, ${LAW_LABEL_EN[law]} entries)` : `Autovalores de $\\mat{W}$ (${N}×${N}, entradas ${LAW_LABEL[law]})`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(LO, HI, 6)} yTicks={linearTicks(0, yMax, 3)} xLabel={en ? "eigenvalue" : "autovalor"} ariaLabel={en ? "Eigenvalue histogram versus the semicircle" : "Histograma de autovalores frente al semicírculo"}>
              {hist &&
                hist.dens.map((dv, k) => {
                  const x0 = sxA(LO + k * hist.w);
                  const x1 = sxA(LO + (k + 1) * hist.w);
                  const top = Math.max(mA.t - 2, syA(dv));
                  return dv > 0 ? <rect key={k} x={x0 + 0.4} y={top} width={Math.max(0.5, x1 - x0 - 0.8)} height={Math.max(0, syA(0) - top)} fill="var(--viz-1)" opacity={0.7} /> : null;
                })}
              <path d={linePath(XS, SC, sxA, syA)} fill="none" stroke="var(--ink-2)" strokeWidth={2} />
              {!ready && (
                <SvgText x={(mA.l + wA - mA.r) / 2} y={hA / 2} anchor="middle" color="var(--ink-3)">{en ? "calculating eigenvalues…" : "\n                  calculando autovalores…\n                "}</SvgText>
              )}
              {hist && hist.dens.some((dv) => dv > yMax) && (
                <SvgText x={sxA(0) + 6} y={mA.t + 12} color="var(--viz-1)">{en ? "bar continues upward" : "\n                  la barra sigue hacia arriba\n                "}</SvgText>
              )}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (en ? "eigenvalue histogram (density)" : 'histograma de autovalores (densidad)'), color: 'var(--viz-1)', kind: 'area' },
                { label: (en ? "semicircle $\\sqrt{4 - x^2}/2\\pi$" : 'semicírculo $\\sqrt{4 - x^2}/2\\pi$'), color: 'var(--ink-2)', kind: 'line' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Moment $\\tfrac1N\\tr\\mat{W}^{2k}$ divided by Catalan $C_k$" : "Momento $\\tfrac1N\\tr\\mat{W}^{2k}$ dividido por Catalan $C_k$"} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame
              width={wB}
              height={hB}
              m={mB}
              sx={sxB}
              sy={syB}
              xTicks={[1, 2, 3, 4].map((k) => ({ v: k, label: `k = ${k}` }))}
              yTicks={linearTicks(0, 2, 4)}
              xLabel={en ? "moment of order 2k" : "momento de orden 2k"}
              ariaLabel={en ? "Ratio of empirical even moments to Catalan numbers" : "Cociente entre los momentos pares empíricos y los números de Catalan"}
            >
              <line x1={mB.l} x2={wB - mB.r} y1={syB(1)} y2={syB(1)} stroke="var(--ink-2)" strokeWidth={1.6} strokeDasharray="5 4" />
              {ratios.map((rt, k) => {
                const x = sxB(k + 1);
                const bw = Math.min(34, (wB - mB.l - mB.r) / 7);
                const v = Number.isFinite(rt) ? rt : 0;
                const top = Math.max(mB.t - 2, syB(Math.min(v, 2.2)));
                return (
                  <g key={k}>
                    <rect x={x - bw / 2} y={top} width={bw} height={Math.max(0, syB(0) - top)} fill="var(--viz-1)" opacity={0.75} rx={2} />
                    {ready && (
                      <SvgText x={x} y={v > 1.85 ? mB.t + 12 : Math.max(mB.t + 10, syB(v) - 5)} anchor="middle" color="var(--ink)" size={10.5}>
                        {v > 99 ? '≫ 1' : sig(v, 3)}
                      </SvgText>
                    )}
                  </g>
                );
              })}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend items={[{ label: (en ? "ratio 1: moment equals $C_k$" : 'cociente 1: el momento coincide con $C_k$'), color: 'var(--ink-2)', kind: 'dash' }]} />
          </div>
        </div>
      </div>
    </Widget>
  );
}
