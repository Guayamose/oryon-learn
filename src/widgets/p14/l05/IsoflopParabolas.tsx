import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import {
  Widget, Segmented, Readout, Plot, Curve, PointMark, Segment, Legend, Button, ControlGroup, Callout,
  usePlot, num, fmtCount, r2, type Vec2,
} from '@/widgets/kit';
import { LAB, CHINCHILLA, type Dataset } from './lib';

/*
  Interactivo de p14-l05: perfiles isoFLOP.
  Pregunta: ¿cuánto depende el vértice de cada perfil, y la ley N* ∝ C^a, de los tamaños que conservas?
  Dos conjuntos de datos: las 35 configuraciones medidas en el laboratorio de la lección (media de 3 semillas)
  y perfiles a la escala de Chinchilla generados con la superficie L(N, D) reajustada por Besiroglu et al. (2024).
  Pulsar un punto lo retira o lo devuelve. El vértice solo se acepta con curvatura positiva y dentro del rango
  conservado; si cae fuera se dibuja hueco, como extrapolación rechazada, y la ley deja de ser identificable.
*/

interface Fit { a2: number; a1: number; a0: number; c: number; v: number; lo: number; hi: number; ok: boolean }

/** Mínimos cuadrados de y = a2 z² + a1 z + a0 con z = x - media(x); null si hay menos de tres abscisas. */
function fitParabola(xs: number[], ys: number[]): Fit | null {
  if (new Set(xs).size < 3) return null;
  const c = xs.reduce((s, x) => s + x, 0) / xs.length;
  const S = [0, 0, 0, 0, 0];
  const T = [0, 0, 0];
  xs.forEach((x, i) => {
    const z = x - c;
    for (let k = 0; k < 5; k++) S[k] += z ** k;
    for (let k = 0; k < 3; k++) T[k] += ys[i] * z ** k;
  });
  // ecuaciones normales en el orden (a0, a1, a2)
  const M = [[S[0], S[1], S[2], T[0]], [S[1], S[2], S[3], T[1]], [S[2], S[3], S[4], T[2]]];
  for (let k = 0; k < 3; k++) {
    let p = k;
    for (let j = k + 1; j < 3; j++) if (Math.abs(M[j][k]) > Math.abs(M[p][k])) p = j;
    if (Math.abs(M[p][k]) < 1e-12) return null;
    [M[k], M[p]] = [M[p], M[k]];
    for (let j = 0; j < 3; j++) {
      if (j === k) continue;
      const f = M[j][k] / M[k][k];
      for (let q = k; q < 4; q++) M[j][q] -= f * M[k][q];
    }
  }
  const [a0, a1, a2] = M.map((row, k) => row[3] / row[k]);
  const lo = Math.min(...xs), hi = Math.max(...xs);
  const v = a2 > 0 ? c - a1 / (2 * a2) : NaN;
  return { a2, a1, a0, c, v, lo, hi, ok: a2 > 0 && v > lo && v < hi };
}
const evalFit = (f: Fit, x: number) => f.a2 * (x - f.c) ** 2 + f.a1 * (x - f.c) + f.a0;

/** Pendiente por mínimos cuadrados de y frente a x. */
function slope(xs: number[], ys: number[]) {
  const mx = xs.reduce((s, x) => s + x, 0) / xs.length, my = ys.reduce((s, y) => s + y, 0) / ys.length;
  const b = xs.reduce((s, x, k) => s + (x - mx) * (ys[k] - my), 0) / xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  return { b, i: my - b * mx };
}

const allOn = (d: Dataset) => d.profiles.map((p) => p.points.map(() => true));

/** Puntos pulsables: el kit no trae un PointMark interactivo. */
function TogglePoints({ pts, on, color, onToggle, en }: { pts: Vec2[]; on: boolean[]; color: string; onToggle: (j: number) => void; en: boolean }) {
  const { sx, sy } = usePlot();
  return <g>{pts.map((p, j) => (
    <g key={j} style={{ cursor: 'pointer' }} onClick={() => onToggle(j)} role="button" aria-label={en ? `${on[j] ? 'Remove' : 'Restore'} point ${j + 1}` : (on[j] ? 'Retirar' : 'Devolver') + ' el punto ' + (j + 1)}>
      <circle cx={r2(sx(p[0]))} cy={r2(sy(p[1]))} r={13} fill="transparent" />
      <circle cx={r2(sx(p[0]))} cy={r2(sy(p[1]))} r={6} fill={on[j] ? color : 'var(--viz-surface)'} stroke={on[j] ? 'var(--viz-surface)' : 'var(--ink-3)'} strokeWidth={2} />
    </g>
  ))}</g>;
}

export default function IsoflopParabolas({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [which, setWhich] = useState<'lab' | 'chin'>('lab');
  const data = which === 'lab' ? LAB : CHINCHILLA;
  const [masks, setMasks] = useState<Record<string, boolean[][]>>(() => ({ lab: allOn(LAB), chin: allOn(CHINCHILLA) }));
  const [profile, setProfile] = useState('2');
  const i = Number(profile);
  const mask = masks[which];
  const P = data.profiles[i];

  const xsOf = (k: number, m?: boolean[]) => data.profiles[k].points.filter((_, j) => !m || m[j]).map((p) => Math.log10(p.n));
  const ysOf = (k: number, m?: boolean[]) => data.profiles[k].points.filter((_, j) => !m || m[j]).map((p) => p.loss);
  const fits = data.profiles.map((_, k) => fitParabola(xsOf(k, mask[k]), ysOf(k, mask[k])));
  const full = data.profiles.map((_, k) => fitParabola(xsOf(k), ysOf(k)));
  const cur = fits[i];
  const valid = fits.every((f) => f && f.ok);
  const logC = data.profiles.map((p) => Math.log10(p.budget));
  const law = valid ? slope(logC, fits.map((f) => f!.v)) : null;
  const lawFull = slope(logC, full.map((f) => f!.v));

  const toggle = (j: number) => setMasks((prev) => ({
    ...prev,
    [which]: prev[which].map((m, k) => (k === i ? m.map((o, q) => (q === j ? !o : o)) : m)),
  }));
  const preset = (keep: (j: number, n: number) => boolean) => setMasks((prev) => ({
    ...prev,
    [which]: prev[which].map((m, k) => (k === i ? m.map((_, j) => keep(j, m.length)) : m)),
  }));

  // dominio del perfil
  const px = P.points.map((p) => Math.log10(p.n)), py = P.points.map((p) => p.loss);
  const span = Math.max(...py) - Math.min(...py);
  const xd: [number, number] = [Math.min(...px) - 0.12, Math.max(...px) + 0.12];
  const yd: [number, number] = [Math.min(...py) - 0.25 * span, Math.max(...py) + 0.15 * span];
  const inY = (y: number) => y >= yd[0] && y <= yd[1];
  const sampled = (f: Fit, a: number, b: number) => Array.from({ length: 61 }, (_, k) => {
    const x = a + ((b - a) * k) / 60;
    return [x, evalFit(f, x)] as Vec2;
  }).filter((p) => inY(p[1]));

  const nStar = cur && cur.ok ? 10 ** cur.v : null;
  const nFull = full[i] && full[i]!.ok ? 10 ** full[i]!.v : null;
  const shift = nStar && nFull ? (nStar / nFull - 1) * 100 : null;
  const ratio = nStar ? P.budget / (6 * nStar * nStar) : null;

  // dominio de la ley
  const vy = full.map((f) => f!.v);
  const ld: [number, number] = [Math.min(...logC) - 0.25, Math.max(...logC) + 0.25];
  const lyd: [number, number] = [Math.min(...vy) - 0.35, Math.max(...vy) + 0.35];
  const line = (l: { b: number; i: number }): Vec2[] => [[ld[0], l.i + l.b * ld[0]], [ld[1], l.i + l.b * ld[1]]];

  let status = (en ? "Interior minimum: the parabola has points on both sides of its vertex." : "Mínimo interior: la parábola tiene puntos a ambos lados del vértice.");
  let tone: 'info' | 'good' | 'warn' = 'good';
  if (!cur) { status = (en ? "The parabola needs at least three distinct sizes." : "Menos de tres tamaños distintos: la parábola no está determinada."); tone = 'warn'; }
  else if (!(cur.a2 > 0)) { status = (en ? "A nonpositive curvature prevents the fit from having a minimum." : "Curvatura no positiva: el ajuste no tiene mínimo."); tone = 'warn'; }
  else if (!cur.ok) { status = (en ? "The vertex is outside the kept sizes, so it is rejected as an extrapolation." : "Vértice fuera de los tamaños conservados: sería una extrapolación y se rechaza."); tone = 'warn'; }

  const plotsStyle = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: '0.75rem' } as const;
  const cell = { minWidth: 0 } as const;
  const cap = { margin: '0 0 0.25rem', fontSize: 'var(--text-xs)', color: 'var(--ink-2)' } as const;

  return <Widget
    layout="bottom"
    hint={en ? "Click points to remove or restore them, or use a grid preset such as Left only." : "Pulsa los puntos para retirarlos o devolverlos, o usa los atajos de rejilla. Prueba «Solo izquierda»."}
    onReset={() => { setWhich('lab'); setProfile('2'); setMasks({ lab: allOn(LAB), chin: allOn(CHINCHILLA) }); }}
    controls={<>
      <Segmented label={en ? "Data" : "Datos"} value={which} onChange={(v) => setWhich(v as 'lab' | 'chin')} options={[{ value: 'lab', label: (en ? "Lab (measured)" : "Laboratorio (medido)") }, { value: 'chin', label: (en ? "Chinchilla scale (model)" : "Escala Chinchilla (modelo)") }]} />
      <Segmented label={en ? "Budget" : "Presupuesto"} value={profile} onChange={setProfile} options={data.profiles.map((p, k) => ({ value: String(k), label: data.budgetLabels[k] }))} />
      <ControlGroup title={en ? "Grid for this profile" : "Rejilla de este perfil"}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
          <Button onClick={() => preset(() => true)}>{en ? 'All' : 'Todos'}</Button>
          <Button onClick={() => preset((j) => j < 3)}>{en ? 'Left only' : 'Solo izquierda'}</Button>
          <Button onClick={() => preset((j, n) => j >= n - 3)}>{en ? 'Right only' : 'Solo derecha'}</Button>
          <Button onClick={() => preset((j, n) => j > 0 && j < n - 1)}>{en ? 'Exclude endpoints' : 'Sin extremos'}</Button>
        </div>
      </ControlGroup>
    </>}
    readouts={<>
      <Readout label={en ? "N* for this profile" : "N* de este perfil"} value={nStar ? fmtCount(nStar) : (en ? "Not identified" : "No identificable")} emphasis />
      <Readout label={en ? "Change versus all points" : "Cambio frente a todos los puntos"} value={shift === null ? (nStar ? (en ? "no reference" : "sin referencia") : (en ? "Not identified" : "No identificable")) : (shift >= 0 ? '+' : '') + num(shift, 1) + ' %'} />
      <Readout label={en ? "Optimal tokens per parameter" : "Tokens por parámetro óptimos"} value={ratio ? num(ratio, 1) : (en ? "Not identified" : "No identificable")} />
      <Readout label={en ? "Exponent a (all profiles)" : "Exponente a (todos los perfiles)"} value={law ? num(law.b, 3) : (en ? "Not identified" : "No identificable")} emphasis />
      <Readout label="b = 1 - a" value={law ? num(1 - law.b, 3) : (en ? "Not identified" : "No identificable")} />
      <Readout label={en ? "a with full grids" : "a con las rejillas completas"} value={num(lawFull.b, 3)} />
    </>}>
    <Callout tone={tone}>{status}</Callout>
    <div style={plotsStyle}>
      <div style={cell}>
        <p style={cap}>{en ? (which === 'lab' ? 'Measured profile with C =' : 'Model profile with C =') : data.profileCaption} {data.budgetLabels[i]} = {P.budget.toExponential(1).replace('e+', 'e')} FLOPs</p>
        <Plot x={xd} y={yd} equal={false} height={260} margin={{ top: 12, right: 12, bottom: 38, left: 46 }} xStep={0.25} xLabel={en ? "log₁₀ N (parameters)" : "log₁₀ N (parámetros)"} yLabel={en ? (which === 'lab' ? 'Loss (nats)' : 'Loss (model)') : data.lossLabel} ariaLabel={en ? "IsoFLOP profile showing final loss versus size with a fitted parabola" : "Perfil isoFLOP: pérdida final frente al tamaño, con la parábola ajustada"}>
          {full[i] && full[i]!.ok && <Curve points={sampled(full[i]!, full[i]!.lo, full[i]!.hi)} color="var(--ink-3)" width={1.5} dashed />}
          {cur && cur.a2 > 0 && !cur.ok && <Curve points={sampled(cur, xd[0], xd[1])} color="var(--viz-5)" width={1.5} dashed />}
          {cur && <Curve points={sampled(cur, cur.lo, cur.hi)} color="var(--viz-5)" width={3} />}
          {P.points.map((p, j) => p.seeds.map((s, q) => <PointMark key={j + '-' + q} at={[Math.log10(p.n), s]} r={2} color="var(--ink-3)" />))}
          <TogglePoints en={en} pts={P.points.map((p) => [Math.log10(p.n), p.loss] as Vec2)} on={mask[i]} color="var(--viz-1)" onToggle={toggle} />
          {cur && cur.a2 > 0 && Number.isFinite(cur.v) && cur.v > xd[0] && cur.v < xd[1] && inY(evalFit(cur, cur.v)) &&
            <PointMark at={[cur.v, evalFit(cur, cur.v)]} color="var(--viz-5)" r={6} hollow={!cur.ok} />}
        </Plot>
      </div>
      <div style={cell}>
        <p style={cap}>{en ? <>Allocation law from the vertices of all {data.profiles.length} profiles</> : <>Ley de asignación: vértices de los {data.profiles.length} perfiles</>}</p>
        <Plot x={ld} y={lyd} equal={false} height={260} margin={{ top: 12, right: 12, bottom: 38, left: 46 }} xStep={data.lawStep} yStep={0.25} xLabel="log₁₀ C (FLOPs)" yLabel="log₁₀ N*" ariaLabel={en ? "Profile vertices versus compute budget with a fitted line" : "Vértices de los perfiles frente al presupuesto con la recta ajustada"}>
          <Curve points={line(lawFull)} color="var(--ink-3)" width={1.5} dashed />
          {law && <Curve points={line(law)} color="var(--viz-2)" width={2.5} />}
          {fits.map((f, k) => f && f.ok
            ? <PointMark key={k} at={[logC[k], f.v]} r={k === i ? 7 : 5} color={k === i ? 'var(--viz-5)' : 'var(--viz-2)'} />
            : <Segment key={k} from={[logC[k], lyd[0]]} to={[logC[k], lyd[1]]} color="var(--viz-5)" dashed width={1.2} />)}
        </Plot>
      </div>
    </div>
    <Legend items={[
      { label: (en ? "Mean across seeds (click to toggle)" : "Media de semillas (pulsable)"), color: 'var(--viz-1)', kind: 'dot' },
      { label: (en ? "Individual seeds" : "Semillas individuales"), color: 'var(--ink-3)', kind: 'dot' },
      { label: (en ? "Parabola and vertex" : "Parábola y vértice"), color: 'var(--viz-5)', kind: 'line' },
      { label: (en ? "Fit using all points" : "Ajuste con todos los puntos"), color: 'var(--ink-3)', kind: 'dash' },
      { label: (en ? "Current N* ∝ C^a law" : "Ley N* ∝ C^a actual"), color: 'var(--viz-2)', kind: 'line' },
    ]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.25rem 0 0' }}>{en ? (which === 'lab' ? 'Each blue point averages three independent lab runs. Gray points show individual seeds. The minimum achievable source loss is 2.2497 nats.' : 'Chinchilla-scale profiles from the noise-free surface fitted by Besiroglu et al. (2024), using the budgets from Hoffmann et al.’s second approach. The exact exponent is β/(α+β) = 0.513. The loss values come from the fitted model.') : data.note}</p>
  </Widget>;
}
