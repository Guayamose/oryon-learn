import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import { Widget, Select, Slider, Toggle, Button, Readout, Callout, MatrixInput, Legend, RichText, Tex, useThemeTokens, type Vec3 } from '@/widgets/kit';
import { Scene3D, Label3D } from '@/widgets/kit/Scene3D';
import { analyzeSystem, planeBoxPolygon, planesLine, lineInBox, fmtCell, texCell, fmtSig, useElementWidth, type Mat } from './lib';

/*
  Tres planos y sus soluciones.
  Pregunta: ¿qué aspecto tienen "una", "infinitas" y "ninguna" solución en R³, y qué las distingue en la forma escalonada?
  Cada ecuación de A x = b es un plano. Con los deslizadores de a₃₃ y b₃ (o editando [A | b]) el lector produce un
  punto único, una recta común (haz de planos), un prisma o planos paralelos, mientras la forma escalonada reducida
  de [A | b] se actualiza marcando pivotes, variables libres y la fila contradictoria 0 = c.
*/

const BOX = 3;

type PresetId = 'unica' | 'recta' | 'prisma' | 'paralelos' | 'plano';
const PRESETS: Record<PresetId, { label: string; M: Mat }> = {
  unica: { label: 'Punto único', M: [[1, 1, 1, 2], [1, -1, 0, 0], [2, 0, -1, 1]] },
  recta: { label: 'Recta común (haz de planos)', M: [[1, 1, 1, 2], [1, -1, 0, 0], [2, 0, 1, 2]] },
  prisma: { label: 'Prisma (sin solución)', M: [[1, 1, 1, 2], [1, -1, 0, 0], [2, 0, 1, -1]] },
  paralelos: { label: 'Dos planos paralelos', M: [[1, 1, 1, 2], [1, -1, 0, 0], [1, 1, 1, -1]] },
  plano: { label: 'Tres planos coincidentes', M: [[1, 1, 1, 2], [2, 2, 2, 4], [-1, -1, -1, -2]] },
};

const same = (A: Mat, B: Mat) => A.every((r, i) => r.every((v, j) => Math.abs(v - B[i][j]) < 1e-9));

/** "2x_1 - x_2 + x_3 = 2" con coeficientes compactos. */
function eqTex(row: number[]): string {
  let s = '';
  row.slice(0, 3).forEach((a, j) => {
    if (Math.abs(a) < 1e-12) return;
    const abs = Math.abs(a);
    const coef = Math.abs(abs - 1) < 1e-12 ? '' : texCell(abs);
    const v = `x_${j + 1}`;
    s += s === '' ? `${a < 0 ? '-' : ''}${coef}${v}` : ` ${a < 0 ? '-' : '+'} ${coef}${v}`;
  });
  return `${s || '0'} = ${texCell(row[3])}`;
}

const tupleTex = (v: number[]) => `(${v.map((x) => texCell(x)).join(',\\ ')})`;

/** La rueda desplaza la página; solo con Ctrl/Cmd (o pellizcando) acerca la escena. */
function WheelZoomWithModifier() {
  const controls = useThree((s) => s.controls) as unknown as { enableZoom: boolean } | null;
  useEffect(() => {
    if (!controls) return;
    controls.enableZoom = false;
    const onWheel = (e: WheelEvent) => {
      controls.enableZoom = e.ctrlKey || e.metaKey;
    };
    const onPointer = (e: PointerEvent) => {
      if (e.pointerType === 'touch') controls.enableZoom = true;
    };
    window.addEventListener('wheel', onWheel, { capture: true, passive: true });
    window.addEventListener('pointerdown', onPointer, { capture: true, passive: true });
    return () => {
      window.removeEventListener('wheel', onWheel, { capture: true });
      window.removeEventListener('pointerdown', onPointer, { capture: true });
    };
  }, [controls]);
  return null;
}

/** Plano recortado a la caja: relleno translúcido y contorno. */
function PlanePatch({ poly, color, opacity = 0.2, outline = 1.4 }: { poly: Vec3[]; color: string; opacity?: number; outline?: number }) {
  const geom = useMemo(() => {
    const pos: number[] = [];
    for (let i = 1; i + 1 < poly.length; i++) pos.push(...poly[0], ...poly[i], ...poly[i + 1]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    return g;
  }, [poly]);
  if (poly.length < 3) return null;
  return (
    <group>
      <mesh geometry={geom} renderOrder={1}>
        <meshBasicMaterial color={color} transparent opacity={opacity} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <Line points={[...poly, poly[0]]} color={color} lineWidth={outline} transparent opacity={0.9} />
    </group>
  );
}

function SolutionPoint({ p, color, ink }: { p: Vec3; color: string; ink: string }) {
  return (
    <group>
      <mesh position={p} renderOrder={3}>
        <sphereGeometry args={[0.14, 24, 24]} />
        <meshBasicMaterial color={color} />
      </mesh>
      <mesh position={p} renderOrder={2}>
        <sphereGeometry args={[0.26, 24, 24]} />
        <meshBasicMaterial color={color} transparent opacity={0.22} depthWrite={false} />
      </mesh>
      {Math.abs(p[2]) > 0.05 && <Line points={[p, [p[0], p[1], 0]]} color={ink} lineWidth={1} dashed dashSize={0.12} gapSize={0.08} transparent opacity={0.7} />}
      <Label3D at={[p[0] + 0.25, p[1], p[2] + 0.38]} tex="\vb{x}" color={ink} />
    </group>
  );
}

/** Forma escalonada reducida de [A | b] con pivotes, variables libres y fila contradictoria marcados. */
function RrefView({ R, pivots, free, fontSize, locale }: { R: Mat; pivots: number[]; free: number[]; fontSize: number; locale: 'es' | 'en' }) {
  const cols = R[0].length;
  const pivRow = new Map(pivots.map((c, r) => [c, r]));
  const head: CSSProperties = { fontSize: 11, color: 'var(--ink-3)', textAlign: 'right', padding: '0 0.55ch', fontFamily: 'var(--font-sans)' };
  const bracket = (side: 'l' | 'r'): CSSProperties => ({
    width: 5,
    border: '1.5px solid var(--ink-2)',
    [side === 'l' ? 'borderRight' : 'borderLeft']: 'none',
    borderRadius: side === 'l' ? '3px 0 0 3px' : '0 3px 3px 0',
    gridRow: '2 / span 3',
    gridColumn: side === 'l' ? 1 : cols + 2,
    alignSelf: 'stretch',
  });
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: `6px repeat(${cols}, minmax(4.6ch, auto)) 6px`,
        rowGap: 2,
        fontFamily: 'var(--font-mono)',
        fontSize,
        fontVariantNumeric: 'tabular-nums',
        alignItems: 'center',
      }}
    >
      <span />
      {Array.from({ length: cols }, (_, j) => (
        <span key={`h${j}`} style={{ ...head, marginLeft: j === cols - 1 ? 6 : 0 }}>
          {j === cols - 1 ? <Tex>{'b'}</Tex> : <Tex>{`x_${j + 1}`}</Tex>}
          {free.includes(j) && <span style={{ display: 'block', fontSize: 10, fontStyle: 'italic' }}>{locale === 'en' ? 'free' : 'libre'}</span>}
        </span>
      ))}
      <span />
      <span style={bracket('l')} aria-hidden="true" />
      {R.map((row, i) => {
        const contradiction = pivRow.get(cols - 1) === i;
        return row.map((v, j) => {
          const isPivot = pivRow.get(j) === i;
          return (
            <span
              key={`${i}-${j}`}
              style={{
                gridRow: i + 2,
                gridColumn: j + 2,
                textAlign: 'right',
                padding: '2px 0.55ch',
                marginLeft: j === cols - 1 ? 6 : 0,
                borderLeft: j === cols - 1 ? '1px solid var(--line-strong)' : undefined,
                borderRadius: 4,
                background: contradiction ? 'color-mix(in srgb, var(--status-critical) 18%, transparent)' : free.includes(j) ? 'var(--surface-3)' : undefined,
                boxShadow: isPivot ? 'inset 0 0 0 1.5px var(--accent)' : undefined,
                fontWeight: isPivot ? 650 : 400,
                color: v === 0 && !isPivot ? 'var(--ink-muted)' : 'var(--ink)',
              }}
            >
              {fmtCell(v)}
            </span>
          );
        });
      })}
      <span style={{ ...bracket('r'), gridColumn: cols + 2 }} aria-hidden="true" />
    </div>
  );
}

/**
 * Tres planos de un sistema 3×3 en el espacio: punto único, recta común, prisma o planos paralelos,
 * con la forma escalonada reducida de [A | b] en vivo.
 */
export default function PlanesIntersection3D({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [M, setM] = useState<Mat>(PRESETS.unica.M);
  const [showLines, setShowLines] = useState(true);
  const [along, setAlong] = useState(false);
  const t = useThemeTokens();
  const [ref, width] = useElementWidth<HTMLDivElement>(700);
  const narrow = width < 520;

  const presetId = (Object.keys(PRESETS) as PresetId[]).find((id) => same(PRESETS[id].M, M)) ?? 'custom';
  const an = useMemo(() => analyzeSystem(M), [M]);
  const planeColors = [t.viz[0], t.viz[6], t.viz[5]];
  const planeCss = ['var(--viz-1)', 'var(--viz-7)', 'var(--viz-6)'];
  const solColor = t.viz[4];

  const normals = M.map((r) => [r[0], r[1], r[2]] as Vec3);
  const polys = useMemo(() => M.map((r, i) => planeBoxPolygon(normals[i], r[3], BOX)), [M]); // eslint-disable-line react-hooks/exhaustive-deps
  const pairLines = useMemo(() => {
    const out: [Vec3, Vec3][] = [];
    for (let i = 0; i < 3; i++)
      for (let j = i + 1; j < 3; j++) {
        const L = planesLine(normals[i], M[i][3], normals[j], M[j][3]);
        if (!L) continue;
        const seg = lineInBox(L.p, L.dir, BOX);
        if (seg) out.push(seg);
      }
    return out;
  }, [M]); // eslint-disable-line react-hooks/exhaustive-deps

  const det =
    M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) - M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) + M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]);

  let solution: ReactNode = null;
  let outside = false;
  if (an.kind === 'unique' && an.xp) {
    const p = an.xp as Vec3;
    outside = p.some((c) => Math.abs(c) > BOX);
    if (!outside) solution = <SolutionPoint p={p} color={solColor} ink={t.ink} />;
  } else if (an.kind === 'line' && an.xp) {
    const seg = lineInBox(an.xp as Vec3, an.special[0] as Vec3, BOX);
    if (seg) solution = <Line points={seg} color={solColor} lineWidth={5} />;
  } else if (an.kind === 'plane' && an.xp) {
    const c = an.special.length === 2 ? cross(an.special[0] as Vec3, an.special[1] as Vec3) : ([0, 0, 1] as Vec3);
    const poly = planeBoxPolygon(c, c[0] * an.xp[0] + c[1] * an.xp[1] + c[2] * an.xp[2], BOX);
    solution = <PlanePatch poly={poly} color={solColor} opacity={0.12} outline={3.5} />;
  }

  const setEntry = (i: number, j: number, v: number) => setM(M.map((r, ii) => r.map((x, jj) => (ii === i && jj === j ? Math.round(v * 100) / 100 : x))));
  const A = M.map((r) => r.slice(0, 3));
  const b = M.map((r) => [r[3]]);

  let message = '';
  let tone: 'good' | 'info' | 'warn' = 'info';
  if (an.kind === 'unique' && an.xp) {
    tone = 'good';
    message = `**Solución única**: $\\vb{x} = ${tupleTex(an.xp)}$${outside ? ', fuera de la caja dibujada' : ''}. Tres pivotes: ninguna variable libre.`;
  } else if (an.kind === 'line' && an.xp) {
    message = `**Infinitas soluciones, una recta**: $\\vb{x} = ${tupleTex(an.xp)} + t\\,${tupleTex(an.special[0])}$, con $t = x_${an.free[0] + 1}$ libre.`;
  } else if (an.kind === 'plane' && an.xp) {
    message = `**Infinitas soluciones, un plano**: $\\vb{x} = ${tupleTex(an.xp)} + s\\,${tupleTex(an.special[0])} + t\\,${tupleTex(an.special[1])}$, con dos variables libres.`;
  } else if (an.kind === 'space') {
    message = '**Todo $\\R^3$**: las tres ecuaciones son $0 = 0$.';
  } else {
    tone = 'warn';
    message = `**Sin solución**: la fila ${(an.pivots.indexOf(3) + 1) || ''} de la forma escalonada es $[\\,0\\ \\ 0\\ \\ 0 \\mid 1\\,]$, es decir, $0 = 1$. $\\mat{A}$ tiene ${an.rankA} pivotes y $[\\mat{A} \\mid \\vb{b}]$ tiene ${an.rankAug}.`;
  }


  if (en) {
    if (an.kind === 'unique' && an.xp)
      message = `**Unique solution**: $\\vb{x} = ${tupleTex(an.xp)}$${outside ? ', outside the drawn box' : ''}. Three pivots: no free variables.`;
    else if (an.kind === 'line' && an.xp)
      message = `**Infinitely many solutions, a line**: $\\vb{x} = ${tupleTex(an.xp)} + t\\,${tupleTex(an.special[0])}$, with free $t = x_${an.free[0] + 1}$.`;
    else if (an.kind === 'plane' && an.xp)
      message = `**Infinitely many solutions, a plane**: $\\vb{x} = ${tupleTex(an.xp)} + s\\,${tupleTex(an.special[0])} + t\\,${tupleTex(an.special[1])}$, with two free variables.`;
    else if (an.kind === 'space')
      message = '**All of $\\R^3$**: the three equations are $0 = 0$.';
    else
      message = `**No solution**: row ${(an.pivots.indexOf(3) + 1) || ''} of the reduced form is $[\\,0\\ \\ 0\\ \\ 0 \\mid 1\\,]$, that is, $0 = 1$. $\\mat{A}$ has ${an.rankA} pivots and $[\\mat{A} \\mid \\vb{b}]$ has ${an.rankAug}.`;
  }

  // dirección común de los tres planos cuando las normales son coplanarias (A de rango 2): mirar a lo largo de ella
  // convierte el prisma en un triángulo y el haz en tres rectas concurrentes
  const common: Vec3 | null = useMemo(() => {
    if (an.rankA !== 2) return null;
    let best: Vec3 = [0, 0, 0];
    for (let i = 0; i < 3; i++)
      for (let j = i + 1; j < 3; j++) {
        const c = cross(normals[i], normals[j]);
        if (Math.hypot(...c) > Math.hypot(...best)) best = c;
      }
    const nn = Math.hypot(...best);
    if (nn < 1e-9) return null;
    const s = best[2] < 0 ? -1 : 1; // desde arriba
    return [(s * best[0]) / nn, (s * best[1]) / nn, (s * best[2]) / nn];
  }, [M, an.rankA]); // eslint-disable-line react-hooks/exhaustive-deps
  const alongActive = along && common !== null && Math.abs(common[2]) < 0.97;
  const dist = narrow ? 17 : 14.5;
  const camera: Vec3 = alongActive ? [common![0] * dist, common![1] * dist, common![2] * dist] : narrow ? [-4.2, -13.4, 8.6] : [-3.4, -11.4, 7.4];
  const fs = narrow ? 11.5 : 12.5;

  return (
    <Widget
      locale={locale}
      hint={en ? "Drag to rotate the scene (Ctrl + wheel zooms). Move $a_{33}$ toward 1 with $b_3 = 1$ and with $b_3 = 2$." : "Gira la escena arrastrando (Ctrl + rueda para acercar). Mueve $a_{33}$ hacia 1 con $b_3 = 1$ y con $b_3 = 2$."}
      onReset={() => {
        setM(PRESETS.unica.M);
        setShowLines(true);
        setAlong(false);
      }}
      controls={
        <>
          <Select
            label={en ? "Configuration" : "Configuración"}
            value={presetId}
            onChange={(id) => id !== 'custom' && setM(PRESETS[id as PresetId].M)}
            options={[...(Object.keys(PRESETS) as PresetId[]).map((id) => ({ value: id, label: en ? ({ unica: 'Unique point', recta: 'Common line (pencil of planes)', prisma: 'Prism (no solution)', paralelos: 'Two parallel planes', plano: 'Three coincident planes' } as Record<string, string>)[id] : PRESETS[id].label })), ...(presetId === 'custom' ? [{ value: 'custom', label: (en ? "Custom" : "Personalizada") }] : [])]}
          />
          <Slider label="$a_{33}$" value={M[2][2]} min={-3} max={3} step={0.05} onChange={(v) => setEntry(2, 2, v)} color={planeCss[2]} format={(v) => fmtSig(v, 3)} />
          <Slider label="$b_3$" value={M[2][3]} min={-4} max={4} step={0.05} onChange={(v) => setEntry(2, 3, v)} color={planeCss[2]} format={(v) => fmtSig(v, 3)} />
          <Toggle label={en ? "Pairwise intersection lines" : "Rectas de corte dos a dos"} checked={showLines} onChange={setShowLines} />
          <div>
            <Button onClick={() => setAlong((a) => !a)} disabled={!common} title={common ? undefined : (en ? "Only when all three normals are coplanar (A has 2 pivots)" : "Solo cuando las tres normales son coplanarias (A con 2 pivotes)")}>
              {alongActive ? (en ? "Initial view" : "Vista inicial") : (en ? "Look along the common direction" : "Mirar en la dirección común")}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="$\det\mat{A}$" value={Math.abs(det) < 1e-12 ? '0' : fmtSig(det, 3)} />
          <Readout label={en ? "Pivots of $\\mat{A}$" : "Pivotes de $\\mat{A}$"} value={String(an.rankA)} />
          <Readout label={en ? "Pivots of $[\\mat{A} \\mid \\vb{b}]$" : "Pivotes de $[\\mat{A} \\mid \\vb{b}]$"} value={String(an.rankAug)} />
          <Readout label={en ? "Free variables" : "Variables libres"} value={an.kind === 'none' ? (en ? "no solution" : "sin solución") :an.free.length ? an.free.map((j) => `x${'₁₂₃'[j]}`).join(', ') : (en ? "none" : "ninguna")} emphasis />
        </>
      }
    >
      <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <Legend
          items={[
            ...M.map((r, i) => ({ label: `$${eqTex(r)}$`, color: planeCss[i], kind: 'area' as const })),
            { label: an.kind === 'unique' ? (en ? "solution" : "solución") : (en ? "solutions" : "soluciones"), color: 'var(--viz-5)', kind: 'line' as const },
            ...(showLines ? [{ label: (en ? "pairwise intersections" : "cortes dos a dos"), color: 'var(--ink-3)', kind: 'dash' as const }] : []),
          ]}
        />
        <Scene3D height={narrow ? 330 : 380} extent={BOX} camera={camera} axisLabels={false} ariaLabel={en ? "The system's three planes and their intersection" : "Los tres planos del sistema y su intersección"}>
          <WheelZoomWithModifier />
          <Label3D at={[BOX + 1, 0, 0]} tex="x_1" color={t.ink2} />
          <Label3D at={[0, BOX + 1, 0]} tex="x_2" color={t.ink2} />
          <Label3D at={[0, 0, BOX + 1]} tex="x_3" color={t.ink2} />
          {polys.map((poly, i) => (
            <PlanePatch key={`p${i}`} poly={poly} color={planeColors[i]} />
          ))}
          {showLines && pairLines.map((seg, i) => <Line key={`l${i}`} points={seg} color={t.ink3} lineWidth={1.3} dashed dashSize={0.16} gapSize={0.1} />)}
          {solution}
        </Scene3D>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: narrow ? '12px 16px' : '12px 32px', alignItems: 'flex-start', justifyContent: 'center' }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
            <div style={{ fontSize: 13 }}>
              <RichText text="$[\mat{A} \mid \vb{b}]$ (editable)" />
            </div>
            {/* las celdas de MatrixInput no fijan su ancho: fuera del panel lateral crecen hasta el de un input normal */}
            <style>{`[data-l04-aug] input { width: ${narrow ? 3.6 : 4.2}rem; min-width: 0; }`}</style>
            <div data-l04-aug="" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <MatrixInput value={A} onChange={(v) => setM(M.map((r, i) => [...v[i].map((x) => Math.round(x * 100) / 100), r[3]]))} step={0.5} digits={2} name="A" />
              <MatrixInput value={b} onChange={(v) => setM(M.map((r, i) => [...r.slice(0, 3), Math.round(v[i][0] * 100) / 100]))} step={0.5} digits={2} name="b" />
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
            <div style={{ fontSize: 13 }}>
              <RichText text="$\operatorname{rref}([\mat{A} \mid \vb{b}])$" />
            </div>
            <RrefView locale={locale} R={an.R} pivots={an.pivots} free={an.kind === 'none' ? [] : an.free} fontSize={fs} />
          </div>
        </div>
        <Callout tone={tone}>
          <RichText text={message} />
        </Callout>
      </div>
    </Widget>
  );
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
