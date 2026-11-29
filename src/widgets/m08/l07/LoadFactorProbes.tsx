import LoadFactorProbesEnglish from './LoadFactorProbes.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import { useMemo, useState, type ReactElement } from 'react';
import { Widget, Slider, Segmented, ControlGroup, Readout, Callout, RichText, LineChart, useWidth, r2 } from '@/widgets/kit';
import {
  buildTable,
  failCount,
  failProbes,
  fmtInt,
  longestRun,
  makeHomes,
  measure,
  thChainFail,
  thChainSucc,
  thLinFail,
  thLinSucc,
  type Deletion,
  type Scheme,
} from './lib';

/*
  Interactivo 1 de m08-l07: factor de carga frente a sondeos.
  Izquierda: una tabla real de 64 celdas (la misma secuencia de claves para los tres esquemas). Se pulsa una celda para
  lanzar una búsqueda fallida que empieza ahí. Derecha: sondeos medios medidos en tablas de 1024 celdas (3 semillas) frente a la teoría.
*/

const SCHEMES: { value: Scheme; label: string }[] = [
  { value: 'chain', label: 'Encadenamiento' },
  { value: 'linear', label: 'Sondeo lineal' },
  { value: 'robin', label: 'Robin Hood' },
];
const DELS: { value: Deletion; label: string }[] = [
  { value: 'none', label: 'Sin borrar' },
  { value: 'tomb', label: 'Lápidas' },
  { value: 'shift', label: 'Retroceso' },
];
// los mismos valores que el deslizador: así la lectura «medida» corresponde exactamente al α elegido
const GRID = Array.from({ length: 18 }, (_, i) => Math.round((0.1 + 0.05 * i) * 100) / 100);
const FRAC = 0.4; // fracción de claves borradas
const MD = 64; // celdas de la tabla dibujada
const MC = 1024; // celdas de las tablas de las curvas
const COLS = 16;

function LoadFactorProbesSpanish() {
  const [scheme, setScheme] = useState<Scheme>('linear');
  const [alpha, setAlpha] = useState(0.8);
  const [del, setDel] = useState<Deletion>('none');
  const [sel, setSel] = useState<number | null>(null);
  const [wrapRef, W] = useWidth<HTMLDivElement>(320, 240);

  const effDel: Deletion = scheme === 'chain' ? (del === 'none' ? 'none' : 'shift') : scheme === 'robin' && del !== 'none' ? 'shift' : del;

  // curvas medidas (m = 1024, tres semillas)
  const curves = useMemo(() => {
    const succ: [number, number][] = [];
    const fail: [number, number][] = [];
    const homes = [1, 2, 3].map((s) => makeHomes(MC, MC, s));
    for (const a of GRID) {
      let s = 0;
      let f = 0;
      homes.forEach((h, k) => {
        const t = buildTable(scheme, MC, h, Math.round(a * MC), effDel, FRAC, k + 1);
        const r = measure(t);
        s += r.succ;
        f += r.fail;
      });
      succ.push([a, s / homes.length]);
      fail.push([a, f / homes.length]);
    }
    return { succ, fail };
  }, [scheme, effDel]);

  // tabla dibujada
  const homesD = useMemo(() => makeHomes(MD, MD, 11), []);
  const nD = Math.round(alpha * MD);
  const table = useMemo(() => buildTable(scheme, MD, homesD, nD, effDel, FRAC, 11), [scheme, homesD, nD, effDel]);

  const worstStart = useMemo(() => {
    let best = 0;
    let bc = -1;
    for (let i = 0; i < MD; i++) {
      const c = scheme === 'chain' ? table.buckets[i].length : failCount(table, i);
      if (c > bc) {
        bc = c;
        best = i;
      }
    }
    return best;
  }, [table, scheme]);
  const start = sel ?? worstStart;
  const path = scheme === 'chain' ? [start] : failProbes(table, start);
  const pathSet = new Set(path);
  const pathCost = scheme === 'chain' ? table.buckets[start].length : path.length;

  const longest = longestRun(table);
  const runCells = useMemo(() => {
    const set = new Set<number>();
    if (scheme === 'chain') return set;
    const { m } = table;
    let st = -1;
    for (let i = 0; i < m; i++) if (table.key[i] === -1) {
      st = i;
      break;
    }
    if (st < 0) return set;
    let cur: number[] = [];
    let best: number[] = [];
    for (let k = 1; k <= m; k++) {
      const i = (st + k) % m;
      if (table.key[i] !== -1) cur.push(i);
      else {
        if (cur.length > best.length) best = cur;
        cur = [];
      }
    }
    best.forEach((i) => set.add(i));
    return set;
  }, [table, scheme]);

  // tabla efectiva
  const alive = table.live;
  const aLive = alive / MD;
  const aBusy = (alive + table.tombs) / MD;
  const aFill = alpha;
  const aEff = effDel === 'none' ? aFill : effDel === 'tomb' ? aFill : (1 - FRAC) * aFill;

  const idx = Math.min(GRID.length - 1, GRID.reduce((b, g, i) => (Math.abs(g - alpha) < Math.abs(GRID[b] - alpha) ? i : b), 0));
  const mSucc = curves.succ[idx][1];
  const mFail = curves.fail[idx][1];
  const tSucc = scheme === 'chain' ? thChainSucc(aEff) : thLinSucc(aEff);
  const tFail = scheme === 'chain' ? thChainFail(aEff) : thLinFail(aEff);

  const fine = Array.from({ length: 48 }, (_, i) => 0.02 + (i / 47) * 0.93);
  const thS = fine.map((a) => [a, scheme === 'chain' ? thChainSucc(effDel === 'shift' ? (1 - FRAC) * a : a) : thLinSucc(effDel === 'shift' ? (1 - FRAC) * a : a)] as [number, number]);
  const thF = fine.map((a) => [a, scheme === 'chain' ? thChainFail(effDel === 'none' ? a : (1 - FRAC) * a) : thLinFail(effDel === 'shift' ? (1 - FRAC) * a : a)] as [number, number]);

  // escala logarítmica solo cuando los valores se disparan; si no, lineal y ajustada
  const ymaxData = Math.max(...curves.fail.map((p) => p[1]), ...curves.succ.map((p) => p[1]), ...thF.map((p) => p[1]), ...thS.map((p) => p[1]));
  const useLog = ymaxData > 12;
  const yDomain: [number, number] = useLog ? [1, 250] : [1, Math.max(2, Math.ceil(ymaxData * 5) / 5 + 0.2)];

  const series = [
    { name: 'éxito, medida', points: curves.succ, color: 'var(--viz-1)' },
    { name: 'fallida, medida', points: curves.fail, color: 'var(--viz-8)' },
    { name: 'éxito, teoría', points: thS, color: 'var(--viz-1)', dashed: true },
    { name: scheme === 'robin' ? 'fallida, teoría del sondeo lineal' : 'fallida, teoría', points: thF, color: 'var(--ink-2)', dashed: true },
  ];

  const message = (() => {
    if (scheme === 'chain') return `Con encadenamiento una búsqueda fallida recorre en media $\\alpha$ nodos y una exitosa $1 + \\alpha/2$: crece despacio y no hay barrera en $\\alpha = 1$ (esta figura se detiene en $0.95$ para comparar con el resto).`;
    if (effDel === 'tomb') return `Cada lápida sigue ocupando su sitio: la ocupación efectiva es ${aBusy.toFixed(2)}, no ${aLive.toFixed(2)}, y la búsqueda fallida cuesta lo mismo que antes de borrar (${mFail.toFixed(1)} sondeos).`;
    if (scheme === 'robin' && del === 'tomb') return `Robin Hood se borra con desplazamiento hacia atrás, no con lápidas (es lo habitual y conserva el orden por origen que permite cortar las búsquedas): ocupación ${aLive.toFixed(2)} y ${mFail.toFixed(1)} sondeos por búsqueda fallida.`;
    if (effDel === 'shift') return `El desplazamiento hacia atrás deja la tabla como si las claves borradas nunca hubieran entrado: ocupación ${aLive.toFixed(2)} y ${mFail.toFixed(1)} sondeos por búsqueda fallida.`;
    if (scheme === 'robin') return `Robin Hood reparte los desplazamientos: mismo coste medio con éxito que el sondeo lineal, pero la búsqueda fallida se corta en cuanto encuentra una clave más cercana a su origen que ella.`;
    return alpha >= 0.8 ? `Con $\\alpha = ${alpha.toFixed(2)}$ las claves forman racimos que crecen y se funden (la mayor racha es de ${longest} celdas): una búsqueda fallida que cae en uno recorre todo el racimo.` : `Con $\\alpha$ moderado los racimos son pequeños y el sondeo lineal rinde bien; sube $\\alpha$ y observa cómo se disparan las búsquedas fallidas.`;
  })();

  /* ------------------------------ dibujo ------------------------------ */
  const pad = 6;
  const cs = Math.max(14, Math.floor((W - 2 * pad) / COLS));
  const rows = MD / COLS;
  const Hs = rows * (cs + 4) + 2 * pad;
  const cells: ReactElement[] = [];
  for (let i = 0; i < MD; i++) {
    const cx = pad + (i % COLS) * cs;
    const cy = pad + Math.floor(i / COLS) * (cs + 4);
    const onPath = pathSet.has(i);
    let fill = 'var(--surface-3)';
    let label = '';
    if (scheme === 'chain') {
      const len = table.buckets[i].length;
      fill = len === 0 ? 'var(--surface-3)' : `var(--seq-${Math.min(600, 100 + 100 * Math.min(len, 5))})`;
      label = len ? String(len) : '';
    } else if (table.key[i] >= 0) {
      const d = table.dist[i];
      fill = `var(--seq-${100 + 100 * Math.min(d, 5)})`;
      label = d > 0 ? String(d) : '';
    } else if (table.key[i] === -2) {
      label = '\u00d7';
    }
    cells.push(
      <g key={i} onClick={() => setSel(i)} style={{ cursor: 'pointer' }}>
        <rect
          x={r2(cx + 0.5)}
          y={r2(cy + 0.5)}
          width={cs - 1}
          height={cs - 1}
          rx={3}
          fill={fill}
          stroke={onPath ? 'var(--viz-8)' : 'var(--line-strong)'}
          strokeWidth={onPath ? 2.4 : 0.8}
          strokeDasharray={onPath && i === path[path.length - 1] ? '3 2' : undefined}
        />
        {runCells.has(i) && <rect x={r2(cx)} y={r2(cy + cs + 0.5)} width={cs} height={3} fill="var(--viz-2)" />}
        {label && (
          <text x={r2(cx + cs / 2)} y={r2(cy + cs / 2 + 4)} textAnchor="middle" fontSize={cs >= 20 ? 11 : 9} fill="var(--ink)" stroke="var(--surface)" strokeWidth={2.4} paintOrder="stroke" strokeLinejoin="round" fontWeight={600}>
            {label}
          </text>
        )}
      </g>,
    );
  }

  return (
    <Widget
      layout="bottom"
      hint="Pulsa cualquier celda de la tabla para lanzar una búsqueda fallida que empieza ahí. El número dentro de cada celda es la distancia de su clave a la celda que le correspondía (en encadenamiento, el tamaño de la cadena)."
      onReset={() => {
        setScheme('linear');
        setAlpha(0.8);
        setDel('none');
        setSel(null);
      }}
      controls={
        <>
          <ControlGroup title="Esquema">
            <Segmented value={scheme} onChange={(v) => { setScheme(v); setSel(null); }} options={SCHEMES} />
          </ControlGroup>
          <ControlGroup title="Carga y borrado">
            <Slider label="Factor de carga $\alpha = n/m$" value={alpha} min={0.1} max={0.95} step={0.05} onChange={(v) => { setAlpha(v); setSel(null); }} format={(v) => v.toFixed(2)} />
            <Segmented label="Tras borrar el 40 % de las claves" value={del} onChange={(v) => { setDel(v); setSel(null); }} options={DELS} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label="Búsqueda con éxito" value={`${mSucc.toFixed(2)} (teoría ${tSucc.toFixed(2)})`} emphasis />
          <Readout label="Búsqueda fallida" value={`${mFail.toFixed(2)} (${scheme === 'robin' ? 'sondeo lineal' : 'teoría'} ${tFail.toFixed(2)})`} emphasis />
          <Readout label={scheme === 'chain' ? 'Cadena más larga (64 cubetas)' : 'Racimo más largo (64 celdas)'} value={String(longest)} />
          <Readout label="Ocupación viva / efectiva" value={`${aLive.toFixed(2)} / ${aBusy.toFixed(2)}`} />
          <Readout label={scheme === 'chain' ? `Cubeta ${start + 1}: nodos a recorrer` : `Fallida desde la celda ${start + 1}`} value={`${fmtInt(pathCost)} ${scheme === 'chain' ? 'nodos' : 'sondeos'}`} />
          <Callout tone={scheme === 'linear' && effDel !== 'shift' && alpha >= 0.8 ? 'warn' : 'info'}>
            <RichText text={message} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '0.6rem 1rem', alignItems: 'start', minWidth: 0 }}>
        <div ref={wrapRef} style={{ minWidth: 0 }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', fontWeight: 600, padding: '0 0.1rem 0.25rem' }}>
            <RichText text={`Una tabla de $m = ${MD}$ con $n = ${nD}$ claves${effDel !== 'none' ? ' antes de borrar' : ''}`} />
          </div>
          <svg width={W} height={Hs} role="img" aria-label="Celdas de la tabla coloreadas por la distancia de cada clave a su celda de origen" style={{ display: 'block', background: 'var(--surface-2)', borderRadius: 6 }}>
            {cells}
          </svg>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', padding: '0.25rem 0.1rem 0', display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
            <span>{scheme === 'chain' ? 'color = longitud de la cadena:' : 'color = distancia al origen:'}</span>
            <span aria-hidden="true" style={{ display: 'inline-flex', gap: 1 }}>
              {(scheme === 'chain' ? [2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6]).map((k) => (
                <span key={k} style={{ width: 12, height: 8, background: `var(--seq-${k}00)` }} />
              ))}
            </span>
            <span>{scheme === 'chain' ? '1 a 5+' : '0 a 5+'}</span>
            {scheme !== 'chain' && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <span aria-hidden="true" style={{ width: 14, height: 3, background: 'var(--viz-2)' }} />
                racimo mayor (subrayado)
              </span>
            )}
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <span aria-hidden="true" style={{ width: 10, height: 10, border: '2px solid var(--viz-8)', borderRadius: 2, boxSizing: 'border-box' }} />
              búsqueda fallida
            </span>
            {table.tombs > 0 && <span>&times; lápida</span>}
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', fontWeight: 600, padding: '0 0.1rem 0.25rem' }}>
            <RichText text={`Sondeos medios frente a $\\alpha$ (tablas de ${fmtInt(MC)} celdas${useLog ? ', escala log' : ''})`} />
          </div>
          <LineChart
            height={Math.max(220, Hs + 40)}
            x={{ label: 'α', domain: [0, 1], ticks: 5 }}
            y={{ label: 'sondeos', log: useLog, domain: yDomain, ticks: 5 }}
            endDots={false}
            marker={alpha}
            series={series}
          />
        </div>
      </div>
    </Widget>
  );
}


export default function LoadFactorProbes({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <LoadFactorProbesEnglish /> : <LoadFactorProbesSpanish />;
}
