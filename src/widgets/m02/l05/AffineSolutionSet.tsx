import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Segmented, Slider, Button, Readout, LiveTex, Callout, RichText, Legend, useThemeTokens, fmt, type Vec3 } from '@/widgets/kit';
import { Scene3D, Arrow3D, Label3D } from '@/widgets/kit/Scene3D';
import { TipHandle, WheelZoomWithModifier, OrbitTarget, SubspaceShape, Seg, Dot, RightAngle } from './parts3d';
import { fourSubspaces3, projectOnto, matVec3, add3, sub3, scale3, norm3, dot3, texCol, SUB, SUB_IDX, useElementWidth, type Mat } from './lib';

/*
  El conjunto solución se desplaza sin girar.
  Pregunta: ¿qué forma tiene {x : Ax = b} y qué le pasa al mover b? A la derecha, el lado derecho b (arrastrable)
  y el espacio columna; a la izquierda, el núcleo (discontinuo, por el origen) y el conjunto solución x_p + null(A),
  una copia trasladada del núcleo. Al mover b dentro de col(A) la copia se traslada sin girar; si b sale de col(A),
  desaparece: no hay solución, y lo que separa b del plano está en el núcleo izquierdo.
*/

const PRESETS: Record<'r2' | 'r1', { A: Mat; b: Vec3 }> = {
  r2: {
    A: [
      [1, 0, 1],
      [2, 1, 0],
      [0, -1, 2],
    ],
    b: [1.2, 2.6, -0.2],
  },
  r1: {
    A: [
      [1, -1, -1],
      [2, -2, -2],
      [-1, 1, 1],
    ],
    b: [1, 2, -1],
  },
};
const CAM: Vec3 = [5.3, -6.25, 4.2];
const LIMIT = 3.2;
const SNAP = 0.12; // imán hacia col(A) en el modo libre
const T0 = 0.7; // posición inicial de x sobre la recta de soluciones (lejos de la etiqueta del eje y)

type Mode = 'dentro' | 'libre';

const tipLabel = (v: Vec3, extra = 0.34): Vec3 => {
  const n = norm3(v);
  return n > 1e-6 ? add3(v, scale3(v, extra / n)) : v;
};

function SceneHead({ title, items }: { title: string; items: { label: string; color: string; kind: 'area' | 'line' | 'arrow' | 'dash' | 'dot' }[] }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '2px 4px 6px' }}>
      <div style={{ fontWeight: 650, color: 'var(--ink)', fontSize: 'var(--text-sm)' }}>
        <RichText text={title} />
      </div>
      <Legend items={items} />
    </div>
  );
}

export default function AffineSolutionSet({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const t = useThemeTokens();
  const [preset, setPreset] = useState<'r2' | 'r1'>('r2');
  const [b, setB] = useState<Vec3>(PRESETS.r2.b);
  const [mode, setMode] = useState<Mode>('dentro');
  const [tp, setTp] = useState(T0);
  const [sp, setSp] = useState(0);
  const [wrapRef, wrapW] = useElementWidth<HTMLDivElement>(900);
  const narrow = wrapW < 620;

  const A = PRESETS[preset].A;
  const S = useMemo(() => fourSubspaces3(A), [A]);
  const bc = projectOnto(b, S.col);
  const resid = sub3(b, bc);
  const dist = norm3(resid);
  const solvable = dist < 1e-9;

  // solución particular más corta: la única en el espacio fila (x_p = Σ uᵢᵀb / σᵢ · vᵢ)
  const xp: Vec3 = useMemo(() => {
    let x: Vec3 = [0, 0, 0];
    S.col.forEach((u, i) => {
      x = add3(x, scale3(S.row[i], dot3(u, bc) / S.s[i]));
    });
    // las bases están emparejadas (A vᵢ = σᵢ uᵢ por construcción de la SVD), así que no hay signos que corregir
    return x;
  }, [S, bc[0], bc[1], bc[2]]); // eslint-disable-line react-hooks/exhaustive-deps
  const n1 = S.null[0];
  const n2 = S.null[1];
  const x1 = n1 ? add3(xp, scale3(n1, tp)) : xp;
  const x = n2 ? add3(x1, scale3(n2, sp)) : x1;
  const Ax = matVec3(A, x);

  const c = {
    row: t.viz[SUB_IDX.row],
    null: t.viz[SUB_IDX.null],
    col: t.viz[SUB_IDX.col],
    left: t.viz[SUB_IDX.leftNull],
    res: t.viz[SUB_IDX.result],
  };

  const constrain = (p: Vec3): Vec3 => {
    const q = projectOnto(p, S.col);
    if (mode === 'dentro') return q;
    return norm3(sub3(p, q)) < SNAP ? q : p;
  };

  const choosePreset = (p: 'r2' | 'r1') => {
    setPreset(p);
    setB(PRESETS[p].b);
    setTp(T0);
    setSp(0);
  };
  const reset = () => {
    choosePreset('r2');
    setMode('dentro');
  };
  const pushOut = () => {
    setMode('libre');
    const y = S.leftNull[0];
    if (y) setB(add3(bc, scale3(y, 0.9)));
  };
  const backIn = () => setB(bc);

  const dimSol = 3 - S.r;
  const solName = dimSol === 1 ? 'una recta' : dimSol === 2 ? 'un plano' : 'un punto';

  let status: ReactNode;
  if (solvable)
    status = (
      <Callout tone="good">
        <RichText text={(en ? `$\\vb{b} \\in \\col(\\mat{A})$: the solutions form ${dimSol === 1 ? 'a line' : dimSol === 2 ? 'a plane' : 'a point'} parallel to $\\nullsp(\\mat{A})$, which does not pass through the origin unless $\\vb{b} = \\vb{0}$.` : `$\\vb{b} \\in \\col(\\mat{A})$: las soluciones forman ${solName} paralel${dimSol === 2 ? 'o' : 'a'} a $\\nullsp(\\mat{A})$, que no pasa por el origen salvo si $\\vb{b} = \\vb{0}$.`)} />
      </Callout>
    );
  else
    status = (
      <Callout tone="warn">
        <RichText text={(en ? `$\\vb{b} \\notin \\col(\\mat{A})$: there is no solution. The component separating $\\vb{b}$ from $\\col(\\mat{A})$ lies in $\\nullsp(\\mat{A}\\T)$ and has length ${fmt(dist, 2)}.` : `$\\vb{b} \\notin \\col(\\mat{A})$: no hay solución. Lo que separa $\\vb{b}$ de $\\col(\\mat{A})$ está en $\\nullsp(\\mat{A}\\T)$ y mide ${fmt(dist, 2)}.`)} />
      </Callout>
    );

  const sceneH = narrow ? 300 : 340;
  const scene = (children: ReactNode, label: string) => (
    <Scene3D height={sceneH} extent={3} camera={CAM} ariaLabel={label}>
      <WheelZoomWithModifier />
      <OrbitTarget target={[0, 0, 0]} />
      {children}
    </Scene3D>
  );

  const yHat = S.leftNull;
  const test = yHat.map((y) => dot3(y, b));

  return (
    <Widget
      locale={locale}
      layout="bottom"
      hint={en ? "Drag the tip of $\\vb{b}$ in the right scene and move through solutions with $t$. Rotate each scene by dragging the background." : "Arrastra la punta de $\\vb{b}$ en la escena de la derecha y recorre las soluciones con $t$. Gira cada escena arrastrando el fondo."}
      onReset={reset}
      controls={
        <>
          <Segmented
            label={en ? "Matrix" : "Matriz"}
            value={preset}
            onChange={choosePreset}
            options={[
              { value: 'r2', label: (en ? 'Rank 2' : 'Rango 2') },
              { value: 'r1', label: (en ? 'Rank 1' : 'Rango 1') },
            ]}
          />
          <Segmented
            label={en ? "Move $\\vb{b}$" : "Mover $\\vb{b}$"}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'dentro', label: (en ? 'Inside $\\col(\\mat{A})$' : 'Dentro de $\\col(\\mat{A})$') },
              { value: 'libre', label: (en ? 'Free' : 'Libre') },
            ]}
          />
          <Slider label={en ? "Move through solutions: $t$" : "Recorrer las soluciones: $t$"} value={tp} min={-2.5} max={2.5} step={0.05} onChange={setTp} color={SUB.null} format={(v) => fmt(v, 2)} disabled={!solvable} />
          {dimSol === 2 && (
            <Slider label={en ? "Second null-space direction: $s$" : "Segunda dirección del núcleo: $s$"} value={sp} min={-2.5} max={2.5} step={0.05} onChange={setSp} color={SUB.null} format={(v) => fmt(v, 2)} disabled={!solvable} />
          )}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'flex-end' }}>
            <Button onClick={pushOut} disabled={!solvable}>
              <RichText text={en ? "Move $\\vb{b}$ out of $\\col(\\mat{A})$" : "Sacar $\\vb{b}$ de $\\col(\\mat{A})$"} />
            </Button>
            <Button onClick={backIn} disabled={solvable}>
              <RichText text={en ? "Return $\\vb{b}$" : "Devolver $\\vb{b}$"} />
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: '13rem' }}>
            <Readout label={en ? "$\\dim$ of the solution set" : "$\\dim$ del conjunto solución"} value={solvable ? String(dimSol) : (en ? 'empty' : 'vacío')} emphasis />
            {test.map((v, i) => (
              <Readout key={i} label={yHat.length > 1 ? `$\\vb{y}_${i + 1}\\T\\vb{b}$, ${en ? 'with' : 'con'} $\\vb{y}_${i + 1} \\in \\nullsp(\\mat{A}\\T)$` : `$\\vb{y}\\T\\vb{b}$, ${en ? 'with' : 'con'} $\\vb{y} \\in \\nullsp(\\mat{A}\\T)$`} value={fmt(v, 2)} color={SUB.leftNull} />
            ))}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, flex: '1 1 18rem' }}>
            {solvable ? (
              <LiveTex tex={`\\vb{x} = \\underbrace{${texCol(xp)}}_{\\vb{x}_p} + t\\,\\underbrace{${texCol(n1 ?? [0, 0, 0])}}_{\\in\\, \\nullsp(\\mat{A})}${n2 ? ` + s\\,\\underbrace{${texCol(n2)}}_{\\in\\, \\nullsp(\\mat{A})}` : ''}, \\qquad \\mat{A}\\vb{x} = ${texCol(Ax)}`} />
            ) : (
              <LiveTex tex={`\\vb{b} = ${texCol(b)} = \\underbrace{${texCol(bc)}}_{\\in\\, \\col(\\mat{A})} + \\underbrace{${texCol(resid)}}_{\\in\\, \\nullsp(\\mat{A}\\T)}`} />
            )}
            {status}
          </div>
        </>
      }
    >
      <div
        ref={wrapRef}
        style={{
          display: 'grid',
          gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) auto minmax(0, 1fr)',
          gap: narrow ? 10 : 4,
        }}
      >
        <div style={{ minWidth: 0 }}>
          <SceneHead
            title={en ? "Input: solutions of $\\mat{A}\\vb{x} = \\vb{b}$" : "Entrada: soluciones de $\\mat{A}\\vb{x} = \\vb{b}$"}
            items={[
              { label: '$\\nullsp(\\mat{A})$', color: SUB.null, kind: 'dash' },
              { label: '$\\vb{x}_p + \\nullsp(\\mat{A})$', color: SUB.null, kind: dimSol === 2 ? 'area' : 'line' },
              { label: (en ? '$\\vb{x}_p$ (in the row space)' : '$\\vb{x}_p$ (en el espacio fila)'), color: SUB.row, kind: 'arrow' },
            ]}
          />
          {scene(
            <>
              <SubspaceShape basis={S.row} color={c.row} size={2.2} opacity={0.05} lineWidth={1.5} />
              <SubspaceShape basis={S.null} color={c.null} size={2.8} opacity={0.08} lineWidth={2} dashed />
              {solvable && (
                <>
                  <SubspaceShape basis={S.null} color={c.null} size={2.8} opacity={0.2} lineWidth={3.6} offset={xp} />
                  {norm3(xp) > 0.04 && <Arrow3D to={xp} color={c.row} width={0.045} />}
                  {norm3(xp) > 0.3 && n1 && <RightAngle corner={xp} d1={scale3(xp, -1)} d2={Math.abs(tp) > 0.05 ? scale3(n1, Math.sign(tp)) : n1} color={t.ink2} size={0.22} />}
                  {norm3(xp) > 0.04 && <Label3D at={tipLabel(xp, 0.3)} tex="\vb{x}_p" />}
                  <Seg from={[0, 0, 0]} to={x} color={t.ink} width={1.6} dashed opacity={0.9} />
                  <Dot at={x} color={t.ink} r={0.09} />
                  <Label3D at={add3(x, [0.18, 0.18, 0.22])} tex="\vb{x}" />
                </>
              )}
            </>,
            (en ? 'Domain: the null space and the solution set, a translated copy of it' : 'Dominio: el núcleo y el conjunto de soluciones, una copia trasladada de él'),
          )}
        </div>
        {!narrow && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, color: 'var(--ink-3)', padding: '0 2px' }}>
            <RichText text="$\mat{A}$" />
            <svg width="28" height="14" viewBox="0 0 28 14" aria-hidden="true">
              <path d="M1 7 H24 M18 2 L25 7 L18 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        )}
        <div style={{ minWidth: 0 }}>
          <SceneHead
            title={en ? "Output: the right-hand side $\\vb{b}$" : "Salida: el lado derecho $\\vb{b}$"}
            items={[
              { label: '$\\col(\\mat{A})$', color: SUB.col, kind: 'area' },
              { label: '$\\nullsp(\\mat{A}\\T)$', color: SUB.leftNull, kind: 'line' },
              { label: '$\\vb{b}$', color: SUB.result, kind: 'arrow' },
            ]}
          />
          {scene(
            <>
              <SubspaceShape basis={S.col} color={c.col} size={2.6} opacity={0.16} />
              <SubspaceShape basis={S.leftNull} color={c.left} size={2.6} opacity={0.08} lineWidth={2} />
              {!solvable && (
                <>
                  <Seg from={bc} to={b} color={c.left} width={2.2} dashed />
                  <Dot at={bc} color={c.col} r={0.07} />
                </>
              )}
              {norm3(b) > 0.04 && <Arrow3D to={b} color={c.res} width={0.05} />}
              <TipHandle pos={b} color={c.res} onChange={setB} constrain={constrain} limit={LIMIT} />
              <Label3D at={tipLabel(b, 0.42)} tex="\vb{b}" />
            </>,
            (en ? 'Codomain: the column space and right-hand side b' : 'Codominio: el espacio columna y el lado derecho b'),
          )}
        </div>
      </div>
    </Widget>
  );
}
