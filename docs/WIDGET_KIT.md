# Kit de interactivos (`@/widgets/kit`)

Todos los interactivos de las lecciones se construyen con este kit. Ejemplos completos y vivos en `/guia/kit/` (código en `src/widgets/demo/`). Léelos antes de escribir un widget: son el patrón de calidad.

```tsx
import { Widget, Plot, DraggableVector, Slider, Readout, ROLE } from '@/widgets/kit';
import { Scene3D, Surface, Arrow3D } from '@/widgets/kit/Scene3D'; // solo si hace falta 3D
```

## Marco y controles

| Componente | Props principales | Uso |
|---|---|---|
| `Widget` | `children` (lienzo), `controls`, `readouts`, `hint`, `onReset`, `layout: 'side' \| 'bottom'`, `expandable` | Contenedor estándar. `side` en escritorio pone el panel a la derecha (15.5rem); `bottom` para lienzos anchos (gráficos de datos). |
| `Slider` | `label` (admite `$...$`), `value`, `min`, `max`, `step`, `onChange`, `format`, `color` | Parámetro continuo. Usa `color` si el parámetro "pertenece" a un objeto coloreado. |
| `Toggle` | `label`, `checked`, `onChange`, `disabled?` | Mostrar u ocultar capas. |
| `Segmented` | `label`, `options: {value,label}[]`, `value`, `onChange` | Elegir entre 2 a 4 modos. |
| `Select` | igual que Segmented | Más de 4 opciones. |
| `Button` | `onClick`, `variant: 'default' \| 'primary'` | Acciones (nuevas muestras, paso). |
| `ControlGroup` | `title` | Agrupa controles relacionados. |
| `Readout` | `label`, `value`, `tex?`, `color?`, `emphasis?` | Lectura numérica en vivo. |
| `LiveTex` | `tex`, `caption?` | Fórmula grande actualizada en vivo (por ejemplo, la matriz actual). |
| `Legend` | `items: {label, color, kind}[]` | Obligatoria con 2 o más series o capas. |
| `Callout` | `tone: 'info' \| 'good' \| 'warn'` | Mensaje de estado ("la matriz es singular"). Para matemáticas dentro, usa `<RichText text="..."/>`. |
| `MatrixInput` | `value: number[][]`, `onChange?`, `columnColors?`, `step`, `name` | Matriz editable (se escribe o se arrastra el número). Sin `onChange` es de solo lectura. |
| `texMatrix(m, digits)`, `texVector(v)` | | Cadena LaTeX para `LiveTex`. |
| `Tex`, `RichText` | | KaTeX en React; `RichText` mezcla texto con `$...$`, `` `código` ``, `**negrita**`. |

## Plano 2D: `Plot` y primitivas

`<Plot x={[-5,5]} y={[-4,4]} equal grid axes ticks xLabel yLabel zoomable onClick onHover>`: plano cartesiano SVG. Los hijos usan coordenadas matemáticas. `equal` (por defecto `true`) mantiene la escala 1:1; para gráficos de funciones con rangos distintos usa `equal={false}` y `aspect` o `height`.

| Primitiva | Props | Nota |
|---|---|---|
| `Arrow` | `from?`, `to`, `color`, `width`, `dashed`, `label` (TeX), `labelOffset` | Vector. |
| `DraggableVector` | `value`, `onChange`, `origin?`, `color`, `label`, `snap`, `constrain`, `name` | Vector con asa en la punta. |
| `Draggable` | `value`, `onChange`, `color`, `r`, `label`, `snap`, `constrain`, `name` | Punto arrastrable (ratón, táctil, flechas del teclado; Mayús = paso fino). |
| `PointMark` | `at`, `color`, `r`, `label`, `hollow` | Punto fijo. |
| `Segment`, `InfiniteLine` | `from/to` o `point/direction` | Segmento o recta. |
| `Curve` | `points`, `closed`, `fill` | Polilínea (los `NaN` cortan el trazo). |
| `FunctionGraph` | `f`, `domain?`, `samples` | $y = f(x)$; corta asíntotas. |
| `Parametric` | `f: t => [x,y]`, `t: [a,b]` | Curvas paramétricas. |
| `Polygon` | `points`, `fill`, `fillOpacity`, `stroke` | Regiones. |
| `Region` | `f`, `g?`, `a`, `b` | Área entre curvas (integrales). |
| `TransformedGrid` | `matrix`, `step`, `extent`, `color`, `opacity` | Imagen de la cuadrícula bajo una matriz 2x2. |
| `VectorField` | `f`, `step`, `scale`, `normalize` | Campos vectoriales, EDOs, gradientes. |
| `Contours` | `f(x,y)`, `levels`, `color` (o función por nivel), `fillRamp?` | Curvas de nivel (d3-contour). |
| `HeatmapImage` | `f(x,y)`, `color(v)`, `resolution` | Mapa de calor continuo. |
| `Label` | `at`, `tex` o `text`, `offset` | Etiqueta HTML/KaTeX anclada a un punto. |
| `usePlot()` | | Escalas `sx`, `sy`, `invert`, dominio: para primitivas propias en SVG. |

## Animación

| Herramienta | Uso |
|---|---|
| `useStepper(total, {interval, loop, autoplay, startAtEnd})` + `<Player stepper label>` | Algoritmos paso a paso (iteraciones, recorridos de grafos, épocas). |
| `useAnimationFrame((t, dt) => ..., running)` | Simulaciones continuas (física, procesos estocásticos). |
| `useTween(target, ms)` | Transición suave entre estados (por ejemplo `lerpMat2(identity2(), A, t)`). |

## Gráficos de datos (`Charts`)

| Componente | Props | Nota |
|---|---|---|
| `LineChart` | `series: {name, points, color?, dashed?, band?, smooth?}[]`, `x`, `y` (`{label, domain, log, format}`), `height`, `marker`, `hover` | Curvas de pérdida, trayectorias, convergencia. Tooltip y leyenda automáticos. |
| `Histogram` | `values`, `bins`, `domain`, `density`, `overlay: {f, name}`, `name` | Comparar muestras con una densidad teórica. |
| `ScatterPlot` | `points: {x, y, group?, label?}[]`, `groups` | Máximo 3 grupos de color. |
| `BarChart` | `data: {label, value}[]`, `highlight` | Una sola serie, color único. |

## 3D (`@/widgets/kit/Scene3D`)

`<Scene3D height extent camera grid axes autoRotate>` con eje $z$ hacia arriba y órbita con el ratón. Hijos: `Surface` ($z = f(x,y)$ coloreada por altura), `Arrow3D`, `Points3D`, `Curve3D`, `PlaneSpan`, `Label3D`. Los colores en 3D deben ser valores resueltos: `const t = useThemeTokens(); <Arrow3D color={t.viz[0]} />`. Usa 3D solo cuando enseñe algo que el 2D no puede.

## Utilidades numéricas (`math.ts`)

`Vec2`, `Mat2`, `add2`, `sub2`, `scale2`, `dot2`, `norm2`, `cross2`, `matVec2`, `matMul2`, `det2`, `inv2`, `transpose2`, `rotation2`, `identity2`, `lerpMat2`, `eig2`, `svd2`, `linspace`, `range`, `clamp`, `lerp`, `rng(seed)` (con `uniform`, `normal`, `int`), `fmt(x, digits)`, `texNum`.

## SVG propio y formato (`layout.ts`, `format.ts`)

Para widgets que dibujan su propio SVG (diagramas, líneas de tiempo, árboles) en lugar de `Plot` o `Charts`. No los copies en el `lib.ts` de la lección: impórtalos del kit.

- `const [ref, w] = useWidth<HTMLDivElement>(initial?, min?)`: ancho del contenedor (ref de callback, mide al montar, en el siguiente fotograma y con `ResizeObserver`). `<div ref={ref}><svg width={w} …/></div>`.
- `useNarrow(query?)`: `true` en pantallas de 560 px o menos (para reordenar o abreviar etiquetas).
- `r2(x)`: redondeo a centésimas para coordenadas de SVG (regla 10).
- `num(x, digits)` (signo menos tipográfico, sin «−0»), `pct(fracción)`, `fmtTime(segundos)` (ns, µs, ms, s), `fmtBytes(b)` (B, KiB, MiB, GiB), `fmtCount(n)` (k, M, B).

## Reglas para escribir un widget

1. Un fichero por interactivo: `src/widgets/<mNN>/<lNN>/<NombreEnPascal>.tsx`, export default, con un comentario JSDoc que diga qué enseña.
2. Colores solo con tokens (`var(--viz-*)`, `ROLE.*`); en canvas/3D con `useThemeTokens()`.
3. Estado inicial pedagógico: lo primero que se ve ya cuenta algo. Botón "Restablecer" (`onReset`) cuando haya estado manipulable.
4. `hint` breve que diga qué hacer; lecturas en vivo de las cantidades que importan.
5. Sin red, sin dependencias nuevas sin justificarlo, sin `Math.random()` (usa `rng`).
6. Rendimiento: nada de cálculos de más de ~10 ms por interacción; memoiza con `useMemo`.
7. Debe verse bien a 360px y en tema oscuro.
8. Se usa desde la lección dentro de una `<Figure title interactive caption>` con `client:visible`.
9. En rejillas CSS propias usa columnas `minmax(0, 1fr)` (no `1fr`) y `min-width: 0` en los hijos: si no, un `Plot` o un gráfico no puede encogerse al pasar a una columna en móvil.
10. Redondea a centésimas las coordenadas de SVG que calcules a mano (`Math.round(x * 100) / 100`): servidor y navegador pueden diferir en el último decimal y React avisaría de un fallo de hidratación.
11. Texto pequeño (etiquetas, marcas como «optimal», lecturas) en `--ink`, `--ink-2` o `--viz-text`, con una muestra de color al lado si hace falta identificar la serie. Los colores `--viz-*` son para marcas (líneas, puntos, áreas): algunos, como `--viz-6` en oscuro, no llegan a 4,5:1 sobre el fondo para texto de 12 px.
12. En estilos en línea no mezcles una propiedad abreviada (`font`, `border`, `margin`) con sus propiedades largas (`fontWeight`, `borderColor`) en el mismo elemento: React avisa en consola al volver a renderizar. Usa solo las largas.
13. Una simulación caótica (entrenamiento con learning rate alto, sistemas dinámicos) puede dar resultados distintos en Node y en cada navegador por diferencias mínimas de `Math.exp`, `Math.log` o `Math.sin`. El texto no debe citar cifras exactas de esas ejecuciones, solo su comportamiento.
