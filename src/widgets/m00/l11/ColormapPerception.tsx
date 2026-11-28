import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { Widget, Select, Segmented, Slider, Toggle, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { cmap, css, grayOf, lstar, simulateCvd, useElementWidth, pathD, r2, num, type CmapName, type RGB } from './lib';

/*
  Interactivo de m00-l11: el mapa de color que inventa estructuras.
  Pregunta: ¿por qué jet «dibuja» bordes que no están en los datos y viridis no?
  Un campo escalar suave (una superficie de pérdida o una diferencia con signo) se pinta con el mapa elegido. El
  lector arrastra un perfil horizontal y compara, a lo largo de él, el valor del dato con la luminosidad percibida
  L* (CIELAB) del color que lo representa. Con jet, L* sube y baja aunque el dato suba sin parar: cada cambio de
  dirección de L* es un borde falso. La vista en grises (solo L*) y la simulación de daltonismo (Machado et al. 2009)
  muestran qué sobrevive cuando el color se pierde. Con el campo con signo se ve por qué un mapa divergente debe
  centrarse en el cero.
*/

type Field = 'loss' | 'diff';
type View = 'color' | 'gray' | 'deutan' | 'protan';

const MAPS: { value: CmapName; label: string }[] = [
  { value: 'jet', label: 'jet (arcoíris)' },
  { value: 'turbo', label: 'turbo (arcoíris mejorado)' },
  { value: 'viridis', label: 'viridis (secuencial)' },
  { value: 'cividis', label: 'cividis (secuencial, daltonismo)' },
  { value: 'gray', label: 'gray (grises)' },
  { value: 'RdBu_r', label: 'RdBu_r (divergente)' },
];
const MAPS_EN: { value: CmapName; label: string }[] = [
  { value: 'jet', label: 'jet (rainbow)' }, { value: 'turbo', label: 'turbo (improved rainbow)' },
  { value: 'viridis', label: 'viridis (sequential)' }, { value: 'cividis', label: 'cividis (sequential, color vision)' },
  { value: 'gray', label: 'gray (grayscale)' }, { value: 'RdBu_r', label: 'RdBu_r (diverging)' },
];

const X0 = -2;
const X1 = 2;
const Y0 = -1;
const Y1 = 1;
const g2 = (x: number, y: number, cx: number, cy: number, sxx: number, syy: number) => Math.exp(-((x - cx) ** 2) / sxx - ((y - cy) ** 2) / syy);

/** Superficie de pérdida: dos cuencas suaves sobre una pendiente. Siempre positiva. */
const loss = (x: number, y: number) => 1.25 - 0.9 * g2(x, y, 0.75, 0.15, 0.55, 0.3) - 0.6 * g2(x, y, -0.95, -0.3, 0.3, 0.25) + 0.07 * x * x + 0.05 * y;
/** Diferencia con signo entre dos modelos: mayoritariamente positiva, con una zona negativa. */
const diff = (x: number, y: number) => 0.9 * g2(x, y, 0.55, 0.1, 0.7, 0.5) - 0.38 * g2(x, y, -1.15, -0.2, 0.25, 0.3) + 0.04 * x;

const NX = 200;
const NY = 100;

function fieldGrid(field: Field) {
  const f = field === 'loss' ? loss : diff;
  const vals = new Float64Array(NX * NY);
  let lo = Infinity;
  let hi = -Infinity;
  for (let j = 0; j < NY; j++)
    for (let i = 0; i < NX; i++) {
      const x = X0 + ((X1 - X0) * (i + 0.5)) / NX;
      const y = Y1 - ((Y1 - Y0) * (j + 0.5)) / NY;
      const v = f(x, y);
      vals[j * NX + i] = v;
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
  return { f, vals, lo, hi };
}

/** Normalización: min-max (Normalize) o centrada en 0 (CenteredNorm), como en matplotlib.colors. */
const makeNorm = (lo: number, hi: number, centered: boolean) => {
  if (centered) {
    const m = Math.max(Math.abs(lo), Math.abs(hi));
    return (v: number) => 0.5 + v / (2 * m);
  }
  return (v: number) => (v - lo) / (hi - lo);
};

const viewColor = (c: RGB, view: View): RGB => (view === 'gray' ? grayOf(c) : view === 'color' ? c : simulateCvd(c, view));

/** Cuenta extremos locales con histéresis δ (ignora oscilaciones menores que δ). */
function extrema(s: number[], delta: number): number[] {
  const out: number[] = [];
  let dir = 0;
  let ext = s[0];
  let extI = 0;
  for (let i = 1; i < s.length; i++) {
    const v = s[i];
    if (dir >= 0 && v > ext) {
      ext = v;
      extI = i;
      if (dir === 0 && v - s[0] > delta) dir = 1;
    } else if (dir <= 0 && v < ext) {
      ext = v;
      extI = i;
      if (dir === 0 && s[0] - v > delta) dir = -1;
    } else if (dir === 1 && ext - v > delta) {
      out.push(extI);
      dir = -1;
      ext = v;
      extI = i;
    } else if (dir === -1 && v - ext > delta) {
      out.push(extI);
      dir = 1;
      ext = v;
      extI = i;
    } else if (dir === 0) {
      if (v - s[0] > delta) dir = 1;
      else if (s[0] - v > delta) dir = -1;
    }
  }
  return out;
}

export default function ColormapPerception({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [map, setMap] = useState<CmapName>('jet');
  const [field, setField] = useState<Field>('loss');
  const [view, setView] = useState<View>('color');
  const [centered, setCentered] = useState(true);
  const [py, setPy] = useState(0.15);
  const [href, setHref] = useState('');
  const [ref, w] = useElementWidth<HTMLDivElement>(600);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);

  const W = Math.max(300, w);
  const narrow = W < 480;
  const padL = narrow ? 34 : 40;
  const padR = 10;
  const mapH = narrow ? 170 : 230;
  const top = 6;
  const cbTop = top + mapH + 44;
  const cbH = narrow ? 64 : 74;
  const prTop = cbTop + cbH + 46;
  const prH = narrow ? 120 : 140;
  const H = prTop + prH + 30;
  const x0 = padL;
  const x1 = W - padR;

  const grid = useMemo(() => fieldGrid(field), [field]);
  const isCentered = field === 'diff' && centered;
  const norm = useMemo(() => makeNorm(grid.lo, grid.hi, isCentered), [grid, isCentered]);

  // imagen del campo (solo en el cliente)
  useEffect(() => {
    const c = document.createElement('canvas');
    c.width = NX;
    c.height = NY;
    const g = c.getContext('2d')!;
    const img = g.createImageData(NX, NY);
    for (let k = 0; k < NX * NY; k++) {
      const col = viewColor(cmap(map, norm(grid.vals[k])), view);
      img.data[4 * k] = Math.round(col[0] * 255);
      img.data[4 * k + 1] = Math.round(col[1] * 255);
      img.data[4 * k + 2] = Math.round(col[2] * 255);
      img.data[4 * k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    setHref(c.toDataURL());
  }, [map, view, norm, grid]);

  // L* del mapa de color en [0, 1]
  const mapL = useMemo(() => Array.from({ length: 257 }, (_, i) => lstar(viewColor(cmap(map, i / 256), view))), [map, view]);
  const mapExt = useMemo(() => extrema(mapL, 0.6), [mapL]);
  const lRange = [Math.min(...mapL), Math.max(...mapL)];

  // perfil horizontal en y = py
  const N = 240;
  const prof = useMemo(() => {
    const xs = Array.from({ length: N }, (_, i) => X0 + ((X1 - X0) * i) / (N - 1));
    const v = xs.map((x) => norm(grid.f(x, py)));
    const L = v.map((t) => lstar(viewColor(cmap(map, t), view)));
    return { xs, v, L };
  }, [grid, norm, py, map, view]);
  const dataExt = useMemo(() => extrema(prof.v, 0.004), [prof]);
  const lumExt = useMemo(() => extrema(prof.L, 0.6), [prof]);
  // un extremo de L* es «falso» si no hay un extremo del dato cerca (a menos de 12 muestras, un 5 % del perfil)
  const isFake = useMemo(() => lumExt.map((i) => !dataExt.some((j) => Math.abs(i - j) <= 12)), [lumExt, dataExt]);
  const fake = isFake.filter(Boolean).length;

  const mx = (x: number) => x0 + ((x - X0) / (X1 - X0)) * (x1 - x0);
  const myMap = (y: number) => top + ((Y1 - y) / (Y1 - Y0)) * mapH;
  const cbX = (v: number) => x0 + v * (x1 - x0);
  const cbY = (L: number) => cbTop + cbH - 14 - (L / 100) * (cbH - 18);
  const prY = (t: number) => prTop + prH - t * prH;

  const setFromEvent = (e: PointerEvent<SVGSVGElement>) => {
    const rect = svgRef.current!.getBoundingClientRect();
    const yy = ((e.clientY - rect.top) / rect.height) * H;
    if (yy < top - 10 || yy > top + mapH + 10) return false;
    const v = Y1 - ((yy - top) / mapH) * (Y1 - Y0);
    setPy(Math.round(Math.min(0.98, Math.max(-0.98, v)) * 100) / 100);
    return true;
  };

  const verdict = (() => {
    const div = map === 'RdBu_r';
    const rainbow = map === 'jet' || map === 'turbo';
    if (rainbow)
      return {
        tone: 'warn' as const,
        text: en ? `${map} lightness is not monotonic: it rises through greens and yellows then falls, so very different values share lightness. Where $L^*$ changes direction or speed, the eye sees an edge even if data vary smoothly${fake > 0 ? `: this profile has ${fake} $L^*$ ${fake === 1 ? 'extremum' : 'extrema'} absent from the data.` : '.'}` : `La luminosidad de ${map} no es monótona: sube hasta los verdes y amarillos y vuelve a bajar, así que valores muy distintos comparten luminosidad. Donde $L^*$ cambia de dirección o de ritmo, el ojo ve un borde aunque el dato varíe suavemente${fake > 0 ? `: en este perfil hay ${fake} extremo${fake > 1 ? 's' : ''} de $L^*$ que no existe${fake > 1 ? 'n' : ''} en los datos.` : '.'}`,
      };
    if (div && field === 'loss') return { tone: 'warn' as const, text: en ? 'A diverging map signals a meaningful center. This loss has none: white marks an arbitrary value and splits the landscape in two.' : 'Un mapa divergente anuncia un centro con significado. Esta pérdida no tiene ninguno: el blanco marca un valor arbitrario y parte el paisaje en dos.' };
    if (div && !centered) return { tone: 'warn' as const, text: en ? `Without centering, white falls at difference $${num(grid.lo + 0.5 * (grid.hi - grid.lo), 2)}$, not $0$: regions where the model wins appear blue, the losing color.` : 'Sin centrar, el blanco cae donde la diferencia vale $' + num(grid.lo + 0.5 * (grid.hi - grid.lo), 2) + '$, no en $0$: zonas donde el modelo gana aparecen en azul, el color de «pierde».' };
    if (div) return { tone: 'good' as const, text: en ? 'Centered at $0$: white means no difference, red and blue have opposite signs, and equal intensity means equal magnitude. Where the profile crosses zero, peak $L^*$ at white is an intended edge marking the sign change.' : 'Centrado en $0$: el blanco es «sin diferencia», el rojo y el azul son signos opuestos y la misma intensidad significa el mismo tamaño. Si el perfil pasa por el cero, el máximo de $L^*$ en el blanco es un borde buscado: marca el cambio de signo.' };
    if (field === 'diff') return { tone: 'info' as const, text: en ? 'A sequential map does not distinguish sign: zero is just another shade, hiding where the winner changes. Use a diverging map for data with a center.' : 'Un mapa secuencial no distingue el signo: el cero es un tono más de la rampa y no se ve dónde cambia de ganador. Para datos con un centro, usa un mapa divergente.' };
    return { tone: 'good' as const, text: en ? '$L^*$ increases monotonically with data: the lightness profile has the same extrema as the data and no false edges appear.' : '$L^*$ crece de forma monótona con el dato: el perfil de luminosidad tiene los mismos extremos que el de los datos y no aparecen bordes falsos.' };
  })();

  const reset = () => {
    setMap('jet');
    setField('loss');
    setView('color');
    setCentered(true);
    setPy(0.15);
  };

  const txt = { fill: 'var(--viz-text)', fontSize: 11, fontFamily: 'var(--font-sans)' } as const;
  const head = { fill: 'var(--ink-2)', fontSize: 12, fontWeight: 600, fontFamily: 'var(--font-sans)' } as const;
  const cbStops = Array.from({ length: 64 }, (_, i) => i / 63);

  return (
    <Widget
      onReset={reset}
      hint={en ? 'Drag the white line on the map to move the profile. Compare jet with viridis and grayscale.' : 'Arrastra la línea blanca sobre el mapa para mover el perfil. Compara jet con viridis y con la vista en grises.'}
      controls={
        <>
          <Select label={en ? 'Colormap' : 'Mapa de color'} value={map} options={en ? MAPS_EN : MAPS} onChange={setMap} />
          <Segmented
            label={en ? 'Data' : 'Datos'}
            value={field}
            onChange={setField}
            options={[
              { value: 'loss', label: en ? 'loss' : 'pérdida' },
              { value: 'diff', label: en ? 'difference ±' : 'diferencia ±' },
            ]}
          />
          {field === 'diff' && <Toggle label={en ? 'Center at 0 (CenteredNorm)' : 'Centrar en 0 (CenteredNorm)'} checked={centered} onChange={setCentered} />}
          <Select
            label={en ? 'View' : 'Cómo se ve'}
            value={view}
            onChange={setView}
            options={[
              { value: 'color', label: en ? 'color' : 'en color' },
              { value: 'gray', label: en ? 'lightness only (grayscale print)' : 'solo luminosidad (impresión en grises)' },
              { value: 'deutan', label: en ? 'deuteranopia (simulated)' : 'deuteranopia (simulada)' },
              { value: 'protan', label: en ? 'protanopia (simulated)' : 'protanopia (simulada)' },
            ]}
          />
          <Slider label={en ? 'Profile height $y$' : 'Altura del perfil $y$'} value={py} min={-0.98} max={0.98} step={0.01} onChange={setPy} format={(v) => num(v, 2)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Is map $L^*$ monotonic?' : '¿$L^*$ monótona en el mapa?'} value={mapExt.length === 0 ? (en ? 'yes' : 'sí') : 'no'} emphasis={mapExt.length > 0} />
          <Readout label={en ? '$L^*$ range' : 'Rango de $L^*$'} value={`${num(lRange[0], 0)} ${en ? 'to' : 'a'} ${num(lRange[1], 0)}`} />
          <Readout label={en ? 'Profile extrema: data / $L^*$' : 'Extremos en el perfil: dato / $L^*$'} value={`${dataExt.length} / ${lumExt.length}`} />
          <Readout label={en ? '$L^*$ extrema absent from data' : 'Extremos de $L^*$ que el dato no tiene'} value={String(fake)} emphasis={fake > 0 && map !== 'RdBu_r'} />
          <Callout tone={verdict.tone}>
            <RichText text={verdict.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg
          ref={svgRef}
          width={W}
          height={H}
          viewBox={`0 0 ${W} ${H}`}
          style={{ display: 'block', maxWidth: '100%', touchAction: 'pan-x', userSelect: 'none' }}
          role="img"
          aria-label={en ? 'Scalar field colored by a colormap, map lightness and data versus lightness profile' : 'Campo escalar pintado con un mapa de color, la luminosidad del mapa y el perfil del dato frente a la luminosidad'}
          onPointerDown={(e) => {
            if (setFromEvent(e)) {
              dragging.current = true;
              (e.target as Element).setPointerCapture?.(e.pointerId);
            }
          }}
          onPointerMove={(e) => dragging.current && setFromEvent(e)}
          onPointerUp={() => (dragging.current = false)}
          onPointerCancel={() => (dragging.current = false)}
        >
          {/* el campo */}
          {href ? <image href={href} x={x0} y={top} width={r2(x1 - x0)} height={mapH} preserveAspectRatio="none" style={{ cursor: 'ns-resize' }} /> : <rect x={x0} y={top} width={r2(x1 - x0)} height={mapH} fill="var(--surface-2)" />}
          <rect x={x0} y={top} width={r2(x1 - x0)} height={mapH} fill="none" stroke="var(--viz-axis)" />
          {[-2, -1, 0, 1, 2].map((v) => (
            <text key={`mx${v}`} x={r2(mx(v))} y={top + mapH + 14} textAnchor="middle" style={txt}>
              {v < 0 ? `−${-v}` : v}
            </text>
          ))}
          {[-1, 0, 1].map((v) => (
            <text key={`my${v}`} x={x0 - 6} y={r2(myMap(v))} textAnchor="end" dominantBaseline="middle" style={txt}>
              {v < 0 ? `−${-v}` : v}
            </text>
          ))}
          {/* perfil */}
          <line x1={x0} x2={x1} y1={r2(myMap(py))} y2={r2(myMap(py))} stroke="#fff" strokeWidth={2.5} />
          <line x1={x0} x2={x1} y1={r2(myMap(py))} y2={r2(myMap(py))} stroke="#000" strokeWidth={1} strokeDasharray="5 4" />
          <circle cx={x1 - 8} cy={r2(myMap(py))} r={7} fill="#fff" stroke="#000" strokeWidth={1.25} style={{ cursor: 'ns-resize' }} />
          {lumExt.map((i, k) => (
            <circle key={`le${i}`} cx={r2(mx(prof.xs[i]))} cy={r2(myMap(py))} r={isFake[k] ? 5 : 3.5} fill={isFake[k] ? 'var(--viz-5)' : '#fff'} stroke={isFake[k] ? '#fff' : '#000'} strokeWidth={1.25} />
          ))}

          {/* barra de color con su L* */}
          <text x={x0} y={cbTop - 8} style={head}>
            {en ? 'Color bar and its lightness L* (0 to 100)' : 'Barra de color y su luminosidad L* (0 a 100)'}
          </text>
          {cbStops.slice(0, -1).map((v, i) => (
            <rect key={`cb${i}`} x={r2(cbX(v))} y={cbTop + cbH - 12} width={r2(cbX(cbStops[i + 1]) - cbX(v) + 0.6)} height={12} fill={css(viewColor(cmap(map, v), view))} />
          ))}
          <line x1={x0} x2={x1} y1={r2(cbY(50))} y2={r2(cbY(50))} stroke="var(--viz-grid)" />
          <line x1={x0} x2={x1} y1={r2(cbY(100))} y2={r2(cbY(100))} stroke="var(--viz-grid)" />
          <text x={x0 - 6} y={r2(cbY(100))} textAnchor="end" dominantBaseline="middle" style={txt}>
            100
          </text>
          <text x={x0 - 6} y={r2(cbY(50))} textAnchor="end" dominantBaseline="middle" style={txt}>
            50
          </text>
          <path d={pathD(mapL.map((L, i) => [cbX(i / 256), cbY(L)]))} fill="none" stroke="var(--viz-5)" strokeWidth={2} />
          {mapExt.map((i) => (
            <circle key={`me${i}`} cx={r2(cbX(i / 256))} cy={r2(cbY(mapL[i]))} r={3.5} fill="var(--viz-5)" />
          ))}

          {/* perfil: dato frente a L* */}
          <text x={x0} y={prTop - 12} style={head}>
            {en ? `Profile at y = ${num(py, 2)}: normalized data versus L*/100` : `Perfil en y = ${num(py, 2)}: dato normalizado frente a L*/100`}
          </text>
          {[0, 0.5, 1].map((t) => (
            <g key={`pg${t}`}>
              <line x1={x0} x2={x1} y1={r2(prY(t))} y2={r2(prY(t))} stroke="var(--viz-grid)" />
              <text x={x0 - 6} y={r2(prY(t))} textAnchor="end" dominantBaseline="middle" style={txt}>
                {t}
              </text>
            </g>
          ))}
          <line x1={x0} x2={x1} y1={prTop + prH} y2={prTop + prH} stroke="var(--viz-axis)" />
          {[-2, -1, 0, 1, 2].map((v) => (
            <text key={`px${v}`} x={r2(mx(v))} y={prTop + prH + 14} textAnchor="middle" style={txt}>
              {v < 0 ? `−${-v}` : v}
            </text>
          ))}
          {lumExt.map((i, k) => (
            <line key={`pl${i}`} x1={r2(mx(prof.xs[i]))} x2={r2(mx(prof.xs[i]))} y1={prTop} y2={prTop + prH} stroke={isFake[k] ? 'var(--viz-5)' : 'var(--ink-3)'} strokeWidth={isFake[k] ? 1.25 : 1} strokeDasharray="3 3" opacity={isFake[k] ? 0.9 : 0.5} />
          ))}
          <path d={pathD(prof.xs.map((x, i) => [mx(x), prY(Math.min(1, Math.max(0, prof.v[i])))]))} fill="none" stroke="var(--ink-2)" strokeWidth={2.25} />
          <path d={pathD(prof.xs.map((x, i) => [mx(x), prY(prof.L[i] / 100)]))} fill="none" stroke="var(--viz-5)" strokeWidth={2.25} />
        </svg>
        <div style={{ marginTop: 4 }}>
          <Legend
            items={[
              { label: en ? 'data along profile' : 'dato a lo largo del perfil', color: 'var(--ink-2)', kind: 'line' },
              { label: en ? '$L^*$ lightness of displayed color' : 'luminosidad $L^*$ del color mostrado', color: 'var(--viz-5)', kind: 'line' },
              { label: en ? '$L^*$ extremum absent from data (false edge)' : 'extremo de $L^*$ que el dato no tiene (borde falso)', color: 'var(--viz-5)', kind: 'dot' },
              { label: en ? '$L^*$ extremum also present in data' : 'extremo de $L^*$ que sí está en el dato', color: 'var(--ink-3)', kind: 'dot' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
