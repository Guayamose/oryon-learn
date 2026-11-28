import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Plot, FunctionGraph, Slider, Segmented, Legend, Tex, RichText, usePlot, ROLE } from '@/widgets/kit';
import kit from '@/widgets/kit/kit.module.css';
import { tn } from './lib';

type BasisKey = 'mono' | 'taylor' | 'legendre';

/**
 * Cada base de P₃ se guarda como matriz 4×4 cuyas columnas son los coeficientes en monomios de sus vectores.
 * Las tres son triangulares superiores (el vector k tiene grado k), así que pasar de monomios a la base es una sustitución hacia atrás.
 */
const BASES: Record<BasisKey, { cols: number[][]; tex: string[]; label: string }> = {
  mono: {
    cols: [
      [1, 0, 0, 0],
      [0, 1, 0, 0],
      [0, 0, 1, 0],
      [0, 0, 0, 1],
    ],
    tex: ['1', 'x', 'x^2', 'x^3'],
    label: '$x^k$',
  },
  taylor: {
    cols: [
      [1, 0, 0, 0],
      [0, 1, 0, 0],
      [0, 0, 1 / 2, 0],
      [0, 0, 0, 1 / 6],
    ],
    tex: ['1', 'x', '\\tfrac{x^2}{2}', '\\tfrac{x^3}{6}'],
    label: '$x^k/k!$',
  },
  legendre: {
    // P₀ = 1, P₁ = x, P₂ = (3x² − 1)/2, P₃ = (5x³ − 3x)/2
    cols: [
      [1, 0, 0, 0],
      [0, 1, 0, 0],
      [-1 / 2, 0, 3 / 2, 0],
      [0, -3 / 2, 0, 5 / 2],
    ],
    tex: ['P_0', 'P_1', 'P_2', 'P_3'],
    label: 'Legendre',
  },
};

const NOTE: Record<BasisKey, string> = {
  mono: 'Columna $j+1$ ($j = 0, \\dots, 3$): coordenadas de $D(x^j) = j\\,x^{j-1}$. Por eso la superdiagonal es $1, 2, 3$.',
  taylor: 'Para $j \\ge 1$, $D(x^j/j!) = x^{j-1}/(j-1)!$ es el vector anterior de la base, y $D(1) = 0$. $D$ solo desplaza coordenadas.',
  legendre: 'Columna $j+1$: coordenadas de $P_j\'$ en Legendre. Como $P_3\' = 5P_2 + P_0$, la última columna es $(1, 0, 5, 0)$.',
};

/**
 * Rangos de los deslizadores: la imagen del cubo de monomios [−2, 2]⁴ en cada base (en Legendre, c = P⁻¹a da
 * |c₀| ≤ 8/3, |c₁| ≤ 3.2, |c₂| ≤ 4/3 y |c₃| ≤ 0.8). En Taylor c = (a₀, a₁, 2a₂, 6a₃), así que los pasos son 2 y 6 veces
 * el de los monomios y el pulgar siempre cae en un valor representable.
 */
const RANGES: Record<BasisKey, { max: number[]; step: number[] }> = {
  mono: { max: [2, 2, 2, 2], step: [0.1, 0.1, 0.1, 0.1] },
  taylor: { max: [2, 2, 4, 12], step: [0.1, 0.1, 0.2, 0.6] },
  legendre: { max: [2.7, 3.2, 1.4, 0.8], step: [0.01, 0.01, 0.01, 0.01] },
};
/** cota de los coeficientes en monomios: mover una coordenada nunca saca el polinomio de la región dibujable */
const A_MAX = 2;

const DEFAULT_A = [0.5, -1.5, 0, 0.5]; // p(x) = 0.5 − 1.5x + 0.5x³ (coeficientes en monomios)
const D_MONO = [
  [0, 1, 0, 0],
  [0, 0, 2, 0],
  [0, 0, 0, 3],
  [0, 0, 0, 0],
];

/** columna j de una matriz guardada por columnas → producto matriz (por columnas) × vector */
const colTimes = (cols: number[][], c: number[]) => [0, 1, 2, 3].map((i) => cols.reduce((s, col, j) => s + col[i] * c[j], 0));
/** resuelve U c = a con U triangular superior dada por columnas */
function backSolve(cols: number[][], a: number[]): number[] {
  const c = [0, 0, 0, 0];
  for (let i = 3; i >= 0; i--) {
    let s = a[i];
    for (let j = i + 1; j < 4; j++) s -= cols[j][i] * c[j];
    c[i] = s / cols[i][i];
  }
  return c;
}
const clean = (x: number) => (Math.abs(x) < 1e-9 ? 0 : x);

const evalPoly = (a: number[], x: number) => a[0] + x * (a[1] + x * (a[2] + x * a[3]));
const deriv = (a: number[]) => [a[1], 2 * a[2], 3 * a[3], 0];

function polyTex(a: number[]): string {
  const terms: string[] = [];
  a.forEach((c, k) => {
    if (Math.abs(c) < 0.005) return;
    const mag = Math.abs(c);
    const coef = k > 0 && Math.abs(mag - 1) < 0.005 ? '' : tn(mag);
    const mon = k === 0 ? '' : k === 1 ? 'x' : `x^${k}`;
    const sign = c < 0 ? '-' : '+';
    terms.push(`${terms.length === 0 ? (c < 0 ? '-' : '') : ` ${sign} `}${coef}${mon}`);
  });
  return terms.length ? terms.join('') : '0';
}

const vecTex = (v: number[]) => `\\begin{bmatrix} ${v.map((x) => tn(x)).join(' \\\\ ')} \\end{bmatrix}`;
const intTex = (m: number[][]) => `\\begin{bmatrix} ${m.map((r) => r.map((x) => String(Math.round(x))).join(' & ')).join(' \\\\ ')} \\end{bmatrix}`;

/** halo del color del lienzo alrededor de las cifras de los ejes: siguen legibles cuando una curva pasa por encima */
const TICK_HALO = { stroke: 'var(--viz-surface)', strokeWidth: 3, strokeLinejoin: 'round' as const, paintOrder: 'stroke' as const };

/**
 * Rejilla y marcas con pasos distintos en x y en y (el Plot del kit usa el mismo paso en los dos ejes,
 * lo que satura el eje y cuando equal=false). Con `labels` dibuja solo las cifras, para ponerlas encima de las curvas.
 * En planos estrechos (móvil) el eje x marca cada unidad en lugar de cada media.
 */
function FnAxes({ xStep, yStep, labels = false }: { xStep: number; yStep: number; labels?: boolean }) {
  const { xDomain, yDomain, sx, sy, width } = usePlot();
  const xs = width < 480 ? Math.max(1, xStep) : xStep;
  const out: ReactNode[] = [];
  const fmtTick = (v: number) => {
    const s = String(Number(v.toPrecision(6)));
    return s.startsWith('-') ? `−${s.slice(1)}` : s;
  };
  for (let v = Math.ceil(xDomain[0] / xs) * xs; v <= xDomain[1] + 1e-9; v += xs) {
    if (!labels) out.push(<line key={`gx${v.toFixed(4)}`} className={kit.gridMajor} x1={sx(v)} x2={sx(v)} y1={sy(yDomain[0])} y2={sy(yDomain[1])} />);
    else if (Math.abs(v) > 1e-9)
      out.push(
        <text key={`tx${v.toFixed(4)}`} className={kit.tick} style={TICK_HALO} x={sx(v)} y={sy(0) + 15} textAnchor="middle">
          {fmtTick(v)}
        </text>,
      );
  }
  for (let v = Math.ceil(yDomain[0] / yStep) * yStep; v <= yDomain[1] + 1e-9; v += yStep) {
    if (!labels) out.push(<line key={`gy${v.toFixed(4)}`} className={kit.gridMajor} y1={sy(v)} y2={sy(v)} x1={sx(xDomain[0])} x2={sx(xDomain[1])} />);
    else if (Math.abs(v) > 1e-9)
      out.push(
        <text key={`ty${v.toFixed(4)}`} className={kit.tick} style={TICK_HALO} x={sx(0) - 7} y={sy(v) + 4} textAnchor="end">
          {fmtTick(v)}
        </text>,
      );
  }
  if (!labels) {
    out.push(<line key="ax" className={kit.axis} x1={sx(xDomain[0])} x2={sx(xDomain[1])} y1={sy(0)} y2={sy(0)} />);
    out.push(<line key="ay" className={kit.axis} x1={sx(0)} x2={sx(0)} y1={sy(yDomain[0])} y2={sy(yDomain[1])} />);
  }
  return <g aria-hidden="true">{out}</g>;
}

/**
 * Interactivo de m02-l03: la derivada en el espacio de polinomios de grado ≤ 3 es una aplicación lineal con matriz 4×4.
 * El lector fija p con sus coordenadas, ve p y p′ y el producto [D][p] = [p′]. Al cambiar de base (monomios, xᵏ/k!,
 * Legendre) el polinomio no cambia, pero sus coordenadas y la matriz de D sí: en xᵏ/k! la derivada es un desplazamiento
 * puro y en Legendre deja de ser bidiagonal.
 */
export default function DerivativeMatrix({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [a, setA] = useState<number[]>(DEFAULT_A);
  const [basis, setBasis] = useState<BasisKey>('mono');
  const B = BASES[basis].cols;
  const coords = backSolve(B, a).map(clean);
  const da = deriv(a);
  const dcoords = backSolve(B, da).map(clean);
  // [D]_B = B⁻¹ D B, columna a columna: coordenadas en B de la derivada de cada vector de la base
  const D = useMemo(() => {
    const cols = B.map((bj) => backSolve(B, colTimes(D_MONO.map((_, j) => D_MONO.map((r) => r[j])), bj)).map(clean));
    return [0, 1, 2, 3].map((i) => cols.map((c) => c[i]));
  }, [B]);
  const f = useMemo(() => (x: number) => evalPoly(a, x), [a]);
  const fp = useMemo(() => (x: number) => evalPoly(da, x), [da.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  const setCoord = (k: number, v: number) => {
    // a = Σ c_j b_j: con las demás coordenadas fijas, a_i = base_i + c_k·b_k[i] debe quedar en [−A_MAX, A_MAX]
    const c = [...coords];
    c[k] = 0;
    const base = colTimes(B, c);
    let lo = -Infinity;
    let hi = Infinity;
    for (let i = 0; i < 4; i++) {
      const b = B[k][i];
      if (Math.abs(b) < 1e-12) continue;
      const t1 = (-A_MAX - base[i]) / b;
      const t2 = (A_MAX - base[i]) / b;
      lo = Math.max(lo, Math.min(t1, t2));
      hi = Math.min(hi, Math.max(t1, t2));
    }
    c[k] = Math.min(hi, Math.max(lo, v));
    setA(colTimes(B, c).map(clean));
  };
  const { max, step } = RANGES[basis];

  return (
    <Widget
      locale={locale}
      hint={en ? "Move the coordinates of $p$. Then change basis: the polynomial stays the same; its coordinates and the matrix of $D$ do not." : "Mueve las coordenadas de $p$. Después cambia de base: el polinomio es el mismo; sus coordenadas y la matriz de $D$, no."}
      onReset={() => {
        setA(DEFAULT_A);
        setBasis('mono');
      }}
      controls={
        <>
          <Segmented
            label={en ? "Basis of $\\mathcal{P}_3$" : "Base de $\\mathcal{P}_3$"}
            value={basis}
            onChange={setBasis}
            options={(Object.keys(BASES) as BasisKey[]).map((k) => ({ value: k, label: BASES[k].label }))}
          />
          {[0, 1, 2, 3].map((k) => (
            <Slider
              key={`${basis}-${k}`}
              label={(en ? `$c_${k}$, coordinate along $${BASES[basis].tex[k]}$` : `$c_${k}$, coordenada sobre $${BASES[basis].tex[k]}$`)}
              value={coords[k]}
              min={-max[k]}
              max={max[k]}
              step={step[k]}
              onChange={(v) => setCoord(k, v)}
              color={ROLE.u}
            />
          ))}
        </>
      }
      readouts={
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', overflowX: 'auto', overflowY: 'hidden' }}>
          <Tex>{`p(x) = ${polyTex(a)}`}</Tex>
          <Tex>{`p'(x) = ${polyTex(da)}`}</Tex>
        </div>
      }
    >
      <div style={{ padding: '0 0.25rem 0.4rem' }}>
        <Legend
          items={[
            { label: '$p$', color: ROLE.u, kind: 'line' },
            { label: "$p' = D(p)$", color: ROLE.w, kind: 'line' },
          ]}
        />
      </div>
      <Plot x={[-2.2, 2.2]} y={[-3.2, 4.8]} equal={false} height={260} grid={false} axes={false} ariaLabel={en ? "Graphs of p and its derivative" : "Gráficas de p y de su derivada"}>
        <FnAxes xStep={0.5} yStep={1} />
        <FunctionGraph f={f} color={ROLE.u} width={2.25} />
        <FunctionGraph f={fp} color={ROLE.w} width={2.25} />
        <FnAxes xStep={0.5} yStep={1} labels />
      </Plot>
      <div style={{ textAlign: 'center', padding: '0.6rem 0 0', overflowX: 'auto', overflowY: 'hidden' }}>
        <Tex>{`\\displaystyle \\underbrace{${intTex(D)}}_{\\textstyle [D]_{\\mathcal{B}}}\\,\\underbrace{${vecTex(coords)}}_{\\textstyle [p]_{\\mathcal{B}}} = \\underbrace{${vecTex(dcoords)}}_{\\textstyle [p']_{\\mathcal{B}}}`}</Tex>
        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', marginTop: '0.25rem' }}>
          <RichText text={en ? ({
  mono: 'Column $j+1$ ($j = 0, \\dots, 3$): coordinates of $D(x^j) = j\\,x^{j-1}$. Thus the superdiagonal is $1, 2, 3$.',
  taylor: 'For $j \\ge 1$, $D(x^j/j!) = x^{j-1}/(j-1)!$ is the preceding basis vector, and $D(1) = 0$. $D$ simply shifts coordinates.',
  legendre: "Column $j+1$: coordinates of $P_j'$ in the Legendre basis. Since $P_3' = 5P_2 + P_0$, the last column is $(1, 0, 5, 0)$.",
})[basis] : NOTE[basis]} />
        </div>
      </div>
    </Widget>
  );
}
