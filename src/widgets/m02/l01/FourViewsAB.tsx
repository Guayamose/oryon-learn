import {
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  Widget,
  Segmented,
  Button,
  Readout,
  Player,
  useStepper,
  RichText,
  Tex,
  rng,
} from "@/widgets/kit";
import {
  C,
  num,
  numU,
  coef,
  texCol,
  texMat,
  useElementWidth,
  type Mat,
} from "./lib";

type View = "entries" | "cols" | "rows" | "outer";
type Idx = "i" | "j" | "k";

/** Orden de los bucles de cada vista (de fuera hacia dentro). */
const ORDERS: Record<View, [Idx, Idx, Idx]> = {
  entries: ["i", "j", "k"],
  cols: ["j", "k", "i"],
  rows: ["i", "k", "j"],
  outer: ["k", "i", "j"],
};

const VIEWS: { value: View; label: string }[] = [
  { value: "entries", label: "Entradas" },
  { value: "cols", label: "Columnas" },
  { value: "rows", label: "Filas" },
  { value: "outer", label: "Exteriores" },
];

/** El índice de suma k identifica columna k de A, fila k de B y término k de la suma: tiene color propio. */
const KC = [C.a1, C.a2, C.a3];

const A0: Mat = [
  [1, 2, 0],
  [0, 1, -1],
  [3, 0, 1],
];
const B0: Mat = [
  [2, 0, 1],
  [1, -1, 0],
  [0, 2, 3],
];

const N = 3;
const TOTAL = N * N * N;
/** Paso inicial: c11 ya terminada y c12 a medias, para que el primer vistazo muestre el mecanismo. */
const S0 = 5;

function tripleAt(view: View, t: number): Record<Idx, number> {
  const o = ORDERS[view];
  const r = { i: 0, j: 0, k: 0 } as Record<Idx, number>;
  r[o[0]] = Math.floor(t / 9);
  r[o[1]] = Math.floor(t / 3) % 3;
  r[o[2]] = t % 3;
  return r;
}

function orderIndex(view: View, i: number, j: number, k: number): number {
  const v: Record<Idx, number> = { i, j, k };
  const o = ORDERS[view];
  return v[o[0]] * 9 + v[o[1]] * 3 + v[o[2]];
}

const sub = (a: number, b: number) => `${a + 1}${b + 1}`;

/**
 * Las cuatro caras de AB, paso a paso: entrada a entrada (productos escalares), por columnas (A por cada columna de B),
 * por filas (cada fila de A por B) o acumulando productos exteriores de rango uno. Cada paso es una multiplicación
 * a_ik b_kj; el registro de las 27 multiplicaciones muestra que las cuatro vistas hacen exactamente las mismas, en otro orden.
 */
export default function FourViewsAB({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [view, setView] = useState<View>("entries");
  const [A, setA] = useState<Mat>(A0);
  const [B, setB] = useState<Mat>(B0);
  const [seed, setSeed] = useState(1);
  const stepper = useStepper(TOTAL + 1, { interval: 520 });
  const { setStep, setPlaying } = stepper;
  useEffect(() => setStep(S0), [setStep]);
  const s = stepper.step; // multiplicaciones hechas
  const [ref, width] = useElementWidth<HTMLDivElement>(700);
  const compact = width < 560;
  const cell = compact ? 30 : 40;

  const cur = s > 0 ? tripleAt(view, s - 1) : null;
  const done = (i: number, j: number, k: number) =>
    orderIndex(view, i, j, k) < s;

  const { partial, count } = useMemo(() => {
    const p: number[][] = Array.from({ length: N }, () => new Array(N).fill(0));
    const c: number[][] = Array.from({ length: N }, () => new Array(N).fill(0));
    for (let t = 0; t < s; t++) {
      const { i, j, k } = tripleAt(view, t);
      p[i][j] += A[i][k] * B[k][j];
      c[i][j] += 1;
    }
    return { partial: p, count: c };
  }, [view, s, A, B]);

  const touched = count.flat().filter((c) => c > 0).length;
  const finished = count.flat().filter((c) => c === N).length;
  const adds = s - touched;
  const partialRank = useMemo(() => rank(partial), [partial]);

  // grupo de contexto del paso actual (o del primero si aún no se ha empezado)
  const g = cur ?? tripleAt(view, 0);

  const newMatrices = () => {
    const r = rng(1000 + seed);
    const m = () =>
      Array.from({ length: N }, () =>
        Array.from({ length: N }, () => r.int(-3, 3)),
      );
    setA(m());
    setB(m());
    setSeed(seed + 1);
    setPlaying(false);
  };
  const reset = () => {
    setA(A0);
    setB(B0);
    setView("entries");
    setPlaying(false);
    setStep(S0);
  };

  /* ---------------- estilos de celda ---------------- */
  const inGroupA = (i: number, k: number) =>
    view === "entries"
      ? i === g.i
      : view === "cols"
        ? k === g.k
        : view === "rows"
          ? i === g.i
          : k === g.k;
  const inGroupB = (k: number, j: number) =>
    view === "entries"
      ? j === g.j
      : view === "cols"
        ? j === g.j
        : view === "rows"
          ? k === g.k
          : k === g.k;
  const inGroupC = (i: number, j: number) =>
    view === "entries"
      ? i === g.i && j === g.j
      : view === "cols"
        ? j === g.j
        : view === "rows"
          ? i === g.i
          : true;
  const showGroup = s > 0 && s < TOTAL;

  const cellBase: CSSProperties = {
    width: cell,
    height: cell,
    display: "grid",
    placeItems: "center",
    borderRadius: 6,
    fontFamily: "var(--font-mono)",
    fontVariantNumeric: "tabular-nums",
    fontSize: compact ? 13 : 15,
    color: "var(--ink)",
    position: "relative",
    transition:
      "background var(--dur-2) var(--ease-out), box-shadow var(--dur-2) var(--ease-out)",
  };
  const ring = (color: string, w = 2): CSSProperties => ({
    boxShadow: `inset 0 0 0 ${w}px ${color}`,
  });
  const groupBg: CSSProperties = { background: "var(--surface-3)" };
  const opGroup: CSSProperties = {
    display: "flex",
    alignItems: "center",
    gap: compact ? 6 : 12,
  };
  const axisTag: CSSProperties = {
    fontSize: "var(--text-xs)",
    color: "var(--ink-3)",
    lineHeight: 1,
    whiteSpace: "nowrap",
  };

  const aCell = (i: number, k: number): CSSProperties => {
    const isCur = cur && cur.i === i && cur.k === k;
    return {
      ...cellBase,
      ...(showGroup && inGroupA(i, k) ? groupBg : {}),
      ...(isCur && s < TOTAL
        ? {
            ...ring(KC[k]),
            background: `color-mix(in srgb, ${KC[k]} 16%, var(--viz-surface))`,
            fontWeight: 700,
          }
        : {}),
    };
  };
  const bCell = (k: number, j: number): CSSProperties => {
    const isCur = cur && s < TOTAL && cur.k === k && cur.j === j;
    return {
      ...cellBase,
      ...(showGroup && inGroupB(k, j) ? groupBg : {}),
      ...(isCur
        ? {
            ...ring(KC[k]),
            background: `color-mix(in srgb, ${KC[k]} 16%, var(--viz-surface))`,
            fontWeight: 700,
          }
        : {}),
    };
  };
  const cCell = (i: number, j: number): CSSProperties => {
    const isCur = cur && cur.i === i && cur.j === j;
    const c = count[i][j];
    return {
      ...cellBase,
      ...(showGroup && inGroupC(i, j) ? groupBg : {}),
      color:
        c === N ? "var(--ink)" : c > 0 ? "var(--ink-2)" : "var(--ink-muted)",
      ...(isCur && s < TOTAL ? { ...ring(C.result), fontWeight: 700 } : {}),
    };
  };

  /** Marcas de progreso de c_ij: un segmento por cada término k ya sumado, en el color de k. */
  const progress = (i: number, j: number) => (
    <span
      style={{
        position: "absolute",
        left: 5,
        right: 5,
        bottom: 3,
        display: "flex",
        gap: 2,
      }}
      aria-hidden="true"
    >
      {[0, 1, 2].map((k) => (
        <span
          key={k}
          style={{
            flex: 1,
            height: 2.5,
            borderRadius: 2,
            background: done(i, j, k) ? KC[k] : "var(--line)",
          }}
        />
      ))}
    </span>
  );

  const grid = (
    m: Mat,
    name: string,
    style: (r: number, c: number) => CSSProperties,
    content: (r: number, c: number) => ReactNode,
    markers?: "cols" | "rows",
  ) => (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 4,
      }}
    >
      <div style={{ display: "flex", alignItems: "stretch", gap: 4 }}>
        {markers === "rows" && (
          <div
            style={{
              display: "grid",
              gridTemplateRows: `repeat(${N}, ${cell}px)`,
              gap: 3,
              padding: "3px 0",
            }}
            aria-hidden="true"
          >
            {[0, 1, 2].map((k) => (
              <span
                key={k}
                style={{
                  width: 4,
                  borderRadius: 2,
                  background: KC[k],
                  margin: "6px 0",
                }}
              />
            ))}
          </div>
        )}
        <span style={bracket("l")} />
        <div style={{ display: "flex", flexDirection: "column" }}>
          {markers === "cols" && (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: `repeat(${N}, ${cell}px)`,
                columnGap: 3,
                height: 4,
                marginBottom: 2,
              }}
              aria-hidden="true"
            >
              {[0, 1, 2].map((k) => (
                <span
                  key={k}
                  style={{
                    height: 4,
                    borderRadius: 2,
                    background: KC[k],
                    margin: "0 6px",
                  }}
                />
              ))}
            </div>
          )}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: `repeat(${N}, ${cell}px)`,
              gap: 3,
              padding: "3px 0",
            }}
            role="grid"
            aria-label={name}
          >
            {m.map((row, r) =>
              row.map((_, c) => (
                <div key={`${r}${c}`} style={style(r, c)} role="gridcell">
                  {content(r, c)}
                </div>
              )),
            )}
          </div>
        </div>
        <span style={bracket("r")} />
      </div>
      <Tex>{name}</Tex>
    </div>
  );

  /* ---------------- fórmula del grupo actual ---------------- */
  const kState = (k: number): "done" | "cur" | "todo" =>
    !cur ? "todo" : k < cur.k ? "done" : k === cur.k ? "cur" : "todo";
  const finishedAll = s === TOTAL;

  let symbolic: string[] = [];
  let numeric: string[] = [];
  let lhs = "";
  let rhs = "";
  if (view === "entries") {
    lhs = `c_{${sub(g.i, g.j)}}`;
    symbolic = [0, 1, 2].map((k) => `a_{${sub(g.i, k)}}b_{${sub(k, g.j)}}`);
    numeric = [0, 1, 2].map(
      (k) => `${coef(A[g.i][k])}\\cdot${coef(B[k][g.j])}`,
    );
    rhs = num(A[g.i].reduce((acc, a, k) => acc + a * B[k][g.j], 0));
  } else if (view === "cols") {
    lhs = `\\vb{c}_{${g.j + 1}}`;
    symbolic = [0, 1, 2].map((k) => `b_{${sub(k, g.j)}}\\vb{a}_{${k + 1}}`);
    numeric = [0, 1, 2].map(
      (k) => `${coef(B[k][g.j])}${texCol(A.map((r) => r[k]))}`,
    );
    rhs = texCol(A.map((r) => r.reduce((acc, a, k) => acc + a * B[k][g.j], 0)));
  } else if (view === "rows") {
    lhs = `\\tilde{\\vb{c}}_{${g.i + 1}}\\T`;
    symbolic = [0, 1, 2].map(
      (k) => `a_{${sub(g.i, k)}}\\tilde{\\vb{b}}_{${k + 1}}\\T`,
    );
    numeric = [0, 1, 2].map(
      (k) =>
        `${coef(A[g.i][k])}\\begin{bmatrix} ${B[k].map((x) => num(x)).join(" & ")} \\end{bmatrix}`,
    );
    rhs = `\\begin{bmatrix} ${[0, 1, 2].map((j) => num(A[g.i].reduce((acc, a, k) => acc + a * B[k][j], 0))).join(" & ")} \\end{bmatrix}`;
  } else {
    lhs = "\\mat{C}";
    symbolic = [0, 1, 2].map(
      (k) => `\\vb{a}_{${k + 1}}\\tilde{\\vb{b}}_{${k + 1}}\\T`,
    );
    const kk = g.k;
    const outer = A.map((r) => B[kk].map((b) => r[kk] * b));
    numeric = [
      `${texCol(A.map((r) => r[kk]))}\\begin{bmatrix} ${B[kk].map((x) => num(x)).join(" & ")} \\end{bmatrix} = ${texMat(outer)}`,
    ];
    rhs = "";
  }

  /** Término k de la fórmula: el actual va recuadrado en el color de k y los ya sumados, subrayados en ese color. */
  const termStyle = (st: "done" | "cur" | "todo", k: number): CSSProperties => ({
    padding: "2px 5px",
    borderRadius: 6,
    background:
      st === "cur"
        ? `color-mix(in srgb, ${KC[k]} 16%, var(--viz-surface))`
        : "transparent",
    boxShadow:
      st === "cur"
        ? `inset 0 0 0 1.5px ${KC[k]}`
        : st === "done"
          ? `inset 0 -2px 0 ${KC[k]}`
          : "none",
    opacity: st === "todo" ? 0.45 : 1,
    transition: "opacity var(--dur-2) var(--ease-out)",
  });

  const formulaRow = (
    parts: string[],
    states: ("done" | "cur" | "todo")[],
    left: string,
    right: string,
  ) => (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexWrap: "nowrap",
        gap: 2,
        whiteSpace: "nowrap",
      }}
    >
      <Tex>{left ? left + " =" : "="}</Tex>
      {parts.map((p, k) => (
        <span
          key={k}
          style={{ display: "inline-flex", alignItems: "center", gap: 2 }}
        >
          {k > 0 && <Tex>{"+"}</Tex>}
          <span style={termStyle(states[k], k)}>
            <Tex>{p}</Tex>
          </span>
        </span>
      ))}
      {right && <Tex>{"= " + right}</Tex>}
    </div>
  );

  const states = [0, 1, 2].map((k) => (finishedAll ? "done" : kState(k))) as (
    "done" | "cur" | "todo"
  )[];
  const groupLabel =
    view === "entries"
      ? "Entrada $c_{ij}$ = producto escalar de la fila $i$ de $\\mat{A}$ con la columna $j$ de $\\mat{B}$"
      : view === "cols"
        ? "Columna $j$ de $\\mat{C}$ = $\\mat{A}$ por la columna $j$ de $\\mat{B}$: combinación de las columnas de $\\mat{A}$"
        : view === "rows"
          ? "Fila $i$ de $\\mat{C}$ = fila $i$ de $\\mat{A}$ por $\\mat{B}$: combinación de las filas de $\\mat{B}$"
          : "$\\mat{C}$ = suma de tres productos exteriores (columna $k$ de $\\mat{A}$ por fila $k$ de $\\mat{B}$), cada uno de rango uno";


  const groupLabelEn =
    view === 'entries'
      ? 'Entry $c_{ij}$ = dot product of row $i$ of $\\mat{A}$ with column $j$ of $\\mat{B}$'
      : view === 'cols'
        ? 'Column $j$ of $\\mat{C}$ = $\\mat{A}$ times column $j$ of $\\mat{B}$: a combination of columns of $\\mat{A}$'
        : view === 'rows'
          ? 'Row $i$ of $\\mat{C}$ = row $i$ of $\\mat{A}$ times $\\mat{B}$: a combination of rows of $\\mat{B}$'
          : '$\\mat{C}$ = sum of three outer products (column $k$ of $\\mat{A}$ times row $k$ of $\\mat{B}$), each rank one';

  const [o0, o1, o2] = ORDERS[view];
  const loopCode = `for ${o0} in range(3):\n  for ${o1} in range(3):\n    for ${o2} in range(3):\n      C[i,j] += A[i,k]*B[k,j]`;

  return (
    <Widget
      locale={locale}
      hint={en ? "Choose a view and play it. Switch views halfway: the multiplication count stays the same, but which products have been computed changes." : "Elige una vista y reprodúcela. Cambia de vista a mitad: el contador de multiplicaciones no cambia, pero sí qué productos se han hecho."}
      onReset={reset}
      controls={
        <>
          <Player locale={locale} stepper={stepper} label={() => ""} />
          <div>
            <Button onClick={newMatrices}>{en ? 'New matrices' : 'Nuevas matrices'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout
            label={en ? "Multiplications" : "Multiplicaciones"}
            value={`${s} / ${TOTAL}`}
            emphasis
          />
          <Readout label={en ? "Additions" : "Sumas"} value={`${adds} / ${N * N * (N - 1)}`} />
          <Readout
            label={en ? "Completed entries of $\\mat{C}$" : "Entradas de $\\mat{C}$ terminadas"}
            value={`${finished} / ${N * N}`}
          />
          <Readout
            label={en ? "Rank of partial $\\mat{C}$" : "Rango de $\\mat{C}$ parcial"}
            value={String(partialRank)}
          />
          <Readout
            label={en ? "Current step $(i, j, k)$" : "Paso actual $(i, j, k)$"}
            value={
              cur ? `(${cur.i + 1}, ${cur.j + 1}, ${cur.k + 1})` : (en ? "none" : "ninguno")
            }
          />
          <div style={{ marginTop: 6 }}>
            <div
              style={{
                fontSize: "var(--text-xs)",
                color: "var(--ink-3)",
                marginBottom: 3,
              }}
            >
              {en ? 'Loop order' : 'Orden de los bucles'}
            </div>
            <pre
              style={{
                margin: 0,
                fontFamily: "var(--font-mono)",
                fontSize: 11.5,
                lineHeight: 1.5,
                color: "var(--ink-2)",
                background: "var(--surface-3)",
                borderRadius: 6,
                padding: "6px 8px",
                whiteSpace: "pre",
              }}
            >
              {loopCode}
            </pre>
          </div>
        </>
      }
    >
      <div
        ref={ref}
        style={{
          display: "flex",
          flexDirection: "column",
          gap: compact ? 14 : 18,
          padding: compact ? "4px 0" : "8px 4px",
        }}
      >
        <div style={{ display: "flex", justifyContent: "center" }}>
          <Segmented value={view} onChange={setView} options={en ? VIEWS.map(v => ({ ...v, label: ({ entries: 'Entries', cols: 'Columns', rows: 'Rows', outer: 'Outer products' } as const)[v.value] })) : VIEWS} />
        </div>
        {/* A · B = C */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "center",
            gap: compact ? "10px 6px" : "10px 12px",
          }}
        >
          {grid(A, "\\mat{A}", aCell, (r, c) => numU(A[r][c]), "cols")}
          {/* cada operador va con la matriz que le sigue, para que al partirse la fila no quede colgando */}
          <div style={opGroup}>
            <Tex>{"\\times"}</Tex>
            {grid(B, "\\mat{B}", bCell, (r, c) => numU(B[r][c]), "rows")}
          </div>
          <div style={opGroup}>
            <Tex>{"="}</Tex>
            {grid(partial, "\\mat{C} = \\mat{A}\\mat{B}", cCell, (r, c) => (
              <>
                {count[r][c] > 0 ? numU(partial[r][c]) : "·"}
                {progress(r, c)}
              </>
            ))}
          </div>
        </div>

        {/* fórmula del grupo */}
        <div style={{ borderTop: "1px solid var(--line)", paddingTop: 12 }}>
          <RichText as="div" text={en ? groupLabelEn : groupLabel} />
          <div
            style={{
              overflowX: "auto",
              padding: "10px 0 2px",
              fontSize: compact ? 14 : 16,
            }}
          >
            {formulaRow(symbolic, states, lhs, "")}
            <div style={{ height: 8 }} />
            {view === "outer" ? (
              <div style={{ display: "flex", justifyContent: "center" }}>
                <span
                  style={termStyle(
                    finishedAll ? "done" : cur ? "cur" : "todo",
                    g.k,
                  )}
                >
                  <Tex>{`\\vb{a}_{${g.k + 1}}\\tilde{\\vb{b}}_{${g.k + 1}}\\T = ${numeric[0]}`}</Tex>
                </span>
              </div>
            ) : (
              formulaRow(numeric, states, "", rhs)
            )}
          </div>
        </div>

        {/* registro de las 27 multiplicaciones */}
        <div style={{ borderTop: "1px solid var(--line)", paddingTop: 12 }}>
          <RichText
            as="div"
            text={en ? "Log of the 27 multiplications $a_{ik}b_{kj}$, grouped by summation index $k$" : "Registro de las 27 multiplicaciones $a_{ik}b_{kj}$, agrupadas por el índice de suma $k$"}
          />
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "center",
              gap: compact ? 10 : 22,
              marginTop: 10,
            }}
          >
            {[0, 1, 2].map((k) => (
              <div
                key={k}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 5,
                }}
              >
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    fontSize: "var(--text-xs)",
                    color: "var(--ink-2)",
                  }}
                >
                  <span
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: 2,
                      background: KC[k],
                    }}
                    aria-hidden="true"
                  />
                  <Tex>{`k = ${k + 1}`}</Tex>
                </span>
                {/* ejes del bloque: j recorre las columnas e i las filas (solo rotulados en el primero) */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "auto auto",
                    gridTemplateRows: "auto auto",
                    columnGap: 4,
                    rowGap: 3,
                  }}
                >
                  <span />
                  <span
                    style={{ ...axisTag, visibility: k === 0 ? "visible" : "hidden" }}
                    aria-hidden="true"
                  >
                    j →
                  </span>
                  <span
                    style={{
                      ...axisTag,
                      visibility: k === 0 ? "visible" : "hidden",
                      alignSelf: "start",
                      paddingTop: compact ? 7 : 9,
                    }}
                    aria-hidden="true"
                  >
                    i ↓
                  </span>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: `repeat(${N}, ${compact ? 26 : 30}px)`,
                    gap: 3,
                  }}
                  role="group"
                  aria-label={(en ? `Multiplications with k = ${k + 1}: row i, column j` : `Multiplicaciones con k = ${k + 1}: fila i, columna j`)}
                >
                  {[0, 1, 2].map((i) =>
                    [0, 1, 2].map((j) => {
                      const d = done(i, j, k);
                      const isCur =
                        cur &&
                        s < TOTAL &&
                        cur.i === i &&
                        cur.j === j &&
                        cur.k === k;
                      return (
                        <div
                          key={`${i}${j}`}
                          title={`a${i + 1}${k + 1}·b${k + 1}${j + 1}`}
                          role="img"
                          aria-label={`a${i + 1}${k + 1}·b${k + 1}${j + 1}${d ? ` = ${numU(A[i][k] * B[k][j])}` : (en ? ", pending" : ", pendiente")}`}
                          style={{
                            height: compact ? 26 : 30,
                            display: "grid",
                            placeItems: "center",
                            borderRadius: 5,
                            fontFamily: "var(--font-mono)",
                            fontSize: 11,
                            color: "var(--ink-2)",
                            background: d
                              ? `color-mix(in srgb, ${KC[k]} 26%, var(--viz-surface))`
                              : "transparent",
                            border: d
                              ? "1px solid transparent"
                              : "1px dashed var(--line-strong)",
                            boxShadow: isCur ? `0 0 0 2px ${KC[k]}` : "none",
                            transition:
                              "background var(--dur-2) var(--ease-out)",
                          }}
                        >
                          {d ? numU(A[i][k] * B[k][j]) : ""}
                        </div>
                      );
                    }),
                  )}
                </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Widget>
  );
}

/** Rango numérico de una matriz pequeña por eliminación gaussiana con pivoteo parcial. */
function rank(m: Mat, tol = 1e-9): number {
  const a = m.map((r) => [...r]);
  const rows = a.length;
  const cols = a[0].length;
  const scale = Math.max(1, ...a.flat().map(Math.abs));
  let r = 0;
  for (let c = 0; c < cols && r < rows; c++) {
    let p = r;
    for (let i = r + 1; i < rows; i++)
      if (Math.abs(a[i][c]) > Math.abs(a[p][c])) p = i;
    if (Math.abs(a[p][c]) <= tol * scale) continue;
    [a[r], a[p]] = [a[p], a[r]];
    for (let i = r + 1; i < rows; i++) {
      const f = a[i][c] / a[r][c];
      for (let j = c; j < cols; j++) a[i][j] -= f * a[r][j];
    }
    r++;
  }
  return r;
}

function bracket(side: "l" | "r"): CSSProperties {
  return {
    width: 7,
    border: "1.5px solid var(--ink-2)",
    ...(side === "l"
      ? { borderRight: 0, borderRadius: "3px 0 0 3px" }
      : { borderLeft: 0, borderRadius: "0 3px 3px 0" }),
  };
}
