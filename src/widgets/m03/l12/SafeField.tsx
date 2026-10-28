import type { ReactNode } from 'react';
import { usePlot } from '@/widgets/kit';
import type { F2 } from './lib';

const q = (v: number) => Math.round(v * 100) / 100;

/**
 * Campo de flechas normalizado, equivalente a VectorField del kit con normalize, pero con coordenadas calculadas solo con
 * operaciones exactamente redondeadas (sqrt, división) y redondeadas a centésimas. Math.hypot, atan2, sin y cos pueden
 * diferir en la última cifra entre Node (SSR) y el navegador y provocan avisos de hidratación.
 */
export default function SafeField({ f, step = 0.5, scale = 0.35, color = 'var(--ink-3)' }: { f: F2; step?: number; scale?: number; color?: string }) {
  const { xDomain, yDomain, sx, sy } = usePlot();
  const arrows: ReactNode[] = [];
  for (let i = Math.ceil(xDomain[0] / step); i * step <= xDomain[1]; i++)
    for (let j = Math.ceil(yDomain[0] / step); j * step <= yDomain[1]; j++) {
      const x = q(i * step * 1000) / 1000;
      const y = q(j * step * 1000) / 1000;
      const v = f([x, y]);
      const n = Math.sqrt(v[0] * v[0] + v[1] * v[1]);
      if (!(n > 1e-9)) continue;
      const x1 = sx(x);
      const y1 = sy(y);
      const x2 = sx(x + (v[0] / n) * scale * step);
      const y2 = sy(y + (v[1] / n) * scale * step);
      const len = Math.sqrt((x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1));
      if (len < 0.5) continue;
      const ux = (x2 - x1) / len;
      const uy = (y2 - y1) / len;
      const h = Math.min(5, len * 0.45);
      const w = h * 0.55;
      const bx = x2 - h * ux;
      const by = y2 - h * uy;
      const head = `M${q(x2)},${q(y2)} L${q(bx - w * uy)},${q(by + w * ux)} L${q(bx + w * uy)},${q(by - w * ux)} Z`;
      arrows.push(
        <g key={`${i},${j}`} style={{ color }}>
          <line x1={q(x1)} y1={q(y1)} x2={q(bx)} y2={q(by)} stroke="currentColor" strokeWidth={1.2} strokeLinecap="round" />
          <path d={head} fill="currentColor" stroke="currentColor" strokeWidth={1} strokeLinejoin="round" />
        </g>,
      );
    }
  return <g>{arrows}</g>;
}
