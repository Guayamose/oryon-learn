import { useMemo, useState } from 'react';
import { Widget, Segmented, Toggle, Button, Readout, Callout, RichText, Legend, ControlGroup, useWidth, r2 } from '@/widgets/kit';
import { edgeList, edgeIndex, monoTriangles, closesTriangle, mulberry, type EdgeColor } from './lib';

/*
  Interactivo 4 de m01-l10: intentar evitar el triángulo monocromático.
  Pregunta: ¿por qué toda coloración de las aristas de K6 con dos colores contiene un triángulo de un solo color,
  y por qué en K5 no pasa?
  El lector pulsa aristas para colorearlas (sin color → rojo → azul). K6 se dibuja como un pentágono más un vértice
  central y empieza con el pentágono rojo y el pentagrama azul: falta colorear las 5 aristas del centro, y cualquier
  elección cierra un triángulo. Las lecturas cuentan triángulos monocromáticos y aristas bloqueadas (las que cierran
  un triángulo con cualquier color). Con «argumento del palomar», al elegir un vértice se ven sus aristas, el color
  mayoritario (al menos ⌈5/2⌉ = 3 aristas en K6) y cómo eso fuerza el triángulo. En K5 el lector puede ganar.
*/

const RED = 'var(--viz-8)';
const BLUE = 'var(--viz-1)';
const COLOR_OF: Record<number, string> = { 1: RED, 2: BLUE };
const NAME: Record<number, string> = { 1: 'rojo', 2: 'azul' };
const NAME_PL: Record<number, string> = { 1: 'rojas', 2: 'azules' };

/** Pentágono rojo y pentagrama azul sobre los vértices 0..4; el resto sin color. */
function pentagonColoring(n: number): EdgeColor[] {
  const col: EdgeColor[] = Array(edgeList(n).length).fill(0);
  for (let i = 0; i < 5; i++) {
    col[edgeIndex(n, i, (i + 1) % 5)] = 1;
    col[edgeIndex(n, i, (i + 2) % 5)] = 2;
  }
  return col;
}

export default function RamseyK6() {
  const [n, setN] = useState<5 | 6>(6);
  const [col, setCol] = useState<EdgeColor[]>(() => pentagonColoring(6));
  const [argOn, setArgOn] = useState(true);
  const [pivot, setPivot] = useState(5);
  const [seed, setSeed] = useState(1);
  const [ref, width] = useWidth<HTMLDivElement>(420, 260);

  const edges = useMemo(() => edgeList(n), [n]);
  const mono = useMemo(() => monoTriangles(n, col), [n, col]);
  const colored = col.filter((c) => c !== 0).length;
  const complete = colored === edges.length;
  const blocked = edges.map((_, e) => col[e] === 0 && closesTriangle(n, col, e, 1) && closesTriangle(n, col, e, 2));
  const nBlocked = blocked.filter(Boolean).length;

  const S = Math.min(width, 440);
  const R = S * 0.38;
  const c0 = S / 2;
  const pos = (v: number): [number, number] => {
    if (n === 6 && v === 5) return [r2(c0), r2(c0 + 10)];
    const a = -Math.PI / 2 + (2 * Math.PI * v) / 5;
    return [r2(c0 + R * Math.cos(a)), r2(c0 + 10 + R * Math.sin(a))];
  };

  const setSize = (m: 5 | 6) => {
    setN(m);
    setCol(pentagonColoring(m).map(() => 0) as EdgeColor[]);
    setPivot(m === 6 ? 5 : 0);
  };

  const cycle = (e: number) => {
    setCol((prev) => {
      const next = [...prev];
      next[e] = ((prev[e] + 1) % 3) as EdgeColor;
      return next;
    });
  };

  const random = () => {
    const rnd = mulberry(seed * 7919 + n);
    setSeed(seed + 1);
    setCol(edges.map(() => (rnd() < 0.5 ? 1 : 2)) as EdgeColor[]);
  };

  // argumento del palomar desde el vértice pivote
  const arg = useMemo(() => {
    if (!argOn || pivot >= n) return null;
    const nb = Array.from({ length: n }, (_, v) => v).filter((v) => v !== pivot);
    const ec = nb.map((v) => col[edgeIndex(n, pivot, v)]);
    const missing = ec.filter((c) => c === 0).length;
    const reds = nb.filter((_, i) => ec[i] === 1);
    const blues = nb.filter((_, i) => ec[i] === 2);
    if (missing > 0) return { missing, reds, blues, maj: 0 as EdgeColor, group: [] as number[], tri: null as number[] | null, triColor: 0 as EdgeColor };
    const maj: EdgeColor = reds.length >= blues.length ? 1 : 2;
    const majList = maj === 1 ? reds : blues;
    if (majList.length < 3) return { missing, reds, blues, maj, group: majList, tri: null, triColor: 0 as EdgeColor };
    const group = majList.slice(0, 3);
    const [a, b, c] = group;
    for (const [x, y] of [
      [a, b],
      [a, c],
      [b, c],
    ]) {
      if (col[edgeIndex(n, x, y)] === maj) return { missing, reds, blues, maj, group, tri: [pivot, x, y], triColor: maj };
    }
    const inner = [col[edgeIndex(n, a, b)], col[edgeIndex(n, a, c)], col[edgeIndex(n, b, c)]];
    if (inner.every((c) => c !== 0)) return { missing, reds, blues, maj, group, tri: [a, b, c], triColor: (3 - maj) as EdgeColor };
    return { missing, reds, blues, maj, group, tri: null, triColor: 0 as EdgeColor };
  }, [argOn, pivot, n, col]);

  const inArgTri = (i: number, j: number) => !!arg?.tri && arg.tri.includes(i) && arg.tri.includes(j);
  const label = (v: number) => String(v + 1);

  let argText = '';
  if (arg) {
    const p = label(pivot);
    if (arg.missing > 0) argText = `Colorea las ${n - 1} aristas del vértice ${p} (faltan ${arg.missing}).`;
    else if (arg.group.length < 3)
      argText = `El vértice ${p} tiene ${arg.reds.length} aristas rojas y ${arg.blues.length} azules. Con solo ${n - 1} aristas, el palomar garantiza ${Math.ceil((n - 1) / 2)} de un color, no 3: el argumento no arranca.`;
    else {
      const g = arg.group.map(label).join(', ');
      const base = `De las ${n - 1} aristas de ${p}, ${arg.maj === 1 ? arg.reds.length : arg.blues.length} son ${NAME_PL[arg.maj]} (${n === 6 ? 'el palomar garantiza $\\lceil 5/2 \\rceil = 3$' : 'en $K_5$ el palomar solo garantiza $\\lceil 4/2 \\rceil = 2$: aquí ha habido 3'}). Mira los vecinos ${g}.`;
      if (!arg.tri) argText = `${base} Colorea las aristas entre ellos.`;
      else if (arg.triColor === arg.maj) argText = `${base} Una arista entre ellos es ${NAME[arg.maj]}: cierra un triángulo ${NAME[arg.maj]} con ${p}.`;
      else argText = `${base} Ninguna arista entre ellos es ${NAME[arg.maj]}, así que las tres son ${NAME_PL[arg.triColor]}: triángulo ${NAME[arg.triColor]}.`;
    }
  }

  return (
    <Widget
      onReset={() => {
        setN(6);
        setCol(pentagonColoring(6));
        setArgOn(true);
        setPivot(5);
      }}
      hint="Pulsa una arista para cambiar su color y un vértice para lanzar desde él el argumento del palomar."
      controls={
        <>
          <Segmented
            label="Grafo completo"
            options={[
              { value: '5', label: '$K_5$' },
              { value: '6', label: '$K_6$' },
            ]}
            value={String(n) as '5' | '6'}
            onChange={(v) => setSize(Number(v) as 5 | 6)}
          />
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setCol(pentagonColoring(n))} variant="primary">
              {n === 5 ? 'Pentágono y pentagrama' : 'Pentágono + centro'}
            </Button>
            <Button onClick={random}>Al azar</Button>
            <Button onClick={() => setCol(edges.map(() => 0) as EdgeColor[])}>Borrar</Button>
          </div>
          <ControlGroup>
            <Toggle label="Argumento del palomar" checked={argOn} onChange={setArgOn} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label="Aristas coloreadas" value={`${colored} de ${edges.length}`} />
          <Readout label="Triángulos monocromáticos" value={String(mono.length)} emphasis={mono.length > 0} />
          <Readout label="Aristas bloqueadas" value={String(nBlocked)} />
          {n === 6 && complete && (
            <Callout tone="warn">
              <RichText text={`Las 15 aristas tienen color y hay ${mono.length} triángulo${mono.length === 1 ? '' : 's'} de un solo color. Ninguna de las $2^{15} = 32\\,768$ coloraciones de $K_6$ lo evita, y todas tienen al menos 2.`} />
            </Callout>
          )}
          {n === 5 && complete && mono.length === 0 && (
            <Callout tone="good">
              <RichText text="Ningún triángulo de un solo color: cada color forma un ciclo de 5. Esto prueba $R(3, 3) > 5$." />
            </Callout>
          )}
          {!complete && nBlocked > 0 && (
            <Callout tone="warn">
              <RichText text={`Hay ${nBlocked === 1 ? 'una arista' : `${nBlocked} aristas`} sin salida (con línea gruesa): rojo o azul, cualquiera cierra un triángulo.`} />
            </Callout>
          )}
          {arg && (
            <Callout tone={arg.tri ? 'good' : 'info'}>
              <RichText text={argText} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0, display: 'flex', justifyContent: 'center' }}>
        <svg width={S} height={S} viewBox={`0 0 ${S} ${S}`} role="img" aria-label={`Coloración de las aristas de K${n}`} style={{ display: 'block', maxWidth: '100%', touchAction: 'manipulation' }}>
          {/* triángulos monocromáticos */}
          {mono.map(({ tri, color }) => (
            <polygon key={tri.join('-')} points={tri.map((v) => pos(v).join(',')).join(' ')} style={{ fill: COLOR_OF[color], fillOpacity: 0.13 }} />
          ))}
          {/* aristas */}
          {edges.map(([i, j], e) => {
            const [x1, y1] = pos(i);
            const [x2, y2] = pos(j);
            const c = col[e];
            const pivotEdge = arg && (i === pivot || j === pivot);
            const inMono = mono.some(({ tri }) => tri.includes(i) && tri.includes(j));
            const highlight = inArgTri(i, j) || inMono;
            const dim = arg && arg.tri && !inArgTri(i, j) && !pivotEdge;
            return (
              <g key={e} onClick={() => cycle(e)} style={{ cursor: 'pointer' }}>
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth={16} />
                {blocked[e] && <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--ink)" strokeWidth={6} strokeOpacity={0.18} strokeLinecap="round" />}
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={c ? COLOR_OF[c] : 'var(--ink-3)'}
                  strokeWidth={c ? (highlight ? 5 : pivotEdge ? 3.6 : 2.6) : 1.4}
                  strokeDasharray={c ? undefined : '4 4'}
                  strokeOpacity={dim ? 0.35 : 1}
                  strokeLinecap="round"
                />
              </g>
            );
          })}
          {/* vértices */}
          {Array.from({ length: n }, (_, v) => {
            const [x, y] = pos(v);
            const isPivot = argOn && v === pivot;
            const inGroup = arg?.group.includes(v);
            return (
              <g key={v} onClick={() => setPivot(v)} style={{ cursor: 'pointer' }}>
                <circle cx={x} cy={y} r={15} fill="var(--viz-surface)" stroke={isPivot ? 'var(--accent)' : inGroup && arg?.maj ? COLOR_OF[arg.maj] : 'var(--ink-2)'} strokeWidth={isPivot || inGroup ? 3 : 1.5} />
                <text x={x} y={r2(y + 4.5)} textAnchor="middle" style={{ font: '700 13px var(--font-sans)', fill: 'var(--ink)', pointerEvents: 'none' }}>
                  {label(v)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <Legend
        items={[
          { label: 'rojo', color: RED, kind: 'line' },
          { label: 'azul', color: BLUE, kind: 'line' },
          { label: 'sin color', color: 'var(--ink-3)', kind: 'dash' },
          ...(nBlocked > 0 ? [{ label: 'sin salida (sombra gruesa)', color: 'var(--ink-3)', kind: 'area' as const }] : []),
          { label: 'triángulo de un solo color (sombreado)', color: 'var(--ink-3)', kind: 'area' },
        ]}
      />
    </Widget>
  );
}
