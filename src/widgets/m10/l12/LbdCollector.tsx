import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, Legend, useWidth, VIZ, r2, num } from '@/widgets/kit';
import data from './lbd-data.json';

/*
  Interactivo 3 de m10-l12: qué cláusulas aprendidas conservar.
  Pregunta: si hay que borrar, ¿por qué criterio? ¿y por qué las glue no se tocan?
  Datos (lbd-data.json): las celdas de la lección sobre seis instancias de planificación 4 × 4 con 15 agentes.
  Arriba, cuántas cláusulas se aprenden con cada LBD y cuánto se usan después en el análisis (por 1000 conflictos de
  vida). Abajo, el compromiso entre memoria y usos futuros perdidos del borrado contrafactual sobre la misma traza,
  para el criterio LBD (borrar LBD > k) y para el de actividad (borrar el mismo número, las menos activas).
  Las lecturas añaden la ejecución real con cada política (conflictos, memoria y visitas por propagación).
*/

const KS = data.ks;
type Crit = 'lbd' | 'actividad';
const COL: Record<Crit, string> = { lbd: VIZ(1), actividad: VIZ(2) };

export default function LbdCollector({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [ki, setKi] = useState(2); // k = 4
  const [crit, setCrit] = useState<Crit>('lbd');
  const [metric, setMetric] = useState<'perKilo' | 'perClause'>('perKilo');
  const [ref, width] = useWidth<HTMLDivElement>(640, 300);
  const narrow = width < 520;
  const none = ki === KS.length; // posición final del deslizador: sin borrar
  const k = none ? Infinity : KS[ki];

  // ---------- panel 1: histograma por LBD ----------
  const H1 = narrow ? 190 : 210;
  const m1 = { l: narrow ? 34 : 44, r: narrow ? 34 : 46, t: 14, b: 34 };
  const bw = (width - m1.l - m1.r) / data.hist.length;
  const maxC = Math.max(...data.hist.map((h) => h.clauses));
  const maxU = Math.max(...data.hist.map((h) => h[metric]));
  const yC = (v: number) => r2(m1.t + (H1 - m1.t - m1.b) * (1 - v / (maxC * 1.08)));
  const yU = (v: number) => r2(m1.t + (H1 - m1.t - m1.b) * (1 - v / (maxU * 1.12)));

  // ---------- panel 2: memoria frente a usos perdidos ----------
  const H2 = narrow ? 200 : 230;
  const m2 = { l: narrow ? 38 : 48, r: 14, t: 12, b: 36 };
  const memMax = 360;
  const lostMax = 40;
  const x2 = (m: number) => r2(m2.l + ((width - m2.l - m2.r) * m) / memMax);
  const y2 = (l: number) => r2(m2.t + (H2 - m2.t - m2.b) * (1 - l / lostMax));
  const path = (c: Crit) =>
    [...data.sim[c].map((p) => [p.mem, p.lost] as const), [data.sim.memNone, 0] as const]
      .map(([m, l], i) => `${i ? 'L' : 'M'}${x2(m)},${y2(l)}`)
      .join(' ');

  const sim = none ? null : data.sim[crit][ki];
  const real = none ? data.real.none : data.real[crit][ki];
  const other: Crit = crit === 'lbd' ? 'actividad' : 'lbd';
  const simOther = none ? null : data.sim[other][ki];

  const reset = () => {
    setKi(2);
    setCrit('lbd');
    setMetric('perKilo');
  };

  const tick = { font: `${narrow ? 10 : 11}px var(--font-sans)`, fill: 'var(--viz-text)' } as const;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Move threshold k: the LBD criterion deletes clauses with LBD above k; the activity criterion deletes the same number, choosing the least active.' : 'Mueve el umbral k: con el criterio LBD se borran las cláusulas con LBD mayor que k; con el de actividad, el mismo número de cláusulas, las menos activas.'}
      controls={
        <>
          <Slider
            label={en ? 'Threshold k' : 'Umbral k'}
            value={ki}
            min={0}
            max={KS.length}
            step={1}
            onChange={(v) => setKi(Math.round(v))}
            format={(v) => (Math.round(v) === KS.length ? (en ? 'no deletion' : 'sin borrar') : `LBD ≤ ${KS[Math.round(v)]}`)}
          />
          <Segmented
            label={en ? 'Readout criterion' : 'Criterio de las lecturas'}
            value={crit}
            options={[
              { value: 'lbd', label: 'LBD' },
              { value: 'actividad', label: en ? 'Activity' : 'Actividad' },
            ]}
            onChange={setCrit}
          />
          <Segmented
            label={en ? 'Uses (top)' : 'Usos (arriba)'}
            value={metric}
            options={[
              { value: 'perKilo', label: en ? 'per 1000 lifetime conflicts' : 'por 1000 conflictos de vida' },
              { value: 'perClause', label: en ? 'per clause' : 'por cláusula' },
            ]}
            onChange={setMetric}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Trace: future uses lost' : 'Traza: usos futuros perdidos'} value={sim ? `${num(sim.lost, 1)} %` : '0 %'} color={COL[crit]} emphasis />
          <Readout label={en ? 'Trace: average memory (live learned clauses)' : 'Traza: memoria media (aprendidas vivas)'} value={sim ? num(sim.mem, 1) : num(data.sim.memNone, 1)} />
          <Readout label={en ? 'Actual run: conflicts (4121 without deletion)' : 'Ejecución real: conflictos (sin borrar, 4121)'} value={String(real.conf)} />
          <Readout label={en ? 'Actual run: memory · visits per propagation' : 'Ejecución real: memoria · visitas por propagación'} value={`${num(real.mem, 1)} · ${num(real.vpp, 2)}`} />
          <Callout tone={none ? 'info' : sim && simOther && sim.lost <= simOther.lost ? 'good' : 'warn'}>
            {none
              ? (en ? 'Without deletion no uses are lost, but the database grows with each conflict and each propagation visits more clauses.' : 'Sin borrar no se pierde ningún uso, pero la base crece con cada conflicto y cada propagación visita más cláusulas.')
              : en ? `At k = ${k}, the ${crit === 'lbd' ? 'LBD' : 'activity'} criterion loses ${num(sim!.lost, 1)}% of future uses with ${num(sim!.mem, 0)} clauses on average; the other loses ${num(simOther!.lost, 1)}% with ${num(simOther!.mem, 0)}.` : `Con k = ${k}, el criterio ${crit === 'lbd' ? 'LBD' : 'de actividad'} pierde el ${num(sim!.lost, 1)} % de los usos futuros con ${num(sim!.mem, 0)} cláusulas de media; el otro criterio, el ${num(simOther!.lost, 1)} % con ${num(simOther!.mem, 0)}.`}
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ font: '600 12.5px var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 2px 2px' }}>{en ? 'Learned clauses by LBD and later use' : 'Cláusulas aprendidas por LBD y cuánto se usan después'}</div>
        <svg width={width} height={H1} viewBox={`0 0 ${width} ${H1}`} role="img" aria-label={en ? 'Histogram of learned-clause LBD and subsequent uses' : 'Histograma del LBD de las cláusulas aprendidas y sus usos posteriores'} style={{ display: 'block' }}>
          {[0, 0.5, 1].map((f) => (
            <g key={f}>
              <line x1={m1.l} x2={width - m1.r} y1={yC(maxC * f)} y2={yC(maxC * f)} style={{ stroke: 'var(--viz-grid)' }} />
              <text x={m1.l - 4} y={r2(yC(maxC * f) + 4)} textAnchor="end" style={tick}>
                {Math.round(maxC * f)}
              </text>
              <text x={width - m1.r + 4} y={r2(yU(maxU * f) + 4)} style={{ ...tick, fill: VIZ(5) }}>
                {num(maxU * f, 1)}
              </text>
            </g>
          ))}
          {data.hist.map((h, i) => {
            const kept = h.lbd <= k;
            const x = r2(m1.l + i * bw + bw * 0.14);
            return (
              <g key={h.lbd}>
                <rect
                  x={x}
                  y={yC(h.clauses)}
                  width={r2(bw * 0.72)}
                  height={r2(H1 - m1.b - yC(h.clauses))}
                  rx={2}
                  style={{ fill: kept ? (h.lbd === 2 ? VIZ(3) : COL.lbd) : 'var(--ink-3)', opacity: kept ? 0.85 : 0.3 }}
                />
                <text x={r2(m1.l + (i + 0.5) * bw)} y={H1 - m1.b + 14} textAnchor="middle" style={tick}>
                  {h.lbd === 12 ? '12+' : h.lbd}
                </text>
              </g>
            );
          })}
          <path
            d={data.hist.map((h, i) => `${i ? 'L' : 'M'}${r2(m1.l + (i + 0.5) * bw)},${yU(h[metric])}`).join(' ')}
            fill="none"
            style={{ stroke: VIZ(5), strokeWidth: 2.2 }}
          />
          {data.hist.map((h, i) => (
            <circle key={h.lbd} cx={r2(m1.l + (i + 0.5) * bw)} cy={yU(h[metric])} r={3.4} style={{ fill: VIZ(5) }} />
          ))}
          <text x={r2((m1.l + width - m1.r) / 2)} y={H1 - 4} textAnchor="middle" style={tick}>
            {en ? 'Clause LBD when learned' : 'LBD de la cláusula al aprenderla'}
          </text>
        </svg>
        <Legend
          items={[
            { label: en ? 'retained clauses (glue, LBD 2, in green)' : 'cláusulas que se conservan (glue, LBD 2, en verde)', color: COL.lbd, kind: 'area' },
            { label: en ? 'deleted by LBD at this threshold' : 'las borraría el criterio LBD con este umbral', color: 'var(--ink-3)', kind: 'area' },
            { label: metric === 'perKilo' ? (en ? 'analysis uses per 1000 lifetime conflicts (right axis)' : 'usos en el análisis por 1000 conflictos de vida (eje derecho)') : (en ? 'analysis uses per clause (right axis)' : 'usos en el análisis por cláusula (eje derecho)'), color: VIZ(5), kind: 'line' },
          ]}
        />
        <div style={{ font: '600 12.5px var(--font-sans)', color: 'var(--ink-2)', margin: '10px 0 2px 2px' }}>{en ? 'Memory versus future uses lost (deletion on the same trace)' : 'Memoria frente a usos futuros perdidos (borrado sobre la misma traza)'}</div>
        <svg width={width} height={H2} viewBox={`0 0 ${width} ${H2}`} role="img" aria-label={en ? 'Memory and lost-use trade-off for both criteria' : 'Compromiso entre memoria y usos perdidos para los dos criterios'} style={{ display: 'block' }}>
          {[0, 10, 20, 30, 40].map((l) => (
            <g key={l}>
              <line x1={m2.l} x2={width - m2.r} y1={y2(l)} y2={y2(l)} style={{ stroke: 'var(--viz-grid)' }} />
              <text x={m2.l - 4} y={r2(y2(l) + 4)} textAnchor="end" style={tick}>
                {l} %
              </text>
            </g>
          ))}
          {[0, 100, 200, 300].map((m) => (
            <text key={m} x={x2(m)} y={H2 - m2.b + 14} textAnchor="middle" style={tick}>
              {m}
            </text>
          ))}
          <text x={r2((m2.l + width - m2.r) / 2)} y={H2 - 4} textAnchor="middle" style={tick}>
            {en ? 'average memory: live learned clauses' : 'memoria media: cláusulas aprendidas vivas'}
          </text>
          {(['actividad', 'lbd'] as Crit[]).map((c) => (
            <g key={c}>
              <path d={path(c)} fill="none" style={{ stroke: COL[c], strokeWidth: c === crit ? 2.6 : 1.6, opacity: c === crit ? 1 : 0.7 }} />
              {data.sim[c].map((p, i) => (
                <circle key={i} cx={x2(p.mem)} cy={y2(p.lost)} r={i === ki ? 6.5 : 3} style={{ fill: i === ki ? COL[c] : 'var(--viz-surface)', stroke: COL[c], strokeWidth: 1.8 }} />
              ))}
            </g>
          ))}
          <circle cx={x2(data.sim.memNone)} cy={y2(0)} r={none ? 6.5 : 4} style={{ fill: 'var(--ink-2)' }} />
          <text x={r2(x2(data.sim.memNone) - 6)} y={r2(y2(0) - 9)} textAnchor="end" style={tick}>
            {en ? 'no deletion' : 'sin borrar'}
          </text>
        </svg>
        <Legend
          items={[
            { label: en ? 'delete by LBD (LBD > k)' : 'borrar por LBD (LBD > k)', color: COL.lbd, kind: 'line' },
            { label: en ? 'delete by activity (same count)' : 'borrar por actividad (mismo número)', color: COL.actividad, kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
