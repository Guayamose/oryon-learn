/*
  Piezas compartidas por los interactivos de m14-l01: las asas de una elipse de covarianza.
  Una elipse se describe por su ángulo theta y los semiejes r1 (en la dirección theta) y r2 (en la ortogonal);
  el asa 1 gira y estira el eje principal, el asa 2 estira el otro.
*/
import { Draggable, clamp, type Vec2 } from '@/widgets/kit';
import { useWidgetLocale } from '@/widgets/kit/locale';

export interface EllParams {
  theta: number;
  r1: number;
  r2: number;
}

export function EllipseHandles({
  center,
  p,
  onChange,
  color,
  rmin = 0.2,
  rmax = 2.2,
  name,
}: {
  center: Vec2;
  p: EllParams;
  onChange: (p: EllParams) => void;
  color: string;
  rmin?: number;
  rmax?: number;
  name: string;
}) {
  const en = useWidgetLocale() === 'en';
  const u: Vec2 = [Math.cos(p.theta), Math.sin(p.theta)];
  const w: Vec2 = [-u[1], u[0]];
  const h1: Vec2 = [center[0] + p.r1 * u[0], center[1] + p.r1 * u[1]];
  const h2: Vec2 = [center[0] + p.r2 * w[0], center[1] + p.r2 * w[1]];
  return (
    <>
      <Draggable
        value={h1}
        color={color}
        r={6.5}
        name={`${name}: ${en ? 'axis 1 (rotate and stretch)' : 'eje 1 (gira y estira)'}`}
        onChange={(q) => {
          const dx = q[0] - center[0];
          const dy = q[1] - center[1];
          onChange({ ...p, theta: Math.atan2(dy, dx), r1: clamp(Math.hypot(dx, dy), rmin, rmax) });
        }}
      />
      <Draggable
        value={h2}
        color={color}
        r={5}
        name={`${name}: ${en ? 'axis 2 (stretch)' : 'eje 2 (estira)'}`}
        onChange={(q) => {
          const d = (q[0] - center[0]) * w[0] + (q[1] - center[1]) * w[1];
          onChange({ ...p, r2: clamp(Math.abs(d), rmin, rmax) });
        }}
      />
    </>
  );
}
