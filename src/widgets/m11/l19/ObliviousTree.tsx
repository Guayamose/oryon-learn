import { useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, LiveTex, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, scaleOf, SvgText, TXT, panelTitle, svgPoint } from './lib';

/*
  Interactivo 5 de m11-l19: un árbol simétrico (oblivious) como tabla.
  Pregunta: ¿por qué evaluar un árbol simétrico de profundidad d cuesta d comparaciones independientes y una lectura
  de memoria, y qué precio se paga en flexibilidad?
  Modelo explícito: dos variables x₁, x₂ ∈ [0, 1]. Nivel i del árbol: el mismo test x_{f(i)} > t_i en todos los
  nodos del nivel; bit b_i = 1 si se cumple. Índice de hoja = b₀ + 2 b₁ + 4 b₂ (la convención de CatBoost:
  Σ 2^i B(x, f(t, i))). Valor de cada hoja: la media de f(x) = sin(3x₁) + x₂² sobre su región (rejilla de 120 × 120),
  como lo que daría un árbol ajustado sin ruido a esa función con datos uniformes. Una hoja cuya región es vacía
  (por ejemplo x₁ ≤ 0.35 y x₁ > 0.7) existe en la tabla pero ningún punto llega a ella.
*/

type Feat = 0 | 1;
const COLS = ['var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)'];
const fTrue = (a: number, b: number) => Math.sin(3 * a) + b * b;

export default function ObliviousTree({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, wpx] = useWidth<HTMLDivElement>(640, 260);
  const [t0, setT0] = useState(0.35);
  const [t1, setT1] = useState(0.6);
  const [t2, setT2] = useState(0.7);
  const [f2, setF2] = useState<Feat>(0);
  const [pt, setPt] = useState<[number, number]>([0.8, 0.3]);
  const drag = useRef(false);

  const levels: { f: Feat; t: number }[] = [
    { f: 0, t: t0 },
    { f: 1, t: t1 },
    { f: f2, t: t2 },
  ];
  const bitsOf = (p: [number, number]) => levels.map((l) => (p[l.f] > l.t ? 1 : 0));
  const idxOf = (bits: number[]) => bits[0] + 2 * bits[1] + 4 * bits[2];

  const leaves = useMemo(() => {
    const G = 120;
    const s = new Array(8).fill(0);
    const c = new Array(8).fill(0);
    for (let i = 0; i < G; i++)
      for (let j = 0; j < G; j++) {
        const p: [number, number] = [(i + 0.5) / G, (j + 0.5) / G];
        const k = idxOf(bitsOf(p));
        s[k] += fTrue(p[0], p[1]);
        c[k] += 1;
      }
    return s.map((v, k) => (c[k] ? { v: v / c[k], frac: c[k] / (G * G) } : null));
  }, [t0, t1, t2, f2]); // eslint-disable-line react-hooks/exhaustive-deps

  const bits = bitsOf(pt);
  const idx = idxOf(bits);
  const reach = leaves.filter(Boolean).length;
  // con dos variables y tres niveles, una variable aparece en dos niveles
  const rep =
    f2 === 0
      ? { v: 'x_1', lv: '0 y 2', lo: Math.min(t0, t2), hi: Math.max(t0, t2) }
      : { v: 'x_2', lv: '1 y 2', lo: Math.min(t1, t2), hi: Math.max(t1, t2) };
  const vals = leaves.filter(Boolean).map((l) => l!.v);
  const vlo = Math.min(...vals);
  const vhi = Math.max(...vals);
  const op = (v: number) => Math.round((0.1 + (0.75 * (v - vlo)) / Math.max(1e-9, vhi - vlo)) * 100) / 100;

  // ---------- geometría ----------
  const W = Math.max(260, wpx);
  const side = narrow ? Math.min(W, 320) : Math.min(300, Math.floor(W * 0.4));
  const m = { l: 30, r: 8, t: 8, b: 28 };
  const sx = scaleOf(0, 1, m.l, side - m.r);
  const sy = scaleOf(0, 1, side - m.b, m.t);
  const treeW = narrow ? W : W - side - 16;
  const treeH = narrow ? 230 : 250;

  // celdas: producto de los intervalos que inducen los umbrales de cada variable
  const cuts = [0, 1].map((f) => [0, ...levels.filter((l) => l.f === f).map((l) => l.t).sort((p, q) => p - q), 1]);
  const cells: { x0: number; x1: number; y0: number; y1: number; k: number }[] = [];
  for (let i = 0; i < cuts[0].length - 1; i++)
    for (let j = 0; j < cuts[1].length - 1; j++) {
      const c: [number, number] = [(cuts[0][i] + cuts[0][i + 1]) / 2, (cuts[1][j] + cuts[1][j + 1]) / 2];
      cells.push({ x0: cuts[0][i], x1: cuts[0][i + 1], y0: cuts[1][j], y1: cuts[1][j + 1], k: idxOf(bitsOf(c)) });
    }

  const onPtr = (e: RPointerEvent<SVGSVGElement>, kind: 'down' | 'move' | 'up') => {
    if (kind === 'down') {
      drag.current = true;
      (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
    }
    if (kind === 'up') {
      drag.current = false;
      return;
    }
    if (!drag.current) return;
    const [px, py] = svgPoint(e, side, side);
    const x = Math.min(1, Math.max(0, (px - m.l) / (side - m.l - m.r)));
    const y = Math.min(1, Math.max(0, (side - m.b - py) / (side - m.t - m.b)));
    setPt([Math.round(x * 100) / 100, Math.round(y * 100) / 100]);
  };

  // árbol: nivel i tiene 2^i nodos; hojas abajo
  const tx = (lev: number, j: number) => Math.round((((j + 0.5) / 2 ** lev) * (treeW - 20) + 10) * 100) / 100;
  const ty = (lev: number) => 22 + lev * ((treeH - 70) / 3);
  // camino: en el nivel i, el nodo es el número formado por los bits ya decididos (b0 el más significativo del camino)
  const pathNode = (lev: number) => {
    let j = 0;
    for (let i = 0; i < lev; i++) j = 2 * j + bits[i];
    return j;
  };
  // hoja j del dibujo (orden del camino b0 b1 b2) → índice de la tabla b0 + 2b1 + 4b2
  const leafIndexOfDrawn = (j: number) => {
    const b0 = (j >> 2) & 1;
    const b1 = (j >> 1) & 1;
    const b2 = j & 1;
    return b0 + 2 * b1 + 4 * b2;
  };
  const featName = (f: Feat) => (f === 0 ? 'x₁' : 'x₂');

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setT0(0.35);
        setT1(0.6);
        setT2(0.7);
        setF2(0);
        setPt([0.8, 0.3]);
      }}
      hint={en ? "Drag the point across the plane and watch the bits. Change thresholds and the level-2 feature: which table entries remain empty?" : "Arrastra el punto por el plano y mira los bits. Cambia los umbrales y la variable del nivel 2: ¿qué entradas de la tabla quedan vacías?"}
      controls={
        <>
          <Slider label={en ? "Level 0: $x_1 > t_0$" : "Nivel 0: $x_1 > t_0$"} value={t0} min={0.05} max={0.95} step={0.01} onChange={setT0} format={(v) => num(v, 2)} color={COLS[0]} />
          <Slider label={en ? "Level 1: $x_2 > t_1$" : "Nivel 1: $x_2 > t_1$"} value={t1} min={0.05} max={0.95} step={0.01} onChange={setT1} format={(v) => num(v, 2)} color={COLS[1]} />
          <Segmented
            label={en ? "Level-2 feature" : "Variable del nivel 2"}
            value={String(f2) as '0' | '1'}
            onChange={(v) => setF2(v === '0' ? 0 : 1)}
            options={[
              { value: '0', label: '$x_1$' },
              { value: '1', label: '$x_2$' },
            ]}
          />
          <Slider label={`${en ? 'Level' : 'Nivel'} 2: $x_${f2 + 1} > t_2$`} value={t2} min={0.05} max={0.95} step={0.01} onChange={setT2} format={(v) => num(v, 2)} color={COLS[2]} />
        </>
      }
      readouts={
        <>
          <LiveTex tex={`\\text{${en ? 'leaf' : 'hoja'}} = b_0 + 2b_1 + 4b_2 = ${bits[0]} + 2\\cdot ${bits[1]} + 4\\cdot ${bits[2]} = ${idx}`} />
          <Readout label={en ? "Point $(x_1, x_2)$" : "Punto $(x_1, x_2)$"} value={`(${num(pt[0], 2)}, ${num(pt[1], 2)})`} />
          <Readout label="Bits $(b_0, b_1, b_2)$" value={`(${bits.join(', ')})`} emphasis />
          <Readout label={en ? "Binary index $b_2 b_1 b_0$" : "Índice en binario $b_2 b_1 b_0$"} value={`${bits[2]}${bits[1]}${bits[0]} = ${idx}`} />
          <Readout label={en ? "Leaf value" : "Valor de la hoja"} value={leaves[idx] ? num(leaves[idx]!.v, 3) : (en ? 'empty leaf' : 'hoja vacía')} color="var(--viz-1)" />
          <Readout label={en ? "Reachable leaves" : "Hojas alcanzables"} value={`${reach} ${en ? 'of' : 'de'} 8`} />
          <Callout tone="info">
            <RichText
              text={en ? `All three bits are computed at once, without dependent branches, and the leaf is read from the table. With two features and three levels, one repeats: levels ${rep.lv} test $${rep.v}$, and combinations such as $${rep.v} \\le ${num(rep.lo, 2)}$ with $${rep.v} > ${num(rep.hi, 2)}$ never occur. Thus ${8 - reach} of 8 table entries are unreachable; with three distinct features all 8 would be regions.` : `Los tres bits se calculan a la vez, sin saltos que dependan unos de otros, y la hoja se lee en la tabla. Con dos variables y tres niveles, una se repite: los niveles ${rep.lv} prueban $${rep.v}$, y combinaciones como $${rep.v} \\le ${num(rep.lo, 2)}$ con $${rep.v} > ${num(rep.hi, 2)}$ no se dan nunca. Por eso ${8 - reach} de las 8 entradas de la tabla no las alcanza ningún punto; con tres variables distintas, las 8 serían regiones.`}
            />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0, display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : `minmax(0, ${side}fr) minmax(0, ${treeW}fr)`, gap: 16 }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>{en ? 'Leaf regions (drag the point)' : 'Regiones de las hojas (arrastra el punto)'}</div>
          <svg
            viewBox={`0 0 ${side} ${side}`}
            width={side}
            height={side}
            role="img"
            aria-label={en ? "Plane with symmetric tree regions" : "Plano con las regiones del árbol simétrico"}
            style={{ display: 'block', maxWidth: '100%', touchAction: 'none', cursor: 'crosshair' }}
            onPointerDown={(e) => onPtr(e, 'down')}
            onPointerMove={(e) => onPtr(e, 'move')}
            onPointerUp={(e) => onPtr(e, 'up')}
            onPointerCancel={(e) => onPtr(e, 'up')}
          >
            {cells.map((c, j) => (
              <g key={j}>
                <rect x={sx(c.x0)} y={sy(c.y1)} width={Math.round((sx(c.x1) - sx(c.x0)) * 100) / 100} height={Math.round((sy(c.y0) - sy(c.y1)) * 100) / 100} fill="var(--viz-1)" fillOpacity={leaves[c.k] ? op(leaves[c.k]!.v) : 0} stroke={c.k === idx ? 'var(--ink)' : 'var(--viz-surface)'} strokeWidth={c.k === idx ? 2.5 : 1} />
                <SvgText x={(sx(c.x0) + sx(c.x1)) / 2} y={(sy(c.y0) + sy(c.y1)) / 2 + 4} anchor="middle" size={10.5}>
                  {String(c.k)}
                </SvgText>
              </g>
            ))}
            {levels.map((l, i) =>
              l.f === 0 ? (
                <line key={i} x1={sx(l.t)} x2={sx(l.t)} y1={sy(0)} y2={sy(1)} stroke={COLS[i]} strokeWidth={2.4} />
              ) : (
                <line key={i} x1={sx(0)} x2={sx(1)} y1={sy(l.t)} y2={sy(l.t)} stroke={COLS[i]} strokeWidth={2.4} />
              ),
            )}
            <circle cx={sx(pt[0])} cy={sy(pt[1])} r={7} fill="var(--viz-8)" stroke="var(--viz-surface)" strokeWidth={2} />
            <text x={sx(0.5)} y={side - 6} textAnchor="middle" style={{ ...TXT, fill: 'var(--ink-2)' }}>
              x₁
            </text>
            <text x={10} y={sy(0.5)} textAnchor="middle" style={{ ...TXT, fill: 'var(--ink-2)' }}>
              x₂
            </text>
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>{en ? 'The same tree drawn as a tree: one test per level' : 'El mismo árbol dibujado como árbol: un test por nivel'}</div>
          <svg viewBox={`0 0 ${treeW} ${treeH}`} width={treeW} height={treeH} role="img" aria-label={en ? "Symmetric tree of depth 3" : "Árbol simétrico de profundidad 3"} style={{ display: 'block', maxWidth: '100%' }}>
            {[0, 1, 2].map((lev) =>
              Array.from({ length: 2 ** lev }, (_, j) => {
                const onPath = pathNode(lev) === j;
                return (
                  <g key={`${lev}-${j}`}>
                    {[0, 1].map((c) => {
                      const child = 2 * j + c;
                      const lit = onPath && bits[lev] === c;
                      return <line key={c} x1={tx(lev, j)} y1={ty(lev)} x2={tx(lev + 1, child)} y2={ty(lev + 1)} stroke={lit ? COLS[lev] : 'var(--viz-grid)'} strokeWidth={lit ? 3 : 1.4} />;
                    })}
                    <circle cx={tx(lev, j)} cy={ty(lev)} r={narrow ? 4 : 5.5} fill={onPath ? COLS[lev] : 'var(--viz-surface)'} stroke={COLS[lev]} strokeWidth={1.8} />
                  </g>
                );
              }),
            )}
            {[0, 1, 2].map((lev) => (
              <SvgText key={lev} x={8} y={ty(lev) - 9} size={10.5} color={COLS[lev]}>
                {`${en ? 'level' : 'nivel'} ${lev}: ${featName(levels[lev].f)} > ${num(levels[lev].t, 2)} → b${lev} = ${bits[lev]}`}
              </SvgText>
            ))}
            {Array.from({ length: 8 }, (_, j) => {
              const k = leafIndexOfDrawn(j);
              const lit = k === idx;
              const lf = leaves[k];
              return (
                <g key={j}>
                  <rect x={tx(3, j) - 13} y={ty(3) - 2} width={26} height={20} rx={3} fill={lf ? 'var(--viz-1)' : 'none'} fillOpacity={lf ? op(lf.v) : 0} stroke={lit ? 'var(--ink)' : 'var(--viz-grid)'} strokeWidth={lit ? 2.4 : 1} strokeDasharray={lf ? undefined : '3 3'} />
                  <SvgText x={tx(3, j)} y={ty(3) + 12} anchor="middle" size={10.5}>
                    {String(k)}
                  </SvgText>
                  {!narrow && (
                    <SvgText x={tx(3, j)} y={ty(3) + 34} anchor="middle" size={9.5} weight={400}>
                      {lf ? num(lf.v, 2) : (en ? 'empty' : 'vacía')}
                    </SvgText>
                  )}
                </g>
              );
            })}
          </svg>
          <Legend
            items={[
              { label: en ? "level 0" : "nivel 0", color: COLS[0], kind: 'line' },
              { label: en ? "level 1" : "nivel 1", color: COLS[1], kind: 'line' },
              { label: en ? "level 2" : "nivel 2", color: COLS[2], kind: 'line' },
              { label: en ? "leaf value (darker color means larger value)" : "valor de hoja (color más intenso, valor mayor)", color: 'var(--viz-1)', kind: 'area' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
