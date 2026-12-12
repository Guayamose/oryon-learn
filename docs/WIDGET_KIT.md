# Widget kit (`@/widgets/kit`)

Every interactive in a lesson is built with this kit, in `src/widgets/kit/`. Live examples run at `/guia/kit/` (English: `/en/guia/kit/`); their code is in `src/widgets/demo/` and the page in `src/content/guide/kit.mdx`. Read them before you write a widget: they set the quality bar.

Related guides: [CONTENT_GUIDE.md](CONTENT_GUIDE.md) (how a figure fits in a lesson), [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) (tokens and color rules), [NOTATION.md](NOTATION.md) (notation and the colors of mathematical objects), [CURRICULUM_GUIDE.md](CURRICULUM_GUIDE.md) (lesson designs) and [AGENTS.md](../AGENTS.md) at the repository root (workflow and checks).

Place a widget after the lesson has prepared its concepts, purpose and behavior, as required by [CONTENT_GUIDE.md](CONTENT_GUIDE.md#editorial-standard). Explain each control, what remains fixed and how to interpret the output; give a textual account of the relevant result. Guided exploration reinforces the explanation, and independent discovery belongs in exercises. Labels and accessible names must be understandable without color alone. Check representative and boundary states, keyboard use and reset in every supported language.

```tsx
import { Widget, Plot, DraggableVector, Slider, Readout, ROLE } from '@/widgets/kit';
import { Scene3D, Surface, Arrow3D } from '@/widgets/kit/Scene3D'; // only when 3D is needed
import { useWidgetLocale } from '@/widgets/kit/locale'; // language of the widget
```

The index (`src/widgets/kit/index.ts`) re-exports `Widget.tsx`, `Plot.tsx`, `Matrix.tsx`, `Player.tsx`, `Charts.tsx`, `math.ts`, `theme.ts`, `layout.ts` and `format.ts`, plus `Tex` and `RichText`. Two modules are imported by path: `Scene3D` (so that 2D widgets do not load three.js) and `locale`. The prop and data types are exported as well (`WidgetProps`, `PlotProps`, `DraggableProps`, `Series`, `ScatterPoint`, `Stepper`, `ThemeTokens` and others).

## A minimal widget

```tsx
import { useState } from 'react';
import { Widget, Plot, Arrow, DraggableVector, Readout, ROLE, add2, num, type Vec2 } from '@/widgets/kit';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

const U0: Vec2 = [2, 1];
const V0: Vec2 = [-1, 2];

/** Vector sum: drag u and v and watch u + v close the parallelogram. */
export default function VectorSum({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const en = locale === 'en';
  const [u, setU] = useState<Vec2>(U0);
  const [v, setV] = useState<Vec2>(V0);
  const w = add2(u, v);
  return (
    <Widget
      locale={locale}
      hint={en ? 'Drag the tips of $\\vb{u}$ and $\\vb{v}$.' : 'Arrastra las puntas de $\\vb{u}$ y $\\vb{v}$.'}
      onReset={() => {
        setU(U0);
        setV(V0);
      }}
      readouts={<Readout label="$\vb{u} + \vb{v}$" value={`(${num(w[0])}, ${num(w[1])})`} color={ROLE.w} />}
    >
      <Plot x={[-4, 4]} y={[-3, 4]}>
        <Arrow to={w} color={ROLE.w} label="\vb{u} + \vb{v}" />
        <DraggableVector value={u} onChange={setU} color={ROLE.u} label="\vb{u}" snap={0.5} />
        <DraggableVector value={v} onChange={setV} color={ROLE.v} label="\vb{v}" snap={0.5} />
      </Plot>
    </Widget>
  );
}
```

In the lesson MDX (the path is only an example):

```mdx
import VectorSum from '@/widgets/m02/l01/VectorSum';

<Figure title="Adding two vectors" interactive caption="...">
  <VectorSum client:visible />
</Figure>
```

The English edition of the lesson uses the same component with `locale="en"`: `<VectorSum client:visible locale="en" />`.

Note on backslashes: a JSX attribute written in quotes (`label="\vb{u}"`) keeps backslashes as they are, while a JavaScript string needs them doubled (`'$\\vb{u}$'`) or `String.raw`. Inside `{...}` in MDX, any string that contains `\` goes in ``String.raw`...` ``.

## Language

Every lesson exists in Spanish and English, and so does every widget.

- The default export takes an optional `locale?: Locale` prop (`'es' | 'en'`, from `@/lib/i18n`) and resolves it with `useWidgetLocale(locale)`.
- `useWidgetLocale(override?)` returns, in order: the explicit `override`, the locale of the enclosing `<Widget>`, or, after hydration, the language of the page (`<html lang>`). Before hydration it returns `'es'`, so an English page must pass `locale="en"` to avoid a flash of Spanish text.
- Pass the locale to `<Widget locale={locale}>` (and to `<Player locale={locale}>` if it sits outside the widget): the kit's own labels (Reset, Expand, player buttons, chart tooltips, accessible names) follow it.
- Pick every visible string by locale in the widget itself. Numbers are formatted the same way in both languages (decimal point, see [NOTATION.md](NOTATION.md)).

## Frame and controls

| Component | Main props | Use |
|---|---|---|
| `Widget` | `children` (the canvas), `controls`, `readouts`, `hint`, `onReset`, `layout: 'side' \| 'bottom'` (default `side`), `expandable`, `locale`, `ariaLabel`, `className`, `style` | Standard frame. With `side`, screens 900 px and wider show the panel on the right (15.5rem) and narrower screens show it below; `bottom` always puts it below, for wide canvases such as data charts. `hint` accepts `$...$`. `onReset` adds a Reset button and `expandable` an Expand button. |
| `Slider` | `label` (accepts `$...$`), `value`, `min`, `max`, `step` (default 0.01), `onChange`, `format`, `color`, `disabled` | Continuous parameter. Without `format`, the value shows 0, 1 or 2 decimals depending on `step`. Use `color` when the parameter belongs to a colored object. |
| `Toggle` | `label`, `checked`, `onChange`, `color?`, `disabled?` | Show or hide layers. |
| `Segmented` | `label?`, `options: {value, label}[]`, `value`, `onChange` | Choose between 2 and 4 modes. Labels accept `$...$`. |
| `Select` | `label`, `options: {value, label}[]`, `value`, `onChange` | More than 4 options. Option labels are plain text. |
| `Button` | `children`, `onClick`, `variant: 'default' \| 'primary'`, `disabled?`, `title?` | Actions (new samples, one step). |
| `ControlGroup` | `title?`, `children` | Groups related controls. |
| `Readout` | `label`, `value` (string), `tex?`, `color?`, `emphasis?` | Live numeric reading. `tex` typesets `value` with KaTeX; `color` adds a swatch next to the label. |
| `LiveTex` | `tex`, `caption?` | Large formula that updates live (for example, the current matrix). |
| `Legend` | `items: {label, color, kind?}[]`, with `kind` one of `'line'` (default), `'dot'`, `'area'`, `'arrow'`, `'dash'` | Required with 2 or more series or layers. |
| `Callout` | `tone: 'info' \| 'good' \| 'warn'` (default `info`), `children` | Status message ("the matrix is singular"). For math inside, use `<RichText text="..." />`. |
| `MatrixInput` | `value: number[][]`, `onChange?`, `columnColors?`, `step` (default 0.1), `min`, `max` (default -10 and 10), `digits` (default 2), `name` | Editable matrix: type a value, or drag horizontally on a cell; arrow keys change it by `step` (Shift: 10 steps). Without `onChange` it is read-only. |
| `texMatrix(m, digits = 2, env = 'bmatrix')`, `texVector(v, digits = 2)` | | LaTeX strings for `LiveTex`; `env` can also be `'pmatrix'`. |
| `Tex`, `RichText` | `Tex`: `children` (string), `display?`; `RichText`: `text`, `as?` (`span`, `div` or `p`) | KaTeX in React, with the platform macros. `RichText` mixes text with `$...$`, `$$...$$`, `` `code` ``, `**bold**` and `*italic*`. |

## 2D plane: `Plot` and primitives

`<Plot x={[-5, 5]} y={[-4, 4]} equal grid axes ticks xLabel yLabel zoomable onClick onHover>` draws a Cartesian plane in SVG that adapts to the available width. Children use mathematical coordinates.

| Prop | Default | Meaning |
|---|---|---|
| `x`, `y` | `[-5, 5]` | Visible ranges. |
| `equal` | `true` | Same scale on both axes, so geometry is not distorted. With a `height` limit, the x range widens to keep the scale. For function graphs with different ranges, use `equal={false}` with `aspect` or `height`. |
| `height` | | Fixed height in pixels when `equal={false}`, maximum height when `equal`. |
| `aspect` | `0.62` | Height to width ratio when `equal={false}` and there is no `height`. |
| `grid` | `true` | `'major'` hides the minor grid. |
| `axes`, `ticks` | `true` | Axes and their numbers. |
| `xLabel`, `yLabel` | | Axis labels. |
| `xStep`, `yStep` | automatic | Grid and tick spacing per axis. |
| `margin` | 8 px per side | Inner margins, for axis labels in data plots. |
| `zoomable` | `false` | Wheel zoom and drag to pan on the background. |
| `onClick(p)`, `onHover(p \| null)` | | Click on the background (not at the end of a pan) and pointer position, in mathematical coordinates. |
| `ariaLabel` | | Accessible name of the SVG. |

Stroke props shared by several primitives: `color`, `width`, `dashed`, `opacity`.

| Primitive | Props | Note |
|---|---|---|
| `Arrow` | `to`, `from?` (default origin), stroke props, `label` (TeX), `labelOffset`, `headSize` | Vector. |
| `DraggableVector` | `value` (relative to `origin`), `onChange`, `origin?`, `color`, `width`, `label`, `labelOffset`, `snap`, `constrain`, `name` | Vector with a handle at its tip. Its type also accepts `onDragStart` and `onDragEnd`, but it does not forward them. |
| `Draggable` | `value`, `onChange`, `color`, `r`, `label`, `labelOffset`, `snap`, `constrain`, `name`, `onDragStart`, `onDragEnd` | Draggable point: mouse, touch or arrow keys (step `snap`, or 0.1 without it; Shift moves a tenth of that). |
| `PointMark` | `at`, `color`, `r`, `label`, `labelOffset`, `hollow` | Fixed point. |
| `Segment` | `from`, `to`, stroke props | Segment. |
| `InfiniteLine` | `point`, `direction`, stroke props | Line, clipped to the view. |
| `Curve` | `points`, `closed`, `fill`, stroke props | Polyline; non-finite points (`NaN`) break the path. |
| `FunctionGraph` | `f`, `domain?` (default: visible x range), `samples` (400), stroke props | $y = f(x)$; breaks at asymptotes. |
| `Parametric` | `f: t => [x, y]`, `t` (default `[0, 2π]`), `samples` (300), `closed`, `fill`, stroke props | Parametric curves. |
| `Polygon` | `points`, `fill`, `fillOpacity` (0.12), `stroke`, `width` | Regions. |
| `Region` | `f`, `g?` (default 0), `a`, `b`, `color`, `opacity`, `samples` | Area between two curves on $[a, b]$ (integrals). |
| `TransformedGrid` | `matrix`, `step`, `extent`, `color`, `opacity`, `width`, `highlightAxes` | Image of the grid under a 2x2 matrix. |
| `VectorField` | `f: ([x, y]) => [u, v]`, `step`, `scale`, `color`, `normalize` | Vector fields, ODEs, gradients. |
| `Contours` | `f(x, y)`, `levels`, `color` (string or `(level, i) => string`), `width`, `resolution`, `fillRamp?` | Level curves (d3-contour). |
| `HeatmapImage` | `f(x, y)`, `color(v)`, `resolution`, `opacity` | Continuous heat map. It is painted on a canvas, so `color` must return resolved colors (for example from `useThemeTokens()`), not `var(...)`. |
| `Label` | `at`, `tex` or `text`, `offset`, `color`, `size` | HTML or KaTeX label anchored to a point. |
| `usePlot()` | | Scales `sx`, `sy`, `invert`, `unit` (pixels per x unit), domains and size, for your own SVG primitives inside a `Plot`. |
| `useNiceTicks(domain, count = 6)` | | Rounded tick values (d3) for a range. |

## Animation

| Tool | Use |
|---|---|
| `useStepper(total, { interval = 600, loop = false, autoplay = false, startAtEnd = false })` with `<Player stepper label? locale?>` | Step-by-step algorithms (iterations, graph traversals, epochs). The stepper returns `step` (from 0 to `total - 1`), `setStep`, `playing`, `setPlaying`, `speed`, `setSpeed`, `total` and `reset`. `Player` has play and pause, first, previous, next and last, a timeline and a speed button (0.5x to 4x); `label(step)` replaces the default `k / total`. |
| `useAnimationFrame((t, dt) => ..., running = true)` | Continuous simulations (physics, stochastic processes). `t` is the time since start and `dt` the time since the previous frame, both in seconds; `dt` is capped at 0.05. |
| `useTween(target, duration = 450)` | Smooth transition of a number toward `target`. To animate a transformation, tween a parameter `t` from 0 to 1 and draw `lerpMat2(identity2(), A, t)`. |

## Data charts (`Charts`)

Axes are described by `AxisSpec`: `{ label?, domain?, log?, format?, ticks? }`.

| Component | Props | Note |
|---|---|---|
| `LineChart` | `series: {name, points, color?, dashed?, band?, smooth?}[]`, `x`, `y`, `height` (280), `marker?`, `endDots` (true), `hover` (true) | Loss curves, trajectories, convergence. Series take `--viz-1`, `--viz-2`, ... in order unless they set `color`. Legend (with 2 or more series) and hover tooltip are automatic. `band` is `[x, low, high][]`; `marker` draws a vertical line at an x value. |
| `Histogram` | `values`, `bins` (30), `domain`, `density`, `color`, `overlay: {f, name, color?}`, `x`, `y`, `height` (260), `name` | Compare samples with a theoretical density. |
| `ScatterPlot` | `points: {x, y, group?, label?}[]`, `groups?: string[]`, `x`, `y`, `height` (300), `r` (4) | At most 3 color groups (`group` 0, 1 and 2 take `--viz-1` to `--viz-3`). |
| `BarChart` | `data: {label, value}[]`, `height` (260), `color`, `y`, `format`, `highlight?` (a label) | Vertical bars, one series, one color; `highlight` dims the other bars. |

## 3D (`@/widgets/kit/Scene3D`)

`<Scene3D height={420} camera={[6, -8, 5]} extent={4} grid axes axisLabels autoRotate ariaLabel>` uses react-three-fiber, with the $z$ axis pointing up and orbit controls (mouse or touch). Children:

| Component | Props |
|---|---|
| `Surface` | `f(x, y)`, `x`, `y` (default `[-3, 3]`), `resolution` (60), `colors?` (default: `--seq-200` to `--seq-600`), `opacity`, `wireframe`. Colored by height. |
| `Arrow3D` | `to`, `from?`, `color`, `width`, `label?` |
| `Points3D` | `points`, `color`, `size` |
| `Curve3D` | `points`, `color`, `width` |
| `PlaneSpan` | `u`, `v`, `color`, `extent`, `opacity` (plane spanned by two vectors) |
| `Label3D` | `at`, `tex` or `text`, `color?` |

WebGL does not understand `var()`, so colors in 3D must be resolved values: `const t = useThemeTokens(); <Arrow3D to={[1, 0, 0]} color={t.viz[0]} />`. Use 3D only when it teaches something that 2D cannot.

## Theme and color (`theme.ts`)

| Export | Use |
|---|---|
| `ROLE` | Semantic colors of the notation: `e1`, `e2`, `e3`, `u`, `v`, `w`, `data`, `model`, `truth`. Their meaning is in [NOTATION.md](NOTATION.md#meaningful-colors-in-figures). |
| `VIZ(i)` | Categorical color `i` (1 to 8, clamped) as `var(--viz-i)`. |
| `useThemeTokens()` | Resolved colors of the current theme, for canvas and WebGL: `viz` (8 colors), `seq` (7), `surface`, `bg`, `ink`, `ink2`, `ink3`, `grid`, `axis`, `accent`, `divNeg`, `divMid`, `divPos` and `theme`. Updates when the theme changes. |
| `useThemeName()` | `'light'` or `'dark'`, following the theme switch and the system preference. |
| `cssVar(name)` | Resolved value of one CSS custom property (browser only). |

## Numeric helpers (`math.ts`)

- Types: `Vec2`, `Vec3`, `Mat2` (row by row: `[[a, b], [c, d]]`).
- Vectors: `add2`, `sub2`, `scale2`, `dot2`, `norm2`, `cross2` (the scalar $a_1 b_2 - a_2 b_1$), `angle2`.
- Matrices: `matVec2`, `matMul2`, `det2`, `inv2` (returns `null` when $\lvert\det\rvert < 10^{-12}$), `transpose2`, `rotation2(theta)`, `identity2()`, `lerpMat2(a, b, t)`.
- `eig2(m)`: `{ real, values, imag, vectors }`. With complex eigenvalues, `real` is `false`, `values` holds the real part twice, `imag` the absolute value of the imaginary part and `vectors` is `null`. A defective matrix returns its single eigendirection twice.
- `svd2(m)`: `{ U, s, V }` with $m = U \operatorname{diag}(s) V^\top$, $s_1 \ge s_2 \ge 0$.
- `linspace(a, b, n)`, `range(n)`, `clamp(x, lo, hi)`, `lerp(a, b, t)`.
- `rng(seed = 42)`: seeded generator (mulberry32) with `uniform()`, `normal(mu = 0, sigma = 1)` and `int(lo, hi)` (both ends included).
- `fmt(x, digits = 2)`: fixed decimals with a typographic minus; `texNum(x, digits = 2)`: the same for LaTeX, with an ASCII minus.

## Custom SVG and formatting (`layout.ts`, `format.ts`)

For widgets that draw their own SVG (diagrams, timelines, trees) instead of using `Plot` or `Charts`. Import these from the kit; do not copy them into the lesson's `lib.ts`.

- `const [ref, w] = useWidth<HTMLDivElement>(initial = 640, min = 260)`: width of the container. It returns a callback ref and measures on mount, on the next frame and with `ResizeObserver`. Use it as `<div ref={ref}><svg width={w} ... /></div>`.
- `useNarrow(query = '(max-width: 560px)')`: `true` on narrow screens (to reorder or shorten labels); `false` during server rendering.
- `r2(x)`: rounds an SVG coordinate to hundredths (rule 10 below).
- `num(x, digits = 2)` (typographic minus, never "−0"), `pct(fraction, digits = 1)` (`0.153` gives `15.3 %`), `fmtTime(seconds)` (ns, µs, ms, s), `fmtBytes(b)` (B, KiB, MiB, GiB, TiB), `fmtCount(n)` (k, M, B).

## Rules for writing a widget

1. One file per interactive: `src/widgets/<module>/<lesson>/<PascalCaseName>.tsx` (for example `src/widgets/m02/l03/GridTransformer.tsx`), with a default export and a JSDoc comment that says what it teaches. Helpers shared by the lesson's widgets go in `lib.ts` in the same folder.
2. Colors only through tokens (`var(--viz-*)`, `ROLE.*`); in canvas or 3D, through `useThemeTokens()`.
3. A teaching initial state: the first thing the reader sees already tells something. A Reset button (`onReset`) whenever there is state to manipulate.
4. A short `hint` that says what to do, and live readouts of the quantities that matter.
5. No network access, no new dependencies without a reason, no `Math.random()` (use `rng`).
6. Performance: no computation over about 10 ms per interaction; memoize with `useMemo`.
7. It must look right at 360 px wide and in dark mode. The QA screenshots (see [AGENTS.md](../AGENTS.md)) use light mode, dark mode and a 390 x 844 viewport.
8. The lesson uses it inside a `<Figure title interactive caption>` with `client:visible`, and the English edition passes `locale="en"`.
9. In your own CSS grids, use `minmax(0, 1fr)` columns (not `1fr`) and `min-width: 0` on the children; otherwise a `Plot` or a chart cannot shrink when the grid collapses to one column on mobile.
10. Round the SVG coordinates you compute by hand to hundredths (`r2`, or `Math.round(x * 100) / 100`): server and browser can differ in the last digit, and React would report a hydration mismatch.
11. Small text (labels, marks such as "optimal", readouts) goes in `--ink`, `--ink-2` or `--viz-text`, with a color swatch next to it when the series must be identified. The `--viz-*` colors are for marks (lines, dots, areas): most of them fall below 4.5:1 against the surface in at least one theme (for example `--viz-4` in light mode and `--viz-6` in dark mode), which is not enough for 12 px text.
12. In inline styles, do not mix a shorthand property (`font`, `border`, `margin`) with its longhands (`fontWeight`, `borderColor`) on the same element: React warns in the console when it re-renders. Use only the longhands.
13. A chaotic simulation (training with a high learning rate, dynamical systems) can give different results in Node and in each browser because of tiny differences in `Math.exp`, `Math.log` or `Math.sin`. The text must not quote exact numbers from such runs, only their behavior.
