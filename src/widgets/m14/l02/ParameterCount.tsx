import { useMemo, useState } from 'react';
import { Widget, Slider, Select, Readout, Callout, Legend, RichText, useNarrow, useWidth, r2, fmtCount, num, ROLE } from '@/widgets/kit';
import { ASIA, countParams, independenceSet, sub, type Parents } from './lib';
import { Edge, nodeFont, type P2 } from './parts';

/*
  Interactivo 3 de m14-l02: cuántos parámetros cuesta cada arista.
  Pregunta: ¿qué compra y qué cuesta cada flecha?
  n variables binarias en un orden fijo; el lector añade o quita aristas i → j (i < j) en una matriz de padres. Salen:
  los parámetros libres de la factorización (suma de 2^{|pa|}), los de la tabla completa (2^n − 1) y el número de
  independencias condicionales que el grafo implica (ternas (x, y | Z) d-separadas, de las C(n,2)·2^{n−2} posibles).
  Al cambiar una arista se enseñan las independencias que se ganan o se pierden. Todo se calcula exactamente.
*/

type PresetKey = 'empty' | 'chain' | 'bayes' | 'collider' | 'full' | 'asia';
const PRESET_LABEL: Record<PresetKey, string> = {
  empty: 'Sin aristas (todo independiente)',
  chain: 'Cadena',
  bayes: 'Naive Bayes: $X_1$ padre de todos',
  collider: 'Colisionador: todos padres del último',
  full: 'Todas las aristas (tabla completa)',
  asia: 'Red Asia (8 nodos)',
};

const key = (i: number, j: number) => `${i}>${j}`;

function presetEdges(k: PresetKey, n: number): Set<string> {
  const s = new Set<string>();
  if (k === 'chain') for (let j = 1; j < n; j++) s.add(key(j - 1, j));
  if (k === 'bayes') for (let j = 1; j < n; j++) s.add(key(0, j));
  if (k === 'collider') for (let i = 0; i < n - 1; i++) s.add(key(i, n - 1));
  if (k === 'full') for (let j = 1; j < n; j++) for (let i = 0; i < j; i++) s.add(key(i, j));
  if (k === 'asia') ASIA.parents.forEach((ps, j) => ps.forEach((i) => s.add(key(i, j))));
  return s;
}

const parentsOf = (edges: Set<string>, n: number): Parents => {
  const P: Parents = Array.from({ length: n }, () => []);
  [...edges].forEach((e) => {
    const [i, j] = e.split('>').map(Number);
    if (i < n && j < n) P[j].push(i);
  });
  P.forEach((p) => p.sort((a, b) => a - b));
  return P;
};

interface Change {
  add: boolean;
  i: number;
  j: number;
  dParams: number;
  delta: number;
  examples: string[];
}

export default function ParameterCount() {
  const [n, setN] = useState(6);
  const [edges, setEdges] = useState<Set<string>>(() => presetEdges('chain', 6));
  const [asiaNames, setAsiaNames] = useState(false);
  const [preset, setPreset] = useState<string>('chain');
  const [change, setChange] = useState<Change | null>(null);
  const narrow = useNarrow();
  const [ref, width] = useWidth<HTMLDivElement>(560);

  const parents = useMemo(() => parentsOf(edges, n), [edges, n]);
  const indep = useMemo(() => independenceSet(parents), [parents]);
  const params = countParams(parents);
  const full = 2 ** n - 1;
  const maxIn = Math.max(0, ...parents.map((p) => p.length));
  const label = (i: number) => (asiaNames ? ASIA.labels[i] : `X${sub(i + 1)}`);

  const toggle = (i: number, j: number) => {
    const before = indep.set;
    const next = new Set(edges);
    const add = !next.has(key(i, j));
    if (add) next.add(key(i, j));
    else next.delete(key(i, j));
    const after = independenceSet(parentsOf(next, n)).set;
    const diff = [...(add ? before : after)].filter((k) => !(add ? after : before).has(k));
    const pretty = diff
      .map((k) => {
        const [x, y, z] = k.split(',');
        return { x: Number(x), y: Number(y), z: z === '' ? [] : z.split('.').map(Number) };
      })
      .sort((a, b) => a.z.length - b.z.length || a.x - b.x || a.y - b.y)
      .slice(0, 3)
      .map((t) => `${label(t.x)} ⫫ ${label(t.y)} | ${t.z.length ? t.z.map(label).join(', ') : '∅'}`);
    setChange({ add, i, j, dParams: (add ? 1 : -1) * 2 ** parents[j].length / (add ? 1 : 2), delta: diff.length, examples: pretty });
    setEdges(next);
    setPreset('');
  };

  const applyPreset = (k: string) => {
    const nn = k === 'asia' ? 8 : n;
    setN(nn);
    setAsiaNames(k === 'asia');
    setEdges(presetEdges(k as PresetKey, nn));
    setPreset(k);
    setChange(null);
  };

  const changeN = (v: number) => {
    setN(v);
    setAsiaNames(false);
    setEdges((e) => new Set([...e].filter((s) => s.split('>').map(Number).every((q) => q < v))));
    setPreset('');
    setChange(null);
  };

  // geometría: grafo en círculo y matriz de padres
  const W = Math.max(width, 260);
  const wide = !narrow && W >= 520;
  const colW = wide ? Math.floor((W - 12) / 2) : W;
  const gH = Math.round(Math.min(colW, 300));
  const rad = Math.min(colW, gH) / 2 - 32;
  const cx = colW / 2;
  const cy = gH / 2;
  const NR = asiaNames ? 18 : 16;
  const pos: P2[] = Array.from({ length: n }, (_, i) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
    return [r2(cx + rad * Math.cos(a)), r2(cy + rad * Math.sin(a))];
  });
  const cs = Math.min(30, Math.floor((colW - 120) / n));
  const mx = 40;
  const my = 30;
  const mH = my + n * cs + 22;

  const ratio = full / params;

  return (
    <Widget
      onReset={() => {
        setN(6);
        setAsiaNames(false);
        setEdges(presetEdges('chain', 6));
        setPreset('chain');
        setChange(null);
      }}
      hint="Haz clic en una celda del triángulo inferior de la matriz para añadir o quitar una arista (fila = hijo, columna = padre). Los nodos están en orden topológico."
      controls={
        <>
          <Slider label="Variables binarias, $n$" value={n} min={4} max={8} step={1} onChange={changeN} format={(v) => String(v)} />
          <Select label="Estructuras de partida" value={preset} onChange={applyPreset} options={[...(preset === '' ? [{ value: '', label: 'Estructura propia' }] : []), ...(Object.keys(PRESET_LABEL) as PresetKey[]).map((k) => ({ value: k as string, label: PRESET_LABEL[k].replace(/\$X_1\$/, 'X₁') }))]} />
        </>
      }
      readouts={
        <>
          <Readout label="Parámetros de la red, $\sum_i 2^{|\mathrm{pa}_i|}$" value={fmtCount(params)} emphasis color={ROLE.e1} />
          <Readout label="Tabla completa, $2^n - 1$" value={fmtCount(full)} color={ROLE.u} />
          <Readout label="Cociente tabla / red" value={`${num(ratio, ratio >= 10 ? 1 : 2)}×`} />
          <Readout label="Máximo de padres" value={String(maxIn)} />
          <Readout label="Independencias $(X \perp Y \mid Z)$ implicadas" value={`${indep.set.size} de ${indep.total}`} emphasis color={ROLE.w} />
          {change && (
            <Callout tone={change.add ? 'warn' : 'info'}>
              <RichText
                text={
                  change.add
                    ? `Añadir ${label(change.i)} → ${label(change.j)}: ${label(change.j)} pasa a tener ${parents[change.j].length} padres (cuesta ${fmtCount(2 ** (parents[change.j].length - 1))} parámetros más) y pierdes ${change.delta} independencias, por ejemplo ${change.examples.join('; ')}.`
                    : `Quitar ${label(change.i)} → ${label(change.j)}: ahorras ${fmtCount(2 ** parents[change.j].length)} parámetros y ganas ${change.delta} independencias, por ejemplo ${change.examples.join('; ')}.`
                }
              />
            </Callout>
          )}
          {params === full && (
            <Callout tone="info">
              <RichText text="Con todas las aristas, la factorización es la regla de la cadena: $\sum_i 2^{i-1} = 2^n - 1$. No se ahorra nada ni se afirma ninguna independencia." />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: wide ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr)', gap: '0.5rem' }}>
          <svg width={colW} height={gH} viewBox={`0 0 ${colW} ${gH}`} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label="Grafo de la factorización">
            {parents.map((ps, j) => ps.map((i) => <Edge key={`${i}-${j}`} a={pos[i]} b={pos[j]} ra={NR} rb={NR} color="var(--ink-3)" width={1.4} head={6} opacity={0.9} />))}
            {pos.map((p, i) => (
              <g key={i}>
                <circle cx={p[0]} cy={p[1]} r={NR} fill="var(--surface)" stroke={ROLE.u} strokeWidth={2} />
                <text x={p[0]} y={r2(p[1] + 3.5)} textAnchor="middle" fontSize={asiaNames ? 9 : 11} style={{ ...nodeFont, fill: 'var(--ink)' }}>
                  {label(i)}
                </text>
              </g>
            ))}
          </svg>
          <svg width={colW} height={mH} viewBox={`0 0 ${colW} ${mH}`} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label="Matriz de padres">
            <text x={r2(mx + (n * cs) / 2)} y={11} textAnchor="middle" fontSize={11} style={{ ...nodeFont, fill: 'var(--ink-3)', fontWeight: 500 }}>
              padre
            </text>
            {Array.from({ length: n }, (_, i) => (
              <text key={`h${i}`} x={r2(mx + i * cs + cs / 2)} y={my - 5} textAnchor="middle" fontSize={asiaNames ? 8 : 10.5} style={{ ...nodeFont, fill: 'var(--ink-2)', fontWeight: 500 }}>
                {asiaNames ? ASIA.labels[i].slice(0, 3) : `${i + 1}`}
              </text>
            ))}
            <text x={r2(mx + n * cs + 6)} y={my - 5} fontSize={10.5} style={{ ...nodeFont, fill: ROLE.e1, fontWeight: 500 }}>
              2^|pa|
            </text>
            {Array.from({ length: n }, (_, j) => (
              <g key={`r${j}`}>
                <text x={mx - 6} y={r2(my + j * cs + cs / 2 + 4)} textAnchor="end" fontSize={asiaNames ? 8 : 10.5} style={{ ...nodeFont, fill: 'var(--ink-2)', fontWeight: 500 }}>
                  {asiaNames ? ASIA.labels[j].slice(0, 4) : `${j + 1}`}
                </text>
                {Array.from({ length: n }, (_, i) => {
                  const lower = i < j;
                  const on = edges.has(key(i, j));
                  const x = mx + i * cs;
                  const y = my + j * cs;
                  return (
                    <g
                      key={i}
                      role={lower ? 'button' : undefined}
                      tabIndex={lower ? 0 : undefined}
                      aria-label={lower ? `${on ? 'Quitar' : 'Añadir'} la arista ${label(i)} a ${label(j)}` : undefined}
                      onClick={lower ? () => toggle(i, j) : undefined}
                      onKeyDown={
                        lower
                          ? (e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                toggle(i, j);
                              }
                            }
                          : undefined
                      }
                      style={{ cursor: lower ? 'pointer' : 'default', outline: 'none' }}
                    >
                      <rect x={x + 1} y={y + 1} width={cs - 2} height={cs - 2} rx={3} fill={on ? ROLE.e1 : lower ? 'var(--surface-3)' : 'transparent'} opacity={on ? 0.9 : 1} stroke={lower ? 'var(--line-strong)' : 'none'} />
                      {i === j && <rect x={x + 1} y={y + 1} width={cs - 2} height={cs - 2} rx={3} fill="none" stroke="var(--line)" strokeDasharray="2 2" />}
                    </g>
                  );
                })}
                <text x={r2(mx + n * cs + 6)} y={r2(my + j * cs + cs / 2 + 4)} fontSize={11} style={{ ...nodeFont, fill: 'var(--ink)', fontWeight: 500 }}>
                  {2 ** parents[j].length}
                </text>
              </g>
            ))}
            <text x={mx} y={mH - 6} fontSize={11} style={{ ...nodeFont, fill: 'var(--ink-3)', fontWeight: 500 }}>
              hijo (filas): total = {params}
            </text>
          </svg>
        </div>
      </div>
      <Legend
        items={[
          { label: 'arista presente (padre en la columna, hijo en la fila)', color: ROLE.e1, kind: 'area' },
          { label: 'celda libre del triángulo inferior', color: 'var(--surface-3)', kind: 'area' },
        ]}
      />
    </Widget>
  );
}
