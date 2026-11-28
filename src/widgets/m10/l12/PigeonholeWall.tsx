import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, Legend, useWidth, VIZ, r2, num, fmtCount } from '@/widgets/kit';
import data from './wall-data.json';

/*
  Interactivo 4 de m10-l12: el muro del palomar.
  Pregunta: ¿por qué un CDCL que resuelve planificación con 1440 variables se atasca con 72?
  Datos (wall-data.json): conflictos y tiempos que imprimen las celdas de la lección (CDCL propio, DPLL y CaDiCaL)
  para PHP(h + 1, h) y para las instancias estructuradas de la lección. Escala logarítmica en los dos ejes.
  Superpuestas, en función de h, dos cotas inferiores de tamaño de refutación: 2^h para resolución en árbol (el
  sistema de prueba de DPLL) y 2^(h/20) para resolución general (Haken; la constante es la de la demostración que
  presenta Beame en su curso de 2020). Las cotas son de tamaño de prueba, no de conflictos: se dibujan como referencia.
*/

type Metric = 'conf' | 'time';
const C_CDCL = VIZ(1);
const C_CAD = VIZ(2);
const C_DPLL = VIZ(8);
const C_STR = VIZ(3);

export default function PigeonholeWall({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [h, setH] = useState(7);
  const [metric, setMetric] = useState<Metric>('conf');
  const [ref, width] = useWidth<HTMLDivElement>(640, 300);
  const narrow = width < 520;

  const H = narrow ? 300 : 360;
  const m = { l: narrow ? 44 : 54, r: 12, t: 14, b: 40 };
  const lx0 = Math.log10(8);
  const lx1 = Math.log10(2500);
  const [ly0, ly1] = metric === 'conf' ? [0, 5.3] : [-3, 1];
  const X = (v: number) => r2(m.l + ((width - m.l - m.r) * (Math.log10(v) - lx0)) / (lx1 - lx0));
  const Y = (v: number) => r2(m.t + (H - m.t - m.b) * (1 - (Math.log10(v) - ly0) / (ly1 - ly0)));
  const inY = (v: number | null): v is number => v !== null && v > 0 && Math.log10(v) >= ly0 - 1e-9 && Math.log10(v) <= ly1 + 1e-9;

  const val = (row: { cdcl: number | null; cdclT: number | null; cadical: number | null; cadicalT: number | null }, who: 'cdcl' | 'cadical') =>
    metric === 'conf' ? row[who] : who === 'cdcl' ? row.cdclT : row.cadicalT;

  const series: { key: string; color: string; pts: [number, number][]; dashed?: boolean }[] = [
    { key: 'cdcl', color: C_CDCL, pts: data.php.map((p) => [p.vars, val(p, 'cdcl')] as [number, number | null]).filter((p): p is [number, number] => inY(p[1])) },
    { key: 'cadical', color: C_CAD, pts: data.php.map((p) => [p.vars, val(p, 'cadical')] as [number, number | null]).filter((p): p is [number, number] => inY(p[1])) },
  ];
  if (metric === 'conf') series.push({ key: 'dpll', color: C_DPLL, pts: data.php.filter((p) => p.dpll !== null).map((p) => [p.vars, p.dpll as number] as [number, number]) });

  // cotas como función de h, dibujadas en x = h(h + 1)
  const bound = (f: (hh: number) => number) => {
    const pts: string[] = [];
    for (let hh = 2; hh <= 12; hh += 0.25) {
      const v = hh * (hh + 1);
      const y = f(hh);
      if (v < 8 || !inY(y)) continue;
      pts.push(`${pts.length ? 'L' : 'M'}${X(v)},${Y(y)}`);
    }
    return pts.join(' ');
  };

  const row = data.php.find((p) => p.h === h)!;
  const prev = data.php.find((p) => p.h === h - 1);
  const ratio = (a: number | null | undefined, b: number | null | undefined) => (a && b ? `×${num(a / b, 1)}` : en ? 'no previous data' : 'sin dato previo');
  const big = data.structured[data.structured.length - 1];

  const xt = [10, 30, 100, 300, 1000];
  const yt = metric === 'conf' ? [1, 10, 100, 1000, 1e4, 1e5] : [0.001, 0.01, 0.1, 1, 10];
  const tick = { font: `${narrow ? 10 : 11}px var(--font-sans)`, fill: 'var(--viz-text)' } as const;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setH(7);
        setMetric('conf');
      }}
      hint={en ? 'Move h through the pigeonhole instances and switch the vertical axis between conflicts and time. Both axes use logarithmic scales.' : 'Mueve h para recorrer el palomar y cambia el eje vertical entre conflictos y tiempo. Los dos ejes son logarítmicos.'}
      controls={
        <>
          <Slider label={en ? 'Holes $h$' : 'Huecos $h$'} value={h} min={3} max={8} step={1} onChange={(v) => setH(Math.round(v))} format={(v) => `${Math.round(v)}`} />
          <Segmented
            label={en ? 'Vertical axis' : 'Eje vertical'}
            value={metric}
            options={[
              { value: 'conf', label: en ? 'conflicts' : 'conflictos' },
              { value: 'time', label: en ? 'time (s)' : 'tiempo (s)' },
            ]}
            onChange={setMetric}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Selected pigeonhole' : 'Palomar elegido'} value={`${row.vars} variables, ${row.clauses} ${en ? 'clauses' : 'cláusulas'}`} />
          <Readout label={en ? 'Our CDCL: conflicts (versus h − 1)' : 'CDCL propio: conflictos (frente a h − 1)'} value={row.cdcl ? `${fmtCount(row.cdcl)} (${ratio(row.cdcl, prev?.cdcl)})` : en ? 'not run (over 5 s)' : 'no se ejecuta (más de 5 s)'} color={C_CDCL} emphasis />
          <Readout label={en ? 'CaDiCaL: conflicts (versus h − 1)' : 'CaDiCaL: conflictos (frente a h − 1)'} value={`${fmtCount(row.cadical)} (${ratio(row.cadical, prev?.cadical)})`} color={C_CAD} />
          <Readout label={en ? 'DPLL without learning: conflicts' : 'DPLL sin aprender: conflictos'} value={row.dpll ? `${fmtCount(row.dpll)} (${ratio(row.dpll, prev?.dpll)})` : en ? 'not run' : 'no se ejecuta'} color={C_DPLL} />
          <Readout label={en ? 'Bounds $2^h$ · $2^{h/20}$' : 'Cotas $2^h$ · $2^{h/20}$'} value={`${fmtCount(2 ** h)} · ${num(2 ** (h / 20), 2)}`} />
          <Callout tone="warn">
            {en ? `With ${row.vars} variables, pigeonhole already needs ${fmtCount(row.cadical)} CaDiCaL conflicts; planning with ${big.vars} variables was solved with ${fmtCount(big.cdcl)} (ours) and ${fmtCount(big.cadical as number)} (CaDiCaL).` : `Con ${row.vars} variables, el palomar ya pide ${fmtCount(row.cadical)} conflictos a CaDiCaL; la planificación con ${big.vars} variables se resolvió con ${fmtCount(big.cdcl)} (propio) y ${fmtCount(big.cadical as number)} (CaDiCaL).`}
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} role="img" aria-label={en ? 'Conflicts or time versus number of variables, on logarithmic scales' : 'Conflictos o tiempo frente a número de variables, en escala logarítmica'} style={{ display: 'block' }}>
          {yt.map((v) => (
            <g key={v}>
              <line x1={m.l} x2={width - m.r} y1={Y(v)} y2={Y(v)} style={{ stroke: 'var(--viz-grid)' }} />
              <text x={m.l - 5} y={r2(Y(v) + 4)} textAnchor="end" style={tick}>
                {metric === 'conf' ? (v >= 1000 ? `10${'⁰¹²³⁴⁵'[Math.round(Math.log10(v))]}` : String(v)) : String(v)}
              </text>
            </g>
          ))}
          {xt.map((v) => (
            <g key={v}>
              <line x1={X(v)} x2={X(v)} y1={m.t} y2={H - m.b} style={{ stroke: 'var(--viz-grid)' }} />
              <text x={X(v)} y={H - m.b + 15} textAnchor="middle" style={tick}>
                {v}
              </text>
            </g>
          ))}
          <text x={r2((m.l + width - m.r) / 2)} y={H - 5} textAnchor="middle" style={tick}>
            {en ? 'variables (logarithmic scale)' : 'variables (escala logarítmica)'}
          </text>
          {metric === 'conf' && (
            <>
              <path d={bound((hh) => 2 ** hh)} fill="none" style={{ stroke: C_DPLL, strokeWidth: 1.4, strokeDasharray: '5 4', opacity: 0.8 }} />
              <path d={bound((hh) => 2 ** (hh / 20))} fill="none" style={{ stroke: 'var(--ink-2)', strokeWidth: 1.4, strokeDasharray: '5 4' }} />
            </>
          )}
          {series.map((s) => (
            <g key={s.key}>
              <path d={s.pts.map(([x, y], i) => `${i ? 'L' : 'M'}${X(x)},${Y(y)}`).join(' ')} fill="none" style={{ stroke: s.color, strokeWidth: 2.2 }} />
              {s.pts.map(([x, y]) => (
                <circle key={x} cx={X(x)} cy={Y(y)} r={x === row.vars ? 6 : 3.5} style={{ fill: s.color, stroke: 'var(--viz-surface)', strokeWidth: 1 }} />
              ))}
            </g>
          ))}
          {data.structured.map((s) => {
            const y = metric === 'conf' ? s.cdcl : s.cdclT;
            const yc = metric === 'conf' ? s.cadical : s.cadicalT;
            return (
              <g key={s.name}>
                {inY(y) && <rect x={r2(X(s.vars) - 4.5)} y={r2(Y(y) - 4.5)} width={9} height={9} style={{ fill: C_STR, opacity: 0.85 }} />}
                {inY(yc) && <rect x={r2(X(s.vars) - 4.5)} y={r2(Y(yc) - 4.5)} width={9} height={9} style={{ fill: 'none', stroke: C_CAD, strokeWidth: 2 }} />}
              </g>
            );
          })}
          <line x1={X(row.vars)} x2={X(row.vars)} y1={m.t} y2={H - m.b} style={{ stroke: 'var(--ink-3)', strokeDasharray: '2 3' }} />
          <text x={r2(X(row.vars) + 4)} y={m.t + 10} style={{ ...tick, fontWeight: 600 }}>{`h = ${h}`}</text>
        </svg>
        <Legend
          items={[
            { label: en ? 'pigeonhole: our CDCL' : 'palomar: CDCL propio', color: C_CDCL, kind: 'line' },
            { label: en ? 'pigeonhole: CaDiCaL' : 'palomar: CaDiCaL', color: C_CAD, kind: 'line' },
            ...(metric === 'conf'
              ? [
                  { label: en ? 'pigeonhole: DPLL without learning' : 'palomar: DPLL sin aprender', color: C_DPLL, kind: 'line' as const },
                  { label: en ? 'bound $2^h$ (tree resolution)' : 'cota $2^h$ (resolución en árbol)', color: C_DPLL, kind: 'dash' as const },
                  { label: en ? 'bound $2^{h/20}$ (general resolution)' : 'cota $2^{h/20}$ (resolución general)', color: 'var(--ink-2)', kind: 'dash' as const },
                ]
              : []),
            { label: en ? 'planning and sudoku: our CDCL (filled), CaDiCaL (outline)' : 'planificación y sudoku: CDCL propio (relleno), CaDiCaL (borde)', color: C_STR, kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
