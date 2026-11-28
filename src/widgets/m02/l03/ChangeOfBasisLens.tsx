import { useMemo, useRef, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Draggable,
  Polygon,
  InfiniteLine,
  MatrixInput,
  Select,
  Toggle,
  Readout,
  Callout,
  Tex,
  RichText,
  ROLE,
  useThemeName,
  matMul2,
  matVec2,
  det2,
  inv2,
  fmt,
  type Mat2,
  type Vec2,
} from '@/widgets/kit';
import { fromCols, col, tr2, texM, tipOffset, pairOffsets, invariantDirections, LinearGrid } from './lib';

type PresetKey = 'sim' | 'obl' | 'cizalla' | 'giro' | 'custom';

const PRESETS: Record<Exclude<PresetKey, 'custom'>, { label: string; m: Mat2 }> = {
  sim: { label: 'Simétrica', m: [[1.5, 0.5], [0.5, 1.5]] },
  obl: { label: 'Direcciones oblicuas', m: [[2, -1.5], [0, 0.5]] },
  cizalla: { label: 'Cizalla', m: [[1, 1], [0, 1]] },
  giro: { label: 'Giro con escala', m: [[0.6, -1], [1, 0.6]] },
};

const B1: Vec2 = [1.2, 0.4];
const B2: Vec2 = [-0.4, 1];
const SNAP_RAD = (5 * Math.PI) / 180;

/** distancia angular entre la recta de ángulo t y la de ángulo a (rectas por el origen: módulo π) */
const lineDist = (t: number, a: number) => {
  let d = (t - a) % Math.PI;
  if (d < 0) d += Math.PI;
  return Math.min(d, Math.PI - d);
};
const roundTo = (v: Vec2, g: number): Vec2 => [Number((Math.round(v[0] / g) * g).toFixed(4)), Number((Math.round(v[1] / g) * g).toFixed(4))];

const cell = (u: Vec2, v: Vec2): Vec2[] => [
  [0, 0],
  u,
  [u[0] + v[0], u[1] + v[1]],
  v,
];

/**
 * Interactivo 3 de m02-l03: la misma aplicación lineal en dos sistemas de coordenadas.
 * Izquierda: A en la base canónica, con la base B = (b₁, b₂) y sus imágenes. Derecha: lo mismo leído en coordenadas
 * de B, donde la matriz es P⁻¹AP. Al alinear b₁ y b₂ con las direcciones que A solo estira, P⁻¹AP se vuelve diagonal;
 * la traza y el determinante no cambian nunca.
 */
export default function ChangeOfBasisLens({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<PresetKey>('sim');
  const [A, setA] = useState<Mat2>(PRESETS.sim.m);
  const [b1, setB1] = useState<Vec2>(B1);
  const [b2, setB2] = useState<Vec2>(B2);
  const [showEig, setShowEig] = useState(false);
  const dragging = useRef(false);
  const theme = useThemeName();

  const P = fromCols(b1, b2);
  const dP = det2(P);
  const valid = Math.abs(dP) > 0.04;
  const Pinv = valid ? inv2(P) : null;
  const At = Pinv ? matMul2(Pinv, matMul2(A, P)) : null;
  const dirs = useMemo(() => invariantDirections(A), [A]);
  const scalar = Math.abs(A[0][1]) < 1e-9 && Math.abs(A[1][0]) < 1e-9 && Math.abs(A[0][0] - A[1][1]) < 1e-9;
  const off = At ? Math.abs(At[0][1]) + Math.abs(At[1][0]) : NaN;
  const diagonal = At !== null && off < 1e-6;
  const triangular = At !== null && !diagonal && (Math.abs(At[1][0]) < 1e-6 || Math.abs(At[0][1]) < 1e-6);

  // imán hacia las direcciones invariantes. Con el puntero actúa siempre; con el teclado, solo si el paso acerca el
  // vector a la recta (así una flecha puede sacarlo de ella). Fuera del imán: rejilla de 0.05 con el puntero y 0.01
  // con el teclado, para que Mayús + flecha (paso 0.01) funcione.
  const snap = (v: Vec2, prev: Vec2): Vec2 => {
    const ptr = dragging.current;
    const free = roundTo(v, ptr ? 0.05 : 0.01);
    const r = Math.hypot(v[0], v[1]);
    if (r < 0.15 || scalar) return free;
    const ang = Math.atan2(v[1], v[0]);
    const prevAng = Math.atan2(prev[1], prev[0]);
    for (const { angle } of dirs) {
      const dNew = lineDist(ang, angle);
      if (dNew < SNAP_RAD && (ptr || dNew < lineDist(prevAng, angle) - 1e-6)) {
        const s = Math.cos(ang - angle) >= 0 ? 1 : -1;
        return [s * r * Math.cos(angle), s * r * Math.sin(angle)];
      }
    }
    return free;
  };

  const Ab1 = matVec2(A, b1);
  const Ab2 = matVec2(A, b2);
  const offA = pairOffsets(Ab1, Ab2, 26);
  const offB = pairOffsets(b1, b2, 18);
  const offAt: [Vec2, Vec2] = At ? pairOffsets(col(At, 0), col(At, 1), 26) : [tipOffset([1, 0], 26), tipOffset([0, 1], 26)];
  const gridOpacity = theme === 'dark' ? 0.45 : 0.28;

  let status: { tone: 'info' | 'good' | 'warn'; text: string };
  if (!valid) status = { tone: 'warn', text: '$\\vb{b}_1$ y $\\vb{b}_2$ están alineados: no forman una base y $\\mat{P}$ no es invertible.' };
  else if (diagonal)
    status = {
      tone: 'good',
      text: `Diagonal: en esta base $\\mat{A}$ solo estira cada eje, por $${fmt(At![0][0], 2).replace('−', '-')}$ y $${fmt(At![1][1], 2).replace('−', '-')}$. Has encontrado sus autovectores.`,
    };
  else if (triangular) {
    // ¿cuál de los dos ya solo se estira? Si A b₁ ∥ b₁, la entrada (2, 1) de P⁻¹AP es nula
    const first = Math.abs(At![1][0]) < 1e-6;
    const which = first ? '$\\vb{b}_1$' : '$\\vb{b}_2$';
    const other = first ? '$\\vb{b}_2$' : '$\\vb{b}_1$';
    status =
      dirs.length === 1
        ? { tone: 'good', text: `Triangular: ${which} se transforma en un múltiplo de sí mismo, y es la única dirección que $\\mat{A}$ solo estira. Con esta $\\mat{A}$ no se puede llegar más lejos.` }
        : { tone: 'info', text: `Triangular: ${which} ya solo se estira. Alinea también ${other} con la otra dirección y la matriz será diagonal.` };
  }
  else if (dirs.length === 0) status = { tone: 'info', text: 'Esta $\\mat{A}$ gira: no deja ninguna dirección real fija, y ninguna base real la vuelve diagonal.' };
  else status = { tone: 'info', text: 'Busca las direcciones que $\\mat{A}$ solo estira y alinea con ellas $\\vb{b}_1$ y $\\vb{b}_2$.' };


  if (en) {
    if (!valid) status = { tone: 'warn', text: '$\\vb{b}_1$ and $\\vb{b}_2$ are aligned: they do not form a basis and $\\mat{P}$ is not invertible.' };
    else if (diagonal)
      status = { tone: 'good', text: `Diagonal: in this basis $\\mat{A}$ only stretches each axis, by $${fmt(At![0][0], 2).replace('−', '-')}$ and $${fmt(At![1][1], 2).replace('−', '-')}$. You found its eigenvectors.` };
    else if (triangular) {
      const first = Math.abs(At![1][0]) < 1e-6;
      const which = first ? '$\\vb{b}_1$' : '$\\vb{b}_2$';
      const other = first ? '$\\vb{b}_2$' : '$\\vb{b}_1$';
      status = dirs.length === 1
        ? { tone: 'good', text: `Triangular: ${which} maps to a multiple of itself, and is the only direction $\\mat{A}$ only stretches. This $\\mat{A}$ cannot be taken further.` }
        : { tone: 'info', text: `Triangular: ${which} is already only stretched. Align ${other} with the other direction too, and the matrix becomes diagonal.` };
    } else if (dirs.length === 0) status = { tone: 'info', text: 'This $\\mat{A}$ rotates: it fixes no real direction, and no real basis diagonalizes it.' };
    else status = { tone: 'info', text: 'Find the directions that $\\mat{A}$ only stretches and align $\\vb{b}_1$ and $\\vb{b}_2$ with them.' };
  }

  const header = (tex: string, sub: string) => (
    <div style={{ padding: '0 0.25rem 0.35rem', display: 'flex', alignItems: 'baseline', gap: '0.5rem', flexWrap: 'wrap' }}>
      <span style={{ fontWeight: 650, color: 'var(--ink)' }}>
        <RichText text={tex} />
      </span>
      <span style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)' }}>
        <RichText text={sub} />
      </span>
    </div>
  );

  return (
    <Widget
      locale={locale}
      layout="bottom"
      hint={en ? "Drag $\\vb{b}_1$ and $\\vb{b}_2$ in the first panel (standard basis). When a dashed arrow lands on its vector's line, that vector is only stretched." : "Arrastra $\\vb{b}_1$ y $\\vb{b}_2$ en el primer panel (base canónica). Cuando una flecha discontinua cae sobre la recta de su vector, ese vector solo se estira."}
      onReset={() => {
        setPreset('sim');
        setA(PRESETS.sim.m);
        setB1(B1);
        setB2(B2);
        setShowEig(false);
      }}
      controls={
        <>
          <Select
            label={en ? "Map $\\mat{A}$" : "Aplicación $\\mat{A}$"}
            value={preset}
            onChange={(k) => {
              if (k === 'custom') return;
              setPreset(k);
              setA(PRESETS[k].m);
            }}
            options={[
              ...(preset === 'custom' ? [{ value: 'custom' as PresetKey, label: en ? 'Custom' : 'Personalizada' }] : []),
              ...(Object.keys(PRESETS) as Exclude<PresetKey, 'custom'>[]).map((k) => ({ value: k as PresetKey, label: en ? ({ sim: 'Symmetric', obl: 'Oblique directions', cizalla: 'Shear', giro: 'Rotation with scaling' } as const)[k] : PRESETS[k].label })),
            ]}
          />
          <div>
            <span style={{ display: 'block', marginBottom: '0.3rem', color: 'var(--ink-2)', fontWeight: 560 }}>
              <RichText text={en ? "Matrix $\\mat{A}$ in the standard basis" : "Matriz $\\mat{A}$ en la base canónica"} />
            </span>
            <MatrixInput
              value={A}
              onChange={(m) => {
                setA(m as Mat2);
                setPreset('custom');
              }}
              /* el color por defecto de la celda, explícito: con columnColors indefinido el estilo del servidor y el
                 del cliente difieren ('--col': undefined) y React avisa de un desajuste de hidratación */
              columnColors={['var(--line)', 'var(--line)']}
              name="A"
            />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            <Toggle label={en ? "Directions that $\\mat{A}$ only stretches" : "Direcciones que $\\mat{A}$ solo estira"} checked={showEig} onChange={setShowEig} color="var(--ink-2)" />
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="$\tr \mat{A}$" value={fmt(tr2(A), 3)} />
          <Readout label="$\tr(\mat{P}\inv\mat{A}\mat{P})$" value={At ? fmt(tr2(At), 3) : (en ? 'n/a' : 'n/d')} emphasis />
          <Readout label="$\det \mat{A}$" value={fmt(det2(A), 3)} />
          <Readout label="$\det(\mat{P}\inv\mat{A}\mat{P})$" value={At ? fmt(det2(At), 3) : (en ? 'n/a' : 'n/d')} emphasis />
          <Readout label={en ? "Off the diagonal" : "Fuera de la diagonal"} value={At ? fmt(off, 3) : (en ? 'n/a' : 'n/d')} />
          <div style={{ flexBasis: '100%' }}>
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          </div>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.75rem 1.25rem' }}>
        <div style={{ minWidth: 0 }}>
          {header((en ? 'Standard basis' : 'Base canónica'), (en ? 'matrix $\\mat{A}$' : 'matriz $\\mat{A}$'))}
          <Plot x={[-3.2, 3.2]} y={[-2.7, 2.9]} ariaLabel={en ? "The map in the standard basis, with basis B and its images" : "La aplicación en la base canónica, con la base B y sus imágenes"}>
            {valid && <LinearGrid matrix={P} color="var(--viz-1)" opacity={gridOpacity} />}
            {showEig && dirs.map((d, i) => <InfiniteLine key={i} point={[0, 0]} direction={[Math.cos(d.angle), Math.sin(d.angle)]} color="var(--ink-2)" width={1.5} dashed />)}
            <Polygon points={cell(b1, b2)} fill="var(--ink-3)" fillOpacity={0.08} stroke="var(--ink-3)" width={1} />
            <Polygon points={cell(Ab1, Ab2)} fill="var(--viz-7)" fillOpacity={0.14} stroke="var(--viz-7)" width={1.25} />
            <Arrow to={Ab1} color={ROLE.e1} width={2} dashed label="\mat{A}\vb{b}_1" labelOffset={offA[0]} />
            <Arrow to={Ab2} color={ROLE.e2} width={2} dashed label="\mat{A}\vb{b}_2" labelOffset={offA[1]} />
            <Arrow to={b1} color={ROLE.e1} width={2.75} />
            <Arrow to={b2} color={ROLE.e2} width={2.75} />
            <Draggable
              value={b1}
              onChange={(v) => setB1(snap(v, b1))}
              onDragStart={() => (dragging.current = true)}
              onDragEnd={() => (dragging.current = false)}
              color={ROLE.e1}
              r={6}
              label="\vb{b}_1"
              labelOffset={offB[0]}
              name={en ? "first vector of basis B" : "primer vector de la base B"}
            />
            <Draggable
              value={b2}
              onChange={(v) => setB2(snap(v, b2))}
              onDragStart={() => (dragging.current = true)}
              onDragEnd={() => (dragging.current = false)}
              color={ROLE.e2}
              r={6}
              label="\vb{b}_2"
              labelOffset={offB[1]}
              name={en ? "second vector of basis B" : "segundo vector de la base B"}
            />
          </Plot>
          <div style={{ textAlign: 'center', padding: '0.45rem 0 0', overflowX: 'auto', overflowY: 'hidden' }}>
            <Tex>{`\\displaystyle \\mat{A} = ${texM(A)}, \\quad \\mat{P} = [\\,\\vb{b}_1\\;\\vb{b}_2\\,] = ${texM(P)}`}</Tex>
          </div>
        </div>
        <div style={{ minWidth: 0, opacity: valid ? 1 : 0.35, transition: 'opacity var(--dur-2) var(--ease-out)' }}>
          {header((en ? 'Coordinates in basis $\\mathcal{B}$' : 'Coordenadas en la base $\\mathcal{B}$'), (en ? 'matrix $\\mat{P}\\inv\\mat{A}\\mat{P}$' : 'matriz $\\mat{P}\\inv\\mat{A}\\mat{P}$'))}
          <Plot x={[-3.2, 3.2]} y={[-2.7, 2.9]} ariaLabel={en ? "The same map in basis B coordinates" : "La misma aplicación leída en coordenadas de la base B"}>
            {At && (
              <>
                <LinearGrid matrix={[[1, 0], [0, 1]]} color="var(--viz-1)" opacity={gridOpacity} />
                {showEig &&
                  dirs.map((d, i) => {
                    const v = matVec2(Pinv!, [Math.cos(d.angle), Math.sin(d.angle)]);
                    return <InfiniteLine key={i} point={[0, 0]} direction={v} color="var(--ink-2)" width={1.5} dashed />;
                  })}
                <Polygon points={cell([1, 0], [0, 1])} fill="var(--ink-3)" fillOpacity={0.08} stroke="var(--ink-3)" width={1} />
                <Polygon points={cell(col(At, 0), col(At, 1))} fill="var(--viz-7)" fillOpacity={0.14} stroke="var(--viz-7)" width={1.25} />
                <Arrow to={col(At, 0)} color={ROLE.e1} width={2} dashed label="\mat{A}\vb{b}_1" labelOffset={offAt[0]} />
                <Arrow to={col(At, 1)} color={ROLE.e2} width={2} dashed label="\mat{A}\vb{b}_2" labelOffset={offAt[1]} />
                <Arrow to={[1, 0]} color={ROLE.e1} width={2.75} label="\vb{b}_1" labelOffset={[-12, -13]} />
                <Arrow to={[0, 1]} color={ROLE.e2} width={2.75} label="\vb{b}_2" labelOffset={[-15, -15]} />
              </>
            )}
          </Plot>
          <div style={{ textAlign: 'center', padding: '0.45rem 0 0', overflowX: 'auto', overflowY: 'hidden' }}>
            <Tex>{At ? `\\displaystyle \\mat{P}\\inv\\mat{A}\\mat{P} = ${texM(At)}` : (en ? `\\mat{P}\\inv \\text{ does not exist}` : `\\mat{P}\\inv \\text{ no existe}`)}</Tex>
          </div>
        </div>
      </div>
    </Widget>
  );
}
