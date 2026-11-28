import { useMemo, useState } from 'react';
import { scaleLinear } from 'd3-scale';
import { Widget, Segmented, Toggle, Readout, Callout, RichText, Legend, Player, useStepper, useWidth, useNarrow, r2, num, pct, VIZ } from '@/widgets/kit';
import D from './neurosat.json';

/*
  Interactivo 3 de m10-l23: los votos de NeuroSAT.
  Pregunta: ¿qué hace por dentro una red entrenada solo para predecir «satisfacible»?
  Datos: neurosat.json, exportado por la celda «la trayectoria de una fórmula» del laboratorio 2 (ejecución corta de la
  lección): una fórmula satisfacible de SR(20) de la prueba, 60 iteraciones de paso de mensajes del NeuroSAT entrenado.
  Para cada iteración: proyección PCA a 2D de los 40 vectores de literales (ajustada en esa iteración; los signos de
  los ejes se alinean con la anterior), votos, voto medio y cláusulas incumplidas por la asignación decodificada con
  2-medias (la mejor de las dos orientaciones).
*/

interface Paso {
  p: number[][];
  votos: number[];
  media: number;
  insat: number;
  asig: number[];
  var: number[];
}
const n = D.n as number;
const CL = D.clausulas as number[][];
const PASOS = D.pasos as Paso[];
const T = PASOS.length;
const PRIMERO = D.primero as number;

// asignación final: la orientación de los grupos de la última iteración que satisface la fórmula
const FINAL = (() => {
  const a = PASOS[T - 1].asig.map((v) => v === 1);
  const cuenta = (x: boolean[]) => CL.filter((c) => !c.some((l) => (l > 0) === x[Math.abs(l) - 1])).length;
  const b = a.map((v) => !v);
  return cuenta(a) <= cuenta(b) ? a : b;
})();
// ¿es verdadero el literal i (0..n-1: x_{i+1}; n..2n-1: ¬x_{i-n+1}) en la asignación final?
const verdadero = (i: number) => (i < n ? FINAL[i] : !FINAL[i - n]);

type Color = 'final' | 'voto';

export default function NeuroSatVotes({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const st = useStepper(T, { interval: 450, startAtEnd: true });
  const [color, setColor] = useState<Color>('final');
  const [pares, setPares] = useState(false);
  const [ref, width] = useWidth<HTMLDivElement>(620, 280);
  const narrow = useNarrow();
  const t = st.step;
  const P = PASOS[t];

  const W = width;
  const H1 = narrow ? 280 : 340;
  const M = { l: 12, r: 12, t: 12, b: 12 };
  const lim = useMemo(() => Math.max(...P.p.map(([x, y]) => Math.max(Math.abs(x), Math.abs(y)))) * 1.12 || 1, [P]);
  const side = Math.min(W - M.l - M.r, H1 - M.t - M.b);
  const cx = (W - side) / 2;
  const xs = scaleLinear().domain([-lim, lim]).range([cx, cx + side]);
  const ys = scaleLinear().domain([-lim, lim]).range([M.t + side, M.t]);

  const H2 = narrow ? 150 : 170;
  const B = { l: 38, r: 38, t: 10, b: 28 };
  const xt = scaleLinear().domain([1, T]).range([B.l, W - B.r]);
  const vmin = Math.min(...PASOS.map((q) => q.media));
  const vmax = Math.max(...PASOS.map((q) => q.media));
  const yv = scaleLinear().domain([Math.min(0, vmin) - 0.2, Math.max(0, vmax) + 0.2]).range([H2 - B.b, B.t]);
  const imax = Math.max(...PASOS.map((q) => q.insat), 1);
  const yi = scaleLinear().domain([0, imax]).range([H2 - B.b, B.t]);

  const colorDe = (i: number) => {
    const v = color === 'final' ? verdadero(i) : P.votos[i] > 0;
    return v ? VIZ(8) : VIZ(1);
  };
  const resuelta = P.insat === 0;

  return (
    <Widget
      locale={locale}
      onReset={() => {
        st.setPlaying(false);
        st.setStep(T - 1);
        setColor('final');
        setPares(false);
      }}
      hint={en ? 'You start at the last iteration. Return to the first, play, and see when the colors separate; compare this with the mean vote and unsatisfied clauses below.' : 'Empiezas en la última iteración. Vuelve a la primera, reproduce y mira cuándo se separan los dos colores: compáralo con el voto medio y las cláusulas incumplidas de abajo.'}
      controls={
        <>
          <Player locale={locale} stepper={st} label={(s) => `${en ? 'iteration' : 'iteración'} ${s + 1} ${en ? 'of' : 'de'} ${T}`} />
          <Segmented
            label={en ? 'Color of each literal' : 'Color de cada literal'}
            value={color}
            options={[
              { value: 'final', label: en ? 'its value in the final assignment' : 'su valor en la asignación final' },
              { value: 'voto', label: en ? 'the sign of its current vote' : 'el signo de su voto ahora' },
            ]}
            onChange={setColor}
          />
          <Toggle label={en ? 'Connect each literal to its complement' : 'Unir cada literal con su complementario'} checked={pares} onChange={setPares} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Iteration $t$' : 'Iteración $t$'} value={`${t + 1}`} emphasis />
          <Readout label={en ? 'Mean vote (logit of “satisfiable”)' : 'Voto medio (logit de «satisfacible»)'} value={num(P.media, 2)} color={VIZ(5)} />
          <Readout label={en ? 'Clauses unsatisfied by the decoded assignment' : 'Cláusulas incumplidas por la asignación decodificada'} value={`${P.insat} ${en ? 'of' : 'de'} ${CL.length}`} color={VIZ(3)} />
          <Readout label={en ? 'Variance explained by the 2 components' : 'Varianza explicada por las 2 componentes'} value={pct(P.var[0] + P.var[1], 0)} />
          <Callout tone={resuelta ? 'good' : 'info'}>
            <RichText
              text={
                resuelta
                  ? (en ? `Clustering the 40 vectors into two groups already yields an assignment satisfying all ${CL.length} clauses (since iteration ${PRIMERO}).` : `Agrupar los 40 vectores en dos grupos ya da una asignación que satisface las ${CL.length} cláusulas (desde la iteración ${PRIMERO}).`)
                  : (en ? `Not yet: the best assignment from clustering leaves ${P.insat} clauses unsatisfied.` : `Todavía no: la mejor asignación que sale de agrupar los vectores deja ${P.insat} cláusulas sin cumplir.`)
              }
            />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.15rem 0.25rem' }}>
          {en ? `${2 * n} literal vectors projected with PCA (SR(${n}) formula with ${CL.length} clauses)` : `Los ${2 * n} vectores de literales proyectados con PCA (fórmula de SR(${n}) con ${CL.length} cláusulas)`}
        </div>
        <svg width={W} height={H1} viewBox={`0 0 ${W} ${H1}`} role="img" aria-label={en ? 'Two-dimensional projection of literal vectors' : 'Proyección en dos dimensiones de los vectores de los literales'} style={{ display: 'block' }}>
          <rect x={r2(cx)} y={M.t} width={r2(side)} height={r2(side)} fill="none" stroke="var(--viz-grid)" />
          <line x1={r2(xs(0))} x2={r2(xs(0))} y1={M.t} y2={r2(M.t + side)} stroke="var(--viz-grid)" />
          <line x1={r2(cx)} x2={r2(cx + side)} y1={r2(ys(0))} y2={r2(ys(0))} stroke="var(--viz-grid)" />
          {pares &&
            Array.from({ length: n }, (_, i) => (
              <line key={`p${i}`} x1={r2(xs(P.p[i][0]))} y1={r2(ys(P.p[i][1]))} x2={r2(xs(P.p[i + n][0]))} y2={r2(ys(P.p[i + n][1]))} stroke="var(--ink-3)" strokeWidth={0.8} />
            ))}
          {P.p.map(([x, y], i) => (
            <circle key={i} cx={r2(xs(x))} cy={r2(ys(y))} r={narrow ? 4 : 5} fill={i < n ? colorDe(i) : 'var(--viz-surface)'} fillOpacity={0.85} stroke={colorDe(i)} strokeWidth={1.6}>
              <title>{`${i < n ? '' : '¬'}x${(i % n) + 1}: ${en ? 'vote' : 'voto'} ${num(P.votos[i], 2)}`}</title>
            </circle>
          ))}
        </svg>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.5rem 0 0.15rem 0.25rem' }}>{en ? 'Mean vote (left) and unsatisfied clauses (right) at each iteration' : 'Voto medio (izquierda) y cláusulas incumplidas (derecha) en cada iteración'}</div>
        <svg width={W} height={H2} viewBox={`0 0 ${W} ${H2}`} role="img" aria-label={en ? 'Mean vote and unsatisfied clauses across iterations' : 'Voto medio y cláusulas incumplidas a lo largo de las iteraciones'} style={{ display: 'block' }}>
          <line x1={B.l} x2={W - B.r} y1={r2(yv(0))} y2={r2(yv(0))} stroke="var(--viz-axis)" />
          {yv.ticks(4).map((v) => (
            <text key={`v${v}`} x={B.l - 5} y={r2(yv(v) + 3.5)} textAnchor="end" fontSize={10} fill="var(--viz-text)">
              {num(v, 1)}
            </text>
          ))}
          {yi.ticks(4).filter((v) => Number.isInteger(v)).map((v) => (
            <text key={`i${v}`} x={W - B.r + 5} y={r2(yi(v) + 3.5)} fontSize={10} fill="var(--viz-text)">
              {v}
            </text>
          ))}
          {[1, 10, 20, 30, 40, 50, 60].filter((v) => v <= T).map((v) => (
            <text key={`t${v}`} x={r2(xt(v))} y={H2 - B.b + 14} textAnchor="middle" fontSize={10} fill="var(--viz-text)">
              {v}
            </text>
          ))}
          <text x={r2((B.l + W - B.r) / 2)} y={H2 - 3} textAnchor="middle" fontSize={10.5} fill="var(--viz-text)">
            {en ? 'iteration' : 'iteración'}
          </text>
          <path d={PASOS.map((q, i) => `${i ? 'L' : 'M'}${r2(xt(i + 1))},${r2(yi(q.insat))}`).join(' ')} fill="none" stroke={VIZ(3)} strokeWidth={1.6} strokeDasharray="4 3" />
          <path d={PASOS.map((q, i) => `${i ? 'L' : 'M'}${r2(xt(i + 1))},${r2(yv(q.media))}`).join(' ')} fill="none" stroke={VIZ(5)} strokeWidth={2} />
          <line x1={r2(xt(t + 1))} x2={r2(xt(t + 1))} y1={B.t} y2={H2 - B.b} stroke="var(--ink-2)" strokeWidth={1.2} />
          <circle cx={r2(xt(t + 1))} cy={r2(yv(P.media))} r={4} fill={VIZ(5)} />
          <circle cx={r2(xt(t + 1))} cy={r2(yi(P.insat))} r={4} fill={VIZ(3)} />
        </svg>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: color === 'final' ? (en ? 'true literal in final assignment' : 'literal verdadero en la asignación final') : (en ? 'positive vote (“satisfiable”)' : 'voto positivo («satisfacible»)'), color: VIZ(8), kind: 'dot' },
            { label: color === 'final' ? (en ? 'false literal in final assignment' : 'literal falso en la asignación final') : (en ? 'negative vote' : 'voto negativo'), color: VIZ(1), kind: 'dot' },
            { label: en ? 'filled: $x_i$; hollow: $\\neg x_i$' : 'relleno: $x_i$; hueco: $\\neg x_i$', color: 'var(--ink-3)', kind: 'dot' },
            { label: en ? 'mean vote' : 'voto medio', color: VIZ(5), kind: 'line' },
            { label: en ? 'unsatisfied clauses' : 'cláusulas incumplidas', color: VIZ(3), kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
