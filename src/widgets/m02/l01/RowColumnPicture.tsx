import { useState, type CSSProperties } from "react";
import {
  Widget,
  Plot,
  Arrow,
  DraggableVector,
  Draggable,
  InfiniteLine,
  Segment,
  PointMark,
  Label,
  MatrixInput,
  Toggle,
  Button,
  Readout,
  Callout,
  Legend,
  RichText,
  Tex,
  cross2,
  useThemeTokens,
  type Vec2,
  type Mat2,
} from "@/widgets/kit";
import {
  C,
  num,
  numU,
  texCol,
  coef,
  solve2,
  col2,
  fromCols2,
  snapTo,
  texTone,
  tc,
  RightAngleMark,
  useElementWidth,
} from "./lib";

const A0: Mat2 = [
  [1, -1],
  [1, 2],
];
const B0: Vec2 = [1, 4];

/** Término "a x_j" con signo para escribir una ecuación: " + 2x_2", " - x_2", "x_1"... */
function term(a: number, v: string, first: boolean): string {
  const r = Math.round(a * 100) / 100;
  if (Math.abs(r) < 1e-9) return first ? `0${v}` : "";
  const abs = Math.abs(r);
  const mag = Math.abs(abs - 1) < 1e-9 ? "" : num(abs);
  if (first) return `${r < 0 ? "-" : ""}${mag}${v}`;
  return ` ${r < 0 ? "-" : "+"} ${mag}${v}`;
}

/**
 * El mismo sistema 2x2 visto por filas y por columnas a la vez.
 * Izquierda: cada ecuación es una recta en el plano de x = (x1, x2), perpendicular a su vector fila; la solución es el corte.
 * Derecha: las columnas a1, a2 se combinan con esos mismos pesos para llegar a b. Mover b desplaza las rectas;
 * hacerlas paralelas equivale a alinear las columnas.
 */
export default function RowColumnPicture({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [A, setA] = useState<Mat2>(A0);
  const [b, setB] = useState<Vec2>(B0);
  const [xs, setXs] = useState<Vec2>([2, 1]);
  const [showRows, setShowRows] = useState(true);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>(800);
  const twoCols = width >= 600;
  const t = useThemeTokens();
  const tone = (i: number) => texTone(t.viz[i], t.theme);
  // en oscuro las bandas al 32 % se apagan hasta perder su color: se refuerzan
  const bandOpacity = t.theme === "dark" ? 0.5 : 0.32;

  const a1 = col2(A, 0);
  const a2 = col2(A, 1);
  const r1: Vec2 = [A[0][0], A[0][1]];
  const r2: Vec2 = [A[1][0], A[1][1]];
  const det = A[0][0] * A[1][1] - A[0][1] * A[1][0];
  const sameRows = Math.hypot(r1[0] - r2[0], r1[1] - r2[1]) < 1e-9;
  const singular = Math.abs(det) < 1e-9;
  const zeroRow = [Math.hypot(...r1) < 1e-9, Math.hypot(...r2) < 1e-9];

  // Solución: única si A es invertible. Si es singular y el sistema es compatible, se conserva la última x mientras
  // siga resolviéndolo y, si no, se toma una solución particular; si es incompatible, no hay x.
  const xSol = solve2(A, b);
  const resid = (v: Vec2) =>
    Math.hypot(
      A[0][0] * v[0] + A[0][1] * v[1] - b[0],
      A[1][0] * v[0] + A[1][1] * v[1] - b[1],
    );
  const consistent = !singular || isConsistent(A, b);
  const x: Vec2 =
    xSol ?? (resid(xs) < 1e-6 || !consistent ? xs : particular(A, b));
  const showX = consistent;
  // si b cae sobre la punta de una columna, su rótulo baja para no pisar el de la columna
  const bOnColumn = [a1, a2].some(
    (a) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.4,
  );

  const setMatrix = (m: Mat2) => {
    setA(m);
    const s = solve2(m, b);
    if (s) setXs(s);
  };
  const dragX = (p: Vec2) => {
    const q: Vec2 = [snapTo(p[0], 0.25), snapTo(p[1], 0.25)];
    setXs(q);
    setB([A[0][0] * q[0] + A[0][1] * q[1], A[1][0] * q[0] + A[1][1] * q[1]]);
  };
  const dragB = (p: Vec2) => {
    setB(p);
    const s = solve2(A, p);
    setXs(s ?? (isConsistent(A, p) ? particular(A, p) : xs));
  };
  const setCol = (j: 0 | 1, v: Vec2) => {
    const c1 = j === 0 ? v : a1;
    const c2 = j === 1 ? v : a2;
    setMatrix(fromCols2(c1, c2));
  };
  const reset = () => {
    setA(A0);
    setB(B0);
    setXs([2, 1]);
    setShowRows(true);
  };
  const makeParallel = () => {
    // a2 pasa a ser múltiplo de a1: filas proporcionales y rectas paralelas
    setMatrix(fromCols2(a1, [2 * a1[0], 2 * a1[1]]));
  };

  let status: { tone: "info" | "good" | "warn"; text: string };
  if (!singular)
    status = {
      tone: "good",
      text: "Las rectas se cortan en un punto y las columnas generan todo el plano: solución única.",
    };
  else if (zeroRow[0] && zeroRow[1])
    status = consistent
      ? {
          tone: "info",
          text: "$\\mat{A} = \\mat{0}$ y $\\vb{b} = \\vb{0}$: las dos ecuaciones dicen $0 = 0$ y todo $\\vb{x}$ es solución.",
        }
      : {
          tone: "warn",
          text: "$\\mat{A} = \\mat{0}$: las ecuaciones dicen $0 = b_i$ y con $\\vb{b} \\neq \\vb{0}$ no hay solución.",
        };
  else if (zeroRow[0] || zeroRow[1]) {
    const i = zeroRow[0] ? 1 : 2;
    status = consistent
      ? {
          tone: "info",
          text: `La ecuación ${i} es $0 = 0$ y no impone nada: las soluciones son toda la recta de la otra ecuación.`,
        }
      : {
          tone: "warn",
          text: `La ecuación ${i} dice $0 = b_${i}$ con $b_${i} \\neq 0$, que es imposible: no hay solución y $\\vb{b}$ queda fuera de la recta de las columnas.`,
        };
  } else if (consistent)
    status = {
      tone: "info",
      text: "Rectas coincidentes y $\\vb{b}$ en la recta de las columnas: infinitas soluciones.",
    };
  else
    status = {
      tone: "warn",
      text: "Rectas paralelas distintas y $\\vb{b}$ fuera de la recta de las columnas: no hay solución.",
    };


  if (en) {
    if (!singular) status = { tone: 'good', text: 'The lines meet at one point and the columns span the entire plane: a unique solution.' };
    else if (zeroRow[0] && zeroRow[1]) status = consistent
      ? { tone: 'info', text: '$\\mat{A} = \\mat{0}$ and $\\vb{b} = \\vb{0}$: both equations say $0 = 0$ and every $\\vb{x}$ is a solution.' }
      : { tone: 'warn', text: '$\\mat{A} = \\mat{0}$: the equations say $0 = b_i$ and with $\\vb{b} \\neq \\vb{0}$ there is no solution.' };
    else if (zeroRow[0] || zeroRow[1]) {
      const i = zeroRow[0] ? 1 : 2;
      status = consistent
        ? { tone: 'info', text: `Equation ${i} is $0 = 0$ and imposes no constraint: the solutions form the other equation's entire line.` }
        : { tone: 'warn', text: `Equation ${i} says $0 = b_${i}$ with $b_${i} \\neq 0$, which is impossible: no solution exists and $\\vb{b}$ is outside the columns' line.` };
    } else if (consistent) status = { tone: 'info', text: 'Coincident lines and $\\vb{b}$ on the columns’ line: infinitely many solutions.' };
    else status = { tone: 'warn', text: 'Distinct parallel lines and $\\vb{b}$ outside the columns’ line: no solution.' };
  }

  const lhs = (r: number) =>
    `${term(A[r][0], "x_1", true)}${term(A[r][1], "x_2", Math.abs(A[r][0]) < 1e-9)}`;
  const eq1 = `${tc(tone(0), lhs(0))} &= ${num(b[0])}`;
  const eq2 = `${tc(tone(6), lhs(1))} &= ${num(b[1])}`;
  const rowTex = `\\begin{aligned} ${eq1} \\\\ ${eq2} \\end{aligned}`;
  const colTex = showX
    ? `${tc(tone(1), `${coef(x[0])}${texCol(a1)}`)} + ${tc(tone(2), `${coef(x[1])}${texCol(a2)}`)} = ${tc(tone(4), texCol(b))}`
    : `x_1${tc(tone(1), texCol(a1))} + x_2${tc(tone(2), texCol(a2))} \\neq ${tc(tone(4), texCol(b))}`;

  const panelTitle: CSSProperties = {
    fontSize: "var(--text-sm)",
    fontWeight: 650,
    color: "var(--ink)",
    margin: "0 0 6px 2px",
  };
  const texBox: CSSProperties = {
    minHeight: 64,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    overflowX: "auto",
    fontSize: 15,
    padding: "4px 0",
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      hint={en ? "Drag $\\vb{b}$ or the columns (right) or the solution $\\vb{x}$ (left): both pictures move together." : "Arrastra $\\vb{b}$ o las columnas (derecha) o la solución $\\vb{x}$ (izquierda): las dos imágenes se mueven a la vez."}
      onReset={reset}
      controls={
        <>
          <div data-l01-colmatrix="">
            {/* El kit pinta el color de columna con border-bottom, pero en las celdas editables `input.cell { border-color }`
                lo anula. Se restaura aquí sin tocar el kit. */}
            <style>
              {
                '[data-l01-colmatrix] [role="group"] input { border-bottom: 2px solid var(--col, var(--line)); }'
              }
            </style>
            <span
              style={{
                display: "block",
                marginBottom: 6,
                color: "var(--ink-2)",
                fontWeight: 560,
              }}
            >
              <RichText text={en ? "Matrix $\\mat{A}$" : "Matriz $\\mat{A}$"} />
            </span>
            <MatrixInput
              value={A}
              onChange={(m) => setMatrix(m as Mat2)}
              columnColors={[C.a1, C.a2]}
              step={0.25}
              name="A"
            />
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 10,
              alignItems: "flex-start",
            }}
          >
            <Toggle
              label={en ? "Row vectors" : "Vectores fila"}
              checked={showRows}
              onChange={setShowRows}
            />
            <Button onClick={makeParallel} disabled={singular}>
              <RichText text={en ? "Set $\\vb{a}_2 = 2\\vb{a}_1$" : "Hacer $\\vb{a}_2 = 2\\vb{a}_1$"} />
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="$\det \mat{A}$" value={numU(det)} />
          <Readout
            label={en ? "Solution $\\vb{x}$" : "Solución $\\vb{x}$"}
            value={
              showX
                ? `(${numU(x[0])}, ${numU(x[1])})${singular ? (en ? " (one of many)" : " (una de tantas)") : ""}`
                : (en ? "does not exist" : "no existe")
            }
            emphasis
          />
          <Readout
            label="$\vb{b}$"
            value={`(${numU(b[0])}, ${numU(b[1])})`}
            color={C.result}
          />
          <div style={{ flexBasis: "100%" }}>
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          </div>
        </>
      }
    >
      <div
        ref={wrapRef}
        style={{
          display: "grid",
          gridTemplateColumns: twoCols ? "1fr 1fr" : "1fr",
          gap: twoCols ? 18 : 22,
        }}
      >
        <div>
          <div style={panelTitle}>
            <RichText text={en ? "By rows: lines in the $(x_1, x_2)$ plane" : "Por filas: rectas en el plano $(x_1, x_2)$"} />
          </div>
          <Legend
            items={[
              { label: (en ? "equation 1" : "ecuación 1"), color: C.row1, kind: "line" },
              { label: (en ? "equation 2" : "ecuación 2"), color: C.row2, kind: "line" },
              { label: (en ? "solution $\\vb{x}$" : "solución $\\vb{x}$"), color: "var(--ink)", kind: "dot" },
            ]}
          />
          <Plot
            x={[-4, 4]}
            y={[-3, 3]}
            grid="major"
            ariaLabel={en ? "Row picture: each equation is a line in the x1–x2 plane" : "Imagen por filas: cada ecuación es una recta en el plano de x1 y x2"}
          >
            <RowLine
              r={r1}
              bi={b[0]}
              color={C.row1}
              showNormal={showRows}
              label={sameRows ? "" : "\\tilde{\\vb{a}}_1"}
            />
            <RowLine
              r={r2}
              bi={b[1]}
              color={C.row2}
              showNormal={showRows}
              label={
                sameRows
                  ? "\\tilde{\\vb{a}}_1 = \\tilde{\\vb{a}}_2"
                  : "\\tilde{\\vb{a}}_2"
              }
            />
            {showX && (
              <>
                <Segment
                  from={[x[0], 0]}
                  to={x}
                  color={C.a1}
                  width={2}
                  dashed
                />
                <Segment
                  from={[0, x[1]]}
                  to={x}
                  color={C.a2}
                  width={2}
                  dashed
                />
                <PointMark at={[x[0], 0]} color={C.a1} r={4} />
                <PointMark at={[0, x[1]]} color={C.a2} r={4} />
                <Draggable
                  value={x}
                  onChange={dragX}
                  color="var(--ink)"
                  r={6.5}
                  label="\vb{x}"
                  labelOffset={[14, -14]}
                  snap={0.25}
                  name={en ? "solution x" : "solución x"}
                />
              </>
            )}
          </Plot>
          <div style={texBox}>
            <Tex display>{rowTex}</Tex>
          </div>
        </div>
        <div>
          <div style={panelTitle}>
            <RichText text={en ? "By columns: combination reaching $\\vb{b}$" : "Por columnas: combinación que llega a $\\vb{b}$"} />
          </div>
          <Legend
            items={[
              { label: "$x_1\\vb{a}_1$", color: C.a1, kind: "arrow" },
              { label: "$x_2\\vb{a}_2$", color: C.a2, kind: "arrow" },
              { label: "$\\vb{b}$", color: C.result, kind: "arrow" },
            ]}
          />
          <Plot
            x={[-6, 6]}
            y={[-4.5, 4.5]}
            grid="major"
            ariaLabel={en ? "Column picture: column combination reaching b" : "Imagen por columnas: combinación de columnas que alcanza b"}
          >
            {singular && Math.hypot(...a1) + Math.hypot(...a2) > 1e-9 && (
              <InfiniteLine
                point={[0, 0]}
                direction={Math.hypot(...a1) >= Math.hypot(...a2) ? a1 : a2}
                color={C.result}
                width={7}
                opacity={0.16}
              />
            )}
            {showX && (
              <>
                <Arrow
                  to={[x[0] * a1[0], x[0] * a1[1]]}
                  color={C.a1}
                  width={7}
                  headSize={17}
                  opacity={bandOpacity}
                />
                <Arrow
                  from={[x[0] * a1[0], x[0] * a1[1]]}
                  to={b}
                  color={C.a2}
                  width={7}
                  headSize={17}
                  opacity={bandOpacity}
                />
              </>
            )}
            <Arrow to={b} color={C.result} width={3} />
            <DraggableVector
              value={a1}
              onChange={(v) => setCol(0, v)}
              color={C.a1}
              label="\vb{a}_1"
              snap={0.25}
              name={en ? "column a1" : "columna a1"}
            />
            <DraggableVector
              value={a2}
              onChange={(v) => setCol(1, v)}
              color={C.a2}
              label="\vb{a}_2"
              snap={0.25}
              name={en ? "column a2" : "columna a2"}
            />
            <Draggable
              value={b}
              onChange={dragB}
              color={C.result}
              r={6.5}
              label="\vb{b}"
              labelOffset={bOnColumn ? [16, 14] : [14, -12]}
              snap={0.25}
              name="vector b"
            />
          </Plot>
          <div style={texBox}>
            <Tex display>{colTex}</Tex>
          </div>
        </div>
      </div>
    </Widget>
  );
}

/**
 * Una solución particular de Ax = b cuando A es singular y el sistema es compatible: todo el peso en la columna de
 * mayor norma, x_j = (a_j · b) / ‖a_j‖², y la otra componente nula.
 */
function particular(A: Mat2, b: Vec2): Vec2 {
  const a1 = col2(A, 0);
  const a2 = col2(A, 1);
  const use1 = Math.hypot(...a1) >= Math.hypot(...a2);
  const d = use1 ? a1 : a2;
  const dd = d[0] * d[0] + d[1] * d[1];
  if (dd < 1e-12) return [0, 0];
  const s = (d[0] * b[0] + d[1] * b[1]) / dd;
  return use1 ? [s, 0] : [0, s];
}

function isConsistent(A: Mat2, b: Vec2): boolean {
  const a1 = col2(A, 0);
  const a2 = col2(A, 1);
  const d = Math.hypot(...a1) >= Math.hypot(...a2) ? a1 : a2;
  if (Math.hypot(...d) < 1e-9) return Math.hypot(...b) < 1e-9;
  return Math.abs(cross2(d, b)) < 1e-6;
}

/** Recta {x : r·x = b_i} con su vector fila r (normal a la recta) y el pie de la perpendicular desde el origen. */
function RowLine({
  r,
  bi,
  color,
  showNormal,
  label,
}: {
  r: Vec2;
  bi: number;
  color: string;
  showNormal: boolean;
  label: string;
}) {
  const nn = r[0] * r[0] + r[1] * r[1];
  if (nn < 1e-12) return null;
  const foot: Vec2 = [(bi * r[0]) / nn, (bi * r[1]) / nn];
  const dir: Vec2 = [-r[1], r[0]];
  return (
    <g>
      <InfiniteLine point={foot} direction={dir} color={color} width={2.25} />
      {showNormal && (
        <>
          <Segment
            from={[0, 0]}
            to={foot}
            color={color}
            width={1.25}
            dashed
            opacity={0.7}
          />
          {Math.hypot(...foot) > 0.2 && (
            <RightAngleMark
              at={foot}
              u={[-foot[0], -foot[1]]}
              v={dir}
              color={color}
            />
          )}
          <Arrow to={r} color={color} width={2} headSize={8} />
          {label && (
            <Label
              at={r}
              tex={label}
              offset={labelOffset(r, label.length > 20)}
            />
          )}
        </>
      )}
    </g>
  );
}

function labelOffset(v: Vec2, wide = false): Vec2 {
  const n = Math.hypot(v[0], v[1]) || 1;
  return [(v[0] / n) * (wide ? 40 : 16) + 4, (-v[1] / n) * 14 - 4];
}
