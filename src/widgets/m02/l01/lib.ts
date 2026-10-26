// Utilidades compartidas por los interactivos de m02-l01 (vectores y producto de matrices).
// Primitivas SVG propias (ángulo recto, arco de ángulo), formato numérico compacto para LaTeX,
// animación de valores y aritmética de matrices pequeñas.

import {
  createElement,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { usePlot, type Vec2, type Mat2 } from "@/widgets/kit";

export type Mat = number[][];

/* ------------------------------------------------------------------ */
/* Colores con significado (ver docs/NOTATION.md)                      */
/* ------------------------------------------------------------------ */

export const C = {
  a1: "var(--viz-2)", // primera columna (naranja)
  a2: "var(--viz-3)", // segunda columna (aguamarina)
  a3: "var(--viz-7)", // tercera columna (violeta)
  result: "var(--viz-5)", // resultado A x, b, combinaciones (magenta)
  u: "var(--viz-1)", // vector principal (azul)
  v: "var(--viz-8)", // vector secundario (rojo)
  row1: "var(--viz-1)", // primera fila / primera ecuación (azul)
  row2: "var(--viz-7)", // segunda fila / segunda ecuación (violeta)
  truth: "var(--ink-2)",
};

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

/** Número compacto para LaTeX: hasta `digits` decimales sin ceros sobrantes, signo ASCII (KaTeX lo compone bien). */
export function num(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? "\\infty" : "-\\infty";
  if (Math.abs(x) < 0.5 * 10 ** -digits) return "0";
  let s = x.toFixed(digits);
  if (s.includes(".")) s = s.replace(/0+$/, "").replace(/\.$/, "");
  return s;
}

/** Igual que num pero con el signo menos tipográfico, para texto plano. */
export const numU = (x: number, digits = 2) =>
  num(x, digits).replace("-", "−").replace("\\infty", "∞");

/** Vector columna 2D en LaTeX con números compactos. */
export const texCol = (v: number[], digits = 2) =>
  `\\begin{bmatrix} ${v.map((x) => num(x, digits)).join(" \\\\ ")} \\end{bmatrix}`;

/** Matriz en LaTeX con números compactos. */
export const texMat = (m: Mat, digits = 2) =>
  `\\begin{bmatrix} ${m.map((r) => r.map((x) => num(x, digits)).join(" & ")).join(" \\\\ ")} \\end{bmatrix}`;

/** Coeficiente delante de un término: añade paréntesis a los negativos ("(-1.5)\vb{a}"). */
export const coef = (x: number, digits = 2) =>
  x < 0 && Math.abs(x) >= 0.5 * 10 ** -digits
    ? `(${num(x, digits)})`
    : num(x, digits);

const SUP: Record<string, string> = {
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹",
  "-": "⁻",
};

/** Número grande en notación científica legible: 3.4 × 10⁹ (texto plano). */
export function sciU(n: number, digits = 2): string {
  if (n === 0) return "0";
  if (Math.abs(n) < 1e4) return String(Math.round(n));
  const e = Math.floor(Math.log10(Math.abs(n)));
  let m = n / 10 ** e;
  let ee = e;
  if (Number(m.toFixed(digits - 1)) >= 10) {
    m /= 10;
    ee += 1;
  }
  const ms = m.toFixed(digits - 1);
  return `${ms} × 10${String(ee)
    .split("")
    .map((c) => SUP[c])
    .join("")}`;
}

/** Número grande en LaTeX: 3.4 \times 10^{9}. */
export function sciTex(n: number, digits = 2): string {
  if (n === 0) return "0";
  if (Math.abs(n) < 1e4) return String(Math.round(n));
  const e = Math.floor(Math.log10(Math.abs(n)));
  let m = n / 10 ** e;
  let ee = e;
  if (Number(m.toFixed(digits - 1)) >= 10) {
    m /= 10;
    ee += 1;
  }
  const ms = m.toFixed(digits - 1).replace(/\.0+$/, "");
  return ms === "1" ? `10^{${ee}}` : `${ms} \\times 10^{${ee}}`;
}

/**
 * Color de un token (hex resuelto con useThemeTokens) ajustado para texto de fórmula: en claro se oscurece un 25 %
 * y en oscuro se aclara un 12 %, para que conserve el tono de su objeto en la figura con contraste de lectura.
 */
export function texTone(hex: string, theme: "light" | "dark"): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const v = parseInt(m[1], 16);
  const ch = [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  const out = ch.map((c) =>
    Math.round(theme === "light" ? c * 0.75 : c + (255 - c) * 0.12),
  );
  return `#${out.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

/** Envuelve una expresión TeX en \textcolor con un color hex. */
export const tc = (color: string, tex: string) =>
  `\\textcolor{${color}}{${tex}}`;

/** Entero con separador de miles fino (texto plano). */
export const intU = (n: number) =>
  Math.round(n).toLocaleString("es-ES").replace(/\./g, " ");

/* ------------------------------------------------------------------ */
/* Álgebra pequeña                                                     */
/* ------------------------------------------------------------------ */

export const col2 = (m: Mat2, j: 0 | 1): Vec2 => [m[0][j], m[1][j]];
export const fromCols2 = (c1: Vec2, c2: Vec2): Mat2 => [
  [c1[0], c2[0]],
  [c1[1], c2[1]],
];

/** Resuelve un sistema 2x2 por Cramer; null si es singular. */
export function solve2(m: Mat2, b: Vec2): Vec2 | null {
  const d = m[0][0] * m[1][1] - m[0][1] * m[1][0];
  if (Math.abs(d) < 1e-12) return null;
  return [
    (b[0] * m[1][1] - m[0][1] * b[1]) / d,
    (m[0][0] * b[1] - b[0] * m[1][0]) / d,
  ];
}

export function matmul(a: Mat, b: Mat): Mat {
  const m = a.length;
  const n = b.length;
  const p = b[0].length;
  const out: Mat = Array.from({ length: m }, () => new Array(p).fill(0));
  for (let i = 0; i < m; i++)
    for (let k = 0; k < n; k++)
      for (let j = 0; j < p; j++) out[i][j] += a[i][k] * b[k][j];
  return out;
}

export const snapTo = (x: number, s: number) => Math.round(x / s) * s;

/* ------------------------------------------------------------------ */
/* Animación                                                           */
/* ------------------------------------------------------------------ */

/** Anima un vector de valores de `from` a `to` (easing de salida). Devuelve la función que la cancela. */
export function animateValues(
  from: number[],
  to: number[],
  ms: number,
  onFrame: (v: number[]) => void,
): () => void {
  const reduce =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (reduce || ms <= 0) {
    onFrame(to);
    return () => undefined;
  }
  const start = performance.now();
  let raf = 0;
  const ease = (t: number) => 1 - (1 - t) ** 3;
  const tick = (now: number) => {
    const t = Math.min(1, (now - start) / ms);
    const e = ease(t);
    onFrame(from.map((f, i) => f + (to[i] - f) * e));
    if (t < 1) raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(raf);
}

/* ------------------------------------------------------------------ */
/* Medida del contenedor                                               */
/* ------------------------------------------------------------------ */

/** Ancho en píxeles de un elemento (para decidir disposiciones en pantallas estrechas). */
export function useElementWidth<T extends HTMLElement = HTMLDivElement>(
  initial = 640,
) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(initial);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver((e) => {
      const v = Math.round(e[0].contentRect.width);
      if (v > 0) setW(v);
    });
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/* ------------------------------------------------------------------ */
/* Primitivas SVG para <Plot>                                          */
/* ------------------------------------------------------------------ */

/** Marca de ángulo recto en `at`, con un lado a lo largo de `u` y el otro a lo largo de `v` (coordenadas matemáticas). */
export function RightAngleMark({
  at,
  u,
  v,
  size = 9,
  color = "var(--ink-3)",
}: {
  at: Vec2;
  u: Vec2;
  v: Vec2;
  size?: number;
  color?: string;
}) {
  const { sx, sy } = usePlot();
  const nu = Math.hypot(u[0], u[1]);
  const nv = Math.hypot(v[0], v[1]);
  if (nu < 1e-9 || nv < 1e-9) return null;
  const du: Vec2 = [(u[0] / nu) * size, (-u[1] / nu) * size];
  const dv: Vec2 = [(v[0] / nv) * size, (-v[1] / nv) * size];
  const x = sx(at[0]);
  const y = sy(at[1]);
  const d = `M${x + du[0]},${y + du[1]} L${x + du[0] + dv[0]},${y + du[1] + dv[1]} L${x + dv[0]},${y + dv[1]}`;
  return createElement("path", {
    d,
    fill: "none",
    stroke: color,
    strokeWidth: 1.25,
  });
}

/** Arco de ángulo centrado en `at`, desde el ángulo `a0` hasta `a1` (radianes, sentido antihorario), radio en píxeles. */
export function AngleArc({
  at = [0, 0],
  a0,
  a1,
  r = 26,
  color = "var(--ink-2)",
  width = 1.5,
  fill,
}: {
  at?: Vec2;
  a0: number;
  a1: number;
  r?: number;
  color?: string;
  width?: number;
  fill?: string;
}) {
  const { sx, sy } = usePlot();
  const cx = sx(at[0]);
  const cy = sy(at[1]);
  let span = a1 - a0;
  while (span < 0) span += 2 * Math.PI;
  while (span > 2 * Math.PI) span -= 2 * Math.PI;
  if (span < 1e-3) return null;
  const p = (a: number): Vec2 => [cx + r * Math.cos(a), cy - r * Math.sin(a)];
  const [x0, y0] = p(a0);
  const [x1, y1] = p(a0 + span);
  const large = span > Math.PI ? 1 : 0;
  const arc = `M${x0},${y0} A${r},${r} 0 ${large} 0 ${x1},${y1}`;
  return createElement(
    "g",
    null,
    fill
      ? createElement("path", {
          d: `M${cx},${cy} L${x0},${y0} A${r},${r} 0 ${large} 0 ${x1},${y1} Z`,
          fill,
          stroke: "none",
        })
      : null,
    createElement("path", {
      d: arc,
      fill: "none",
      stroke: color,
      strokeWidth: width,
    }),
  );
}

/** Texto SVG pequeño (no KaTeX) en coordenadas matemáticas, en tinta secundaria. */
export function PlotText({
  at,
  children,
  anchor = "middle",
  offset = [0, 0],
  style,
}: {
  at: Vec2;
  children: string;
  anchor?: "start" | "middle" | "end";
  offset?: Vec2;
  style?: CSSProperties;
}) {
  const { sx, sy } = usePlot();
  return createElement(
    "text",
    {
      x: sx(at[0]) + offset[0],
      y: sy(at[1]) + offset[1],
      textAnchor: anchor,
      style: {
        fill: "var(--ink-3)",
        fontFamily: "var(--font-sans)",
        fontSize: 11.5,
        fontWeight: 560,
        pointerEvents: "none",
        paintOrder: "stroke",
        stroke: "var(--viz-surface)",
        strokeWidth: 3,
        ...style,
      },
    },
    children,
  );
}

/** Estilo común de los botones pequeños de preajustes dentro de los paneles. */
export const chipStyle: CSSProperties = {
  fontFamily: "var(--font-sans)",
  fontSize: 12,
  fontWeight: 560,
  padding: "3px 9px",
  borderRadius: 6,
  border: "1px solid var(--line-strong)",
  background: "var(--viz-surface)",
  color: "var(--ink-2)",
  cursor: "pointer",
};
