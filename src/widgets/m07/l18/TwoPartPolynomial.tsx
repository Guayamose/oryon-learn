import { useId, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, Callout, RichText, Button, num, useWidth, useNarrow } from '@/widgets/kit';
import { makeData, maxDegree, niceTicks, polyEval, px, truth, twoPartTable, type Precision } from './lib';

/*
  Interactivo 1 de m07-l18: Occam en bits.
  Pregunta: ¿qué grado polinómico elige quien quiere describir los datos con el menor número de bits?
  Arriba, n puntos ruidosos de f(x) = sen(πx) + 0.4x, la verdad (discontinua) y el polinomio del grado elegido.
  Abajo, para cada grado, barras apiladas L(M) (naranja) sobre L(D | M) (azul): el azul baja siempre (es la pérdida
  de entrenamiento), el naranja sube, y la suma tiene un mínimo. Los rombos magenta son los bits que costaría
  codificar n datos NUEVOS con cada ajuste (esperanza exacta): su mínimo cae cerca del de la suma.
  El selector de precisión enseña los dos extremos: sin coste por parámetro (máxima verosimilitud) y 32 bits.
*/

const SEED0 = 1;
const D0 = 9;

export default function TwoPartPolynomial({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [n, setN] = useState(40);
  const [sigma, setSigma] = useState(0.3);
  const [deg, setDeg] = useState(D0);
  const [prec, setPrec] = useState<Precision>('opt');
  const [seed, setSeed] = useState(SEED0);
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();
  const clipId = useId().replace(/:/g, '');

  const data = useMemo(() => makeData(n, sigma, seed), [n, sigma, seed]);
  const table = useMemo(() => twoPartTable(data.x, data.y, sigma, prec), [data, sigma, prec]);
  const dMax = maxDegree(n);
  const d = Math.min(deg, dMax);
  const row = table[d];
  const best = table.reduce((a, r) => (r.lm + r.ld < a.lm + a.ld ? r : a));
  const bestFresh = table.reduce((a, r) => (r.fresh < a.fresh ? r : a));

  // ---------- geometría ----------
  const m = { l: 46, r: 12 };
  const plotW = w - m.l - m.r;
  const hA = narrow ? 150 : 180;
  const topA = 6;
  const gap = 54;
  const topB = topA + hA + gap;
  const hB = narrow ? 190 : 220;
  const H = topB + hB + 40;

  // panel A: datos y ajuste
  const yLo = -2.2;
  const yHi = 2.2;
  const XA = (x: number) => px(m.l + ((x + 1) / 2) * plotW);
  const YA = (v: number) => px(topA + hA * (1 - (v - yLo) / (yHi - yLo)));
  const curve = (fn: (x: number) => number) => {
    const N = 160;
    let s = '';
    for (let i = 0; i <= N; i++) {
      const x = -1 + (2 * i) / N;
      const v = Math.max(yLo - 1, Math.min(yHi + 1, fn(x)));
      s += `${i ? 'L' : 'M'}${XA(x)},${YA(v)}`;
    }
    return s;
  };

  // panel B: barras con eje cortado
  const totals = table.map((r) => r.lm + r.ld);
  const minLd = Math.min(...table.map((r) => r.ld));
  const maxTot = Math.max(...totals);
  const span0 = Math.max(20, maxTot - minLd);
  const floorRaw = minLd - 0.35 * span0;
  const tk0 = niceTicks(floorRaw, maxTot, 5);
  const step = tk0.length > 1 ? tk0[1] - tk0[0] : 10;
  const floor = Math.max(0, Math.floor(floorRaw / step) * step);
  const top = Math.max(maxTot, best.fresh) + 0.08 * (maxTot - floor);
  const YB = (v: number) => px(topB + hB * (1 - (Math.min(v, top) - floor) / (top - floor)));
  const nb = table.length;
  const slot = plotW / nb;
  const bw = Math.max(6, Math.min(34, slot * 0.66));
  const XB = (i: number) => px(m.l + slot * (i + 0.5));
  const ticksB = niceTicks(floor, top, narrow ? 4 : 5).filter((t) => t >= floor && t <= top);

  const txt = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };
  const halo = { paintOrder: 'stroke' as const, stroke: 'var(--viz-surface)', strokeWidth: 3, strokeLinejoin: 'round' as const };

  const reset = () => {
    setN(40);
    setSigma(0.3);
    setDeg(D0);
    setPrec('opt');
    setSeed(SEED0);
  };

  const note = (() => {
    if (prec === 'none')
      return { tone: 'warn' as const, text: en ? 'With no cost per parameter, total length is just training loss and the highest degree always wins: maximum likelihood overfits.' : 'Sin coste por parámetro, la longitud total es solo la pérdida de entrenamiento y gana siempre el grado más alto: es máxima verosimilitud, y sobreajusta.' };
    if (prec === 'f32')
      return {
        tone: 'warn' as const,
        text:
          best.d < bestFresh.d
            ? (en ? `At 32 bits per parameter, each coefficient costs more than it saves: MDL chooses degree ${best.d} although new data favor ${bestFresh.d}. Parameter precision is part of the model.` : `A 32 bits por parámetro, cada coeficiente cuesta más de lo que ahorra: MDL elige grado ${best.d} aunque los datos nuevos piden ${bestFresh.d}. La precisión de los parámetros es parte del modelo.`)
            : (en ? `At 32 bits per parameter, each coefficient costs much more than with ½ log₂ n bits, and MDL accepts only those saving still more. Parameter precision is part of the model.` : `A 32 bits por parámetro, cada coeficiente cuesta mucho más que con ½ log₂ n bits, y MDL solo acepta los que ahorran todavía más. La precisión de los parámetros es parte del modelo.`),
      };
    if (d === best.d)
      return {
        tone: 'good' as const,
        text:
          bestFresh.d === d
            ? (en ? `Degree ${d}: the shortest description and the degree that best encodes new data (diamonds).` : `Grado ${d}: la descripción más corta, y también el grado que mejor codifica datos nuevos (rombos).`)
            : (en ? `Degree ${d}: the shortest description. Diamonds reach their minimum at degree ${bestFresh.d}, ${num(row.fresh - bestFresh.fresh, 1)} bits below this.` : `Grado ${d}: la descripción más corta. Los rombos tienen su mínimo en grado ${bestFresh.d}, a ${num(row.fresh - bestFresh.fresh, 1)} bits de este.`),
      };
    const dif = row.lm + row.ld - (best.lm + best.ld);
    return {
      tone: 'info' as const,
      text:
        d > best.d
          ? (en ? `Degree ${d} saves ${num(best.ld - row.ld, 1)} data bits but pays ${num(row.lm - best.lm, 1)} model bits: ${num(dif, 1)} bits more than degree ${best.d}.` : `El grado ${d} ahorra ${num(best.ld - row.ld, 1)} bits de datos pero paga ${num(row.lm - best.lm, 1)} de modelo: ${num(dif, 1)} bits más que el grado ${best.d}.`)
          : (en ? `Degree ${d} saves ${num(best.lm - row.lm, 1)} model bits but data cost ${num(row.ld - best.ld, 1)} more: ${num(dif, 1)} bits above degree ${best.d}.` : `El grado ${d} se ahorra ${num(best.lm - row.lm, 1)} bits de modelo pero los datos le cuestan ${num(row.ld - best.ld, 1)} más: ${num(dif, 1)} bits por encima del grado ${best.d}.`),
    };
  })();

  return (
    <Widget
      onReset={reset}
      hint={en ? "Change degree or select a bar. With much noise and few data, the minimum moves to a lower degree. Try both precision extremes." : "Cambia el grado o pulsa una barra. Con mucho ruido y pocos datos, el mínimo baja de grado. Prueba los dos extremos de precisión."}
      controls={
        <>
          <Slider label={en ? "Degree $d$" : "Grado $d$"} value={d} min={0} max={dMax} step={1} onChange={(v) => setDeg(Math.round(v))} format={(v) => String(Math.round(v))} color="var(--viz-8)" />
          <Slider label={en ? "Noise $\\sigma$" : "Ruido $\\sigma$"} value={sigma} min={0.05} max={0.8} step={0.01} onChange={setSigma} format={(v) => num(v, 2)} />
          <Slider label={en ? "Data $n$" : "Datos $n$"} value={n} min={20} max={200} step={1} onChange={(v) => setN(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Segmented
            label={en ? "Cost per parameter" : "Coste de cada parámetro"}
            value={prec}
            options={[
              { value: 'none', label: en ? 'Free' : 'Gratis' },
              { value: 'opt', label: '½ log₂ n' },
              { value: 'f32', label: '32 bits' },
            ]}
            onChange={setPrec}
          />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'New sample' : 'Nueva muestra'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label="$L(M)$, bits" value={num(row.lm, 1)} color="var(--viz-2)" />
          <Readout label="$L(D \mid M)$, bits" value={num(row.ld, 1)} color="var(--viz-1)" />
          <Readout label="Total, bits" value={num(row.lm + row.ld, 1)} emphasis />
          <Readout label={en ? "Degree chosen by MDL" : "Grado que elige MDL"} value={String(best.d)} />
          <Readout label={en ? "Optimum on new data" : "Óptimo con datos nuevos"} value={String(bestFresh.d)} color="var(--viz-5)" />
          <Readout label={en ? "Training $\\hat\\sigma$" : "$\\hat\\sigma$ de entrenamiento"} value={num(Math.sqrt(row.s2), 3)} />
          {note && (
            <Callout tone={note.tone}>
              <RichText text={note.text} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={w} height={H} role="img" aria-label={en ? "Data with fitted polynomial and description-length bars by degree" : "Datos con el polinomio ajustado y barras de longitud de descripción por grado"} style={{ display: 'block', maxWidth: '100%' }}>
          <defs>
            <clipPath id={clipId}>
              <rect x={m.l} y={topA} width={px(plotW)} height={hA} />
            </clipPath>
          </defs>
          {/* ---------- panel A ---------- */}
          <rect x={m.l} y={topA} width={px(plotW)} height={hA} fill="none" stroke="var(--viz-grid)" />
          {[-2, -1, 0, 1, 2].map((t) => (
            <text key={t} x={m.l - 6} y={YA(t)} textAnchor="end" dominantBaseline="middle" style={txt}>
              {num(t, 0)}
            </text>
          ))}
          {[-1, 0, 1].map((t) => (
            <text key={t} x={XA(t)} y={topA + hA + 14} textAnchor="middle" style={txt}>
              {num(t, 0)}
            </text>
          ))}
          <g clipPath={`url(#${clipId})`}>
            <path d={curve(truth)} fill="none" stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="5 4" />
            {Array.from(data.x).map((x, i) => (
              <circle key={i} cx={XA(x)} cy={YA(data.y[i])} r={narrow ? 2.6 : 3.2} fill="var(--viz-1)" opacity={0.8} />
            ))}
            <path d={curve((x) => polyEval(row.coef, x))} fill="none" stroke="var(--viz-8)" strokeWidth={2.5} strokeLinejoin="round" />
          </g>
          <text x={m.l + 8} y={topA + 15} style={{ ...txt, fill: 'var(--viz-8)', fontWeight: 600, ...halo }}>
            {`${en ? 'degree' : 'grado'} ${d}`}
          </text>

          {/* ---------- panel B ---------- */}
          <text x={m.l - 42} y={topB - 14} style={{ font: '600 0.78rem var(--font-sans)', fill: 'var(--ink-2)' }}>
            {en ? 'Description length by degree (bits)' : 'Longitud de descripción por grado (bits)'}
          </text>
          {ticksB.map((t) => (
            <g key={t}>
              <line x1={m.l} x2={w - m.r} y1={YB(t)} y2={YB(t)} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={m.l - 6} y={YB(t)} textAnchor="end" dominantBaseline="middle" style={txt}>
                {num(t, 0)}
              </text>
            </g>
          ))}
          {table.map((r, i) => {
            const sel = r.d === d;
            const op = sel ? 1 : 0.5;
            const x0 = px(XB(i) - bw / 2);
            return (
              <g key={r.d} onClick={() => setDeg(r.d)} style={{ cursor: 'pointer' }}>
                <rect x={px(XB(i) - slot / 2)} y={topB} width={px(slot)} height={hB} fill="transparent" />
                <rect x={x0} y={YB(r.ld)} width={px(bw)} height={px(YB(floor) - YB(r.ld))} fill="var(--viz-1)" opacity={op} />
                <rect x={x0} y={YB(r.ld + r.lm)} width={px(bw)} height={px(Math.max(0, YB(r.ld) - YB(r.ld + r.lm)))} fill="var(--viz-2)" opacity={op} />
                {sel && <rect x={x0} y={YB(r.ld + r.lm)} width={px(bw)} height={px(YB(floor) - YB(r.ld + r.lm))} fill="none" stroke="var(--ink)" strokeWidth={1.5} />}
                <text x={XB(i)} y={topB + hB + 14} textAnchor="middle" style={{ ...txt, fontWeight: sel ? 700 : 400, fill: sel ? 'var(--ink)' : 'var(--ink-3)' }}>
                  {r.d}
                </text>
              </g>
            );
          })}
          {/* bits con datos nuevos */}
          <path
            d={table.map((r, i) => `${i ? 'L' : 'M'}${XB(i)},${YB(r.fresh)}`).join('')}
            fill="none"
            stroke="var(--viz-5)"
            strokeWidth={1.5}
            strokeDasharray="3 3"
            pointerEvents="none"
          />
          {table.map((r, i) => {
            const clipped = r.fresh > top;
            const cx = XB(i);
            const cy = YB(r.fresh);
            return clipped ? (
              <path key={r.d} d={`M${cx - 5},${px(cy + 7)}L${cx},${px(cy)}L${cx + 5},${px(cy + 7)}Z`} fill="var(--viz-5)" pointerEvents="none" />
            ) : (
              <path key={r.d} d={`M${cx},${px(cy - 5)}L${px(cx + 5)},${cy}L${cx},${px(cy + 5)}L${px(cx - 5)},${cy}Z`} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={1} pointerEvents="none" />
            );
          })}
          {/* mínimo de la suma */}
          <text x={XB(best.d)} y={px(YB(best.lm + best.ld) - 8)} textAnchor="middle" style={{ ...txt, fill: 'var(--ink)', fontWeight: 700, ...halo }}>
            {en ? 'min' : 'mín'}
          </text>
          {/* eje cortado */}
          <line x1={m.l} x2={w - m.r} y1={YB(floor)} y2={YB(floor)} stroke="var(--viz-axis)" strokeWidth={1.25} />
          {floor > 0 && <path d={`M${m.l - 5},${px(YB(floor) - 2)}l6,-6M${m.l - 5},${px(YB(floor) + 4)}l6,-6`} stroke="var(--ink-3)" strokeWidth={1.25} />}
          <text x={w - m.r} y={H - 6} textAnchor="end" style={{ ...txt, fontStyle: 'italic' }}>
            {floor > 0 ? (en ? `degree d · truncated axis: starts at ${num(floor, 0)} bits` : `grado d · eje cortado: empieza en ${num(floor, 0)} bits`) : (en ? 'degree d' : 'grado d')}
          </text>
        </svg>
        <Legend
          items={[
            { label: en ? 'data' : 'datos', color: 'var(--viz-1)', kind: 'dot' },
            { label: en ? 'truth' : 'verdad', color: 'var(--ink-2)', kind: 'dash' },
            { label: en ? 'fit of chosen degree' : 'ajuste del grado elegido', color: 'var(--viz-8)', kind: 'line' },
            { label: '$L(D \\mid M)$', color: 'var(--viz-1)', kind: 'area' },
            { label: '$L(M)$', color: 'var(--viz-2)', kind: 'area' },
            { label: en ? '$n$ new data with the fit' : '$n$ datos nuevos con el ajuste', color: 'var(--viz-5)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
