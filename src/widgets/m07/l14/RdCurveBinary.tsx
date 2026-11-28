import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, PointMark, Segment, Label, Slider, Toggle, Button, Readout, Legend, Callout, RichText, useNarrow, num, type Vec2 } from '@/widgets/kit';
import { HAMMING74, binaryTestChannel, blockQuantizer, h2, px, rdBinary } from './lib';

/*
  Interactivo 1 de m07-l14: la curva R(D) de una moneda.
  Pregunta: si se tolera una fracción D de bits erróneos, ¿cuántos bits por símbolo hacen falta, y cuánto mejor
  que las estrategias obvias se puede hacer?
  Izquierda: el plano (D, R) con la curva R(D) = h2(p) − h2(D), la región alcanzable, la estrategia ingenua
  (enviar una fracción de los bits) y tres cuantizadores por bloques. Derecha: el canal de prueba óptimo.
*/

const C_X = ['var(--viz-1)', 'var(--viz-2)'];
const P0 = 0.5;
const D0 = 0.11;

// diagrama de flujo (unidades del viewBox)
const VB_W = 320;
const VB_H = 250;
const NX0 = 78;
const NX1 = 228;
const NW = 14;
const TOP = 22;
const AVAIL = 180;
const GAP = 24;

export default function RdCurveBinary({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [p, setP] = useState(P0);
  const [D, setD] = useState(D0);
  const [naive, setNaive] = useState(true);

  const m = Math.min(p, 1 - p);
  const Hp = h2(p);
  const R = rdBinary(p, D);
  const naiveR = m > 0 ? Math.max(0, Hp * (1 - D / m)) : 0;
  const tc = binaryTestChannel(p, D);

  const curve = useMemo<Vec2[]>(() => {
    const pts: Vec2[] = [];
    for (let i = 0; i <= 200; i++) {
      const d = (0.5 * i) / 200;
      pts.push([d, rdBinary(p, d)]);
    }
    return pts;
  }, [p]);
  const region = useMemo<Vec2[]>(() => [...curve, [0.5, 1.08], [0, 1.08]], [curve]);

  const quant = useMemo(
    () => [
      { name: en ? 'majority of 3' : 'mayoría de 3', short: 'M3', ...blockQuantizer([0, 7], 3, p) },
      { name: en ? 'majority of 5' : 'mayoría de 5', short: 'M5', ...blockQuantizer([0, 31], 5, p) },
      { name: 'Hamming (7, 4)', short: 'H7', ...blockQuantizer(HAMMING74, 7, p) },
    ],
    [p, en],
  );

  // flujo X -> X̂ con anchura p(x) Q(x̂ | x)
  const pX = [1 - p, p];
  const Qf = [
    [1 - tc.q10, tc.q10],
    [1 - tc.q11, tc.q11],
  ];
  const qOut = [1 - tc.r, tc.r];
  const s = AVAIL - GAP;
  const yIn = [TOP, TOP + pX[0] * s + GAP];
  const yOut = [TOP, TOP + qOut[0] * s + GAP];
  const offIn = [0, 0];
  const offOut = [0, 0];
  const xm = (NX0 + NW + NX1) / 2;
  const bands: { x: number; d: string; err: boolean }[] = [];
  for (let j = 0; j < 2; j++) {
    for (let x = 0; x < 2; x++) {
      const f = pX[x] * Qf[x][j];
      if (f < 1e-6) continue;
      const h = f * s;
      const l0 = yIn[x] + offIn[x];
      const r0 = yOut[j] + offOut[j];
      offIn[x] += h;
      offOut[j] += h;
      const xa = NX0 + NW;
      bands.push({
        x,
        err: x !== j,
        d: `M${px(xa)},${px(l0)} C${px(xm)},${px(l0)} ${px(xm)},${px(r0)} ${px(NX1)},${px(r0)} L${px(NX1)},${px(r0 + h)} C${px(xm)},${px(r0 + h)} ${px(xm)},${px(l0 + h)} ${px(xa)},${px(l0 + h)} Z`,
      });
    }
  }
  const halo = { paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 } as const;

  const best = quant.reduce((a, b) => (b.R - rdBinary(p, b.D) < a.R - rdBinary(p, a.D) ? b : a));
  const note =
    D >= m
      ? { tone: 'info' as const, text: en ? `With $D \\ge \\min(p, 1-p) = ${num(m, 2)}$ nothing need be sent: always reproducing the most likely symbol meets the distortion. $R(D) = 0$.` : `Con $D \\ge \\min(p, 1-p) = ${num(m, 2)}$ no hace falta enviar nada: reproducir siempre el símbolo más probable ya cumple la distorsión. $R(D) = 0$.` }
      : D < 0.004
        ? { tone: 'info' as const, text: en ? `As $D \\to 0$ the curve reaches $h_2(p) = ${num(Hp, 3)}$: lossless compression from lessons 4 and 5 is the left endpoint.` : `Con $D \\to 0$ la curva llega a $h_2(p) = ${num(Hp, 3)}$: la compresión sin pérdida de las lecciones 4 y 5 es el extremo izquierdo de la curva.` }
        : { tone: 'good' as const, text: en ? `At equal distortion the naive strategy needs $${num(naiveR, 3)}$ bits and the limit is $${num(R, 3)}$: ${num(naiveR > 0 ? (100 * (naiveR - R)) / naiveR : 0, 0)}% less. The best block quantizer here is ${best.name}, $${num(best.R - rdBinary(p, best.D), 3)}$ bits above the curve at its distortion.` : `A la misma distorsión, la estrategia ingenua necesita $${num(naiveR, 3)}$ bits y el límite es $${num(R, 3)}$: un ${num(naiveR > 0 ? (100 * (naiveR - R)) / naiveR : 0, 0)} % menos. El mejor cuantizador por bloques aquí es ${best.name}, a $${num(best.R - rdBinary(p, best.D), 3)}$ bits por encima de la curva en su distorsión.` };

  const reset = () => {
    setP(P0);
    setD(D0);
    setNaive(true);
  };

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? 'Move tolerated distortion $D$ along the curve and change source bias $p$. Red points are real block quantizers.' : 'Mueve la distorsión tolerada $D$ por la curva y cambia el sesgo $p$ de la fuente. Los puntos rojos son cuantizadores por bloques reales.'}
      controls={
        <>
          <Slider label={en ? 'Source bias, $p$' : 'Sesgo de la fuente, $p$'} value={p} min={0.02} max={0.98} step={0.01} onChange={setP} format={(v) => num(v, 2)} color="var(--viz-2)" />
          <Slider label={en ? 'Tolerated distortion, $D$ (fraction of incorrect bits)' : 'Distorsión tolerada, $D$ (fracción de bits erróneos)'} value={D} min={0} max={0.5} step={0.005} onChange={setD} format={(v) => num(v, 3)} color="var(--viz-5)" />
          <Toggle label={en ? 'Show naive and block strategies' : 'Mostrar estrategias ingenuas y por bloques'} checked={naive} onChange={setNaive} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setD(0.11)}>D = 0.11</Button>
            <Button onClick={() => setD(Math.round(1000 * Math.min(0.5, m / 2)) / 1000)}>{en ? 'Halfway' : 'Mitad del camino'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="$R(D) = h_2(p) - h_2(D)$" value={`${num(R, 4)} bits`} emphasis color="var(--viz-5)" />
          <Readout label={en ? '$h_2(p)$ (lossless)' : '$h_2(p)$ (sin pérdida)'} value={`${num(Hp, 4)} bits`} />
          {naive && <Readout label={en ? 'Naive: send a fraction' : 'Ingenua: enviar una fracción'} value={`${num(naiveR, 4)} bits`} color="var(--viz-2)" />}
          <Readout label={en ? String.raw`Optimal $\Pr(\hat X = 1)$, $r$` : String.raw`$\Pr(\hat X = 1)$ óptima, $r$`} value={num(tc.r, 3)} />
          <Readout label="$Q(\hat x = 1 \mid x = 0)$, $Q(\hat x = 1 \mid x = 1)$" value={`${num(tc.q10, 3)}, ${num(tc.q11, 3)}`} />
          {naive &&
            quant.map((qz) => (
              <Readout key={qz.short} label={`${qz.name}: $(D, R)$`} value={`(${num(qz.D, 3)}, ${num(qz.R, 3)})`} color="var(--viz-8)" />
            ))}
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.15fr) minmax(0, 0.85fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[0, 0.5]} y={[0, 1.08]} equal={false} height={narrow ? 270 : 340} grid="major" xStep={0.1} yStep={0.25} margin={{ left: 44, bottom: 38, top: 10, right: 12 }} xLabel={en ? 'distortion D' : 'distorsión D'} yLabel={en ? 'rate R (bits)' : 'tasa R (bits)'} ariaLabel={en ? 'Binary source rate-distortion curve with achievable region and concrete strategies' : 'Curva tasa-distorsión de una fuente binaria con la región alcanzable y estrategias concretas'}>
            <Curve points={region} closed fill="var(--viz-1)" color="none" opacity={0.1} />
            {naive && m > 0 && <Segment from={[0, Hp]} to={[m, 0]} color="var(--viz-2)" width={2} dashed />}
            <Curve points={curve} color="var(--viz-1)" width={3} />
            <Segment from={[D, 0]} to={[D, R]} color="var(--ink-3)" width={1} dashed />
            {naive && D < m && <Segment from={[D, R]} to={[D, naiveR]} color="var(--viz-2)" width={2.5} />}
            {naive &&
              quant.map((qz) => (
                <PointMark key={qz.short} at={[qz.D, qz.R]} color="var(--viz-8)" r={5} label={`\\text{${qz.short}}`} labelOffset={[7, -16]} />
              ))}
            <PointMark at={[D, R]} color="var(--viz-5)" r={6.5} />
            <Label at={[0.33, 0.95]} text={en ? 'achievable' : 'alcanzable'} color="var(--ink-2)" size={12} />
            <Label at={[0.015, 0.1]} text={en ? 'impossible' : 'imposible'} color="var(--ink-3)" size={12} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem', textAlign: 'center' }}>
            <RichText text={en ? String.raw`Optimal test channel $Q(\hat x \mid x)$` : String.raw`Canal de prueba óptimo $Q(\hat x \mid x)$`} />
          </div>
          <svg viewBox={`0 0 ${VB_W} ${VB_H}`} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label={en ? 'Optimal test-channel flow from source to reproduction' : 'Diagrama de flujo del canal de prueba óptimo desde la fuente hasta la reproducción'}>
            {bands.map((b, i) => (
              <path key={i} d={b.d} fill={C_X[b.x]} opacity={b.err ? 0.85 : 0.4} stroke={C_X[b.x]} strokeWidth={0.6} strokeOpacity={0.8} />
            ))}
            {[0, 1].map((x) => (
              <g key={x}>
                <rect x={NX0} y={px(yIn[x])} width={NW} height={px(Math.max(1.5, pX[x] * s))} fill={C_X[x]} rx={2} />
                <text x={NX0 - 8} y={px(yIn[x] + Math.max(1.5, pX[x] * s) / 2 - 2)} textAnchor="end" fontSize={12} fontWeight={600} fill="var(--ink)">
                  X = {x}
                </text>
                <text x={NX0 - 8} y={px(yIn[x] + Math.max(1.5, pX[x] * s) / 2 + 12)} textAnchor="end" fontSize={11} fill="var(--ink-2)">
                  {num(pX[x], 2)}
                </text>
                <rect x={NX1} y={px(yOut[x])} width={NW} height={px(Math.max(1.5, qOut[x] * s))} fill="var(--ink-3)" rx={2} />
                <text x={NX1 + NW + 8} y={px(yOut[x] + Math.max(1.5, qOut[x] * s) / 2 - 2)} fontSize={12} fontWeight={600} fill="var(--ink)">
                  X̂ = {x}
                </text>
                <text x={NX1 + NW + 8} y={px(yOut[x] + Math.max(1.5, qOut[x] * s) / 2 + 12)} fontSize={11} fill="var(--ink-2)">
                  {num(qOut[x], 2)}
                </text>
              </g>
            ))}
            <text x={VB_W / 2} y={VB_H - 26} textAnchor="middle" fontSize={11} fill="var(--ink-2)" style={halo}>
              {en ? 'opaque bands: errors, total mass ' : 'bandas opacas: errores, con masa total '}{num(Math.min(D, m), 3)}
            </text>
            <text x={VB_W / 2} y={VB_H - 9} textAnchor="middle" fontSize={11} fill="var(--ink-2)" style={halo}>
              {en ? 'backward: X = X̂ ⊕ Z, with Z ~ Bern(' : 'al revés: X = X̂ ⊕ Z, con Z ~ Bern('}{num(Math.min(D, m), 3)})
            </text>
          </svg>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: '$R(D)$', color: 'var(--viz-1)', kind: 'line' },
            { label: en ? 'achievable region' : 'región alcanzable', color: 'var(--viz-1)', kind: 'area' },
            ...(naive
              ? [
                  { label: en ? 'send a fraction of bits' : 'enviar una fracción de los bits', color: 'var(--viz-2)', kind: 'dash' as const },
                  { label: en ? 'block quantizers (M3, M5, H7)' : 'cuantizadores por bloques (M3, M5, H7)', color: 'var(--viz-8)', kind: 'dot' as const },
                ]
              : []),
          ]}
        />
      </div>
    </Widget>
  );
}
