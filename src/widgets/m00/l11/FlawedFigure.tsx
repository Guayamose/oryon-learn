import { useMemo } from 'react';
import { Frame, makeScale, pathD, r2, cmap, css, useElementWidth } from './lib';

/*
  Figura estática de m00-l11 para el ejercicio «¿qué falla en esta figura?».
  Cuatro paneles con errores reales y frecuentes: barras con el eje truncado y sin barras de error, una leyenda que
  no dice qué es cada cosa, una sola semilla por método, dos paneles que se comparan con escalas distintas y un
  mapa de calor pintado con jet.
*/

const EP = Array.from({ length: 51 }, (_, i) => i);
const curve = (a: number, tau: number, floor: number, wob: number) => EP.map((t) => floor + a * Math.exp(-t / tau) + wob * Math.sin(t * 0.9 + a) * Math.exp(-t / 30));

export default function FlawedFigure({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [ref, w] = useElementWidth<HTMLDivElement>(640);
  const W = Math.max(300, w);
  const cols = W < 560 ? 1 : 2;
  const pw = (W - (cols - 1) * 16) / cols;
  const ph = 200;
  const rows = 4 / cols;
  const H = rows * (ph + 34);
  const at = (k: number) => ({ x: (k % cols) * (pw + 16), y: Math.floor(k / cols) * (ph + 34) + 26 });

  const t1 = useMemo(() => [curve(2.0, 9, 0.42, 0.05), curve(2.1, 11, 0.47, 0.06)], []);
  const t2 = useMemo(() => [curve(0.4, 9, 0.085, 0.01), curve(0.42, 11, 0.094, 0.012)], []);

  const title = (k: number, s: string) => (
    <text x={r2(at(k).x)} y={r2(at(k).y - 10)} style={{ fill: 'var(--ink)', fontSize: 12.5, fontWeight: 650, fontFamily: 'var(--font-sans)' }}>
      {s}
    </text>
  );
  const m = { l: 44, r: 8, t: 6, b: 36 };

  const lossPanel = (k: number, data: number[][], ylim: [number, number], label: string) => {
    const o = at(k);
    const X = makeScale('lin', [0, 50], [o.x + m.l, o.x + pw - m.r]);
    const Y = makeScale('lin', ylim, [o.y + ph - m.b, o.y + m.t]);
    return (
      <g key={k}>
        {title(k, label)}
        <Frame x={X} y={Y} xLabel={en ? 'epoch' : 'época'} fontSize={10.5} yCount={4} />
        {data.map((d, i) => (
          <path key={i} d={pathD(EP.map((t) => [X(t), Y(d[t])]))} fill="none" stroke={i === 0 ? 'var(--viz-1)' : 'var(--viz-2)'} strokeWidth={2} />
        ))}
        <g>
          {(en ? ['model 1', 'model 2'] : ['modelo 1', 'modelo 2']).map((s, i) => (
            <g key={s}>
              <line x1={r2(o.x + pw - 96)} x2={r2(o.x + pw - 78)} y1={r2(o.y + 16 + 16 * i)} y2={r2(o.y + 16 + 16 * i)} stroke={i === 0 ? 'var(--viz-1)' : 'var(--viz-2)'} strokeWidth={2} />
              <text x={r2(o.x + pw - 72)} y={r2(o.y + 16 + 16 * i)} dominantBaseline="middle" style={{ fill: 'var(--viz-text)', fontSize: 10.5, fontFamily: 'var(--font-sans)' }}>
                {s}
              </text>
            </g>
          ))}
        </g>
      </g>
    );
  };

  const bars = () => {
    const o = at(0);
    const X0 = o.x + m.l;
    const X1 = o.x + pw - m.r;
    const Y = makeScale('lin', [91.5, 92.5], [o.y + ph - m.b, o.y + m.t]);
    const vals = [
      [en ? 'ours' : 'nuestro', 92.4, 'var(--viz-1)'],
      [en ? 'baseline' : 'base', 91.6, 'var(--viz-2)'],
    ] as const;
    const bw = (X1 - X0) / 5;
    return (
      <g>
        {title(0, en ? 'a) Test accuracy (%)' : 'a) Precisión en test (%)')}
        {[91.5, 91.75, 92, 92.25, 92.5].map((v) => (
          <g key={v}>
            <line x1={r2(X0)} x2={r2(X1)} y1={r2(Y(v))} y2={r2(Y(v))} stroke="var(--viz-grid)" />
            <text x={r2(X0 - 6)} y={r2(Y(v))} textAnchor="end" dominantBaseline="middle" style={{ fill: 'var(--viz-text)', fontSize: 10.5, fontFamily: 'var(--font-sans)' }}>
              {v.toFixed(2)}
            </text>
          </g>
        ))}
        {vals.map(([s, v, c], i) => {
          const x = X0 + bw * (1 + 2 * i);
          return (
            <g key={s}>
              <rect x={r2(x)} y={r2(Y(v))} width={r2(bw)} height={r2(Y(91.5) - Y(v))} fill={c} opacity={0.9} />
              <text x={r2(x + bw / 2)} y={r2(Y(91.5) + 16)} textAnchor="middle" style={{ fill: 'var(--viz-text)', fontSize: 10.5, fontFamily: 'var(--font-sans)' }}>
                {s}
              </text>
            </g>
          );
        })}
        <line x1={r2(X0)} x2={r2(X1)} y1={r2(Y(91.5))} y2={r2(Y(91.5))} stroke="var(--viz-axis)" strokeWidth={1.25} />
      </g>
    );
  };

  const heat = () => {
    const o = at(3);
    const n = 24;
    const x0 = o.x + m.l;
    const side = Math.min(pw - m.l - 40, ph - m.t - 14);
    const c = side / n;
    const cells = [];
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const u = (i - 11.5) / 8;
        const v = (j - 11.5) / 8;
        const val = 0.08 + 0.88 * Math.exp(-(u * u + v * v) / 1.6) * Math.cos(0.6 * u) - 0.04 * v;
        cells.push(<rect key={`${i}-${j}`} x={r2(x0 + i * c)} y={r2(o.y + m.t + j * c)} width={r2(c + 0.4)} height={r2(c + 0.4)} fill={css(cmap('jet', val))} />);
      }
    const cbx = x0 + side + 10;
    return (
      <g>
        {title(3, en ? 'd) Attention map (head 3)' : 'd) Mapa de atención (cabeza 3)')}
        {cells}
        {Array.from({ length: 32 }, (_, i) => (
          <rect key={`cb${i}`} x={r2(cbx)} y={r2(o.y + m.t + side - ((i + 1) * side) / 32)} width={10} height={r2(side / 32 + 0.4)} fill={css(cmap('jet', (i + 0.5) / 32))} />
        ))}
      </g>
    );
  };

  return (
    <div ref={ref} style={{ minWidth: 0 }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={en ? 'Four-panel figure with several visualization errors' : 'Figura con cuatro paneles que contiene varios errores de visualización'}>
        {bars()}
        {lossPanel(1, t1, [0, 2.6], en ? 'b) Validation loss, task 1' : 'b) Pérdida de validación, tarea 1')}
        {lossPanel(2, t2, [0, 0.52], en ? 'c) Validation loss, task 2' : 'c) Pérdida de validación, tarea 2')}
        {heat()}
      </svg>
    </div>
  );
}
