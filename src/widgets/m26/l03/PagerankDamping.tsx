import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useId, useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Readout, num, pct, useNarrow } from '@/widgets/kit';

type Vector = [number, number, number, number];
const TOL = 1e-10;
const MAX_ITER = 3000;

/** Dos páginas por grupo comparten fila; una fracción q o r de enlaces cruza de grupo. */
function transition(q: number, r: number, dangling: boolean): number[][] {
  const a = [(1 - q) / 2, (1 - q) / 2, q / 2, q / 2];
  const b = dangling ? [0.25, 0.25, 0.25, 0.25] : [r / 2, r / 2, (1 - r) / 2, (1 - r) / 2];
  return [a, a, b, b];
}

function power(q: number, r: number, dangling: boolean, alpha: number) {
  const H = transition(q, r, dangling);
  let x: Vector = [1, 0, 0, 0];
  let residual = Infinity;
  let iterations = 0;
  while (iterations < MAX_ITER && residual > TOL) {
    const next = [0, 1, 2, 3].map((j) => (1 - alpha) / 4 + alpha * x.reduce((acc, xi, i) => acc + xi * H[i][j], 0)) as Vector;
    residual = next.reduce((acc, v, i) => acc + Math.abs(v - x[i]), 0);
    x = next;
    iterations++;
  }
  // El subespacio de diferencias internas se anula, y la cadena agregada de grupos
  // tiene autovalores 1 y 1-q-r; el teletransporte uniforme multiplica el segundo por α.
  const lambda2 = alpha * (1 - q - (dangling ? 0.5 : r));
  return { x, residual, iterations, lambda2, converged: residual <= TOL };
}

export default function PageRankDamping({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [q, setQ] = useState(0.3);
  const [r, setR] = useState(0.1);
  const [alpha, setAlpha] = useState(0.85);
  const [dangling, setDangling] = useState(false);
  const narrow = useNarrow();
  const marker = `arrow-${useId().replace(/:/g, '')}`;
  const result = useMemo(() => power(q, r, dangling, alpha), [q, r, dangling, alpha]);
  const groupB = dangling ? 0 : r;
  const nodes = [
    { x: narrow ? 105 : 78, y: narrow ? 105 : 135, name: 'A1', value: result.x[0], color: 'var(--viz-1)' },
    { x: narrow ? 235 : 170, y: narrow ? 105 : 135, name: 'A2', value: result.x[1], color: 'var(--viz-1)' },
    { x: narrow ? 105 : 390, y: narrow ? 315 : 135, name: 'B1', value: result.x[2], color: 'var(--viz-5)' },
    { x: narrow ? 235 : 482, y: narrow ? 315 : 135, name: 'B2', value: result.x[3], color: 'var(--viz-5)' },
  ];

  return (
    <Widget locale={locale}
      hint={tr("Reduce los enlaces que salen de B para crear una trampa. Después añade teletransporte o convierte B en sumidero.")}
      onReset={() => { setQ(0.3); setR(0.1); setAlpha(0.85); setDangling(false); }}
      controls={
        <>
          <Slider label={tr("Enlaces de A hacia B")} value={q} min={0} max={1} step={0.05} onChange={setQ} format={(v) => pct(v, 0)} color="var(--viz-1)" />
          <Slider label={tr("Enlaces de B hacia A")} value={r} min={0} max={1} step={0.05} onChange={setR} format={(v) => pct(v, 0)} disabled={dangling} color="var(--viz-5)" />
          <Toggle label={tr("B1 y B2 son sumideros")} checked={dangling} onChange={setDangling} />
          <Slider label={tr("Amortiguación α")} value={alpha} min={0} max={1} step={0.01} onChange={setAlpha} format={(v) => num(v, 2)} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Masa total")} value={num(result.x.reduce((a, b) => a + b, 0), 6)} />
          <Readout label={tr("Segundo autovalor")} value={num(result.lambda2, 4)} emphasis />
          <Readout label={tr("Módulo del segundo autovalor")} value={num(Math.abs(result.lambda2), 4)} />
          <Readout label={tr("Iteraciones")} value={result.converged ? String(result.iterations) : `${MAX_ITER}${en ? " (limit)" : " (límite)"}`} />
          <Readout label={tr("Cambio L1 en la última iteración")} value={result.residual.toExponential(2)} />
        </>
      }
    >
      <div style={{ minWidth: 0, padding: '0.25rem' }}>
        <svg viewBox={narrow ? '0 0 340 410' : '0 0 560 230'} role="img" aria-label={tr("Cuatro páginas en dos grupos. Las flechas indican la fracción de enlaces que cruza entre los grupos y el tamaño de cada círculo indica su masa de PageRank.")} style={{ display: 'block', width: '100%', height: 'auto' }}>
          <defs><marker id={marker} markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M 0 0 L 8 4 L 0 8 Z" fill="var(--ink-2)" /></marker></defs>
          <rect x="8" y="10" width={narrow ? 324 : 220} height={narrow ? 165 : 205} rx="10" fill="var(--surface)" stroke="var(--viz-grid)" />
          <rect x={narrow ? 8 : 332} y={narrow ? 220 : 10} width={narrow ? 324 : 220} height={narrow ? 165 : 205} rx="10" fill="var(--surface)" stroke="var(--viz-grid)" />
          <text x={narrow ? 170 : 118} y="35" textAnchor="middle" fill="var(--ink-2)" fontSize="14">{""}{tr("Grupo A")}{""}</text>
          <text x={narrow ? 170 : 442} y={narrow ? 245 : 35} textAnchor="middle" fill="var(--ink-2)" fontSize="14">{dangling ? tr("Grupo B: sumideros") : tr("Grupo B")}</text>
          <text x={narrow ? 170 : 118} y="57" textAnchor="middle" fill="var(--ink-2)" fontSize="12">{pct(1 - q, 0)} {" "}{tr("de enlaces quedan en A")}{""}</text>
          <text x={narrow ? 170 : 442} y={narrow ? 267 : 57} textAnchor="middle" fill="var(--ink-2)" fontSize="12">{dangling ? tr("Sin enlaces salientes") : `${pct(1 - r, 0)}${en ? " of links remain in B" : " de enlaces quedan en B"}`}</text>
          {q > 0 && <path d={narrow ? 'M 140 180 L 140 214' : 'M 232 92 L 328 92'} stroke="var(--ink-2)" strokeWidth="1.5" fill="none" markerEnd={`url(#${marker})`} />}
          {groupB > 0 && <path d={narrow ? 'M 200 214 L 200 180' : 'M 328 138 L 232 138'} stroke="var(--ink-2)" strokeWidth="1.5" fill="none" markerEnd={`url(#${marker})`} />}
          <text x={narrow ? 108 : 280} y={narrow ? 201 : 82} textAnchor="middle" fill="var(--ink-2)" fontSize="12">{pct(q, 0)}</text>
          <text x={narrow ? 231 : 280} y={narrow ? 201 : 158} textAnchor="middle" fill="var(--ink-2)" fontSize="12">{pct(groupB, 0)}</text>
          {nodes.map((node) => <g key={node.name}>
            <circle cx={node.x} cy={node.y} r={10 + 30 * Math.sqrt(node.value)} fill={node.color} fillOpacity="0.8" />
            <text x={node.x} y={node.y + (narrow ? 47 : 53)} textAnchor="middle" fill="var(--ink-2)" fontSize="13">{node.name}</text>
            <text x={node.x} y={node.y + (narrow ? 64 : 71)} textAnchor="middle" fill="var(--ink-2)" fontSize="12">{pct(node.value, 1)}</text>
          </g>)}
        </svg>
        <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.65rem 0 0' }}>
          {"\n          "}{tr("Cada página reparte por igual entre las dos páginas del grupo elegido. Las flechas representan enlaces, no el teletransporte.")}{" "}{dangling ? tr("Los sumideros no tienen enlaces: su masa se reparte uniformemente entre las cuatro páginas.") : tr("Un grupo sin enlaces hacia fuera es una trampa de enlaces.")}
        </p>
        <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.45rem 0 0' }}>
          {"\n          "}{tr("Se parte de toda la masa en A1. Las iteraciones paran cuando el cambio L1 es menor o igual que 1e-10, o al llegar a")}{" "}{MAX_ITER}. {result.converged ? tr("El gráfico muestra el resultado de esa iteración.") : tr("No se alcanzó esa tolerancia; los valores mostrados son la última iteración.")} {alpha === 1 ? tr("Con α igual a 1, el resultado puede depender del inicio o no converger.") : tr("Con α menor que 1, el teletransporte uniforme asegura una única distribución estacionaria.")}
        </p>
        <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.45rem 0 0' }}>
          {"\n          "}{tr("En esta familia simétrica, el segundo autovalor es α(1 − q − r), con q y r las fracciones que cruzan; al hacer B sumidero, se usa r = 1/2 por el reparto uniforme. Los otros dos autovalores son cero.")}{"\n        "}</p>
      </div>
    </Widget>
  );
}
