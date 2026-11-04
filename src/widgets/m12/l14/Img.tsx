/*
  Imágenes pequeñas en SVG para m12-l14: una rejilla de píxeles con rects 1x1 (sin suavizado).
  Escalas: `grey` (0 = fondo, 1 = tinta), `diverging` (naranja positivo, azul negativo) y `signedGrey`
  (gris para valores positivos y azul para los negativos, para ver dónde una reconstrucción baja de cero).
*/
export const grey = (v: number) => `color-mix(in srgb, var(--ink) ${Math.round(Math.max(0, Math.min(1, v)) * 100)}%, var(--viz-surface))`;
export const diverging = (v: number) => {
  const a = Math.round(Math.min(1, Math.abs(v)) * 100);
  return `color-mix(in srgb, ${v >= 0 ? 'var(--viz-2)' : 'var(--viz-1)'} ${a}%, var(--viz-surface))`;
};
export const signedGrey = (v: number) => (v >= 0 ? grey(v) : `color-mix(in srgb, var(--viz-1) ${Math.round(Math.min(1, -v) * 100)}%, var(--viz-surface))`);

export function PixelImg({
  vals,
  w,
  h,
  fill,
  label,
  dim = false,
  ring,
}: {
  vals: ArrayLike<number>;
  w: number;
  h: number;
  fill: (v: number) => string;
  label: string;
  dim?: boolean;
  ring?: string;
}) {
  const cells = [];
  for (let i = 0; i < w * h; i++)
    cells.push(<rect key={i} x={i % w} y={Math.floor(i / w)} width={1.02} height={1.02} style={{ fill: fill(vals[i]) }} />);
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
      style={{
        display: 'block',
        width: '100%',
        height: 'auto',
        opacity: dim ? 0.3 : 1,
        outline: ring ? `2px solid ${ring}` : '1px solid var(--viz-grid)',
        outlineOffset: ring ? 1 : 0,
      }}
    >
      {cells}
    </svg>
  );
}
