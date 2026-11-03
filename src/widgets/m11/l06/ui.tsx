// Piezas de interfaz compartidas por los interactivos de m11-l06.
import { useEffect, useState, type CSSProperties } from 'react';
import { usePlot, r2, type Vec2 } from '@/widgets/kit';

/** Texto SVG en coordenadas matemáticas dentro de un <Plot>. */
export function PlotText({ at, children, anchor = 'middle', offset = [0, 0], style }: { at: Vec2; children: string; anchor?: 'start' | 'middle' | 'end'; offset?: Vec2; style?: CSSProperties }) {
  const { sx, sy } = usePlot();
  return (
    <text
      x={r2(sx(at[0]) + offset[0])}
      y={r2(sy(at[1]) + offset[1])}
      textAnchor={anchor}
      dominantBaseline="middle"
      style={{
        fill: 'var(--ink-2)',
        fontFamily: 'var(--font-sans)',
        fontSize: 11,
        fontWeight: 500,
        fontVariantNumeric: 'tabular-nums',
        paintOrder: 'stroke',
        stroke: 'var(--viz-surface)',
        strokeWidth: 3,
        strokeLinejoin: 'round',
        pointerEvents: 'none',
        ...style,
      }}
    >
      {children}
    </text>
  );
}

/**
 * Imagen ráster dentro de un <Plot> cuyo color RGB en cada píxel lo da rgbAt(x, y) (0..255).
 * Sirve para mezclar los colores de las clases con pesos iguales a sus probabilidades.
 * `key` debe cambiar cuando cambie lo que se dibuja (rgbAt suele ser una función nueva en cada render).
 */
export function RgbImage({ rgbAt, depKey, resolution = 110, opacity = 1 }: { rgbAt: (x: number, y: number) => [number, number, number]; depKey: string; resolution?: number; opacity?: number }) {
  const { xDomain, yDomain, sx, sy } = usePlot();
  const [href, setHref] = useState('');
  const nx = resolution;
  const ny = Math.max(8, Math.round((resolution * (sy(yDomain[0]) - sy(yDomain[1]))) / Math.max(1, sx(xDomain[1]) - sx(xDomain[0]))));
  useEffect(() => {
    const c = document.createElement('canvas');
    c.width = nx;
    c.height = ny;
    const g = c.getContext('2d');
    if (!g) return;
    const img = g.createImageData(nx, ny);
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const x = xDomain[0] + ((xDomain[1] - xDomain[0]) * (i + 0.5)) / nx;
        const y = yDomain[1] - ((yDomain[1] - yDomain[0]) * (j + 0.5)) / ny;
        const [r, gg, b] = rgbAt(x, y);
        const o = 4 * (j * nx + i);
        img.data[o] = r;
        img.data[o + 1] = gg;
        img.data[o + 2] = b;
        img.data[o + 3] = 255;
      }
    g.putImageData(img, 0, 0);
    setHref(c.toDataURL());
  }, [depKey, nx, ny, xDomain[0], xDomain[1], yDomain[0], yDomain[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!href) return null;
  return (
    <image
      href={href}
      x={r2(sx(xDomain[0]))}
      y={r2(sy(yDomain[1]))}
      width={r2(sx(xDomain[1]) - sx(xDomain[0]))}
      height={r2(sy(yDomain[0]) - sy(yDomain[1]))}
      preserveAspectRatio="none"
      opacity={opacity}
    />
  );
}
