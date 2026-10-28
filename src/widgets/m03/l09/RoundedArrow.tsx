import { usePlot, Label, type Vec2 } from '@/widgets/kit';

const r2 = (v: number) => Math.round(v * 100) / 100;

/**
 * Flecha como la del kit pero con todas las coordenadas SVG redondeadas a centésimas.
 * (La del kit emite la cabeza con los decimales completos del seno y el coseno, y el último
 * dígito difiere entre Node y el navegador: aviso de hidratación.)
 */
export default function RoundedArrow({
  from = [0, 0],
  to,
  color = 'var(--viz-1)',
  width = 2.5,
  label,
  labelOffset = [10, -10],
  headSize = 10,
}: {
  from?: Vec2;
  to: Vec2;
  color?: string;
  width?: number;
  label?: string;
  labelOffset?: Vec2;
  headSize?: number;
}) {
  const { sx, sy } = usePlot();
  const x1 = sx(from[0]);
  const y1 = sy(from[1]);
  const x2 = sx(to[0]);
  const y2 = sy(to[1]);
  const len = Math.hypot(x2 - x1, y2 - y1);
  const h = Math.min(headSize, len * 0.45);
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const bx = x2 - h * Math.cos(ang);
  const by = y2 - h * Math.sin(ang);
  const w = h * 0.55;
  const head = `M${r2(x2)},${r2(y2)} L${r2(bx - w * Math.sin(ang))},${r2(by + w * Math.cos(ang))} L${r2(bx + w * Math.sin(ang))},${r2(by - w * Math.cos(ang))} Z`;
  return (
    <g style={{ color }}>
      {len > 0.5 && (
        <>
          <line x1={r2(x1)} y1={r2(y1)} x2={r2(bx)} y2={r2(by)} stroke="currentColor" strokeWidth={width} strokeLinecap="round" />
          <path d={head} fill="currentColor" stroke="currentColor" strokeWidth={1} strokeLinejoin="round" />
        </>
      )}
      {label && <Label at={to} tex={label} offset={labelOffset} />}
    </g>
  );
}
