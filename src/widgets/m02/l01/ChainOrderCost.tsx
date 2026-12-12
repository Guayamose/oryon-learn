import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { Check } from "lucide-react";
import {
  Widget,
  Select,
  Slider,
  Readout,
  Callout,
  RichText,
  Tex,
} from "@/widgets/kit";
import { sciTex, intU, useElementWidth } from "./lib";

/** Una cadena de factores: nombres en TeX y dimensiones simbólicas (p0 × p1, p1 × p2, ...). */
interface Preset {
  label: string;
  factors: string[];
  /** dimensiones de la cadena como nombres de parámetro o números fijos */
  dims: (string | number)[];
  params: Record<string, number>; // exponente base 2 por defecto
  note: string;
}

const PRESETS: Record<string, Preset> = {
  xyz: {
    label: "x yᵀ z (tres vectores)",
    factors: ["\\vb{x}", "\\vb{y}\\T", "\\vb{z}"],
    dims: ["n", 1, "n", 1],
    params: { n: 10 },
    note: "$(\\vb{x}\\vb{y}\\T)\\vb{z}$ construye una matriz $n \\times n$ entera solo para reducirla después a un vector; $\\vb{x}(\\vb{y}\\T\\vb{z})$ es un escalar por un vector.",
  },
  abx: {
    label: "A B x (dos matrices y un vector)",
    factors: ["\\mat{A}", "\\mat{B}", "\\vb{x}"],
    dims: ["n", "n", "n", 1],
    params: { n: 10 },
    note: "Si solo necesitas $(\\mat{A}\\mat{B})\\vb{x}$, no formes $\\mat{A}\\mat{B}$: $\\mat{A}(\\mat{B}\\vb{x})$ son dos productos matriz-vector.",
  },
  lora: {
    label: "LoRA: B A x",
    factors: ["\\mat{B}", "\\mat{A}", "\\vb{x}"],
    dims: ["d", "r", "k", 1],
    params: { d: 12, r: 4, k: 12 },
    note: "Para un vector, el adaptador de bajo rango $\\mat{B}\\mat{A}$ ($d \\times r$ por $r \\times k$) se aplica como $\\mat{B}(\\mat{A}\\vb{x})$: cuesta $2r(d + k)$ en lugar de $2drk + 2dk$. En inferencia con lotes grandes compensa sumar $\\mat{B}\\mat{A}$ a $\\mat{W}$ una sola vez: ese coste fijo se amortiza entre todos los tokens.",
  },
  attn: {
    label: "Atención lineal: Q Kᵀ V",
    factors: ["\\mat{Q}", "\\mat{K}\\T", "\\mat{V}"],
    dims: ["T", "d", "T", "d"],
    params: { T: 12, d: 6 },
    note: "Con la softmax, $\\softmax(\\mat{Q}\\mat{K}\\T)\\mat{V}$ obliga a calcular las $T^2$ entradas de $\\mat{Q}\\mat{K}\\T$. La atención lineal suprime la softmax precisamente para poder agrupar $\\mat{Q}(\\mat{K}\\T\\mat{V})$.",
  },
  four: {
    label: "Cuatro matrices",
    factors: ["\\mat{A}_1", "\\mat{A}_2", "\\mat{A}_3", "\\mat{A}_4"],
    dims: ["p_0", "p_1", "p_2", "p_3", "p_4"],
    params: { p_0: 10, p_1: 4, p_2: 10, p_3: 4, p_4: 10 },
    note: "Con cuatro factores hay cinco órdenes; con $k$ factores, el número de Catalan $C_{k-1}$, que crece exponencialmente (del orden de $4^k/k^{3/2}$). Fíjate en que el orden «equilibrado» puede ser el peor.",
  },
};

interface Tree {
  tex: string;
  cost: number;
  maxInter: number;
  interShape: [number, number] | null;
  steps: { left: [number, number]; right: [number, number]; flops: number }[];
}

/** Enumera todas las parentizaciones de la cadena con su coste en flops (2mnp por producto). */
function enumerate(names: string[], p: number[]): Tree[] {
  const k = names.length;
  const memo = new Map<string, Tree[]>();
  const rec = (i: number, j: number): Tree[] => {
    const key = `${i},${j}`;
    const hit = memo.get(key);
    if (hit) return hit;
    let out: Tree[] = [];
    if (i === j)
      out = [
        { tex: names[i], cost: 0, maxInter: 0, interShape: null, steps: [] },
      ];
    else
      for (let m = i; m < j; m++)
        for (const L of rec(i, m))
          for (const R of rec(m + 1, j)) {
            const flops = 2 * p[i] * p[m + 1] * p[j + 1];
            const isRoot = i === 0 && j === k - 1;
            const size = p[i] * p[j + 1];
            let maxInter = Math.max(L.maxInter, R.maxInter);
            let interShape =
              L.maxInter >= R.maxInter ? L.interShape : R.interShape;
            if (!isRoot && size > maxInter) {
              maxInter = size;
              interShape = [p[i], p[j + 1]];
            }
            const tex = isRoot ? `${L.tex}${R.tex}` : `(${L.tex}${R.tex})`;
            out.push({
              tex,
              cost: L.cost + R.cost + flops,
              maxInter,
              interShape,
              steps: [
                ...L.steps,
                ...R.steps,
                { left: [p[i], p[m + 1]], right: [p[m + 1], p[j + 1]], flops },
              ],
            });
          }
    memo.set(key, out);
    return out;
  };
  return rec(0, k - 1);
}

/**
 * Coste de una cadena de productos según dónde se pongan los paréntesis. El producto es asociativo: todas las
 * parentizaciones dan el mismo resultado, pero su coste (2mnp flops por producto) puede diferir en órdenes de magnitud.
 * El usuario elige una cadena real (x yᵀ z, A B x, LoRA, atención lineal o cuatro matrices) y mueve sus dimensiones.
 */
export default function ChainOrderCost({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [presetKey, setPresetKey] = useState<string>("lora");
  const preset = PRESETS[presetKey];
  const [params, setParams] = useState<Record<string, number>>({
    ...PRESETS.lora.params,
  });
  const [ref, width] = useElementWidth<HTMLDivElement>(640);
  const narrow = width < 520;

  const choose = (k: string) => {
    setPresetKey(k);
    setParams({ ...PRESETS[k].params });
  };
  const reset = () => choose("lora");

  const p = preset.dims.map((d) =>
    typeof d === "number" ? d : 2 ** (params[d] ?? 0),
  );
  const trees = useMemo(
    () => enumerate(preset.factors, p),
    [presetKey, p.join(",")],
  ); // eslint-disable-line react-hooks/exhaustive-deps
  const best = Math.min(...trees.map((t) => t.cost));
  const worst = Math.max(...trees.map((t) => t.cost));
  const worstTree = trees.find((t) => t.cost === worst)!;
  const lo =
    Math.floor(Math.log10(Math.max(1, best))) - (best === worst ? 1 : 0);
  const hi = Math.max(lo + 2, Math.ceil(Math.log10(Math.max(1, worst))));
  const frac = (c: number) => (Math.log10(Math.max(1, c)) - lo) / (hi - lo);

  const paramNames = Object.keys(preset.params);

  // diagrama de puntos sobre un eje logarítmico (la longitud de una barra no sería proporcional al coste)
  const dotTrack: CSSProperties = {
    position: "relative",
    height: 14,
  };
  const ratioText = (r: number) =>
    `× ${r >= 10 ? intU(r) : r.toFixed(1).replace(/\.0$/, "")}`;
  const tickStyle: CSSProperties = {
    position: "absolute",
    top: 0,
    transform: "translateX(-50%)",
    fontFamily: "var(--font-sans)",
    fontSize: 11,
    color: "var(--viz-text)",
    whiteSpace: "nowrap",
  };
  const ticks: number[] = [];
  const stepT = hi - lo > 8 ? 2 : 1;
  for (let e = lo; e <= hi; e += stepT) ticks.push(e);

  const exprCol = narrow ? "1fr" : "minmax(8.5rem, 15rem) 1fr 6.2rem";

  return (
    <Widget
      locale={locale}
      hint={en ? "Choose a chain and change its dimensions (in powers of 2): compare the cost of each parenthesization." : "Elige una cadena y cambia sus dimensiones (en potencias de 2): compara el coste de cada forma de poner los paréntesis."}
      onReset={reset}
      controls={
        <>
          <Select
            label={en ? "Chain" : "Cadena"}
            value={presetKey}
            onChange={choose}
            options={Object.entries(PRESETS).map(([value, v]) => ({
              value,
              label: en ? ({ xyz: 'x yᵀ z (three vectors)', abx: 'A B x (two matrices and a vector)', lora: 'LoRA: B A x', attn: 'Linear attention: Q Kᵀ V', four: 'Four matrices' } as Record<string, string>)[value] : v.label,
            }))}
          />
          {paramNames.map((name) => (
            <Slider
              key={`${presetKey}-${name}`}
              label={`$${name}$`}
              value={params[name]}
              min={0}
              max={14}
              step={1}
              onChange={(v) => setParams({ ...params, [name]: v })}
              format={(v) => intU(2 ** v)}
            />
          ))}
        </>
      }
      readouts={
        <>
          <Readout
            label={en ? "Worst / best" : "Peor / mejor"}
            value={best > 0 ? ratioText(worst / best) : "× 1"}
            emphasis
          />
          <Readout
            label={en ? "Best cost" : "Mejor coste"}
            tex
            value={`${sciTex(best)}\\ \\text{flops}`}
          />
          <Readout
            label={en ? "Worst cost" : "Peor coste"}
            tex
            value={`${sciTex(worst)}\\ \\text{flops}`}
          />
          {worstTree.interShape && (
            <Readout
              label={en ? "Intermediate (worst)" : "Intermedio (peor)"}
              value={`${intU(worstTree.interShape[0])}×${intU(worstTree.interShape[1])}`}
            />
          )}
          {worstTree.interShape && (
            <Readout
              label={en ? "Its float32 size" : "Su tamaño en float32"}
              value={bytes(worstTree.maxInter * 4)}
            />
          )}
        </>
      }
    >
      <div ref={ref} style={{ padding: "6px 4px 2px" }}>
        <p style={{ fontSize: 12, color: "var(--ink-2)", margin: "0 0 12px" }}>
          {en
            ? "Cost model: 2mnp flops for an m×n by n×p product, including vector products. This is a conventional approximation."
            : "Modelo de coste: 2mnp flops para un producto m×n por n×p, incluidos los productos con vectores. Es una aproximación convencional."}
        </p>
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            alignItems: "flex-start",
            gap: narrow ? 14 : 22,
            flexWrap: "wrap",
            padding: "2px 0 16px",
          }}
        >
          {preset.factors.map((f, i) => (
            <div
              key={f}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 3,
              }}
            >
              <span style={{ fontSize: narrow ? 19 : 22 }}>
                <Tex>{f}</Tex>
              </span>
              <span
                style={{
                  fontSize: 12,
                  color: "var(--ink-2)",
                  whiteSpace: "nowrap",
                }}
              >
                <Tex>{`${dimName(preset.dims[i])} \\times ${dimName(preset.dims[i + 1])}`}</Tex>
              </span>
              <span
                style={{
                  fontFamily: "var(--font-mono)",
                  fontSize: 11,
                  color: "var(--ink-3)",
                  whiteSpace: "nowrap",
                }}
              >
                {`${intU(p[i])}×${intU(p[i + 1])}`}
              </span>
            </div>
          ))}
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: exprCol,
            alignItems: "center",
            gap: narrow ? "4px 10px" : "14px 14px",
          }}
        >
          {!narrow && <span />}
          <div
            style={{
              position: "relative",
              height: 18,
              marginRight: narrow ? NARROW_PAD : 0,
            }}
            aria-hidden="true"
          >
            {ticks.map((e) => (
              <span
                key={e}
                style={{
                  ...tickStyle,
                  left: `${((e - lo) / (hi - lo)) * 100}%`,
                }}
              >
                <Tex>{`10^{${e}}`}</Tex>
              </span>
            ))}
            {narrow && (
              <span
                style={{
                  position: "absolute",
                  top: 1,
                  right: -NARROW_PAD,
                  width: 32,
                  textAlign: "right",
                  fontSize: 11,
                  color: "var(--viz-text)",
                }}
              >
                flops
              </span>
            )}
          </div>
          {!narrow && (
            <span
              style={{
                fontSize: 11,
                color: "var(--viz-text)",
                textAlign: "right",
              }}
            >
              flops
            </span>
          )}
          {trees.map((t) => {
            const isBest = t.cost <= best * (1 + 1e-12);
            const ratio = best > 0 ? t.cost / best : 1;
            return (
              <Row key={t.tex} narrow={narrow}>
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    minWidth: 0,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      fontSize: 15,
                    }}
                  >
                    <Tex>{t.tex}</Tex>
                    {narrow && (
                      <span
                        style={{
                          marginLeft: "auto",
                          fontFamily: "var(--font-mono)",
                          fontSize: 12,
                          color: "var(--ink)",
                        }}
                      >
                        <Tex>{sciTex(t.cost)}</Tex>
                      </span>
                    )}
                  </div>
                  <span
                    style={{
                      fontFamily: "var(--font-mono)",
                      fontSize: 10.5,
                      color: "var(--ink-3)",
                      whiteSpace: "normal",
                      lineHeight: 1.35,
                    }}
                    title={en ? "Products in execution order" : "Productos en el orden en que se ejecutan"}
                  >
                    {t.steps
                      .map(
                        (st) =>
                          `(${intU(st.left[0])}×${intU(st.left[1])})(${intU(st.right[0])}×${intU(st.right[1])})`,
                      )
                      .join(" → ")}
                  </span>
                </div>
                <div
                  style={{ ...dotTrack, marginRight: narrow ? NARROW_PAD : 0 }}
                  role="img"
                  aria-label={`${intU(t.cost)} flops${isBest ? (en ? ", optimal" : ", óptimo") : `, ${ratioText(ratio)} ${en ? "relative to optimal" : "respecto al óptimo"}`}`}
                >
                  {ticks.map((e) => (
                    <span
                      key={e}
                      style={{
                        position: "absolute",
                        top: 0,
                        bottom: 0,
                        left: `${((e - lo) / (hi - lo)) * 100}%`,
                        width: 1,
                        background: "var(--viz-grid)",
                      }}
                    />
                  ))}
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      top: 6,
                      height: 2,
                      background: "var(--viz-grid)",
                    }}
                  />
                  <div
                    style={{
                      position: "absolute",
                      top: 6,
                      height: 2,
                      left: `${frac(best) * 100}%`,
                      width: `${Math.max(0, frac(t.cost) - frac(best)) * 100}%`,
                      background: "var(--ink-3)",
                      transition:
                        "width var(--dur-3) var(--ease-out), left var(--dur-3) var(--ease-out)",
                    }}
                  />
                  <div
                    style={{
                      position: "absolute",
                      top: 1,
                      width: 12,
                      height: 12,
                      borderRadius: "50%",
                      left: `calc(${frac(t.cost) * 100}% - 6px)`,
                      background: isBest
                        ? "var(--status-good)"
                        : "var(--seq-400)",
                      boxShadow: "0 0 0 2px var(--viz-surface)",
                      transition: "left var(--dur-3) var(--ease-out)",
                    }}
                  />
                </div>
                {!narrow && (
                  <div
                    style={{
                      textAlign: "right",
                      fontFamily: "var(--font-mono)",
                      fontSize: 12.5,
                      color: "var(--ink)",
                      lineHeight: 1.25,
                    }}
                  >
                    <Tex>{sciTex(t.cost)}</Tex>
                    <div
                      style={{
                        fontFamily: "var(--font-sans)",
                        fontSize: 11,
                        color: isBest ? "var(--success-ink)" : "var(--ink-3)",
                        display: "flex",
                        justifyContent: "flex-end",
                        alignItems: "center",
                        gap: 3,
                      }}
                    >
                      {isBest ? (
                        <>
                          <Check size={12} aria-hidden="true" /> {en ? "optimal" : "óptimo"}
                        </>
                      ) : (
                        ratioText(ratio)
                      )}
                    </div>
                  </div>
                )}
                {narrow && (
                  <div
                    style={{
                      fontSize: 11,
                      color: isBest ? "var(--success-ink)" : "var(--ink-3)",
                      display: "flex",
                      alignItems: "center",
                      gap: 3,
                      marginTop: -2,
                      marginBottom: 6,
                    }}
                  >
                    {isBest ? (
                      <>
                        <Check size={12} aria-hidden="true" /> {en ? "optimal" : "óptimo"}
                      </>
                    ) : (
                      (en ? `${ratioText(ratio)} relative to optimal` : `${ratioText(ratio)} respecto al óptimo`)
                    )}
                  </div>
                )}
              </Row>
            );
          })}
        </div>
        <div style={{ marginTop: 14 }}>
          <Callout tone="info">
            <RichText text={en ? ({
xyz: '$(\\vb{x}\\vb{y}\\T)\\vb{z}$ constructs an entire $n \\times n$ matrix only to reduce it to a vector; $\\vb{x}(\\vb{y}\\T\\vb{z})$ is a scalar times a vector.',
abx: 'If you only need $(\\mat{A}\\mat{B})\\vb{x}$, do not form $\\mat{A}\\mat{B}$: $\\mat{A}(\\mat{B}\\vb{x})$ uses two matrix-vector products.',
lora: 'For one vector, apply the low-rank adapter $\\mat{B}\\mat{A}$ ($d \\times r$ by $r \\times k$) as $\\mat{B}(\\mat{A}\\vb{x})$: it costs $2r(d + k)$ instead of $2drk + 2dk$. For large-batch inference, adding $\\mat{B}\\mat{A}$ to $\\mat{W}$ once can pay off: the fixed cost is amortized across tokens.',
attn: 'With softmax, $\\softmax(\\mat{Q}\\mat{K}\\T)\\mat{V}$ requires computing the $T^2$ entries of $\\mat{Q}\\mat{K}\\T$. Linear attention removes softmax precisely to allow grouping as $\\mat{Q}(\\mat{K}\\T\\mat{V})$.',
four: 'Four factors have five orders; with $k$ factors there are the Catalan number $C_{k-1}$, growing exponentially (order $4^k/k^{3/2}$). Notice that the balanced order can be the worst.',
} as Record<string, string>)[presetKey] : preset.note} />
          </Callout>
        </div>
      </div>
    </Widget>
  );
}

/** En pantallas anchas los hijos ocupan las celdas de la rejilla; en estrechas se apilan. */
function Row({ children, narrow }: { children: ReactNode; narrow: boolean }) {
  return narrow ? (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      {children}
    </div>
  ) : (
    <>{children}</>
  );
}

/** En pantallas estrechas, hueco a la derecha del eje para la unidad sin que la pise la última marca. */
const NARROW_PAD = 52;

const dimName = (d: string | number) => (typeof d === "number" ? String(d) : d);

function bytes(b: number): string {
  const u = ["B", "KiB", "MiB", "GiB", "TiB"];
  let i = 0;
  let v = b;
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v >= 100 ? Math.round(v) : v.toFixed(1).replace(/\.0$/, "")} ${u[i]}`;
}
