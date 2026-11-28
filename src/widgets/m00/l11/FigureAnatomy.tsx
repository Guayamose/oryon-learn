import { useMemo, useRef, useState, type ReactNode, type MouseEvent, type PointerEvent } from 'react';
import { Widget, Segmented, Readout, Callout, RichText, ControlGroup } from '@/widgets/kit';
import { num, pathD, bandD, r2, useElementWidth } from './lib';

/*
  Interactivo de m00-l11: anatomía de una figura de matplotlib.
  Pregunta: ¿qué objeto de Python controla cada cosa que se ve en una figura, y en qué sistema de coordenadas vive?
  Modo «Artists»: al pasar o pulsar sobre cualquier elemento (o sobre el árbol) se ilumina el Artist, su clase, su
  cadena de contenedores (Figure › Axes › XAxis › XTick › ...) y el código orientado a objetos que lo obtiene y lo
  cambia. Modo «Coordenadas»: el puntero se expresa en los cuatro sistemas de matplotlib (datos, ejes, figura y
  pantalla), que son los que encadenan las transformaciones transData, transAxes y transFigure.
*/

// Figura de 6.4 × 4.2 pulgadas a 100 ppp: 640 × 420 píxeles de pantalla.
// En pantallas estrechas, una figura de 4.2 × 3.3 pulgadas (420 × 330 píxeles) para que el texto siga legible.
const DPI = 100;
// Posición del Axes en coordenadas de figura: [left, bottom, width, height]
const POS = [0.12, 0.15, 0.83, 0.7] as const;
function makeGeom(W: number, H: number) {
  const AX = { l: POS[0] * W, r: (POS[0] + POS[2]) * W, b: H - POS[1] * H, t: H - (POS[1] + POS[3]) * H };
  const sx = (x: number) => AX.l + ((x - XLIM[0]) / (XLIM[1] - XLIM[0])) * (AX.r - AX.l);
  const sy = (y: number) => AX.b - ((y - YLIM[0]) / (YLIM[1] - YLIM[0])) * (AX.b - AX.t);
  return { AX, sx, sy };
}
const XLIM: [number, number] = [0, 10];
const YLIM: [number, number] = [0, 1.2];

const XS = Array.from({ length: 101 }, (_, i) => i / 10);
const fA = (x: number) => 0.22 + 0.9 * Math.exp(-x / 2.2);
const fB = (x: number) => 0.34 + 0.78 * Math.exp(-x / 3.6);
const halfA = (x: number) => 0.035 + 0.05 * Math.exp(-x / 3);
const XT = [0, 2, 4, 6, 8, 10];
const YT = [0, 0.4, 0.8, 1.2];

type Id = 'fig' | 'ax' | 'title' | 'xaxis' | 'xtick' | 'xgrid' | 'xlabel' | 'yaxis' | 'ytick' | 'ygrid' | 'ylabel' | 'spines' | 'lineA' | 'lineB' | 'band' | 'annot' | 'legend';

interface Info {
  cls: string;
  tree: string;
  path: string;
  get: string;
  set: string;
  note: string;
}

const INFO: Record<Id, Info> = {
  fig: { cls: 'matplotlib.figure.Figure', tree: 'Figure', path: 'Figure', get: 'fig, ax = plt.subplots(figsize=(6.4, 4.2))', set: 'fig.set_size_inches(3.35, 2.2); fig.savefig("f.pdf")', note: 'El contenedor de todo. Su tamaño en pulgadas es el tamaño físico de la figura; su fondo es fig.patch, un Rectangle.' },
  ax: { cls: 'matplotlib.axes.Axes', tree: 'Axes', path: 'Figure › Axes', get: 'ax = fig.axes[0]', set: 'ax.set_xlim(0, 10); ax.set_yscale("log")', note: 'Una región con su propio sistema de coordenadas de datos. Casi toda la API de dibujo son métodos de Axes. Su fondo es ax.patch.' },
  title: { cls: 'matplotlib.text.Text', tree: 'Text (título)', path: 'Figure › Axes › title', get: 'ax.title', set: 'ax.set_title("Pérdida de validación", loc="left")', note: 'Un Text normal: tiene posición, fuente, color y transformación como cualquier otro.' },
  xaxis: { cls: 'matplotlib.axis.XAxis', tree: 'XAxis', path: 'Figure › Axes › XAxis', get: 'ax.xaxis', set: 'ax.xaxis.set_major_locator(MultipleLocator(2))', note: 'No es la línea del eje (esa es una Spine): es el contenedor de las marcas, sus etiquetas, la etiqueta del eje y su Locator y Formatter.' },
  xtick: { cls: 'matplotlib.axis.XTick', tree: 'XTick ×6', path: 'Figure › Axes › XAxis › XTick', get: 'ax.xaxis.get_major_ticks()', set: 'ax.tick_params(axis="x", length=4, labelsize=8)', note: 'Cada marca es un pequeño contenedor con tick1line, tick2line, label1, label2 y gridline. El Locator decide dónde van y el Formatter qué texto llevan.' },
  xgrid: { cls: 'matplotlib.lines.Line2D', tree: 'gridline', path: 'Figure › Axes › XAxis › XTick › gridline', get: 'ax.xaxis.get_major_ticks()[1].gridline', set: 'ax.grid(axis="x", alpha=0.3)', note: 'La rejilla no es un objeto aparte: cada XTick tiene su gridline, que se extiende de un borde al otro del Axes.' },
  xlabel: { cls: 'matplotlib.text.Text', tree: 'Text (etiqueta)', path: 'Figure › Axes › XAxis › label', get: 'ax.xaxis.label', set: 'ax.set_xlabel("época")', note: 'La etiqueta pertenece al XAxis, no al Axes directamente.' },
  yaxis: { cls: 'matplotlib.axis.YAxis', tree: 'YAxis', path: 'Figure › Axes › YAxis', get: 'ax.yaxis', set: 'ax.yaxis.set_major_formatter(PercentFormatter(1.0))', note: 'Igual que el XAxis, para la dirección vertical.' },
  ytick: { cls: 'matplotlib.axis.YTick', tree: 'YTick ×4', path: 'Figure › Axes › YAxis › YTick', get: 'ax.yaxis.get_major_ticks()', set: 'ax.set_yticks([0, 0.4, 0.8, 1.2])', note: 'Marcas del eje vertical; set_yticks fija sus posiciones (un FixedLocator).' },
  ygrid: { cls: 'matplotlib.lines.Line2D', tree: 'gridline', path: 'Figure › Axes › YAxis › YTick › gridline', get: 'ax.yaxis.get_major_ticks()[1].gridline', set: 'ax.grid(axis="y", linewidth=0.8)', note: 'Las líneas horizontales de la rejilla son las gridline de las YTick.' },
  ylabel: { cls: 'matplotlib.text.Text', tree: 'Text (etiqueta)', path: 'Figure › Axes › YAxis › label', get: 'ax.yaxis.label', set: 'ax.set_ylabel("pérdida")', note: 'Rotada 90° por defecto; aquí se ha colocado horizontal sobre el eje, más fácil de leer.' },
  spines: { cls: 'matplotlib.spines.Spine', tree: 'Spine ×4', path: 'Figure › Axes › spines', get: 'ax.spines["left"]', set: 'ax.spines[["top", "right"]].set_visible(False)', note: 'Las líneas que delimitan el área de datos. Aquí la superior y la derecha están ocultas, pero existen.' },
  lineA: { cls: 'matplotlib.lines.Line2D', tree: 'Line2D (A)', path: 'Figure › Axes › lines[0]', get: 'line_a, = ax.plot(x, y_a, label="A")', set: 'line_a.set_data(x, y_nueva); line_a.set_linewidth(2.5)', note: 'Una curva es un Artist con sus datos dentro: para animarla basta con cambiarlos con set_data, sin redibujar nada más.' },
  lineB: { cls: 'matplotlib.lines.Line2D', tree: 'Line2D (B)', path: 'Figure › Axes › lines[1]', get: 'line_b = ax.lines[1]', set: 'line_b.set_color("C2"); line_b.set_linestyle("--")', note: 'Las propiedades que no fijas salen de rcParams y del ciclo de colores del Axes (C0, C1, ...).' },
  band: { cls: 'FillBetweenPolyCollection', tree: 'Collection (banda)', path: 'Figure › Axes › collections[0]', get: 'band = ax.fill_between(x, lo, hi, alpha=0.2)', set: 'band.set_alpha(0.3); band.set_label("media ± EE")', note: 'Una PolyCollection: muchos polígonos en un solo Artist. En matplotlib ≥ 3.10 es la subclase FillBetweenPolyCollection.' },
  annot: { cls: 'matplotlib.text.Annotation', tree: 'Annotation', path: 'Figure › Axes › texts[0]', get: 'ann = ax.annotate("mejor época", xy=(7, 0.25), xytext=(4.6, 0.62), arrowprops=dict(arrowstyle="->"))', set: 'ann.xy = (8, 0.23)', note: 'Un Text con flecha. xy y xytext pueden vivir en sistemas de coordenadas distintos (xycoords, textcoords).' },
  legend: { cls: 'matplotlib.legend.Legend', tree: 'Legend', path: 'Figure › Axes › legend_', get: 'leg = ax.legend()', set: 'ax.legend(loc="upper right", frameon=False)', note: 'Un contenedor con sus propios Artists (muestras de línea y Text). A menudo es mejor etiquetar las curvas directamente.' },
};

// Code snippets remain the original executable examples; descriptions and figure labels are localized.
const NOTES_EN: Record<Id, string> = {
  fig: 'The container for everything. Its size in inches is the physical figure size; its background is fig.patch, a Rectangle.',
  ax: 'A region with its own data coordinate system. Most drawing API calls are Axes methods. Its background is ax.patch.',
  title: 'An ordinary Text object: it has position, font, color and transform like any other.',
  xaxis: 'Not the axis line (that is a Spine): it contains ticks, their labels, the axis label, Locator and Formatter.',
  xtick: 'Each tick contains tick1line, tick2line, label1, label2 and gridline. The Locator chooses positions and the Formatter their text.',
  xgrid: 'The grid is not separate: each XTick has a gridline spanning the Axes.',
  xlabel: 'The label belongs to XAxis, not directly to Axes.',
  yaxis: 'Like XAxis, for the vertical direction.',
  ytick: 'Vertical-axis ticks; set_yticks fixes their positions with a FixedLocator.',
  ygrid: 'Horizontal grid lines are the YTick gridlines.',
  ylabel: 'Rotated 90° by default; here placed horizontally above the axis for readability.',
  spines: 'Lines delimiting the data area. The top and right are hidden here but exist.',
  lineA: 'A curve is an Artist containing its data: animate it by changing them with set_data without redrawing the rest.',
  lineB: 'Unset properties come from rcParams and the Axes color cycle (C0, C1, ...).',
  band: 'A PolyCollection: many polygons in one Artist. In matplotlib ≥ 3.10 it is the FillBetweenPolyCollection subclass.',
  annot: 'Text with an arrow. xy and xytext can use different coordinate systems (xycoords, textcoords).',
  legend: 'A container with its own Artists (line samples and Text). Direct curve labels are often better.',
};
const TREE_EN: Partial<Record<Id, string>> = { title: 'Text (title)', xlabel: 'Text (label)', ylabel: 'Text (label)', band: 'Collection (band)' };

const TREE: [Id, number][] = [
  ['fig', 0],
  ['ax', 1],
  ['title', 2],
  ['xaxis', 2],
  ['xtick', 3],
  ['xgrid', 4],
  ['xlabel', 3],
  ['yaxis', 2],
  ['ytick', 3],
  ['ygrid', 4],
  ['ylabel', 3],
  ['spines', 2],
  ['lineA', 2],
  ['lineB', 2],
  ['band', 2],
  ['annot', 2],
  ['legend', 2],
];

// qué ids se iluminan al seleccionar un contenedor
const MEMBERS: Partial<Record<Id, Id[]>> = {
  fig: ['fig'],
  ax: ['ax'],
  xaxis: ['xtick', 'xgrid', 'xlabel'],
  yaxis: ['ytick', 'ygrid', 'ylabel'],
  xtick: ['xtick', 'xgrid'],
  ytick: ['ytick', 'ygrid'],
};

const code = (s: string): ReactNode => (
  <code style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem', wordBreak: 'break-word', whiteSpace: 'pre-wrap', color: 'var(--ink)' }}>{s}</code>
);

export default function FigureAnatomy({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<'artists' | 'coords'>('artists');
  const [sel, setSel] = useState<Id>('lineA');
  const [hover, setHover] = useState<Id | null>(null);
  const [wrapRef, cw] = useElementWidth<HTMLDivElement>(640);
  const narrow = cw < 520;
  const W = narrow ? 420 : 640;
  const H = narrow ? 330 : 420;
  const { AX, sx, sy } = useMemo(() => makeGeom(W, H), [W, H]);
  const [ptData, setPtData] = useState<[number, number] | null>([7, fA(7)]);
  const pt: [number, number] | null = ptData && [sx(ptData[0]), sy(ptData[1])];
  const setPt = (p: [number, number] | null) => setPtData(p && [XLIM[0] + ((p[0] - AX.l) / (AX.r - AX.l)) * (XLIM[1] - XLIM[0]), YLIM[0] + ((AX.b - p[1]) / (AX.b - AX.t)) * (YLIM[1] - YLIM[0])]);
  const svgRef = useRef<SVGSVGElement>(null);

  const active = hover ?? sel;
  const lit = useMemo(() => new Set<Id>([active, ...(MEMBERS[active] ?? [])]), [active]);
  const isLit = (id: Id) => mode === 'artists' && lit.has(id);
  const info = INFO[active];

  const lineA = useMemo(() => pathD(XS.map((x) => [sx(x), sy(fA(x))])), [sx, sy]);
  const lineB = useMemo(() => pathD(XS.map((x) => [sx(x), sy(fB(x))])), [sx, sy]);
  const band = useMemo(
    () =>
      bandD(
        XS.map(sx),
        XS.map((x) => sy(fA(x) - halfA(x))),
        XS.map((x) => sy(fA(x) + halfA(x))),
      ),
    [sx, sy],
  );

  const hl = 'var(--accent)';
  const bind = (id: Id) =>
    mode === 'artists'
      ? {
          onMouseEnter: () => setHover(id),
          onMouseLeave: () => setHover(null),
          onClick: (e: MouseEvent) => {
            e.stopPropagation();
            setSel(id);
          },
          style: { cursor: 'pointer' },
        }
      : {};

  const box = (x: number, y: number, w: number, hh: number, key: string) => (
    <rect key={key} x={r2(x)} y={r2(y)} width={r2(w)} height={r2(hh)} fill="none" stroke={hl} strokeWidth={1.5} strokeDasharray="4 3" rx={3} pointerEvents="none" />
  );

  // puntero en coordenadas de pantalla de matplotlib (origen abajo a la izquierda)
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    if (mode !== 'coords') return;
    const rect = svgRef.current!.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const py = ((e.clientY - rect.top) / rect.height) * H;
    setPt([Math.min(W, Math.max(0, px)), Math.min(H, Math.max(0, py))]);
  };

  const coords = pt && {
    display: [pt[0], H - pt[1]],
    figure: [pt[0] / W, (H - pt[1]) / H],
    axes: [(pt[0] - AX.l) / (AX.r - AX.l), (AX.b - pt[1]) / (AX.b - AX.t)],
    data: [XLIM[0] + ((pt[0] - AX.l) / (AX.r - AX.l)) * (XLIM[1] - XLIM[0]), YLIM[0] + ((AX.b - pt[1]) / (AX.b - AX.t)) * (YLIM[1] - YLIM[0])],
  };
  const inAxes = !!coords && coords.axes[0] >= 0 && coords.axes[0] <= 1 && coords.axes[1] >= 0 && coords.axes[1] <= 1;

  const tickTxt = { fill: 'var(--viz-text)', fontSize: 12, fontFamily: 'var(--font-sans)', fontVariantNumeric: 'tabular-nums' } as const;
  // cursor de los textos pulsables (su style propio no debe quedar sustituido por el de bind)
  const cur = mode === 'artists' ? { cursor: 'pointer' } : {};

  return (
    <Widget
      onReset={() => {
        setMode('artists');
        setSel('lineA');
        setHover(null);
        setPtData([7, fA(7)]);
      }}
      hint={mode === 'artists' ? (en ? 'Hover or click any figure element or the tree to see the object and how to control it.' : 'Pasa el puntero o pulsa sobre cualquier elemento de la figura, o sobre el árbol: verás qué objeto es y cómo se controla.') : (en ? 'Move the pointer across the figure: the same point has four coordinate representations.' : 'Mueve el puntero por la figura: el mismo punto tiene cuatro juegos de coordenadas.')}
      controls={
        <>
          <Segmented
            label={en ? 'Mode' : 'Modo'}
            value={mode}
            onChange={(m) => {
              setMode(m);
              setHover(null);
            }}
            options={[
              { value: 'artists', label: 'Artists' },
              { value: 'coords', label: en ? 'Coordinates' : 'Coordenadas' },
            ]}
          />
          {mode === 'artists' && (
            <ControlGroup title={en ? 'Artist tree' : 'Árbol de Artists'}>
              <div role="tree" aria-label={en ? 'Figure Artist tree' : 'Árbol de Artists de la figura'} style={{ display: 'grid', gap: 1 }}>
                {TREE.map(([id, depth]) => {
                  const on = lit.has(id);
                  return (
                    <button
                      key={id}
                      type="button"
                      role="treeitem"
                      aria-selected={sel === id}
                      onClick={() => setSel(id)}
                      onMouseEnter={() => setHover(id)}
                      onMouseLeave={() => setHover(null)}
                      style={{
                        textAlign: 'left',
                        padding: '1px 6px',
                        paddingLeft: 6 + depth * 12,
                        border: 'none',
                        borderRadius: 4,
                        cursor: 'pointer',
                        font: `${sel === id ? 600 : 400} 0.78rem var(--font-mono)`,
                        background: on ? 'var(--accent-soft)' : 'transparent',
                        color: on ? 'var(--accent-strong)' : 'var(--ink-2)',
                        minWidth: 0,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {depth > 0 ? '└ ' : ''}
                      {en ? (TREE_EN[id] ?? INFO[id].tree) : INFO[id].tree}
                    </button>
                  );
                })}
              </div>
            </ControlGroup>
          )}
        </>
      }
      readouts={
        mode === 'artists' ? undefined : (
          <>
            <Readout label={en ? 'Data (ax.transData)' : 'Datos (ax.transData)'} value={coords ? `(${num(coords.data[0], 2)}, ${num(coords.data[1], 3)})` : '·'} emphasis={inAxes} />
            <Readout label={en ? 'Axes (ax.transAxes)' : 'Ejes (ax.transAxes)'} value={coords ? `(${num(coords.axes[0], 3)}, ${num(coords.axes[1], 3)})` : '·'} />
            <Readout label={en ? 'Figure (fig.transFigure)' : 'Figura (fig.transFigure)'} value={coords ? `(${num(coords.figure[0], 3)}, ${num(coords.figure[1], 3)})` : '·'} />
            <Readout label={en ? `Display pixels (${DPI} dpi)` : `Pantalla en píxeles (${DPI} ppp)`} value={coords ? `(${num(coords.display[0], 0)}, ${num(coords.display[1], 0)})` : '·'} />
            <Callout tone={inAxes ? 'good' : 'info'}>
              <RichText
                text={
                  inAxes
                    ? (en ? 'Inside the Axes, axes coordinates are in $[0, 1]$. A panel label drawn with transform=ax.transAxes stays put when data limits change.' : 'Dentro del Axes las coordenadas de ejes están en $[0, 1]$. Una etiqueta de panel dibujada con transform=ax.transAxes no se mueve al cambiar los límites de los datos.')
                    : (en ? 'Outside the Axes, data are extrapolated and axes coordinates leave $[0, 1]$: title and labels live there.' : 'Fuera del Axes los datos se extrapolan y las coordenadas de ejes salen de $[0, 1]$: el título y las etiquetas viven ahí.')
                }
              />
            </Callout>
          </>
        )
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        style={{ display: 'block', height: 'auto', touchAction: mode === 'coords' ? 'none' : 'auto', userSelect: 'none' }}
        role="img"
        aria-label={en ? 'Matplotlib figure with two loss curves, a band, annotation and legend' : 'Figura de matplotlib con dos curvas de pérdida, una banda, una anotación y una leyenda'}
        onPointerMove={onMove}
        onPointerDown={onMove}
      >
        {/* Figure: su patch */}
        <rect x={1} y={1} width={W - 2} height={H - 2} rx={6} fill="var(--viz-surface)" stroke={isLit('fig') ? hl : 'var(--line)'} strokeWidth={isLit('fig') ? 2.5 : 1} strokeDasharray={isLit('fig') ? '6 4' : undefined} {...bind('fig')} />
        {/* Axes: su patch */}
        <rect x={r2(AX.l)} y={r2(AX.t)} width={r2(AX.r - AX.l)} height={r2(AX.b - AX.t)} fill={isLit('ax') ? 'var(--accent-softer)' : 'transparent'} {...bind('ax')} />
        {isLit('ax') && box(AX.l - 2, AX.t - 2, AX.r - AX.l + 4, AX.b - AX.t + 4, 'axbox')}

        {/* rejilla: gridline de cada tick */}
        {XT.map((v) => (
          <g key={`xg${v}`} {...bind('xgrid')}>
            <line x1={r2(sx(v))} x2={r2(sx(v))} y1={r2(AX.t)} y2={r2(AX.b)} stroke={isLit('xgrid') ? hl : 'var(--viz-grid)'} strokeWidth={isLit('xgrid') ? 1.5 : 1} />
            <line x1={r2(sx(v))} x2={r2(sx(v))} y1={r2(AX.t)} y2={r2(AX.b)} stroke="transparent" strokeWidth={8} />
          </g>
        ))}
        {YT.map((v) => (
          <g key={`yg${v}`} {...bind('ygrid')}>
            <line x1={r2(AX.l)} x2={r2(AX.r)} y1={r2(sy(v))} y2={r2(sy(v))} stroke={isLit('ygrid') ? hl : 'var(--viz-grid)'} strokeWidth={isLit('ygrid') ? 1.5 : 1} />
            <line x1={r2(AX.l)} x2={r2(AX.r)} y1={r2(sy(v))} y2={r2(sy(v))} stroke="transparent" strokeWidth={8} />
          </g>
        ))}

        {/* banda y curvas */}
        <path d={band} fill="var(--viz-1)" opacity={isLit('band') ? 0.4 : 0.18} stroke={isLit('band') ? hl : 'none'} strokeWidth={1.5} strokeDasharray="4 3" {...bind('band')} />
        <path d={lineB} fill="none" stroke="var(--viz-2)" strokeWidth={isLit('lineB') ? 4.5 : 2.25} strokeLinecap="round" />
        <path d={lineA} fill="none" stroke="var(--viz-1)" strokeWidth={isLit('lineA') ? 4.5 : 2.25} strokeLinecap="round" />
        <path d={lineB} fill="none" stroke="transparent" strokeWidth={14} {...bind('lineB')} />
        <path d={lineA} fill="none" stroke="transparent" strokeWidth={14} {...bind('lineA')} />

        {/* anotación */}
        <g {...bind('annot')}>
          <text x={r2(sx(4.25))} y={r2(sy(0.66))} style={{ ...tickTxt, fill: 'var(--ink-2)', fontWeight: 600 }}>
            {en ? 'best epoch' : 'mejor época'}
          </text>
          <line x1={r2(sx(5.6))} y1={r2(sy(0.6))} x2={r2(sx(6.92))} y2={r2(sy(0.29))} stroke="var(--ink-2)" strokeWidth={1.25} />
          <path d={`M${r2(sx(6.92))},${r2(sy(0.29))} l-7.5,-4.5 M${r2(sx(6.92))},${r2(sy(0.29))} l-1,-8.5`} stroke="var(--ink-2)" strokeWidth={1.25} fill="none" />
          <circle cx={r2(sx(7))} cy={r2(sy(fA(7)))} r={3.5} fill="var(--viz-1)" />
          <rect x={r2(sx(4.2))} y={r2(sy(0.72))} width={r2(sx(7.1) - sx(4.2))} height={r2(sy(0.24) - sy(0.72))} fill="transparent" />
        </g>
        {isLit('annot') && box(sx(4.15), sy(0.73), sx(7.15) - sx(4.15), sy(0.22) - sy(0.73), 'annbox')}

        {/* espinas izquierda e inferior (las otras dos existen pero están ocultas) */}
        <g {...bind('spines')}>
          <line x1={r2(AX.l)} x2={r2(AX.r)} y1={r2(AX.b)} y2={r2(AX.b)} stroke={isLit('spines') ? hl : 'var(--viz-axis)'} strokeWidth={isLit('spines') ? 2.5 : 1.25} />
          <line x1={r2(AX.l)} x2={r2(AX.l)} y1={r2(AX.t)} y2={r2(AX.b)} stroke={isLit('spines') ? hl : 'var(--viz-axis)'} strokeWidth={isLit('spines') ? 2.5 : 1.25} />
          {isLit('spines') && (
            <>
              <line x1={r2(AX.l)} x2={r2(AX.r)} y1={r2(AX.t)} y2={r2(AX.t)} stroke={hl} strokeWidth={1.25} strokeDasharray="3 4" opacity={0.6} />
              <line x1={r2(AX.r)} x2={r2(AX.r)} y1={r2(AX.t)} y2={r2(AX.b)} stroke={hl} strokeWidth={1.25} strokeDasharray="3 4" opacity={0.6} />
            </>
          )}
          <line x1={r2(AX.l)} x2={r2(AX.r)} y1={r2(AX.b)} y2={r2(AX.b)} stroke="transparent" strokeWidth={8} />
          <line x1={r2(AX.l)} x2={r2(AX.l)} y1={r2(AX.t)} y2={r2(AX.b)} stroke="transparent" strokeWidth={8} />
        </g>

        {/* marcas y etiquetas del eje x */}
        <g {...bind('xtick')}>
          {XT.map((v) => (
            <g key={`xt${v}`}>
              <line x1={r2(sx(v))} x2={r2(sx(v))} y1={r2(AX.b)} y2={r2(AX.b + 5)} stroke={isLit('xtick') ? hl : 'var(--viz-axis)'} strokeWidth={isLit('xtick') ? 2 : 1} />
              <text x={r2(sx(v))} y={r2(AX.b + 20)} textAnchor="middle" style={{ ...tickTxt, fill: isLit('xtick') ? hl : tickTxt.fill, fontWeight: isLit('xtick') ? 700 : 400 }}>
                {v}
              </text>
            </g>
          ))}
          <rect x={r2(AX.l - 10)} y={r2(AX.b + 2)} width={r2(AX.r - AX.l + 20)} height={22} fill="transparent" />
        </g>
        <g {...bind('ytick')}>
          {YT.map((v) => (
            <g key={`yt${v}`}>
              <line x1={r2(AX.l - 5)} x2={r2(AX.l)} y1={r2(sy(v))} y2={r2(sy(v))} stroke={isLit('ytick') ? hl : 'var(--viz-axis)'} strokeWidth={isLit('ytick') ? 2 : 1} />
              <text x={r2(AX.l - 9)} y={r2(sy(v))} textAnchor="end" dominantBaseline="middle" style={{ ...tickTxt, fill: isLit('ytick') ? hl : tickTxt.fill, fontWeight: isLit('ytick') ? 700 : 400 }}>
                {v === 0 ? '0.0' : String(v)}
              </text>
            </g>
          ))}
          <rect x={r2(AX.l - 40)} y={r2(AX.t - 8)} width={36} height={r2(AX.b - AX.t + 16)} fill="transparent" />
        </g>

        {/* etiquetas de los ejes y título */}
        <text x={r2((AX.l + AX.r) / 2)} y={r2(AX.b + 46)} textAnchor="middle" {...bind('xlabel')} style={{ ...tickTxt, ...cur, fontSize: 13, fill: isLit('xlabel') ? hl : 'var(--ink-2)', fontWeight: 600 }}>
          {en ? 'epoch' : 'época'}
        </text>
        {isLit('xlabel') && box((AX.l + AX.r) / 2 - 30, AX.b + 32, 60, 20, 'xlb')}
        <text x={r2(AX.l - 40)} y={r2(AX.t - 14)} textAnchor="start" {...bind('ylabel')} style={{ ...tickTxt, ...cur, fontSize: 13, fill: isLit('ylabel') ? hl : 'var(--ink-2)', fontWeight: 600 }}>
          {en ? 'loss' : 'pérdida'}
        </text>
        {isLit('ylabel') && box(AX.l - 44, AX.t - 29, 66, 21, 'ylb')}
        <text x={r2(AX.l)} y={narrow ? 19 : 30} {...bind('title')} style={{ ...tickTxt, ...cur, fontSize: 15, fill: isLit('title') ? hl : 'var(--ink)', fontWeight: 650 }}>
          {en ? 'Validation loss' : 'Pérdida de validación'}
        </text>
        {isLit('title') && box(AX.l - 4, narrow ? 2 : 12, 186, 24, 'tb')}
        {isLit('xaxis') && box(AX.l - 14, AX.b + 1, AX.r - AX.l + 28, 54, 'xab')}
        {isLit('yaxis') && box(AX.l - 46, AX.t - 30, 46, AX.b - AX.t + 40, 'yab')}

        {/* leyenda */}
        <g {...bind('legend')}>
          <rect x={r2(AX.r - 132)} y={r2(AX.t + 10)} width={122} height={52} rx={4} fill="var(--viz-surface)" stroke={isLit('legend') ? hl : 'var(--viz-grid)'} strokeWidth={isLit('legend') ? 2 : 1} />
          <line x1={r2(AX.r - 122)} x2={r2(AX.r - 98)} y1={r2(AX.t + 27)} y2={r2(AX.t + 27)} stroke="var(--viz-1)" strokeWidth={2.5} />
          <text x={r2(AX.r - 90)} y={r2(AX.t + 27)} dominantBaseline="middle" style={tickTxt}>
            {en ? 'A (mean ± SE)' : 'A (media ± EE)'}
          </text>
          <line x1={r2(AX.r - 122)} x2={r2(AX.r - 98)} y1={r2(AX.t + 46)} y2={r2(AX.t + 46)} stroke="var(--viz-2)" strokeWidth={2.5} />
          <text x={r2(AX.r - 90)} y={r2(AX.t + 46)} dominantBaseline="middle" style={tickTxt}>
            B
          </text>
        </g>

        {/* modo coordenadas: cruz y marco del Axes en coordenadas de ejes */}
        {mode === 'coords' && pt && (
          <g pointerEvents="none">
            <rect x={r2(AX.l)} y={r2(AX.t)} width={r2(AX.r - AX.l)} height={r2(AX.b - AX.t)} fill="none" stroke="var(--viz-3)" strokeWidth={1.5} strokeDasharray="5 4" />
            <text x={r2(AX.l + 4)} y={r2(AX.b - 6)} style={{ ...tickTxt, fontSize: 11, fill: 'var(--viz-3)', fontWeight: 600 }}>
              {en ? 'axes (0, 0)' : 'ejes (0, 0)'}
            </text>
            <text x={r2(AX.r - 4)} y={r2(AX.t + 14)} textAnchor="end" style={{ ...tickTxt, fontSize: 11, fill: 'var(--viz-3)', fontWeight: 600 }}>
              {en ? 'axes (1, 1)' : 'ejes (1, 1)'}
            </text>
            <text x={6} y={H - 6} style={{ ...tickTxt, fontSize: 11, fill: 'var(--viz-7)', fontWeight: 600 }}>
              {en ? 'figure and display (0, 0)' : 'figura y pantalla (0, 0)'}
            </text>
            <line x1={r2(pt[0])} x2={r2(pt[0])} y1={0} y2={H} stroke="var(--accent)" strokeWidth={1} opacity={0.6} />
            <line x1={0} x2={W} y1={r2(pt[1])} y2={r2(pt[1])} stroke="var(--accent)" strokeWidth={1} opacity={0.6} />
            <circle cx={r2(pt[0])} cy={r2(pt[1])} r={5} fill="var(--accent)" />
          </g>
        )}
      </svg>
      </div>
      {mode === 'artists' && (
        <div
          style={{
            marginTop: 10,
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1fr)',
            gap: 6,
            padding: '10px 12px',
            borderRadius: 8,
            background: 'var(--surface-2)',
            fontSize: '0.84rem',
            color: 'var(--ink-2)',
            minWidth: 0,
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px', alignItems: 'baseline', minWidth: 0 }}>
            <span style={{ font: '700 0.95rem var(--font-mono)', color: 'var(--accent-strong)', wordBreak: 'break-all' }}>{info.cls}</span>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem', color: 'var(--ink-3)', minWidth: 0 }}>{info.path}</span>
          </div>
          <div style={{ minWidth: 0 }}>
            <span style={{ fontWeight: 600 }}>{en ? 'Get it: ' : 'Obtenerlo: '}</span>
            {code(info.get)}
          </div>
          <div style={{ minWidth: 0 }}>
            <span style={{ fontWeight: 600 }}>{en ? 'Change it: ' : 'Cambiarlo: '}</span>
            {code(info.set)}
          </div>
          {en && <div>Code examples retain their original Spanish string labels.</div>}
          <div style={{ color: 'var(--ink)', lineHeight: 1.45 }}>{en ? NOTES_EN[active] : info.note}</div>
        </div>
      )}
    </Widget>
  );
}
