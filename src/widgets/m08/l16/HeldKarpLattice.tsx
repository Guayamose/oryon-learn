import { useMemo, useState } from 'react';
import { Widget, Plot, Draggable, Arrow, Segment, PointMark, Button, Readout, Callout, RichText, useWidth, type Vec2 } from '@/widgets/kit';
import { px, heldKarp, hkPath, popcount, factorial, thousands } from './lib';

/*
  Interactivo 3 de m08-l16: «El retículo de Held-Karp».
  Pregunta: ¿qué es exactamente un estado (S, j) y por qué basta con 2ⁿ·n de ellos cuando hay n! recorridos?
  Arriba, las ciudades (arrastrables; un clic en el fondo añade otra). Abajo, el retículo de subconjuntos
  S ⊆ {1, ..., n−1}, por tamaño. Al elegir un subconjunto y una ciudad final j se dibuja el mejor camino que sale de 0,
  visita S y acaba en j, y en el retículo se ilumina la cadena de subconjuntos que ese camino recorre.
  Debajo, el crecimiento de 2ⁿn² frente a n! en escala logarítmica.
*/

const C_PATH = 'var(--viz-5)';
const C_IN = 'var(--viz-1)';
const C_END = 'var(--viz-2)';
const C_FACT = 'var(--viz-8)';
const C_HK = 'var(--viz-1)';
const MAXN = 8;
const MINN = 4;

const CITIES0: Vec2[] = [
  [1.2, 1.4],
  [3.6, 5.6],
  [8.6, 5.0],
  [5.4, 3.2],
  [9.0, 1.6],
  [2.0, 4.4],
  [6.6, 6.2],
];

const txt = { fontFamily: 'var(--font-sans)', fontSize: 10, fill: 'var(--ink-2)', fontVariantNumeric: 'tabular-nums' as const };
const members = (S: number, n: number) => Array.from({ length: n }, (_, i) => i).filter((i) => S & (1 << i));

export default function HeldKarpLattice({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [cities, setCities] = useState<Vec2[]>(CITIES0);
  const [sel, setSel] = useState<{ S: number; j: number } | null>(null);
  const [hoverS, setHoverS] = useState<number | null>(null);
  const [wrapRef, W] = useWidth<HTMLDivElement>(600, 300);

  const n = cities.length;
  const D = useMemo(() => cities.map((a) => cities.map((b) => Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]) * 100) / 100)), [cities]);
  const hk = useMemo(() => heldKarp(D), [D]);
  const full = hk.full;

  const valid = sel && (sel.S & 1) === 0 && sel.S < 1 << n && sel.S & (1 << sel.j) && sel.j > 0 && sel.j < n;
  const S = valid && sel ? sel.S : full;
  const j = valid && sel ? sel.j : hk.last;
  const { path, chain } = hkPath(hk, S, j);
  const isFull = S === full;
  const val = hk.dp[S * n + j];
  const chainSet = new Set(chain);

  // filas del retículo: subconjuntos de {1..n-1} por tamaño
  const rows = useMemo(() => {
    const out: number[][] = Array.from({ length: n }, () => []);
    for (let m = 2; m < 1 << n; m += 2) out[popcount(m)].push(m);
    return out;
  }, [n]);

  const pickS = (m: number) => {
    let best = Infinity;
    let arg = -1;
    for (const k of members(m, n)) {
      const v = hk.dp[m * n + k] + (m === full ? D[k][0] : 0);
      if (v < best) {
        best = v;
        arg = k;
      }
    }
    setSel({ S: m, j: arg });
  };

  // ---------- geometría del retículo ----------
  const mX = 12;
  const rowH = 30;
  const latTop = 26;
  const nRows = n - 1;
  const latH = latTop + (nRows - 1) * rowH + 30;
  const nodeXY = (m: number) => {
    const k = popcount(m);
    const row = rows[k];
    const idx = row.indexOf(m);
    const span = W - 2 * mX - 70;
    return { x: px(mX + 62 + ((idx + 0.5) * span) / row.length), y: px(latTop + (k - 1) * rowH) };
  };
  const maxRow = Math.max(...rows.map((r) => r.length));
  const nodeR = Math.max(2.6, Math.min(6.5, ((W - 2 * mX - 70) / maxRow) * 0.36));

  // ---------- gráfico de crecimiento ----------
  const chTop = latH + 26;
  const chH = 150;
  const chL = mX + 30;
  const chR = W - mX - 8;
  const N0 = 4;
  const N1 = 36;
  const Y1 = 42;
  const gx = (k: number) => px(chL + ((k - N0) / (N1 - N0)) * (chR - chL));
  const gy = (l: number) => px(chTop + chH - (Math.min(l, Y1) / Y1) * chH);
  const lf = (k: number) => Math.log10(factorial(k));
  const lh = (k: number) => k * Math.log10(2) + 2 * Math.log10(k);
  const curve = (f: (k: number) => number) => {
    const pts: string[] = [];
    for (let k = N0; k <= N1; k++) {
      const l = f(k);
      if (l > Y1) {
        // cortar en el borde superior
        const lp = f(k - 1);
        const t = (Y1 - lp) / (l - lp);
        pts.push(`${px(gx(k - 1) + t * (gx(k) - gx(k - 1)))},${gy(Y1)}`);
        break;
      }
      pts.push(`${gx(k)},${gy(l)}`);
    }
    return pts.join(' ');
  };
  const H = chTop + chH + 30;

  const ops = 2 ** n * n * n;
  const states = (n - 1) * 2 ** (n - 2);
  const tours = factorial(n - 1) / 2;

  const sLabel = (m: number) => `{${members(m, n).join(', ')}}`;
  const shownS = hoverS ?? S;

  return (
    <Widget
      hint={en ? 'Drag cities or click the map background to add one. Choose a subset in the lattice and, below, the city where the path ends.' : 'Arrastra las ciudades o pulsa en el fondo del mapa para añadir una. Elige un subconjunto en el retículo y, debajo, la ciudad en la que termina el camino.'}
      onReset={() => {
        setCities(CITIES0);
        setSel(null);
        setHoverS(null);
      }}
      controls={
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            <Button
              onClick={() => {
                if (n >= MAXN) return;
                const k = n;
                setCities([...cities, [Number((1 + ((k * 3.7) % 8)).toFixed(1)), Number((0.8 + ((k * 2.3) % 5.6)).toFixed(1))]]);
                setSel(null);
              }}
              disabled={n >= MAXN}
            >
              {en ? 'Add city' : 'Añadir ciudad'}
            </Button>
            <Button
              onClick={() => {
                if (n <= MINN) return;
                setCities(cities.slice(0, -1));
                setSel(null);
              }}
              disabled={n <= MINN}
            >
              {en ? 'Remove last' : 'Quitar la última'}
            </Button>
            <Button onClick={() => setSel(null)}>{en ? 'Full tour' : 'Recorrido completo'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Cities n' : 'Ciudades n'} value={String(n)} />
          <Readout label={en ? 'Optimal tour' : 'Ciclo óptimo'} value={hk.tour.toFixed(2)} emphasis color={C_PATH} />
          <Readout label={en ? 'States (S, j): (n−1)·2ⁿ⁻²' : 'Estados (S, j): (n−1)·2ⁿ⁻²'} value={thousands(states)} />
          <Readout label={en ? 'Held–Karp work ≈ 2ⁿn²' : 'Trabajo de Held-Karp ≈ 2ⁿn²'} value={thousands(ops)} emphasis color={C_HK} />
          <Readout label={en ? 'Distinct tours (n−1)!/2' : 'Ciclos distintos (n−1)!/2'} value={thousands(tours)} />
          <Readout label="n!" value={thousands(factorial(n))} color={C_FACT} />
          <Callout tone="info">
            <RichText text={en ? String.raw`With $n = 20$: $2^{20}\cdot 20^2 \approx 4.19\cdot 10^{8}$ operations versus $19!/2 \approx 6.08\cdot 10^{16}$ distinct tours.` : String.raw`Con $n = 20$: $2^{20}\cdot 20^2 \approx 4.19\cdot 10^{8}$ operaciones frente a $19!/2 \approx 6.08\cdot 10^{16}$ ciclos distintos.`} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <Plot
          x={[0, 10]}
          y={[0, 7]}
          height={W < 470 ? 230 : 280}
          grid={false}
          axes={false}
          ticks={false}
          ariaLabel={en ? 'City map with the best path for the selected state' : 'Mapa de ciudades con el mejor camino del estado elegido'}
          onClick={(p) => {
            if (n >= MAXN) return;
            setCities([...cities, [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]]);
            setSel(null);
          }}
        >
          {isFull && <Segment from={cities[j]} to={cities[0]} color={C_PATH} width={2} dashed opacity={0.85} />}
          {path.slice(1).map((v, t) => {
            const a = cities[path[t]];
            const b = cities[v];
            const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
            const sh = Math.min(0.32, d / 3);
            const from: Vec2 = [a[0] + ((b[0] - a[0]) / d) * sh, a[1] + ((b[1] - a[1]) / d) * sh];
            const to: Vec2 = [b[0] - ((b[0] - a[0]) / d) * sh, b[1] - ((b[1] - a[1]) / d) * sh];
            return <Arrow key={t} from={from} to={to} color={C_PATH} width={2.5} headSize={8} />;
          })}
          {cities.map((c, i) => {
            const inS = i === 0 || (S & (1 << i)) !== 0;
            return <PointMark key={`m${i}`} at={c} r={i === 0 ? 9 : 8} color={i === j ? C_END : inS ? C_IN : 'var(--ink-3)'} hollow={!inS} />;
          })}
          {cities.map((c, i) => (
            <Draggable
              key={`d${i}`}
              value={c}
              onChange={(v) => {
                const q = cities.slice();
                q[i] = [Math.min(9.8, Math.max(0.2, Math.round(v[0] * 10) / 10)), Math.min(6.8, Math.max(0.2, Math.round(v[1] * 10) / 10))];
                setCities(q);
              }}
              color={i === j ? C_END : i === 0 || S & (1 << i) ? C_IN : 'var(--ink-3)'}
              r={7}
              label={i === 0 ? (en ? '0\\ \\text{(start)}' : '0\\ \\text{(salida)}') : String(i)}
              labelOffset={[10, -11]}
              name={`${en ? 'city' : 'ciudad'} ${i}`}
            />
          ))}
        </Plot>
        <div style={{ margin: '0.35rem 0 0.2rem', fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>
          <RichText
            text={en ? `State $(S, j)$ with $S = \\{${members(S, n).join(', ')}\\}$, $j = ${j}$: the best path $${path.join(' \\to ')}$ has length $${val.toFixed(2)}$${isFull ? `; closing the tour with $d(${j}, 0) = ${D[j][0].toFixed(2)}$ yields $${(val + D[j][0]).toFixed(2)}$.` : '.'}` : `Estado $(S, j)$ con $S = \\{${members(S, n).join(', ')}\\}$, $j = ${j}$: el mejor camino $${path.join(' \\to ')}$ mide $${val.toFixed(2)}$${isFull ? `; al cerrar el ciclo con $d(${j}, 0) = ${D[j][0].toFixed(2)}$ queda $${(val + D[j][0]).toFixed(2)}$.` : '.'}`}
          />
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', margin: '0.2rem 0 0.4rem' }} role="group" aria-label={en ? 'Final city j' : 'Ciudad final j'}>
          {members(S, n).map((k) => {
            const v = hk.dp[S * n + k] + (isFull ? D[k][0] : 0);
            const on = k === j;
            return (
              <button
                key={k}
                type="button"
                onClick={() => setSel({ S, j: k })}
                style={{
                  font: 'inherit',
                  fontSize: 'var(--text-xs)',
                  fontVariantNumeric: 'tabular-nums',
                  padding: '0.15rem 0.5rem',
                  borderRadius: 999,
                  border: `1.5px solid ${on ? C_END : 'var(--line-strong)'}`,
                  background: on ? 'color-mix(in srgb, var(--viz-2) 18%, var(--surface))' : 'var(--surface)',
                  color: 'var(--ink)',
                  cursor: 'pointer',
                }}
              >
                {`j = ${k}: ${v.toFixed(2)}`}
              </button>
            );
          })}
          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', alignSelf: 'center' }}>{en ? (isFull ? '(closed tour length)' : '(path length)') : (isFull ? '(longitud del ciclo cerrado)' : '(longitud del camino)')}</span>
        </div>
        <svg width={W} height={H} role="img" aria-label={en ? 'Subset lattice and growth of 2 to the n times n squared versus n factorial' : 'Retículo de subconjuntos y crecimiento de 2 elevado a n por n cuadrado frente a n factorial'} style={{ display: 'block', maxWidth: '100%' }}>
          <text x={mX} y={12} style={{ ...txt, fontWeight: 600, fontSize: 10.5 }}>
            {en ? (W < 470 ? `Subsets S by size (${2 ** (n - 1) - 1})` : `Lattice of subsets S ⊆ {1, …, ${n - 1}} by size: ${2 ** (n - 1) - 1} subsets, ${thousands(states)} states (S, j)`) : (W < 470 ? `Subconjuntos S por tamaño (${2 ** (n - 1) - 1})` : `Retículo de subconjuntos S ⊆ {1, …, ${n - 1}} por tamaño: ${2 ** (n - 1) - 1} subconjuntos, ${thousands(states)} estados (S, j)`)}
          </text>
          {/* aristas de Hasse */}
          {rows.map((row) =>
            row.map((m) =>
              members(m, n)
                .filter((k) => k > 0)
                .map((k) => {
                  const sub = m ^ (1 << k);
                  if (sub === 0) return null;
                  const a = nodeXY(sub);
                  const b = nodeXY(m);
                  const onChain = chainSet.has(sub) && chainSet.has(m) && chain.indexOf(m) === chain.indexOf(sub) + 1;
                  return (
                    <line
                      key={`${m}-${k}`}
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke={onChain ? C_PATH : 'var(--line)'}
                      strokeWidth={onChain ? 2.6 : 0.6}
                      opacity={onChain ? 1 : n >= 8 ? 0.45 : 0.8}
                    />
                  );
                }),
            ),
          )}
          {rows.map((row, k) =>
            k === 0 ? null : (
              <text key={`r${k}`} x={mX} y={px(latTop + (k - 1) * rowH + 3.5)} style={{ ...txt, fontSize: 9.5, fill: 'var(--ink-3)' }}>
                |S| = {k}
              </text>
            ),
          )}
          {rows.map((row) =>
            row.map((m) => {
              const { x, y } = nodeXY(m);
              const on = chainSet.has(m);
              const isSel = m === S;
              return (
                <g
                  key={`s${m}`}
                  role="button"
                  tabIndex={0}
                  aria-label={`${en ? 'Subset' : 'Subconjunto'} ${sLabel(m)}`}
                  onClick={() => pickS(m)}
                  onMouseEnter={() => setHoverS(m)}
                  onMouseLeave={() => setHoverS(null)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      pickS(m);
                    }
                  }}
                  style={{ cursor: 'pointer', outline: 'none' }}
                >
                  <circle cx={x} cy={y} r={px(nodeR + 5)} fill="transparent" />
                  <circle
                    cx={x}
                    cy={y}
                    r={px(isSel ? nodeR + 1.5 : nodeR)}
                    fill={on ? 'color-mix(in srgb, var(--viz-5) 55%, var(--viz-surface))' : 'var(--viz-surface)'}
                    stroke={isSel ? C_END : on ? C_PATH : 'var(--ink-3)'}
                    strokeWidth={isSel ? 2.4 : on ? 1.8 : 1}
                  />
                  <title>{sLabel(m)}</title>
                </g>
              );
            }),
          )}
          <text x={W - mX} y={px(latH - 2)} textAnchor="end" style={{ ...txt, fontSize: 9.5, fill: 'var(--ink-3)' }}>
            {hoverS !== null ? `S = ${sLabel(shownS)}` : `${en ? 'selected' : 'elegido'}: S = ${sLabel(S)}, j = ${j}`}
          </text>

          {/* crecimiento */}
          <text x={mX} y={px(chTop - 10)} style={{ ...txt, fontWeight: 600, fontSize: 10.5 }}>
            {en ? (W < 470 ? 'Operations, log₁₀ scale' : 'Operations (log scale): brute force n! versus Held–Karp 2ⁿn²') : (W < 470 ? 'Operaciones, escala log₁₀' : 'Operaciones (escala logarítmica): fuerza bruta n! frente a Held-Karp 2ⁿn²')}
          </text>
          {[0, 10, 20, 30, 40].map((l) => (
            <g key={`gy${l}`}>
              <line x1={chL} x2={chR} y1={gy(l)} y2={gy(l)} stroke="var(--viz-grid)" strokeWidth={0.8} />
              <text x={chL - 4} y={px(gy(l) + 3.5)} textAnchor="end" style={{ ...txt, fontSize: 9 }}>
                {l === 0 ? '1' : `10${'⁰¹²³⁴⁵⁶⁷⁸⁹'[l / 10]}${'⁰'}`}
              </text>
            </g>
          ))}
          {[
            { l: 9, t: '10⁹ ≈ 1 s', at: 17 },
            { l: Math.log10(8.64e13), t: en ? '≈ 1 day' : '≈ 1 día', at: 24 },
          ].map((g) => (
            <g key={g.t}>
              <line x1={chL} x2={chR} y1={gy(g.l)} y2={gy(g.l)} stroke="var(--ink-3)" strokeDasharray="4 3" strokeWidth={0.9} />
              {/* etiquetas en un tramo donde ninguna de las dos curvas pasa por encima de la línea */}
              <text x={gx(g.at)} y={px(gy(g.l) - 3)} textAnchor="start" style={{ ...txt, fontSize: 9, fill: 'var(--ink-3)' }}>
                {g.t}
              </text>
            </g>
          ))}
          {[5, 10, 15, 20, 25, 30, 35].map((k) => (
            <text key={`gx${k}`} x={gx(k)} y={px(chTop + chH + 13)} textAnchor="middle" style={{ ...txt, fontSize: 9 }}>
              {k}
            </text>
          ))}
          <text x={chR} y={px(chTop + chH + 26)} textAnchor="end" style={{ ...txt, fontSize: 9, fill: 'var(--ink-3)' }}>
            n
          </text>
          <polyline points={curve(lf)} fill="none" stroke={C_FACT} strokeWidth={2} />
          <polyline points={curve(lh)} fill="none" stroke={C_HK} strokeWidth={2} />
          <text x={px(gx(18) - 6)} y={px(gy(lf(18)) - 4)} textAnchor="end" style={{ ...txt, fontSize: 10, fontWeight: 650, fill: C_FACT }}>
            n!
          </text>
          <text x={px(gx(20))} y={px(gy(lh(20)) + 15)} textAnchor="start" style={{ ...txt, fontSize: 10, fontWeight: 650, fill: C_HK }}>
            2ⁿn²
          </text>
          <line x1={gx(n)} x2={gx(n)} y1={chTop} y2={px(chTop + chH)} stroke={C_END} strokeWidth={1.4} />
          <circle cx={gx(n)} cy={gy(lf(n))} r={3.5} fill={C_FACT} />
          <circle cx={gx(n)} cy={gy(lh(n))} r={3.5} fill={C_HK} />
          <text x={px(gx(n) + 5)} y={px(chTop + 10)} style={{ ...txt, fontSize: 9.5, fill: C_END, fontWeight: 650 }}>
            n = {n}
          </text>
        </svg>
      </div>
    </Widget>
  );
}
