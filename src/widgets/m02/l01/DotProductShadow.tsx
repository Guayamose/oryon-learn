import { useState } from "react";
import {
  Widget,
  Plot,
  DraggableVector,
  Segment,
  InfiniteLine,
  Parametric,
  Label,
  Segmented,
  Toggle,
  Readout,
  LiveTex,
  Callout,
  Legend,
  RichText,
  dot2,
  norm2,
  type Vec2,
} from "@/widgets/kit";
import {
  C,
  num,
  numU,
  coef,
  RightAngleMark,
  AngleArc,
  useElementWidth,
} from "./lib";

const A0: Vec2 = [3, 1];
const B0: Vec2 = [1.5, 2];
type Mode = "ba" | "ab";

/**
 * El producto escalar como sombra: a·b = ‖a‖ (‖b‖ cos θ). El usuario arrastra a y b; se dibuja la proyección de uno
 * sobre la recta del otro y la sombra con signo. El signo cambia al cruzar los 90 grados y el valor es máximo con
 * vectores alineados; con vectores unitarios el producto es el coseno (similitud coseno).
 */
export default function DotProductShadow({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [a, setA] = useState<Vec2>(A0);
  const [b, setB] = useState<Vec2>(B0);
  const [mode, setMode] = useState<Mode>("ba");
  const [unit, setUnit] = useState(false);
  const [plotRef, plotW] = useElementWidth<HTMLDivElement>(640);

  const na = norm2(a);
  const nb = norm2(b);
  const ua: Vec2 = unit && na > 1e-9 ? [a[0] / na, a[1] / na] : a;
  const ub: Vec2 = unit && nb > 1e-9 ? [b[0] / nb, b[1] / nb] : b;
  const A = ua;
  const B = ub;
  const nA = norm2(A);
  const nB = norm2(B);
  const d = dot2(A, B);
  const cos = nA > 1e-9 && nB > 1e-9 ? d / (nA * nB) : 0;
  const theta = Math.acos(Math.max(-1, Math.min(1, cos)));
  const signed = Math.atan2(A[0] * B[1] - A[1] * B[0], d); // ángulo con signo de a a b

  // proyección del vector "móvil" sobre la recta del vector "base"
  const base = mode === "ba" ? A : B;
  const mov = mode === "ba" ? B : A;
  const nBase = norm2(base);
  const shadow = nBase > 1e-9 ? d / nBase : 0; // proyección escalar con signo
  const foot: Vec2 =
    nBase > 1e-9
      ? [(base[0] / nBase) * shadow, (base[1] / nBase) * shadow]
      : [0, 0];
  const perp: Vec2 = [-base[1], base[0]];

  const reset = () => {
    setA(A0);
    setB(B0);
    setMode("ba");
    setUnit(false);
  };

  const R = unit ? 2.1 : 4.4;
  // dominios elegidos para que el kit ponga marcas cada 1 (cada 0.5 con vectores unitarios) y no sature los ejes
  const view: { x: [number, number]; y: [number, number] } = unit
    ? { x: [-2.1, 2.1], y: [-1.3, 1.3] }
    : { x: [-4.4, 4.4], y: [-2.75, 2.75] };
  const constrain = unit
    ? (p: Vec2): Vec2 => {
        const n = norm2(p) || 1;
        return [p[0] / n, p[1] / n];
      }
    : undefined;

  // la sombra se dibuja como una cota, desplazada en perpendicular a la recta base hacia el lado contrario al
  // vector móvil, para que no quede tapada por la flecha del vector base
  const ub0: Vec2 = nBase > 1e-9 ? [base[0] / nBase, base[1] / nBase] : [1, 0];
  const pu: Vec2 = [-ub0[1], ub0[0]];
  const side = Math.sign(base[0] * mov[1] - base[1] * mov[0]) || 1;
  const off = unit ? 0.075 : 0.16;
  const o: Vec2 = [-pu[0] * side * off, -pu[1] * side * off];
  const tick = (at: Vec2): [Vec2, Vec2] => [
    [at[0] + o[0] - pu[0] * off * 0.55, at[1] + o[1] - pu[1] * off * 0.55],
    [at[0] + o[0] + pu[0] * off * 0.55, at[1] + o[1] + pu[1] * off * 0.55],
  ];
  const dg = unit ? 3 : 2;
  // los huecos para las etiquetas se miden en píxeles: el tamaño del texto no cambia con el zoom de la figura
  const px = (n: number) => (n * (view.x[1] - view.x[0])) / Math.max(200, plotW);
  // rótulo del valor de la sombra: junto a la cota, en el primer hueco que no pise las marcas de los ejes ni los vectores
  const shadowLabelAt = (): Vec2 => {
    const segs: [Vec2, Vec2][] = [
      [[0, 0], A],
      [[0, 0], B],
      [mov, foot],
    ];
    const at = (tt: number, mm: number): Vec2 => [
      foot[0] * tt + o[0] * mm,
      foot[1] * tt + o[1] * mm,
    ];
    for (const mm of [3, 4.4, 5.8])
      for (const tt of [0.5, 0.65, 0.35, 0.8, 0.2]) {
        const p = at(tt, mm);
        if (view.x[1] - Math.abs(p[0]) < px(24)) continue;
        if (view.y[1] - Math.abs(p[1]) < px(12)) continue;
        if (Math.abs(p[1]) < px(26) || Math.abs(p[0]) < px(48)) continue; // marcas de los ejes
        const dSeg = Math.min(...segs.map(([s0, s1]) => distToSegment(p, s0, s1)));
        if (dSeg < px(20)) continue;
        return p;
      }
    return at(0.5, 3);
  };

  // etiquetas de los semiplanos: se elige, entre varias posiciones de cada lado de la frontera, la más alejada
  // de los vectores, de la sombra y de los bordes, sin pisar las marcas de los ejes ni la circunferencia unidad
  const halfLabelAt = (sgn: 1 | -1): Vec2 => {
    const k = unit ? 0.42 : 1;
    const segs: [Vec2, Vec2][] = [
      [[0, 0], A],
      [[0, 0], B],
      [mov, foot],
      [o, [foot[0] + o[0], foot[1] + o[1]]],
    ];
    let best: Vec2 = [sgn * ub0[0] * 2.4 * k, sgn * ub0[1] * 2.4 * k];
    let bestScore = -Infinity;
    for (const r of [1.35, 1.6, 2.2, 2.8, 3.4])
      for (const tt of [0.7, 1.2, 1.7, -0.7, -1.2, -1.7]) {
        const p: Vec2 = [
          sgn * ub0[0] * r * k + pu[0] * tt * k,
          sgn * ub0[1] * r * k + pu[1] * tt * k,
        ];
        const mx = view.x[1] - Math.abs(p[0]);
        const my = view.y[1] - Math.abs(p[1]);
        if (mx < px(34) || my < px(13)) continue; // la etiqueta mide unos 60 × 20 px
        if (Math.abs(p[0]) < px(62) || Math.abs(p[1]) < px(28)) continue; // marcas de los ejes
        if (unit && Math.abs(norm2(p) - 1) < px(16)) continue; // circunferencia unidad
        const dSeg = Math.min(
          ...segs.map(([s0, s1]) => distToSegment(p, s0, s1, 0.5 * k)),
        );
        const score = Math.min(dSeg, 1.4 * k) - 0.05 * Math.abs(tt) * k;
        if (score > bestScore) {
          bestScore = score;
          best = p;
        }
      }
    return best;
  };

  // los avisos se deciden por el ángulo: con vectores unitarios el arrastre no tiene rejilla y nunca da 0 exacto
  const deg = (theta * 180) / Math.PI;
  let status: { tone: "info" | "good" | "warn"; text: string } | null = null;
  if (Math.abs(deg - 90) < 0.75)
    status = {
      tone: "info",
      text: `Ortogonales: la sombra es nula y $\\vb{a}\\cdot\\vb{b} ${Math.abs(d) < 1e-9 ? "=" : "\\approx"} 0$.`,
    };
  else if (deg < 0.75 || deg > 179.25)
    status = {
      tone: "info",
      text:
        deg < 90
          ? "Alineados: el producto alcanza su máximo, $\\norm{\\vb{a}}\\norm{\\vb{b}}$."
          : "Opuestos: el producto alcanza su mínimo, $-\\norm{\\vb{a}}\\norm{\\vb{b}}$.",
    };


  if (en) {
    if (Math.abs(deg - 90) < 0.75)
      status = { tone: 'info', text: `Orthogonal: the shadow is zero and $\\vb{a}\\cdot\\vb{b} ${Math.abs(d) < 1e-9 ? '=' : '\\approx'} 0$.` };
    else if (deg < 0.75 || deg > 179.25)
      status = { tone: 'info', text: deg < 90 ? 'Aligned: the product reaches its maximum, $\\norm{\\vb{a}}\\norm{\\vb{b}}$.' : 'Opposite: the product reaches its minimum, $-\\norm{\\vb{a}}\\norm{\\vb{b}}$.' };
  }

  const sym =
    mode === "ba"
      ? "\\norm{\\vb{a}}\\,(\\norm{\\vb{b}}\\cos\\theta)"
      : "\\norm{\\vb{b}}\\,(\\norm{\\vb{a}}\\cos\\theta)";
  const geo =
    mode === "ba"
      ? `${num(nA, dg)} \\cdot ${coef(shadow, dg)}`
      : `${num(nB, dg)} \\cdot ${coef(shadow, dg)}`;
  const alg = `${coef(A[0], dg)}\\cdot${coef(B[0], dg)} + ${coef(A[1], dg)}\\cdot${coef(B[1], dg)}`;
  // con la rejilla de 0.1 la cuenta algebraica es exacta; con vectores unitarios, los factores están redondeados
  const rel = unit ? "\\approx" : "=";

  return (
    <Widget
      locale={locale}
      hint={en ? "Drag the tips of $\\vb{a}$ and $\\vb{b}$. Rotate $\\vb{b}$ around the origin and watch the sign as it crosses the 90° boundary." : "Arrastra las puntas de $\\vb{a}$ y $\\vb{b}$. Gira $\\vb{b}$ alrededor del origen y vigila el signo al cruzar la frontera de 90°."}
      onReset={reset}
      controls={
        <>
          <Segmented
            label={en ? "Shadow" : "Sombra"}
            value={mode}
            onChange={setMode}
            options={[
              { value: "ba", label: (en ? "$\\vb{b}$ onto $\\vb{a}$" : "$\\vb{b}$ sobre $\\vb{a}$") },
              { value: "ab", label: (en ? "$\\vb{a}$ onto $\\vb{b}$" : "$\\vb{a}$ sobre $\\vb{b}$") },
            ]}
          />
          <Toggle
            label={en ? "Unit vectors" : "Vectores unitarios"}
            checked={unit}
            onChange={setUnit}
          />
        </>
      }
      readouts={
        <>
          <Readout
            label="$\vb{a}\cdot\vb{b}$"
            value={numU(d, 3)}
            color={C.result}
            emphasis
          />
          <Readout
            label="$\norm{\vb{a}}$, $\norm{\vb{b}}$"
            value={`${numU(nA, 3)}, ${numU(nB, 3)}`}
          />
          <Readout
            label={en ? "Angle $\\theta$" : "Ángulo $\\theta$"}
            value={`${((theta * 180) / Math.PI).toFixed(1)}°`}
          />
          <Readout label="$\cos\theta$" value={numU(cos, 3)} />
          <Readout
            label={
              mode === "ba"
                ? (en ? "Shadow of $\\vb{b}$ onto $\\vb{a}$" : "Sombra de $\\vb{b}$ sobre $\\vb{a}$")
                : (en ? "Shadow of $\\vb{a}$ onto $\\vb{b}$" : "Sombra de $\\vb{a}$ sobre $\\vb{b}$")
            }
            value={numU(shadow, 3)}
          />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ padding: "0 2px 8px" }}>
        <Legend
          items={[
            {
              label: unit ? "$\\vb{a}/\\norm{\\vb{a}}$" : "$\\vb{a}$",
              color: C.u,
              kind: "arrow",
            },
            {
              label: unit ? "$\\vb{b}/\\norm{\\vb{b}}$" : "$\\vb{b}$",
              color: C.v,
              kind: "arrow",
            },
            {
              label: (en ? "shadow (signed projection)" : "sombra (proyección con signo)"),
              color: C.result,
              kind: "line",
            },
            {
              label: (en ? "boundary $\\vb{a}\\cdot\\vb{b} = 0$" : "frontera $\\vb{a}\\cdot\\vb{b} = 0$"),
              color: "var(--ink-3)",
              kind: "line",
            },
            {
              label: mode === "ba" ? (en ? "line through $\\vb{a}$" : "recta de $\\vb{a}$") : (en ? "line through $\\vb{b}$" : "recta de $\\vb{b}$"),
              color: "var(--ink-3)",
              kind: "dash",
            },
          ]}
        />
      </div>
      <div ref={plotRef}>
      <Plot
        x={view.x}
        y={view.y}
        grid="major"
        ariaLabel={en ? "Two vectors, the projection of one onto the other and their dot product" : "Dos vectores, la proyección de uno sobre el otro y su producto escalar"}
      >
        {unit && (
          <Parametric
            f={(t) => [Math.cos(t), Math.sin(t)]}
            color="var(--ink-3)"
            width={1}
            dashed
          />
        )}
        <InfiniteLine
          point={[0, 0]}
          direction={base}
          color="var(--ink-3)"
          width={1}
          dashed
        />
        <InfiniteLine
          point={[0, 0]}
          direction={perp}
          color="var(--ink-3)"
          width={1}
          opacity={0.7}
        />
        <Label
          at={halfLabelAt(1)}
          tex="\vb{a}\cdot\vb{b} > 0"
          color="var(--ink-3)"
        />
        <Label
          at={halfLabelAt(-1)}
          tex="\vb{a}\cdot\vb{b} < 0"
          color="var(--ink-3)"
        />
        <Segment
          from={mov}
          to={foot}
          color="var(--ink-3)"
          width={1.25}
          dashed
        />
        {Math.abs(shadow) > 0.05 * R &&
          norm2([mov[0] - foot[0], mov[1] - foot[1]]) > 0.05 * R && (
            <RightAngleMark
              at={foot}
              u={[-foot[0], -foot[1]]}
              v={[mov[0] - foot[0], mov[1] - foot[1]]}
            />
          )}
        {/* la sombra como cota: banda paralela a la recta base, con remates en los extremos y su valor */}
        <Segment
          from={o}
          to={[foot[0] + o[0], foot[1] + o[1]]}
          color={C.result}
          width={6}
          opacity={0.9}
        />
        {Math.abs(shadow) > 0.04 * R && (
          <>
            <Segment {...seg(tick([0, 0]))} color={C.result} width={1.5} />
            <Segment {...seg(tick(foot))} color={C.result} width={1.5} />
            <Label at={shadowLabelAt()} tex={num(shadow, dg)} size={13} />
          </>
        )}
        <AngleArc
          a0={Math.min(Math.atan2(A[1], A[0]), Math.atan2(A[1], A[0]) + signed)}
          a1={Math.max(Math.atan2(A[1], A[0]), Math.atan2(A[1], A[0]) + signed)}
          r={30}
          color="var(--ink-2)"
        />
        <Label
          at={[0, 0]}
          tex="\theta"
          offset={[
            Math.cos(Math.atan2(A[1], A[0]) + signed / 2) * 44,
            -Math.sin(Math.atan2(A[1], A[0]) + signed / 2) * 44,
          ]}
        />
        <DraggableVector
          value={ua}
          onChange={(p) => setA(unit ? [p[0] * na, p[1] * na] : p)}
          color={C.u}
          label="\vb{a}"
          snap={unit ? undefined : 0.1}
          constrain={constrain}
          name="vector a"
        />
        <DraggableVector
          value={ub}
          onChange={(p) => setB(unit ? [p[0] * nb, p[1] * nb] : p)}
          color={C.v}
          label="\vb{b}"
          snap={unit ? undefined : 0.1}
          constrain={constrain}
          name="vector b"
        />
      </Plot>
      </div>
      <CosineStrip locale={locale} nA={nA} nB={nB} signed={signed} />
      <div style={{ overflowX: "auto" }}>
        <LiveTex
          tex={`\\begin{aligned} \\vb{a}\\cdot\\vb{b} &= ${alg} ${rel} ${num(d, dg)} \\\\ &= ${sym} = ${geo} \\approx ${num(d, dg)} \\end{aligned}`}
        />
      </div>
    </Widget>
  );
}

/** a·b en función del ángulo entre los vectores (con sus longitudes fijas): una cosinusoide con el punto actual. */
function CosineStrip({
  locale,
  nA,
  nB,
  signed,
}: {
  locale: 'es' | 'en';
  nA: number;
  nB: number;
  signed: number;
}) {
  const [ref, w] = useElementWidth<HTMLDivElement>(600);
  const H = 132;
  const m = { l: 40, r: 12, t: 14, b: 24 };
  const M = Math.max(nA * nB, 1e-6);
  const X = (deg: number) => m.l + ((deg + 180) / 360) * (w - m.l - m.r);
  const Y = (v: number) => m.t + ((M - v) / (2 * M)) * (H - m.t - m.b);
  const pts: string[] = [];
  for (let i = 0; i <= 180; i++) {
    const deg = -180 + i * 2;
    pts.push(
      `${i ? "L" : "M"}${X(deg).toFixed(1)},${Y(M * Math.cos((deg * Math.PI) / 180)).toFixed(1)}`,
    );
  }
  // relleno de la parte positiva (|θ| < 90°)
  const pos: string[] = [`M${X(-90)},${Y(0)}`];
  for (let deg = -90; deg <= 90; deg += 2)
    pos.push(
      `L${X(deg).toFixed(1)},${Y(M * Math.cos((deg * Math.PI) / 180)).toFixed(1)}`,
    );
  pos.push(`L${X(90)},${Y(0)}Z`);
  const deg = (signed * 180) / Math.PI;
  const cur = M * Math.cos(signed);
  const tickText = {
    fill: "var(--viz-text)",
    fontFamily: "var(--font-sans)",
    fontSize: 11,
  } as const;
  return (
    <div ref={ref} style={{ marginTop: 10 }}>
      <RichText
        as="div"
        text={locale === 'en' ? "$\\vb{a}\\cdot\\vb{b}$ as a function of the angle from $\\vb{a}$ to $\\vb{b}$, with fixed lengths" : "$\\vb{a}\\cdot\\vb{b}$ en función del ángulo de $\\vb{a}$ a $\\vb{b}$, con las longitudes fijas"}
      />
      <svg
        width={w}
        height={H}
        viewBox={`0 0 ${w} ${H}`}
        style={{ display: "block", width: "100%", height: "auto" }}
        role="img"
        aria-label={locale === "en" ? "Dot product versus angle" : "Producto escalar frente al ángulo"}
      >
        <path d={pos.join("")} fill={C.result} opacity={0.12} />
        {[-180, -90, 0, 90, 180].map((t) => (
          <g key={t}>
            <line
              x1={X(t)}
              x2={X(t)}
              y1={m.t}
              y2={H - m.b}
              stroke="var(--viz-grid)"
              strokeWidth={1}
              strokeDasharray={Math.abs(t) === 90 ? "4 4" : undefined}
            />
            <text x={X(t)} y={H - 6} textAnchor="middle" style={tickText}>
              {`${t < 0 ? "−" : ""}${Math.abs(t)}°`}
            </text>
          </g>
        ))}
        <line
          x1={m.l}
          x2={w - m.r}
          y1={Y(0)}
          y2={Y(0)}
          stroke="var(--viz-axis)"
          strokeWidth={1.25}
        />
        {[M, 0, -M].map((v) => (
          <text
            key={v}
            x={m.l - 7}
            y={Y(v) + 4}
            textAnchor="end"
            style={tickText}
          >
            {numU(v, 1)}
          </text>
        ))}
        <path
          d={pts.join("")}
          fill="none"
          stroke="var(--ink-2)"
          strokeWidth={2}
        />
        <line
          x1={X(deg)}
          x2={X(deg)}
          y1={Y(0)}
          y2={Y(cur)}
          stroke={C.result}
          strokeWidth={2}
        />
        <circle
          cx={X(deg)}
          cy={Y(cur)}
          r={5.5}
          fill={C.result}
          stroke="var(--viz-surface)"
          strokeWidth={2}
        />
      </svg>
    </div>
  );
}

const seg = ([from, to]: [Vec2, Vec2]) => ({ from, to });

/** Distancia de p al segmento [a, b] ensanchado: los extremos (puntas de flecha, asas) cuentan con un radio extra. */
function distToSegment(p: Vec2, a: Vec2, b: Vec2, tipPad = 0): number {
  const ab: Vec2 = [b[0] - a[0], b[1] - a[1]];
  const L2 = ab[0] * ab[0] + ab[1] * ab[1];
  const t =
    L2 > 1e-12
      ? Math.max(
          0,
          Math.min(1, ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1]) / L2),
        )
      : 0;
  const q: Vec2 = [a[0] + t * ab[0], a[1] + t * ab[1]];
  const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
  const dTip = Math.hypot(p[0] - b[0], p[1] - b[1]) - tipPad;
  return Math.min(d, dTip);
}
