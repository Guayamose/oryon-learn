import UniversalPairsEnglish from './UniversalPairs.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import { useMemo, useState, type ReactElement } from 'react';
import { Widget, Slider, Segmented, Button, ControlGroup, Readout, Callout, RichText, useWidth, r2, rng } from '@/widgets/kit';
import { collisionMatrix, familyTables, type Family } from './lib';

/*
  Interactivo 4 de m08-l07: ¿qué significa «universal»?
  Probabilidad EXACTA de colisión Pr[h(x) = h(y)] de cada par de claves de {0..p-1}, calculada enumerando toda la familia.
  Una familia es universal si ningún par supera 1/m. Con una sola función fija hay pares que colisionan siempre.
*/

const FAMS: { value: Family; label: string }[] = [
  { value: 'fixed', label: 'Una función fija' },
  { value: 'noshift', label: 'Sin término b' },
  { value: 'cw', label: 'Carter-Wegman' },
];
const PS = [13, 17, 23, 31];

const FORMULA: Record<Family, string> = {
  fixed: '$h(x) = x \\bmod m$',
  noshift: '$h_a(x) = (ax \\bmod p) \\bmod m$',
  cw: '$h_{a,b}(x) = ((ax + b) \\bmod p) \\bmod m$',
};

function UniversalPairsSpanish() {
  const [fam, setFam] = useState<Family>('fixed');
  const [p, setP] = useState(31);
  const [m, setM] = useState(8);
  const [pair, setPair] = useState<[number, number]>([3, 11]);
  const [draws, setDraws] = useState({ n: 0, hits: 0, k: 0 });
  const [refS, W] = useWidth<HTMLDivElement>(300, 240);

  const tables = useMemo(() => familyTables(fam, p, m), [fam, p, m]);
  const mat = useMemo(() => collisionMatrix(tables, p), [tables, p]);
  const N = tables.length;

  const stats = useMemo(() => {
    let max = 0;
    let over = 0;
    let pairs = 0;
    const bins = new Array(7).fill(0);
    const edges = [0, 0.5, 0.8, 1.0000001, 1.5, 3];
    for (let x = 0; x < p; x++) for (let y = x + 1; y < p; y++) {
      const q = mat[x * p + y];
      pairs++;
      if (q > max) max = q;
      if (q > 1 / m + 1e-9) over++;
      const r = q * m;
      let b = 0;
      if (r > 1e-9) {
        b = 1;
        while (b < 6 && r > edges[b]) b++;
      }
      bins[b]++;
    }
    return { max, over, pairs, bins };
  }, [mat, p, m]);

  const [x, y] = pair;
  const exact = mat[x * p + y];
  const bound = 1 / m;

  const draw = (count: number) => {
    const r = rng(1000 + draws.k);
    let hits = 0;
    for (let i = 0; i < count; i++) {
      const t = tables[Math.floor(r.uniform() * N)];
      if (t[x] === t[y]) hits++;
    }
    setDraws({ n: draws.n + count, hits: draws.hits + hits, k: draws.k + 1 });
  };
  const emp = draws.n ? draws.hits / draws.n : null;

  const setFamily = (f: Family) => {
    setFam(f);
    setDraws({ n: 0, hits: 0, k: draws.k });
  };

  const message = (() => {
    if (fam === 'fixed') return `Con una sola función hay ${stats.over} pares de ${stats.pairs} que colisionan con probabilidad 1: todas las claves congruentes módulo $m$. Quien conozca la función los elige y gana siempre.`;
    if (fam === 'noshift') return stats.over > 0 ? `Sin el término $b$ la familia no es universal: ${stats.over} pares superan $1/m$ (el peor, ${stats.max.toFixed(3)}). La probabilidad de $(x, y)$ solo depende del cociente $y x^{-1} \\bmod p$, y por eso los pares malos se alinean en las rectas $y \\equiv c\\,x \\pmod p$ del mapa.` : `Con estos $p$ y $m$ ningún par supera $1/m$, pero es una casualidad de los valores elegidos: con $p = 31$ y $m = 8$, por ejemplo, hay 240 pares por encima.`;
    return `Ningún par supera $1/m = ${bound.toFixed(3)}$. De hecho todos los pares colisionan con la misma probabilidad, ${stats.max.toFixed(4)}: ya no hay pares malos que un adversario pueda elegir. La holgura sale de reducir módulo $m$.`;
  })();

  /* ------------------------------ mapa de calor ------------------------------ */
  const axisW = 16;
  const cs = Math.max(6, Math.floor((W - axisW - 8) / p));
  const side = cs * p;
  const H = side + axisW + 8;
  const cells: ReactElement[] = [];
  for (let i = 0; i < p; i++) for (let j = 0; j < p; j++) {
    const q = i === j ? -1 : mat[i * p + j];
    let fill = 'var(--surface-3)';
    let op = 1;
    if (q > bound + 1e-9) {
      fill = 'var(--viz-8)';
      op = Math.min(1, 0.45 + 0.55 * Math.min(1, (q - bound) / (1 - bound)));
    } else if (q >= 0) {
      const lvl = 100 * (1 + Math.round(Math.min(1, q * m) * 5));
      fill = q === 0 ? 'var(--surface-2)' : `var(--seq-${lvl})`;
    }
    const sel = (i === x && j === y) || (i === y && j === x);
    cells.push(
      <rect
        key={`${i}-${j}`}
        x={axisW + j * cs}
        y={i * cs}
        width={cs - (cs > 9 ? 1 : 0)}
        height={cs - (cs > 9 ? 1 : 0)}
        fill={fill}
        opacity={op}
        stroke={sel ? 'var(--ink)' : undefined}
        strokeWidth={sel ? 1.8 : 0}
        onClick={() => {
          if (i !== j) {
            setPair([Math.min(i, j), Math.max(i, j)]);
            setDraws({ n: 0, hits: 0, k: draws.k });
          }
        }}
        style={{ cursor: i === j ? 'default' : 'pointer' }}
      />,
    );
  }

  /* ------------------------------ histograma ------------------------------ */
  const labels = ['0', '≤ 0.5', '≤ 0.8', '≤ 1', '≤ 1.5', '≤ 3', '> 3'];
  const hmax = Math.max(1, ...stats.bins);
  const hh = 120;
  const hw = Math.max(240, W);
  const bw = (hw - 20) / 7;

  return (
    <Widget
      layout="bottom"
      hint="Pulsa cualquier celda del mapa para elegir el par $(x, y)$. El color es la probabilidad exacta de que colisionen sobre toda la familia: azul si no supera $1/m$, rojo si la supera."
      onReset={() => {
        setFam('fixed');
        setP(31);
        setM(8);
        setPair([3, 11]);
        setDraws({ n: 0, hits: 0, k: 0 });
      }}
      controls={
        <>
          <ControlGroup title="Familia de funciones">
            <Segmented value={fam} onChange={setFamily} options={FAMS} />
            <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>
              <RichText text={`${FORMULA[fam]}${fam === 'fixed' ? '' : `, con $p = ${p}$`}`} />
            </div>
          </ControlGroup>
          <ControlGroup title="Tamaños">
            <Segmented label="Universo $\{0, \dots, p-1\}$" value={String(p) as string} onChange={(v) => { setP(Number(v)); setPair([1, Math.min(9, Number(v) - 1)]); setDraws({ n: 0, hits: 0, k: draws.k }); }} options={PS.map((q) => ({ value: String(q), label: `p = ${q}` }))} />
            <Slider label="Número de cubetas $m$" value={m} min={2} max={16} step={1} onChange={(v) => { setM(v); setDraws({ n: 0, hits: 0, k: draws.k }); }} format={(v) => String(v)} />
          </ControlGroup>
          <ControlGroup title="Sorteos">
            <Button onClick={() => draw(200)}>Sortear 200 funciones</Button>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={`Pr[h(${x}) = h(${y})] exacta`} value={exact.toFixed(4)} emphasis color={exact > bound + 1e-9 ? 'var(--viz-8)' : undefined} />
          <Readout label="Cota universal $1/m$" value={bound.toFixed(4)} />
          <Readout label="Pares que superan $1/m$" value={`${stats.over} de ${stats.pairs}`} emphasis color={stats.over > 0 ? 'var(--viz-8)' : 'var(--viz-3)'} />
          <Readout label="Peor par de la familia" value={stats.max.toFixed(4)} />
          <Readout label={`Frecuencia en ${draws.n} sorteos`} value={emp === null ? 'sin sortear' : emp.toFixed(4)} />
          <Callout tone={stats.over > 0 ? 'warn' : 'good'}>
            <RichText text={message} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '0.6rem 1rem', alignItems: 'start', minWidth: 0 }}>
        <div ref={refS} style={{ minWidth: 0 }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', fontWeight: 600, padding: '0 0.1rem 0.25rem' }}>
            <RichText text="Probabilidad de colisión de cada par de claves" />
          </div>
          <svg width={W} height={H} role="img" aria-label="Mapa de calor de la probabilidad de colisión de cada par" style={{ display: 'block', background: 'var(--surface-2)', borderRadius: 6 }}>
            <text x={r2(axisW + side / 2)} y={side + 14} textAnchor="middle" fontSize={10} fill="var(--ink-3)">
              clave y
            </text>
            <text x={9} y={r2(side / 2)} textAnchor="middle" fontSize={10} fill="var(--ink-3)" transform={`rotate(-90 9 ${r2(side / 2)})`}>
              clave x
            </text>
            {cells}
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', fontWeight: 600, padding: '0 0.1rem 0.25rem' }}>
            <RichText text="Cuántos pares hay con cada razón $\Pr / (1/m)$" />
          </div>
          <svg width="100%" viewBox={`0 0 ${hw} ${hh + 44}`} role="img" aria-label="Histograma de la razón entre la probabilidad de colisión y 1/m" style={{ display: 'block', background: 'var(--surface-2)', borderRadius: 6 }}>
            {stats.bins.map((c, b) => {
              const h = c > 0 ? Math.max(2, (c / hmax) * hh) : 0;
              return (
                <g key={b}>
                  <rect x={r2(10 + b * bw + 3)} y={r2(hh + 14 - h)} width={r2(bw - 6)} height={r2(h)} rx={2} fill={b >= 4 ? 'var(--viz-8)' : 'var(--viz-1)'} opacity={0.9} />
                  {c > 0 && (
                    <text x={r2(10 + b * bw + bw / 2)} y={r2(hh + 10 - h)} textAnchor="middle" fontSize={10} fill="var(--ink-2)">
                      {c}
                    </text>
                  )}
                  <text x={r2(10 + b * bw + bw / 2)} y={hh + 30} textAnchor="middle" fontSize={10} fill="var(--ink-3)">
                    {labels[b]}
                  </text>
                </g>
              );
            })}
          </svg>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', padding: '0.25rem 0.1rem 0' }}>
            <RichText text="Universal significa que todo el histograma queda en azul: ninguna razón por encima de $1$." />
          </div>
        </div>
      </div>
    </Widget>
  );
}


export default function UniversalPairs({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <UniversalPairsEnglish /> : <UniversalPairsSpanish />;
}
