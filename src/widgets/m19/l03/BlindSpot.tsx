import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Legend, Readout, Segmented, Slider, Widget } from '@/widgets/kit';

type Variant = 'raster' | 'gated';
type Offset = [number, number];
const RANGE = 8;
const key = (r: number, c: number) => `${r},${c}`;
const decode = (s: string): Offset => s.split(',').map(Number) as Offset;
const expand = (nodes: Set<string>, offsets: Offset[]) => {
  const result = new Set<string>();
  for (const position of nodes) {
    const [r, c] = decode(position);
    for (const [dr, dc] of offsets) result.add(key(r + dr, c + dc));
  }
  return result;
};
const union = (...sets: Set<string>[]) => new Set(sets.flatMap((s) => [...s]));

const A: Offset[] = [[-1, -1], [-1, 0], [-1, 1], [0, -1]];
const B: Offset[] = [...A, [0, 0]];
const VERTICAL: Offset[] = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 0], [0, 1]];
const HORIZONTAL: Offset[] = [[0, -1], [0, 0]];

/** Recorre hacia atrás las conexiones reales de cada arquitectura, sin usar pesos ni datos inventados. */
function receptiveField(depth: number, variant: Variant): Set<string> {
  const origin = new Set([key(0, 0)]);
  if (variant === 'raster') {
    let nodes = origin;
    for (let layer = depth; layer > 1; layer--) nodes = expand(nodes, B);
    return expand(nodes, A);
  }

  // En cada bloque H_l recibe H_{l-1} con 1x2 causal y V_l en la misma posición.
  // V_l recibe V_{l-1} con 2x3 superior. No hay conexión H -> V.
  let horizontal = origin;
  let vertical = new Set<string>();
  for (let layer = depth; layer > 1; layer--) {
    vertical = expand(union(vertical, horizontal), VERTICAL);
    horizontal = expand(horizontal, HORIZONTAL);
  }
  // Capa inicial: H_1 toma el píxel a la izquierda y V_1, y V_1 la fila superior.
  vertical = union(vertical, horizontal);
  return union(expand(horizontal, [[0, -1]]), expand(vertical, [[-1, -1], [-1, 0], [-1, 1]]));
}

function inComparisonWindow(r: number, c: number, depth: number): boolean {
  return (r < 0 && r >= -depth && Math.abs(c) <= depth) || (r === 0 && c < 0 && c >= -depth);
}

/** Compara el punto ciego raster con una construcción explícita de pilas causal vertical y horizontal. */
export default function BlindSpot({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [depth, setDepth] = useState(4);
  const [variant, setVariant] = useState<Variant>('raster');
  const reach = useMemo(() => receptiveField(depth, variant), [depth, variant]);
  const cells = Array.from({ length: RANGE + 1 }, (_, row) =>
    Array.from({ length: 2 * RANGE + 1 }, (_, col) => [row - RANGE, col - RANGE] as Offset));
  const eligible = cells.flat().filter(([r, c]) => inComparisonWindow(r, c, depth));
  const visible = eligible.filter(([r, c]) => reach.has(key(r, c))).length;
  const blind = eligible.length - visible;
  const illegal = [...reach].filter((s) => {
    const [r, c] = decode(s);
    return r > 0 || (r === 0 && c >= 0);
  }).length;
  return <Widget locale={locale}
    layout="bottom"
    hint={tr("Aumenta la profundidad y cambia de arquitectura. Compara las casillas anteriores accesibles con la zona que queda ciega.")}
    onReset={() => { setDepth(4); setVariant('raster'); }}
    controls={<>
      <Segmented label={tr("Arquitectura")} value={variant} onChange={setVariant} options={[
        { value: 'raster', label: 'PixelCNN raster' },
        { value: 'gated', label: tr("Pilas vertical y horizontal") },
      ]} />
      <Slider label={tr("Capas")} min={1} max={8} step={1} value={depth} onChange={setDepth} />
    </>}
    readouts={<>
      <Readout label={tr("Píxeles anteriores alcanzables")} value={String(visible)} emphasis />
      <Readout label={tr("Puntos ciegos en la ventana")} value={String(blind)} />
      <Readout label={tr("Dependencias futuras")} value={String(illegal)} />
    </>}
  >
    <div style={{ maxWidth: 620, margin: '0 auto', padding: '0.5rem', minWidth: 0 }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1.2rem repeat(17, minmax(0, 1fr))', gap: 2, alignItems: 'stretch' }} role="img" aria-label={`${en ? "Receptive field with " : "Campo receptivo con "}${depth}${en ? " layers: " : " capas: "}${visible}${en ? " reachable previous positions and " : " posiciones anteriores alcanzables y "}${blind}${en ? " blind spots in the compared window" : " puntos ciegos en la ventana comparada"}`}>
        {cells.map((row, ri) => <div key={ri} style={{ display: 'contents' }}>
          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', textAlign: 'right', alignSelf: 'center' }}>{ri - RANGE}</span>
          {row.map(([r, c]) => {
            const target = r === 0 && c === 0;
            const usable = reach.has(key(r, c));
            const isBlind = inComparisonWindow(r, c, depth) && !usable;
            return <div key={c} title={`${en ? "row " : "fila "}${r}${en ? ", column " : ", columna "}${c}: ${target ? tr("píxel objetivo") : usable ? tr("alcanzable") : isBlind ? tr("anterior pero ciego") : tr("fuera de la ventana comparada")}`} style={{
              aspectRatio: '1', minWidth: 0, borderRadius: 2,
              border: target ? '2px solid var(--viz-2)' : '1px solid var(--line-strong)',
              background: target ? 'var(--surface)' : usable ? 'var(--viz-1)' : isBlind ? 'var(--viz-8)' : 'var(--surface-2)',
              opacity: target || usable ? 1 : isBlind ? 0.5 : 0.35,
            }} />;
          })}
        </div>)}
        <span aria-hidden="true" />
        {Array.from({ length: 17 }, (_, col) => <span key={col} style={{ fontSize: '0.65rem', color: 'var(--ink-2)', textAlign: 'center' }}>{(col - RANGE) % 2 === 0 ? col - RANGE : ''}</span>)}
      </div>
      <div style={{ marginTop: '0.6rem' }}><Legend items={[
        { label: tr("Accesible"), color: 'var(--viz-1)', kind: 'area' },
        { label: tr("Anterior pero ciego"), color: 'var(--viz-8)', kind: 'area' },
        { label: tr("Objetivo"), color: 'var(--viz-2)', kind: 'area' },
      ]} /></div>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.6rem 0 0' }}>
        {"\n        "}{tr("Coordenadas relativas al píxel objetivo. Se compara el rectángulo de filas anteriores de altura igual al número de capas y anchura de ± ese número, más los píxeles anteriores de la fila actual. Las casillas pálidas quedan fuera de esa ventana. La cuadrícula supone imagen infinita: cerca de un borde real habría menos entradas.")}{"\n      "}</p>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0 0' }}>
        {"\n        "}{tr("Raster: primera convolución 3×3 con máscara A, siguientes con máscara B. Pilas: entrada vertical desde la fila anterior, convolución vertical superior 2×3, horizontal causal 1×2 y conexión vertical a horizontal en cada capa. Las puertas y los pesos no cambian estos caminos posibles; un peso nulo puede eliminar una dependencia concreta.")}{"\n      "}</p>
    </div>
  </Widget>;
}
