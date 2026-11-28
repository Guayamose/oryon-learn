import { useMemo, useState, type KeyboardEvent } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Segmented, Slider, Toggle, Button, Readout, Callout, RichText, Tex, Legend, useWidth, r2, rng } from '@/widgets/kit';
import { divisorsOf, factorize, gcd, posetFrom, linearExtensionCounter, availableAfter, longestChain, maxAntichain, chainPartition } from './lib';

/*
  Diagramas de Hasse y extensiones lineales.
  Pregunta: ¿qué información guarda un diagrama de Hasse, de cuántas formas se puede aplanar un orden parcial en una
  fila, y qué miden la altura y la anchura?
  El orden es la divisibilidad sobre los divisores de n. Modo «Extensión lineal»: el lector retira minimales uno a uno
  y el contador dice cuántas extensiones son compatibles con lo que lleva. Modo «Cadenas»: cadena más larga,
  anticadena máxima y partición de Dilworth. Modo «Supremo e ínfimo»: dos elementos, sus cotas comunes, mcd y mcm.
*/

type Mode = 'ext' | 'chains' | 'lattice';

const C_AVAIL = 'var(--accent)';
const C_CHAIN = 'var(--viz-2)';
const C_ANTI = 'var(--viz-3)';
const C_MEET = 'var(--viz-3)';
const C_JOIN = 'var(--viz-2)';
const CHAIN_COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-5)', 'var(--viz-4)', 'var(--viz-6)', 'var(--viz-8)'];

const N0 = 30;
const PLACED0 = [0, 2]; // 1 y 3 ya colocados: quedan 2 y 5 como minimales
const lcm = (a: number, b: number) => (a / gcd(a, b)) * b;

/** Interactivo 2 de m01-l06: el orden de divisibilidad, su diagrama de Hasse y sus extensiones lineales. */
export default function HasseDivisors({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [n, setN] = useState(N0);
  const [mode, setMode] = useState<Mode>('ext');
  const [placed, setPlaced] = useState<number[]>(PLACED0);
  const [msg, setMsg] = useState<string | null>(null);
  const [dilworth, setDilworth] = useState(false);
  const [sel, setSel] = useState<number[]>([4, 5]); // 6 y 10 en los divisores de 30
  const [seed, setSeed] = useState(7);
  const [ref, w] = useWidth<HTMLDivElement>(520, 280);

  const D = useMemo(() => divisorsOf(n), [n]);
  const k = D.length;
  const P = useMemo(() => posetFrom(k, (i, j) => D[j] % D[i] === 0), [D, k]);
  const ext = useMemo(() => linearExtensionCounter(P), [P]);
  const order = useMemo(() => Array.from({ length: k }, (_, i) => i), [k]);
  const chain = useMemo(() => longestChain(P, order), [P, order]);
  const anti = useMemo(() => maxAntichain(P), [P]);
  const parts = useMemo(() => chainPartition(P), [P]);
  const fac = useMemo(() => factorize(n), [n]);

  const mask = placed.reduce((m, i) => m | (1 << i), 0);
  const avail = availableAfter(P, mask);
  const total = ext(0);
  const compat = ext(mask);

  /* ------------------------------ geometría ------------------------------ */
  const exps = (d: number) => fac.map(([p]) => {
    let e = 0;
    while (d % p === 0) {
      d /= p;
      e++;
    }
    return e;
  });
  const dirs = fac.length === 1 ? [0] : fac.length === 2 ? [-1, 1] : [-1, 0.25, 1];
  const level = D.map((d) => exps(d).reduce((a, b) => a + b, 0));
  const L = Math.max(...level) + 1;
  const proj = D.map((d) => exps(d).reduce((s, e, i) => s + e * dirs[i], 0));
  // separación mínima dentro de cada nivel (en unidades del dibujo)
  const xs = proj.slice();
  for (let lv = 0; lv < L; lv++) {
    const ids = order.filter((i) => level[i] === lv).sort((a, b) => xs[a] - xs[b]);
    for (let t = 1; t < ids.length; t++) if (xs[ids[t]] - xs[ids[t - 1]] < 0.7) xs[ids[t]] = xs[ids[t - 1]] + 0.7;
    // recentra el nivel para no desplazar el dibujo hacia la derecha
    if (ids.length > 1) {
      const shift = (proj[ids[0]] + proj[ids[ids.length - 1]] - xs[ids[0]] - xs[ids[ids.length - 1]]) / 2;
      for (const i of ids) xs[i] += shift;
    }
  }
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const nodeR = 16;
  const margin = nodeR + 12;
  const unit = maxX > minX ? Math.min(78, (w - 2 * margin) / (maxX - minX)) : 0;
  const rowH = L <= 4 ? 78 : L <= 5 ? 66 : 56;
  const H = 2 * margin + (L - 1) * rowH;
  const px = (i: number) => r2(w / 2 + (xs[i] - (minX + maxX) / 2) * unit);
  const py = (i: number) => r2(H - margin - level[i] * rowH);

  /* ------------------------------ acciones ------------------------------ */
  const changeN = (v: number) => {
    setN(v);
    setPlaced([]);
    setMsg(null);
    const Dv = divisorsOf(v);
    setSel(Dv.length >= 3 ? [1, Dv.length - 2] : [0, Dv.length - 1]);
  };
  const clickNode = (i: number) => {
    if (mode === 'ext') {
      if (mask & (1 << i)) {
        setMsg(`$${D[i]}$ ya está colocado.`);
        return;
      }
      if (!avail.includes(i)) {
        const pending = order.filter((j) => P.below[i] & (1 << j) && !(mask & (1 << j)));
        const top = pending[pending.length - 1];
        setMsg(en ? `Not yet: $${D[top]}$ divides $${D[i]}$ and has not been placed. Only a minimal remaining element can be removed.` : `Todavía no: $${D[top]}$ divide a $${D[i]}$ y no está colocado. Solo se puede retirar un minimal de lo que queda.`);
        return;
      }
      setPlaced([...placed, i]);
      setMsg(null);
    } else if (mode === 'lattice') {
      setSel((s) => (s.includes(i) ? s : [s[s.length - 1], i]));
    }
  };
  const randomStep = (pl: number[], r: () => number) => {
    const m = pl.reduce((a, i) => a | (1 << i), 0);
    const av = availableAfter(P, m);
    if (!av.length) return pl;
    // muestreo uniforme: cada minimal con probabilidad proporcional a sus completaciones
    const weights = av.map((i) => ext(m | (1 << i)));
    let u = r() * weights.reduce((a, b) => a + b, 0);
    for (let t = 0; t < av.length; t++) {
      u -= weights[t];
      if (u < 0) return [...pl, av[t]];
    }
    return [...pl, av[av.length - 1]];
  };
  const completeRandom = () => {
    const g = rng(seed);
    let pl = placed;
    while (pl.length < k) pl = randomStep(pl, g.uniform);
    setPlaced(pl);
    setSeed((s) => s + 1);
    setMsg(null);
  };

  const onKey = (i: number) => (ev: KeyboardEvent) => {
    if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault();
      clickNode(i);
    }
  };

  /* ------------------------------ estado por modo ------------------------------ */
  const [a, b] = sel.map((i) => Math.min(i, k - 1));
  const meet = D.indexOf(gcd(D[a], D[b]));
  const join = D.indexOf(lcm(D[a], D[b]));
  const isLower = (i: number) => D[a] % D[i] === 0 && D[b] % D[i] === 0;
  const isUpper = (i: number) => D[i] % D[a] === 0 && D[i] % D[b] === 0;
  const chainSet = new Set(chain);
  const antiSet = new Set(anti);
  const chainOf = new Map<number, number>();
  parts.forEach((c, ci) => c.forEach((x) => chainOf.set(x, ci)));
  const chainEdges = new Set(chain.slice(1).map((x, t) => `${chain[t]}-${x}`));

  const nodeStyle = (i: number) => {
    let fill = 'var(--surface)';
    let fillOp = 1;
    let stroke = 'var(--ink-2)';
    let sw = 1.5;
    let ink = 'var(--ink)';
    if (mode === 'ext') {
      if (mask & (1 << i)) {
        fill = 'var(--surface-3)';
        stroke = 'var(--line-strong)';
        ink = 'var(--ink-3)';
      } else if (avail.includes(i)) {
        fill = C_AVAIL;
        fillOp = 0.16;
        stroke = C_AVAIL;
        sw = 2.6;
      }
    } else if (mode === 'chains') {
      if (dilworth) {
        const c = CHAIN_COLORS[(chainOf.get(i) ?? 0) % CHAIN_COLORS.length];
        fill = c;
        fillOp = 0.22;
        stroke = c;
        sw = 2.2;
      } else {
        if (antiSet.has(i)) {
          fill = C_ANTI;
          fillOp = 0.3;
          stroke = C_ANTI;
          sw = 2.4;
        }
        if (chainSet.has(i)) {
          stroke = C_CHAIN;
          sw = 2.6;
        }
      }
    } else {
      if (isLower(i)) {
        fill = C_MEET;
        fillOp = 0.18;
      }
      if (isUpper(i)) {
        fill = C_JOIN;
        fillOp = 0.18;
      }
      if (i === a || i === b) {
        stroke = 'var(--ink)';
        sw = 2.6;
      }
      if (i === meet) {
        stroke = C_MEET;
        sw = 3;
      }
      if (i === join) {
        stroke = C_JOIN;
        sw = 3;
      }
    }
    return { fill, fillOp, stroke, sw, ink };
  };

  const done = placed.length === k;
  const fmtBig = (x: number) => x.toLocaleString(en ? 'en-US' : 'es-ES');

  return (
    <Widget
      locale={locale}
      hint={
        en ? (mode === 'ext' ? 'Select a highlighted element (minimal among those remaining) to place it next in the row.' : mode === 'lattice' ? 'Select two elements to see their common bounds, infimum and supremum.' : 'Adjust $n$ and compare the height and width of the order.') : mode === 'ext'
          ? 'Pulsa un elemento resaltado (un minimal de lo que queda) para ponerlo el siguiente en la fila.'
          : mode === 'lattice'
            ? 'Pulsa dos elementos para ver sus cotas comunes, su ínfimo y su supremo.'
            : 'Mueve $n$ y compara la altura y la anchura del orden.'
      }
      onReset={() => {
        setN(N0);
        setMode('ext');
        setPlaced(PLACED0);
        setMsg(null);
        setDilworth(false);
        setSel([4, 5]);
        setSeed(7);
      }}
      controls={
        <>
          <Slider label="$n$" value={n} min={2} max={120} step={1} onChange={changeN} />
          <Segmented
            label={en ? 'Mode' : 'Modo'}
            value={mode}
            onChange={(m) => {
              setMode(m);
              setMsg(null);
            }}
            options={[
              { value: 'ext', label: en ? 'Extension' : 'Extensión' },
              { value: 'chains', label: en ? 'Chains' : 'Cadenas' },
              { value: 'lattice', label: en ? 'Sup and inf' : 'Sup e inf' },
            ]}
          />
          {mode === 'ext' && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
              <Button onClick={() => { setPlaced(placed.slice(0, -1)); setMsg(null); }} disabled={!placed.length}>
                {en ? 'Undo' : 'Deshacer'}
              </Button>
              <Button onClick={() => { setPlaced([]); setMsg(null); }} disabled={!placed.length}>
                {en ? 'Clear' : 'Vaciar'}
              </Button>
              <Button onClick={completeRandom} disabled={done} variant="primary">
                {en ? 'Complete randomly' : 'Completar al azar'}
              </Button>
            </div>
          )}
          {mode === 'chains' && <Toggle label={en ? 'Chain partition (Dilworth)' : 'Partición en cadenas (Dilworth)'} checked={dilworth} onChange={setDilworth} />}
        </>
      }
      readouts={
        mode === 'ext' ? (
          <>
            <Readout label={en ? 'Divisors of $n$' : 'Divisores de $n$'} value={`${k}`} />
            <Readout label={en ? 'Linear extensions $e(P)$' : 'Extensiones lineales $e(P)$'} value={fmtBig(total)} emphasis />
            <Readout label={en ? 'Compatible with your prefix' : 'Compatibles con tu prefijo'} value={fmtBig(compat)} color={C_AVAIL} />
            <Readout label={en ? 'Available minimal elements' : 'Minimales disponibles'} value={`${avail.length}`} />
            <Callout tone={msg ? 'warn' : done ? 'good' : 'info'}>
              <RichText
                text={
                  msg ??
                  (en ? (done
                    ? `Complete linear extension: a total order respecting divisibility. This is one of ${fmtBig(total)}.`
                    : placed.length === 0 ? `Only $1$ is minimal: it divides every element. Each subsequent choice distributes the ${fmtBig(total)} extensions among the available minimal elements.`
                      : `You have fixed ${placed.length} of ${k}. The ${fmtBig(compat)} ways to finish are distributed as follows: ${avail.map((i) => `$${D[i]}$ → ${fmtBig(ext(mask | (1 << i)))}`).join(', ')}.`) : done
                    ? `Extensión lineal completa: un orden total que respeta la divisibilidad. Es una de las ${fmtBig(total)}.`
                    : placed.length === 0
                      ? `Solo $1$ es minimal: divide a todos. Cada elección posterior reparte las ${fmtBig(total)} extensiones entre los minimales disponibles.`
                      : `Has fijado ${placed.length} de ${k}. Las ${fmtBig(compat)} formas de terminar se reparten así: ${avail.map((i) => `$${D[i]}$ → ${fmtBig(ext(mask | (1 << i)))}`).join(', ')}.`)
                }
              />
            </Callout>
          </>
        ) : mode === 'chains' ? (
          <>
            <Readout label={en ? 'Height (longest chain)' : 'Altura (cadena más larga)'} value={`${chain.length}`} color={C_CHAIN} emphasis />
            <Readout label={en ? 'Width (maximum antichain)' : 'Anchura (anticadena máxima)'} value={`${anti.length}`} color={C_ANTI} emphasis />
            {dilworth && <Readout label={en ? 'Chains in the partition' : 'Cadenas en la partición'} value={`${parts.length}`} />}
            <Callout tone="info">
              <RichText
                text={
                  en ? (dilworth
                    ? `Dilworth: ${parts.length} chains cover all ${k} elements and no partition uses fewer, because each chain contains at most one element of the antichain of size ${anti.length}.`
                    : `Chain: $${chain.map((i) => D[i]).join(' \\mid ')}$. Antichain: $\\{${anti.map((i) => D[i]).join(', ')}\\}$, no element divides another. The rows in the diagram are also antichains: there are ${L} rows and ${chain.length} elements in the longest chain.`) : dilworth
                    ? `Dilworth: ${parts.length} cadenas cubren los ${k} elementos y ninguna partición usa menos, porque cada cadena contiene como mucho un elemento de la anticadena de tamaño ${anti.length}.`
                    : `Cadena: $${chain.map((i) => D[i]).join(' \\mid ')}$. Anticadena: $\\{${anti.map((i) => D[i]).join(', ')}\\}$, ninguno divide a otro. Las filas del dibujo también son anticadenas: hay ${L} filas y ${chain.length} elementos en la cadena más larga.`
                }
              />
            </Callout>
          </>
        ) : (
          <>
            <Readout label={`${en ? 'Infimum' : 'Ínfimo'} $${D[a]} \\wedge ${D[b]}$`} value={`${en ? 'gcd' : 'mcd'} = ${D[meet]}`} color={C_MEET} emphasis />
            <Readout label={`${en ? 'Supremum' : 'Supremo'} $${D[a]} \\vee ${D[b]}$`} value={`${en ? 'lcm' : 'mcm'} = ${D[join]}`} color={C_JOIN} emphasis />
            <Callout tone="info">
              <RichText
                text={en ? `Common lower bounds: $\\{${order.filter(isLower).map((i) => D[i]).join(', ')}\\}$, with greatest $${D[meet]}$. Common upper bounds: $\\{${order.filter(isUpper).map((i) => D[i]).join(', ')}\\}$, with least $${D[join]}$. These always exist among the divisors of $n$: it is a lattice.` : `Cotas inferiores comunes: $\\{${order.filter(isLower).map((i) => D[i]).join(', ')}\\}$, y la mayor es $${D[meet]}$. Cotas superiores comunes: $\\{${order.filter(isUpper).map((i) => D[i]).join(', ')}\\}$, y la menor es $${D[join]}$. Siempre existen dentro de los divisores de $n$: es un retículo.`}
              />
            </Callout>
          </>
        )
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ textAlign: 'center', fontSize: 'var(--text-sm)', color: 'var(--ink-2)', marginBottom: '0.2rem' }}>
          <Tex>{`${n} = ${fac.map(([p, e]) => (e > 1 ? `${p}^{${e}}` : `${p}`)).join(' \\cdot ') || '1'}`}</Tex>
        </div>
        <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="group" aria-label={en ? `Hasse diagram of the divisors of ${n}` : `Diagrama de Hasse de los divisores de ${n}`} style={{ display: 'block' }}>
          {P.covers.map(([i, j]) => {
            const hot = mode === 'chains' && !dilworth && chainEdges.has(`${i}-${j}`);
            return <line key={`e${i}-${j}`} x1={px(i)} y1={py(i)} x2={px(j)} y2={py(j)} stroke={hot ? C_CHAIN : 'var(--line-strong)'} strokeWidth={hot ? 3.2 : 1.4} />;
          })}
          {mode === 'chains' &&
            dilworth &&
            parts.map((c, ci) =>
              c.slice(1).map((x, t) => (
                <line key={`d${ci}-${t}`} x1={px(c[t])} y1={py(c[t])} x2={px(x)} y2={py(x)} stroke={CHAIN_COLORS[ci % CHAIN_COLORS.length]} strokeWidth={4} strokeOpacity={0.75} strokeLinecap="round" />
              )),
            )}
          {order.map((i) => {
            const s = nodeStyle(i);
            const pos = placed.indexOf(i);
            const clickable = mode === 'ext' || mode === 'lattice';
            return (
              <g
                key={`n${i}`}
                role={clickable ? 'button' : undefined}
                tabIndex={clickable ? 0 : undefined}
                aria-label={`${D[i]}`}
                onClick={() => clickNode(i)}
                onKeyDown={onKey(i)}
                style={{ cursor: clickable ? 'pointer' : 'default', outline: 'none' }}
              >
                <circle cx={px(i)} cy={py(i)} r={nodeR + 6} fill="transparent" />
                <circle cx={px(i)} cy={py(i)} r={nodeR} fill="var(--surface)" />
                <circle cx={px(i)} cy={py(i)} r={nodeR} fill={s.fill} fillOpacity={s.fillOp} stroke={s.stroke} strokeWidth={s.sw} />
                <text x={px(i)} y={py(i)} textAnchor="middle" dominantBaseline="central" fontSize={D[i] >= 100 ? 11 : 13} fontWeight={600} fill={s.ink} style={{ pointerEvents: 'none' }}>
                  {D[i]}
                </text>
                {mode === 'ext' && pos >= 0 && (
                  <g style={{ pointerEvents: 'none' }}>
                    <circle cx={r2(px(i) + nodeR * 0.85)} cy={r2(py(i) - nodeR * 0.85)} r={8} fill="var(--ink-2)" />
                    <text x={r2(px(i) + nodeR * 0.85)} y={r2(py(i) - nodeR * 0.85)} textAnchor="middle" dominantBaseline="central" fontSize={9.5} fontWeight={700} fill="var(--surface)">
                      {pos + 1}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
        {mode === 'ext' && (
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.25rem', padding: '0.5rem 0.25rem 0', minHeight: '2rem', fontSize: 'var(--text-sm)' }}>
            <span style={{ color: 'var(--ink-3)', fontSize: 'var(--text-xs)', marginRight: '0.2rem' }}>{en ? 'Your row:' : 'Tu fila:'}</span>
            {placed.length === 0 && <span style={{ color: 'var(--ink-3)' }}>{en ? 'empty' : 'vacía'}</span>}
            {placed.map((i, t) => (
              <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                {t > 0 && <span style={{ color: 'var(--ink-3)' }}>&lt;</span>}
                <span style={{ padding: '0.05rem 0.45rem', borderRadius: 'var(--r-pill)', border: '1px solid var(--line-strong)', background: 'var(--surface-2)', fontVariantNumeric: 'tabular-nums' }}>{D[i]}</span>
              </span>
            ))}
          </div>
        )}
        <div style={{ padding: '0.35rem 0.25rem 0' }}>
          <Legend
            items={
              mode === 'ext'
                ? [
                    { label: en ? 'available minimal element' : 'minimal disponible', color: C_AVAIL, kind: 'dot' },
                    { label: en ? 'already placed (with position)' : 'ya colocado (con su posición)', color: 'var(--ink-3)', kind: 'dot' },
                  ]
                : mode === 'chains'
                  ? dilworth
                    ? [{ label: en ? 'one chain per color' : 'una cadena por color', color: 'var(--viz-1)', kind: 'line' }]
                    : [
                        { label: en ? 'longest chain' : 'cadena más larga', color: C_CHAIN, kind: 'line' },
                        { label: en ? 'maximum antichain' : 'anticadena máxima', color: C_ANTI, kind: 'dot' },
                      ]
                  : [
                      { label: en ? 'common lower bounds and their greatest (gcd)' : 'cotas inferiores comunes y su máximo (mcd)', color: C_MEET, kind: 'dot' },
                      { label: en ? 'common upper bounds and their least (lcm)' : 'cotas superiores comunes y su mínimo (mcm)', color: C_JOIN, kind: 'dot' },
                    ]
            }
          />
        </div>
      </div>
    </Widget>
  );
}
