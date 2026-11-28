import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Readout, Legend, Callout, RichText, ControlGroup, useWidth, useNarrow, r2 } from '@/widgets/kit';
import { sci } from './lib';

/*
  Interactivo 2 de m09-l01: la recta real de una coma flotante de juguete.
  Pregunta: ¿cómo están repartidos los números de un formato de coma flotante y qué error comete el redondeo?
  Formato tipo IEEE con 1 bit de signo, w de exponente (sesgo 2^(w−1) − 1, exponente todo a unos reservado) y m de
  fracción, es decir, precisión p = m + 1. Arriba, todos los valores positivos en [0, X] con zoom: el espaciado es
  constante en cada binada [2^e, 2^(e+1)) y se duplica en la siguiente; los subnormales rellenan [0, 2^emin) con el
  espaciado de la primera binada. Sin subnormales (flush-to-zero) queda un agujero alrededor de 0 mayor que el
  espaciado cerca de 1. Abajo, el error relativo real |fl(x) − x|/|x| del redondeo al más cercano (empate al par),
  en escala logarítmica en los dos ejes, frente a la unidad de redondeo u = 2^−p: por debajo de u en todo el rango
  normal y por encima en la zona subnormal. Todo se calcula exactamente a partir de la definición del formato.
*/

const C_SUB = 'var(--viz-2)';
const C_B0 = 'var(--viz-1)';
const C_B1 = 'var(--viz-3)';
const C_ERR = 'var(--viz-5)';
const C_X = 'var(--viz-8)';

interface Toy {
  w: number;
  m: number;
  sub: boolean;
  bias: number;
  emin: number;
  emax: number;
  max: number;
  /** valores positivos ordenados (sin el 0) con su binada (−1 = subnormal) */
  vals: { v: number; e: number }[];
}

function makeToy(w: number, m: number, sub: boolean): Toy {
  const bias = 2 ** (w - 1) - 1;
  const emin = 1 - bias;
  const emax = 2 ** w - 2 - bias;
  const vals: { v: number; e: number }[] = [];
  if (sub) for (let k = 1; k < 2 ** m; k++) vals.push({ v: k * 2 ** (emin - m), e: -1 });
  for (let e = emin; e <= emax; e++) for (let k = 0; k < 2 ** m; k++) vals.push({ v: (1 + k / 2 ** m) * 2 ** e, e });
  return { w, m, sub, bias, emin, emax, max: (2 - 2 ** -m) * 2 ** emax, vals };
}

/** redondeo al más cercano (empate al par) en el conjunto {0} ∪ vals; por encima del máximo devuelve ∞ */
function roundToy(x: number, t: Toy): number {
  const pts = [0, ...t.vals.map((p) => p.v)];
  if (x >= t.max + 2 ** (t.emax - t.m - 1)) return Infinity;
  if (x >= t.max) return t.max;
  let lo = 0;
  let hi = pts.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (pts[mid] <= x) lo = mid;
    else hi = mid;
  }
  const a = pts[lo];
  const b = pts[hi];
  if (x - a < b - x) return a;
  if (x - a > b - x) return b;
  // empate: gana el de patrón de bits par (último bit de la fracción a 0). Con subnormales, el índice en pts es el
  // patrón; sin ellos, el índice i ≥ 1 corresponde al patrón 2^m + i − 1. Entre 0 y 2^emin (ambos pares) se elige 0.
  const pattern = (i: number) => (t.sub || i === 0 ? i : 2 ** t.m + i - 1);
  if (!t.sub && lo === 0) return 0;
  return pattern(lo) % 2 === 0 ? a : b;
}

const DEFAULT = { w: 3, m: 3, sub: true, zoom: 2, lx: -4.4 };

export default function ToyFloatLine({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const narrow = useNarrow();
  const [ref, W] = useWidth<HTMLDivElement>(640);
  const [w, setW] = useState(DEFAULT.w);
  const [m, setM] = useState(DEFAULT.m);
  const [sub, setSub] = useState(DEFAULT.sub);
  const [zoom, setZoom] = useState(DEFAULT.zoom);
  const [lx, setLx] = useState(DEFAULT.lx);

  const t = useMemo(() => makeToy(w, m, sub), [w, m, sub]);
  const u = 2 ** -(m + 1);
  const eps = 2 ** -m;

  // zoom: la recta muestra [0, 2^z], z entre emin y emax + 1
  const zMin = t.emin;
  const zMax = t.emax + 1;
  const z = Math.min(zMax, Math.max(zMin, zoom));
  const X = 2 ** z;

  // cursor x en escala log2, entre la mitad del menor subnormal y el máximo
  const lxMin = t.emin - t.m - 1.5;
  const lxMax = Math.log2(t.max);
  const lxc = Math.min(lxMax, Math.max(lxMin, lx));
  const x = 2 ** lxc;
  const fx = roundToy(x, t);
  const relErr = Math.abs(fx - x) / x;

  // ---------- recta superior ----------
  const padL = 12;
  const padR = 14;
  const H1 = narrow ? 104 : 112;
  const innerW = Math.max(100, W - padL - padR);
  const sx = (v: number) => r2(padL + (v / X) * innerW);
  const yAxis = 62;
  const visible = t.vals.filter((p) => p.v <= X * 1.0000001);
  const pow2s: number[] = [];
  for (let e = t.emin - (sub ? t.m : 0); e <= z; e++) pow2s.push(2 ** e);
  const labelPow = pow2s.filter((v) => v >= 2 ** t.emin && v <= X);
  const shownLabels: number[] = [];
  let lastPx = sx(0) + 6; // deja sitio a la etiqueta del 0
  for (const v of [...labelPow].sort((a, b) => a - b)) {
    const p = sx(v);
    if (p - lastPx >= 34) {
      shownLabels.push(v);
      lastPx = p;
    }
  }
  // espaciado por binada visible
  const binades: { e: number; a: number; b: number; d: number }[] = [];
  if (sub) binades.push({ e: -1, a: 0, b: 2 ** t.emin, d: 2 ** (t.emin - t.m) });
  for (let e = t.emin; e <= t.emax; e++) binades.push({ e, a: 2 ** e, b: 2 ** (e + 1), d: 2 ** (e - t.m) });

  // ---------- panel inferior: error relativo ----------
  const H2 = narrow ? 170 : 190;
  const mL = 46;
  const mR = 12;
  const mT = 10;
  const mB = 30;
  const pW = Math.max(100, W - mL - mR);
  const pH = H2 - mT - mB;
  const gx0 = lxMin;
  const gx1 = lxMax + 0.15;
  const gy0 = -(m + 6);
  const gy1 = 0.4;
  const gx = (l: number) => r2(mL + ((l - gx0) / (gx1 - gx0)) * pW);
  const gy = (l: number) => r2(mT + ((gy1 - Math.max(gy0, Math.min(gy1, l))) / (gy1 - gy0)) * pH);

  const errPath = useMemo(() => {
    const pts = [0, ...t.vals.map((p) => p.v), t.max];
    const out: string[] = [];
    let first = true;
    const push = (xx: number) => {
      if (xx <= 0) return;
      const l = Math.log2(xx);
      if (l < gx0 || l > lxMax) return;
      const r = roundToy(xx, t);
      const e = Math.abs(r - xx) / xx;
      const ly = e > 0 ? Math.log2(e) : gy0 - 1;
      out.push(`${first ? 'M' : 'L'}${gx(l)},${gy(ly)}`);
      first = false;
    };
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (b <= 2 ** gx0) continue;
      const n = Math.max(12, Math.ceil(Math.log2(b / Math.max(a, 2 ** gx0)) * 24));
      const a0 = Math.max(a, 2 ** gx0);
      // muestras equiespaciadas en log2(x) (el eje de la gráfica) y los dos lados del punto medio, para que el
      // diente llegue a su altura real; ordenadas para que el trazo no vuelva atrás
      const xs: number[] = [];
      for (let j = 0; j <= n; j++) xs.push(a0 * (b / a0) ** (j / n));
      const c = (a + b) / 2;
      if (c > a0) xs.push(c * (1 - 1e-12), c * (1 + 1e-12));
      xs.sort((p, q) => p - q).forEach(push);
    }
    return out.join(' ');
  }, [t, W, narrow]); // eslint-disable-line react-hooks/exhaustive-deps

  const gapZero = sub ? 2 ** (t.emin - t.m) : 2 ** t.emin;
  const nPos = t.vals.length;
  const nFinite = 2 * nPos + 2;

  const yTicks: number[] = [];
  for (let k = 0; k >= gy0; k -= 2) yTicks.push(k);
  const xTicks: number[] = [];
  for (let k = Math.ceil(gx0); k <= Math.floor(lxMax); k++) xTicks.push(k);
  const xTickStep = Math.ceil(xTicks.length / (narrow ? 6 : 12));

  const status = !sub
    ? { tone: 'warn' as const, text: english ? `Without subnormals, there is nothing between $0$ and $2^{${t.emin}} = ${sci(2 ** t.emin)}$: the gap is $${sci(gapZero)}$, ${gapZero / eps >= 2 ? `${gapZero / eps} times` : 'more than'} the spacing $\\varepsilon = ${sci(eps)}$ near 1. A result there rounds to $0$ or $2^{${t.emin}}$, with relative error up to 100%.` : `Sin subnormales, entre $0$ y $2^{${t.emin}} = ${sci(2 ** t.emin)}$ no hay nada: el agujero mide $${sci(gapZero)}$, ${gapZero / eps >= 2 ? `${gapZero / eps} veces` : 'más que'} el espaciado $\\varepsilon = ${sci(eps)}$ junto a 1. Un resultado en esa zona se redondea a $0$ o a $2^{${t.emin}}$, con error relativo de hasta el 100 %.` }
    : null;

  return (
    <Widget
      layout="bottom"
      locale={locale}
      onReset={() => {
        setW(DEFAULT.w);
        setM(DEFAULT.m);
        setSub(DEFAULT.sub);
        setZoom(DEFAULT.zoom);
        setLx(DEFAULT.lx);
      }}
      hint={english ? 'Change the zoom and see how spacing doubles in each binade. Turn off subnormals and move $x$ left.' : 'Cambia el zoom y mira cómo se duplica el espaciado en cada binada. Desactiva los subnormales y lleva $x$ hacia la izquierda.'}
      controls={
        <>
          <ControlGroup title={english ? 'Format' : 'Formato'}>
            <Slider label={english ? 'exponent bits $w$' : 'bits de exponente $w$'} value={w} min={2} max={4} step={1} onChange={(v) => setW(v)} format={(v) => `${v} (${english ? 'bias' : 'sesgo'} ${2 ** (v - 1) - 1})`} />
            <Slider label={english ? 'fraction bits $m$ (precision $p = m + 1$)' : 'bits de fracción $m$ (precisión $p = m + 1$)'} value={m} min={1} max={4} step={1} onChange={(v) => setM(v)} format={(v) => String(v)} />
            <Toggle label={english ? 'subnormals' : 'subnormales'} checked={sub} onChange={setSub} color={C_SUB} />
          </ControlGroup>
          <Slider label={english ? 'zoom: number line ends at $2^z$' : 'zoom: la recta llega hasta $2^z$'} value={z} min={zMin} max={zMax} step={1} onChange={(v) => setZoom(v)} format={(v) => `z = ${v}`} />
          <Slider label={english ? '$x$ (logarithmic scale)' : '$x$ (escala logarítmica)'} value={lxc} min={lxMin} max={lxMax} step={0.01} onChange={(v) => setLx(v)} format={(v) => sci(2 ** v, 3)} color={C_X} />
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Finite values (including $\\pm 0$)' : 'Valores finitos (con $\\pm 0$)'} value={`${nFinite}`} />
          <Readout label={english ? '$\\varepsilon = 2^{-m}$ (spacing in $[1, 2)$)' : '$\\varepsilon = 2^{-m}$ (espaciado en $[1, 2)$)'} value={`${sci(eps)} = 2^−${m}`} />
          <Readout label={english ? '$u = 2^{-p}$ (unit roundoff)' : '$u = 2^{-p}$ (unidad de redondeo)'} value={`${sci(u)} = 2^−${m + 1}`} />
          <Readout label={english ? 'Smallest normal and smallest subnormal' : 'Menor normal y menor subnormal'} value={`${sci(2 ** t.emin)} ${english ? 'and' : 'y'} ${sub ? sci(2 ** (t.emin - t.m)) : (english ? '(none)' : '(ninguno)')}`} />
          <Readout label={english ? 'Largest finite' : 'Mayor finito'} value={sci(t.max, 4)} />
          <Readout label={english ? '$x$, $\\mathrm{fl}(x)$ and relative error' : '$x$, $\\mathrm{fl}(x)$ y error relativo'} value={`${sci(x, 3)} → ${sci(fx, 4)}: ${relErr === 0 ? '0' : sci(relErr, 2)}`} emphasis={relErr > u} />
          {relErr > u && (
            <Callout tone="warn">
              <RichText text={english ? `Relative error exceeds $u$: $x$ is below $2^{${t.emin}}$, where the bound $|\\mathrm{fl}(x) - x| \\le u|x|$ no longer holds.` : `Error relativo mayor que $u$: $x$ está por debajo de $2^{${t.emin}}$, donde la cota $|\\mathrm{fl}(x) - x| \\le u|x|$ deja de valer.`} />
            </Callout>
          )}
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width={W} height={H1} role="img" aria-label={english ? 'Positive values of the toy format on the real number line' : 'Valores positivos del formato de juguete sobre la recta real'} style={{ display: 'block' }}>
          {/* corchetes de espaciado por binada */}
          {binades.map((b) => {
            const a = Math.max(0, b.a);
            const bb = Math.min(X, b.b);
            if (bb <= a) return null;
            const pa = sx(a);
            const pb = sx(bb);
            const show = pb - pa > (narrow ? 44 : 52);
            const k = Math.log2(b.d);
            return (
              <g key={b.a === 0 ? "sub" : `b${b.e}`}>
                <line x1={pa + 1} x2={pb - 1} y1={18} y2={18} stroke={b.e === -1 ? C_SUB : 'var(--ink-3)'} strokeWidth={1} />
                <line x1={pa + 1} x2={pa + 1} y1={14} y2={22} stroke={b.e === -1 ? C_SUB : 'var(--ink-3)'} strokeWidth={1} />
                <line x1={pb - 1} x2={pb - 1} y1={14} y2={22} stroke={b.e === -1 ? C_SUB : 'var(--ink-3)'} strokeWidth={1} />
                {show && (
                  <text x={r2((pa + pb) / 2)} y={10} textAnchor="middle" style={{ fontSize: 11, fill: 'var(--ink-2)', fontFamily: 'var(--font-sans)', fontWeight: 600 }}>
                    {`Δ = 2^${k}`.replace('-', '−')}
                  </text>
                )}
              </g>
            );
          })}
          {/* eje */}
          <line x1={padL} x2={padL + innerW} y1={yAxis} y2={yAxis} stroke="var(--viz-axis)" strokeWidth={1.25} />
          {/* agujero sin subnormales */}
          {!sub && <rect x={sx(0)} y={yAxis - 16} width={Math.max(0, r2(sx(Math.min(X, 2 ** t.emin)) - sx(0)))} height={16} fill="var(--viz-8)" opacity={0.12} />}
          {/* cero */}
          <line x1={sx(0)} x2={sx(0)} y1={yAxis - 22} y2={yAxis + 4} stroke="var(--ink)" strokeWidth={2} />
          {visible.map((p, i) => {
            const c = p.e === -1 ? C_SUB : (p.e - t.emin) % 2 === 0 ? C_B0 : C_B1;
            const isPow = p.e !== -1 && p.v === 2 ** p.e;
            return <line key={i} x1={sx(p.v)} x2={sx(p.v)} y1={yAxis - (isPow ? 22 : 15)} y2={yAxis} stroke={c} strokeWidth={visible.length > 120 ? 1.25 : 2} />;
          })}
          {/* cursor x y su redondeo */}
          {x <= X && (
            <g>
              <path d={`M${sx(x)},${yAxis + 6} l-5,9 h10 z`} fill={C_X} />
            </g>
          )}
          {Number.isFinite(fx) && fx <= X && <circle cx={sx(fx)} cy={yAxis - 26} r={4} fill={C_X} stroke="var(--viz-surface)" strokeWidth={1.5} />}
          {/* etiquetas */}
          <text x={sx(0)} y={yAxis + 30} textAnchor="start" style={{ fontSize: 11, fill: 'var(--viz-text)', fontFamily: 'var(--font-sans)' }}>
            0
          </text>
          {shownLabels.map((v) => (
            <text key={v} x={sx(v)} y={yAxis + 30} textAnchor={sx(v) > padL + innerW - 20 ? 'end' : 'middle'} style={{ fontSize: 11, fill: 'var(--viz-text)', fontFamily: 'var(--font-sans)', fontVariantNumeric: 'tabular-nums' }}>
              {v >= 1 ? String(v) : v >= 1 / 64 ? String(v) : `2^${Math.log2(v)}`.replace('-', '−')}
            </text>
          ))}
        </svg>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.4rem 0 0.1rem 0.25rem' }}>
          <RichText text={english ? 'Relative error $|\\mathrm{fl}(x) - x|/|x|$ across the range ($\\log_2$ axes)' : 'Error relativo $|\\mathrm{fl}(x) - x|/|x|$ en todo el rango (ejes en escala $\\log_2$)'} />
        </div>
        <svg width={W} height={H2} role="img" aria-label={english ? 'Relative rounding error as a function of x' : 'Error relativo del redondeo en función de x'} style={{ display: 'block' }}>
          {/* zona subnormal */}
          <rect x={gx(gx0)} y={mT} width={Math.max(0, r2(gx(t.emin) - gx(gx0)))} height={pH} fill={sub ? C_SUB : 'var(--viz-8)'} opacity={0.08} />
          {yTicks.map((k) => (
            <g key={`y${k}`}>
              <line x1={mL} x2={mL + pW} y1={gy(k)} y2={gy(k)} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={mL - 6} y={gy(k)} textAnchor="end" dominantBaseline="middle" style={{ fontSize: 10.5, fill: 'var(--viz-text)', fontFamily: 'var(--font-sans)' }}>
                {k === 0 ? '1' : `2^${k}`.replace('-', '−')}
              </text>
            </g>
          ))}
          {xTicks
            .filter((k, i) => i % xTickStep === 0 || k === t.emin)
            .map((k) => (
              <text key={`x${k}`} x={gx(k)} y={mT + pH + 16} textAnchor="middle" style={{ fontSize: 10.5, fill: k === t.emin ? 'var(--ink)' : 'var(--viz-text)', fontWeight: k === t.emin ? 700 : 400, fontFamily: 'var(--font-sans)' }}>
                {`2^${k}`.replace('-', '−')}
              </text>
            ))}
          <line x1={gx(t.emin)} x2={gx(t.emin)} y1={mT} y2={mT + pH} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="3 3" />
          <path d={errPath} fill="none" stroke={C_ERR} strokeWidth={1.4} strokeLinejoin="round" />
          {/* u */}
          <line x1={mL} x2={mL + pW} y1={gy(Math.log2(u))} y2={gy(Math.log2(u))} stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="6 4" />
          <text x={mL + pW - 4} y={gy(Math.log2(u)) - 6} textAnchor="end" style={{ fontSize: 11, fill: 'var(--ink-2)', fontWeight: 600, fontFamily: 'var(--font-sans)', paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
            {`u = 2^−${m + 1}`}
          </text>
          {/* cursor */}
          <line x1={gx(lxc)} x2={gx(lxc)} y1={mT} y2={mT + pH} stroke={C_X} strokeWidth={1.5} opacity={0.8} />
          {relErr > 0 && <circle cx={gx(lxc)} cy={gy(Math.log2(relErr))} r={4} fill={C_X} stroke="var(--viz-surface)" strokeWidth={1.5} />}
        </svg>
        <div style={{ marginTop: '0.4rem' }}>
          <Legend
            items={[
              { label: english ? 'normal binades (alternating colors)' : 'binadas normales (colores alternos)', color: C_B0, kind: 'line' },
              { label: english ? 'subnormals' : 'subnormales', color: C_SUB, kind: 'line' },
              { label: english ? 'relative rounding error' : 'error relativo del redondeo', color: C_ERR, kind: 'line' },
              { label: '$x$ y $\\mathrm{fl}(x)$', color: C_X, kind: 'dot' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
