import { useMemo, useState, type CSSProperties } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Curve,
  MatrixInput,
  Readout,
  Segmented,
  Toggle,
  Player,
  Callout,
  RichText,
  Tex,
  useStepper,
  useTween,
  ROLE,
  det2,
  matMul2,
  type Mat2,
  type Vec2,
} from '@/widgets/kit';
import { signColor, RoundPolygon, I2, col2, lerpM2, applyPts, polygonArea, UNIT_SQUARE, circlePts, num, signedNum, tn, LinearGrid, useNarrow, labelStyle, chipStyle } from './lib';

/*
  Interactivo 3 de m02-l06: las áreas se multiplican.
  Pregunta: ¿por qué det(AB) = det(A) det(B)?
  Se aplica primero B y después A a una figura (el cuadrado unidad o un disco). La animación muestra el área
  multiplicada primero por |det B| y luego por |det A|: A escala por el mismo factor el área de cualquier región,
  también la que ya deformó B. Con el otro orden la figura final cambia (AB ≠ BA), pero su área no.
*/

const B0: Mat2 = [
  [1, 0.8],
  [0, 1.2],
];
const A0: Mat2 = [
  [1.5, 0],
  [0.5, 1],
];
const DISK: Vec2[] = circlePts(120, 0.5, [0.5, 0.5]);

type Order = 'AB' | 'BA';
type Shape = 'cuadrado' | 'disco';

/** Tarjeta del registro de áreas: una etapa de la animación. */
function StageCard({ active, title, area, d }: { active: boolean; title: string; area: number; d: number }) {
  const style: CSSProperties = {
    minWidth: '5.6rem',
    padding: '0.3rem 0.55rem',
    borderRadius: 8,
    border: `1.5px solid ${active ? signColor(d) : 'var(--line-strong)'}`,
    background: active ? 'var(--surface-2)' : 'transparent',
    textAlign: 'center',
    transition: 'border-color var(--dur-2) var(--ease-out), background var(--dur-2) var(--ease-out)',
  };
  return (
    <div style={style}>
      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', fontWeight: 600 }}>
        <RichText text={title} />
      </div>
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.85rem', fontWeight: 700, color: 'var(--ink)' }}>{num(area, 3)}</div>
    </div>
  );
}

function Times({ tex }: { tex: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', color: 'var(--ink-2)', fontSize: '0.92em', lineHeight: 1.1 }}>
      <Tex>{tex}</Tex>
      <span aria-hidden="true" style={{ color: 'var(--ink-3)' }}>
        ⟶
      </span>
    </div>
  );
}

/**
 * Las áreas se multiplican: B y después A aplicados a una figura, con el área medida en cada instante y el registro
 * 1 → |det B| → |det A||det B|.
 */
export default function ProductAreas({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [A, setA] = useState<Mat2>(A0);
  const [B, setB] = useState<Mat2>(B0);
  const [order, setOrder] = useState<Order>('AB');
  const [shape, setShape] = useState<Shape>('cuadrado');
  const [compare, setCompare] = useState(false);
  const stepper = useStepper(3, { interval: 1400, startAtEnd: true });
  const s = useTween(stepper.step, 850);
  const narrow = useNarrow();

  const first = order === 'AB' ? B : A;
  const second = order === 'AB' ? A : B;
  const fName = order === 'AB' ? 'B' : 'A';
  const sName = order === 'AB' ? 'A' : 'B';
  const base = shape === 'cuadrado' ? UNIT_SQUARE : DISK;
  const area0 = Math.abs(polygonArea(base));
  const areaTrue0 = shape === 'cuadrado' ? 1 : Math.PI / 4;

  const Ms: Mat2 = s <= 1 ? lerpM2(I2, first, s) : matMul2(lerpM2(I2, second, s - 1), first);
  const cur = applyPts(Ms, base);
  const S1 = applyPts(first, base);
  const prod = matMul2(second, first);
  const other = matMul2(first, second);
  const Sfinal = applyPts(prod, base);
  const Sother = applyPts(other, base);
  const dNow = det2(Ms);
  const dF = det2(first);
  const dS = det2(second);
  const dP = det2(prod);
  const stage = Math.round(s);

  // encuadre fijo para toda la animación: contiene todas las etapas (y el otro orden si se compara)
  const dom = useMemo(() => {
    const pts = [...UNIT_SQUARE, ...applyPts(first, UNIT_SQUARE), ...applyPts(prod, UNIT_SQUARE), ...(compare ? applyPts(other, UNIT_SQUARE) : []), [0, 0] as Vec2];
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const pad = 0.45;
    let x0 = Math.min(...xs) - pad;
    let x1 = Math.max(...xs) + pad;
    let y0 = Math.min(...ys) - pad;
    let y1 = Math.max(...ys) + pad;
    // proporción mínima: que no quede un lienzo larguísimo y bajo
    const minH = (x1 - x0) * (narrow ? 0.75 : 0.5);
    if (y1 - y0 < minH) {
      const c = (y0 + y1) / 2;
      y0 = c - minH / 2;
      y1 = c + minH / 2;
    }
    const minW = (y1 - y0) * (narrow ? 0.9 : 1.25);
    if (x1 - x0 < minW) {
      const c = (x0 + x1) / 2;
      x0 = c - minW / 2;
      x1 = c + minW / 2;
    }
    return { x: [x0, x1] as [number, number], y: [y0, y1] as [number, number] };
  }, [first.flat().join(), prod.flat().join(), other.flat().join(), compare, narrow]); // eslint-disable-line react-hooks/exhaustive-deps

  const c1 = col2(Ms, 0);
  const c2 = col2(Ms, 1);
  const color = signColor(dNow);
  const areaNow = Math.abs(polygonArea(cur)) * (areaTrue0 / area0);
  const labels = [en ? 'initial shape' : 'figura inicial', (en ? `after $\\mat{${fName}}$` : `tras $\\mat{${fName}}$`), (en ? `after $\\mat{${sName}}$` : `tras $\\mat{${sName}}$`)];

  const reset = () => {
    setA(A0);
    setB(B0);
    setOrder('AB');
    setShape('cuadrado');
    setCompare(false);
    stepper.setPlaying(false);
    stepper.setStep(2);
  };

  return (
    <Widget
      locale={locale}
      hint={en ? "Press play or step through the stages. Change $\\mat{A}$ and $\\mat{B}$, their order and the shape: the final area is always the product." : "Pulsa reproducir o recorre las etapas. Cambia $\\mat{A}$ y $\\mat{B}$, el orden y la figura: el área final siempre es el producto."}
      onReset={reset}
      controls={
        <>
          <div>
            <span style={labelStyle}>
              <RichText text={order === 'AB' ? (en ? 'Apply $\\mat{B}$ first' : 'Primero se aplica $\\mat{B}$') : (en ? 'Apply $\\mat{B}$ next' : 'Después se aplica $\\mat{B}$')} />
            </span>
            <MatrixInput value={B} onChange={(m) => setB(m as Mat2)} name="B" />
          </div>
          <div>
            <span style={labelStyle}>
              <RichText text={order === 'AB' ? (en ? 'Apply $\\mat{A}$ next' : 'Después se aplica $\\mat{A}$') : (en ? 'Apply $\\mat{A}$ first' : 'Primero se aplica $\\mat{A}$')} />
            </span>
            <MatrixInput value={A} onChange={(m) => setA(m as Mat2)} name="A" />
          </div>
          <Player locale={locale} stepper={stepper} label={(k) => [en ? 'start' : 'inicio', `${en ? 'after' : 'tras'} ${fName}`, `${en ? 'after' : 'tras'} ${sName}`][k] ?? ''} />
          <Segmented
            label={en ? "Product (the right-hand factor acts first)" : "Producto (actúa primero el factor de la derecha)"}
            value={order}
            onChange={(o) => setOrder(o)}
            options={[
              { value: 'AB', label: '$\\mat{A}\\mat{B}$' },
              { value: 'BA', label: '$\\mat{B}\\mat{A}$' },
            ]}
          />
          <Segmented
            label={en ? "Shape" : "Figura"}
            value={shape}
            onChange={setShape}
            options={[
              { value: 'cuadrado', label: en ? 'Square' : 'Cuadrado' },
              { value: 'disco', label: en ? 'Disk' : 'Disco' },
            ]}
          />
          <Toggle label={en ? "Compare with the other order" : "Comparar con el otro orden"} checked={compare} onChange={setCompare} color="var(--ink-2)" />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <button
              type="button"
              style={chipStyle}
              onClick={() => {
                setB([
                  [1, 0],
                  [0, -1],
                ]);
                setA([
                  [0, 1],
                  [1, 0],
                ]);
              }}
            >
              {en ? 'Two reflections' : 'Dos reflexiones'}
            </button>
            <button
              type="button"
              style={chipStyle}
              onClick={() =>
                setA([
                  [1, 2],
                  [0.5, 1],
                ])
              }
            >
              A singular
            </button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={`$\\det \\mat{${fName}}$`} value={signedNum(dF)} color={signColor(dF)} />
          <Readout label={`$\\det \\mat{${sName}}$`} value={signedNum(dS)} color={signColor(dS)} />
          <Readout label={en ? `$\\det(\\mat{${sName}}\\mat{${fName}})$, calculated` : `$\\det(\\mat{${sName}}\\mat{${fName}})$, calculado`} value={signedNum(dP)} emphasis color={signColor(dP)} />
          <Readout label={`$\\det \\mat{${sName}} \\cdot \\det \\mat{${fName}}$`} value={signedNum(dS * dF)} />
          <Readout label={en ? "Area of the shape now" : "Área de la figura ahora"} value={num(areaNow, 3)} />
          {compare && (
            <Callout tone="info">
              <RichText
                text={en ? `$\\mat{${sName}}\\mat{${fName}} = ${texShort(prod)}$ and $\\mat{${fName}}\\mat{${sName}} = ${texShort(other)}$ differ, but $\\det = ${tn(dP)}$ in both orders.` : `$\\mat{${sName}}\\mat{${fName}} = ${texShort(prod)}$ y $\\mat{${fName}}\\mat{${sName}} = ${texShort(other)}$ son distintas, pero $\\det = ${tn(dP)}$ en los dos órdenes.`}
              />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={dom.x} y={dom.y} ariaLabel={en ? "Shape transformed first by one matrix and then by another" : "Figura transformada primero por una matriz y después por otra"}>
        <LinearGrid matrix={Ms} color="var(--ink-3)" opacity={0.22} />
        <Curve points={[...base, base[0]]} color="var(--ink-3)" width={1.2} dashed opacity={0.9} />
        {s > 1.02 && <Curve points={[...S1, S1[0]]} color="var(--ink-2)" width={1.3} dashed opacity={0.8} />}
        {compare && s > 1.98 && <Curve points={[...Sother, Sother[0]]} color="var(--ink)" width={1.6} dashed opacity={0.85} />}
        <RoundPolygon points={cur} fill={color} fillOpacity={0.2} stroke={color} width={1.8} />
        <Arrow to={c1} color={ROLE.e1} width={2.2} headSize={8} />
        <Arrow to={c2} color={ROLE.e2} width={2.2} headSize={8} />
      </Plot>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: narrow ? 4 : 10, flexWrap: 'wrap', padding: '0.6rem 0.25rem 0.1rem' }}>
        <StageCard active={stage === 0} title={en ? "Initial area" : "Área inicial"} area={areaTrue0} d={1} />
        <Times tex={`\\times\\abs{\\det \\mat{${fName}}}`} />
        <StageCard active={stage === 1} title={labels[1]} area={areaTrue0 * Math.abs(dF)} d={dF} />
        <Times tex={`\\times\\abs{\\det \\mat{${sName}}}`} />
        <StageCard active={stage === 2} title={labels[2]} area={areaTrue0 * Math.abs(dF * dS)} d={dF * dS} />
      </div>
      <div style={{ textAlign: 'center', fontSize: 'var(--text-xs)', color: 'var(--ink-3)', paddingTop: '0.35rem' }}>
        <RichText
          text={
            stage === 2 && Math.sign(dF) * Math.sign(dS) > 0 && dF < 0
              ? (en ? 'Two orientation reversals cancel: the product preserves orientation again.' : 'Dos inversiones de la orientación se cancelan: el producto vuelve a conservarla.')
              : compare && stage === 2
                ? (en ? `Thick dashed outline: the final shape in the other order, $\\mat{${fName}}\\mat{${sName}}$. It differs, but has the same area.` : `Contorno discontinuo grueso: la figura final con el otro orden, $\\mat{${fName}}\\mat{${sName}}$. Es distinta, pero tiene la misma área.`)
                : (en ? `Gray dashed outline: the shape in previous stages. Fill: ${dNow > 1e-9 ? 'orientation preserved' : dNow < -1e-9 ? 'orientation reversed' : 'flattened shape'}.` : `Contorno discontinuo gris: la figura en las etapas anteriores. Relleno: ${dNow > 1e-9 ? 'orientación conservada' : dNow < -1e-9 ? 'orientación invertida' : 'figura aplastada'}.`)
          }
        />
      </div>
    </Widget>
  );
}

/** Matriz 2×2 compacta en TeX, con una cifra decimal (para los avisos). */
function texShort(m: Mat2): string {
  const f = (v: number) => (Math.abs(v) < 0.005 ? '0' : String(Number(v.toFixed(2))));
  return `\\left[\\begin{smallmatrix} ${f(m[0][0])} & ${f(m[0][1])} \\\\ ${f(m[1][0])} & ${f(m[1][1])} \\end{smallmatrix}\\right]`;
}
