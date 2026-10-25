# Sistema de diseño de Atlas

Referencias: Distill.pub (tipografía de lectura, figuras integradas en el texto, notas al margen) y Brilliant (interactividad inmediata, ejercicios con respuesta instantánea, claridad visual). El listón: cada pantalla debería poder publicarse tal cual.

## Principios

1. **El contenido manda.** Nada decorativo: cada color, línea o animación codifica algo.
2. **Primero la intuición visual, luego la fórmula.** Una figura buena ahorra tres párrafos.
3. **Manipular para entender.** Si un parámetro importa, el lector debe poder moverlo y ver el efecto al instante.
4. **Silencio visual.** Rejillas y ejes recesivos, marcas finas, mucho aire. Lo único "ruidoso" son los datos y el objeto que se estudia.
5. **Claro y oscuro de primera clase.** Todo se diseña y se comprueba en ambos temas.

## Tokens (src/styles/tokens.css)

Nunca escribas colores hexadecimales en componentes, widgets ni MDX. Usa tokens:

| Grupo | Tokens |
|---|---|
| Superficies | `--bg`, `--surface`, `--surface-2`, `--surface-3`, `--surface-sunken`, `--viz-surface` |
| Tinta | `--ink`, `--ink-2`, `--ink-3`, `--ink-muted` |
| Líneas | `--line`, `--line-strong`, `--viz-grid`, `--viz-axis` |
| Acento de interfaz | `--accent`, `--accent-hover`, `--accent-soft` |
| Categórica (identidad) | `--viz-1` a `--viz-8` (azul, naranja, aguamarina, amarillo, magenta, verde, violeta, rojo) |
| Secuencial (magnitud) | `--seq-100` a `--seq-700` (azul) |
| Divergente (signo) | `--div-neg` (azul), `--div-mid` (gris), `--div-pos` (rojo) |
| Estado | `--status-good`, `--status-warning`, `--status-serious`, `--status-critical`, `--success-ink`, `--danger-ink` |
| Sintaxis | `--syn-*` |
| Tipografía | `--font-serif` (lectura), `--font-sans` (interfaz y figuras), `--font-mono` (código) |
| Espaciado | `--s-1` (4px) a `--s-24` |
| Radios | `--r-xs` a `--r-xl` |
| Movimiento | `--dur-1..4`, `--ease-out`, `--ease-spring` (se anulan con prefers-reduced-motion) |

En canvas o WebGL, que no entienden `var()`, usa `useThemeTokens()` del kit.

## Color en visualizaciones (método dataviz, obligatorio)

- **Categórica** = identidad. Se asigna en orden fijo (`--viz-1`, `--viz-2`, ...), nunca cíclico. Más de 8 series es un error de diseño: agrupa en "otros" o usa pequeños múltiplos. En dispersión (cualquier par de colores puede tocarse) máximo 3 grupos.
- **Secuencial** = magnitud: un solo tono de claro a oscuro (`--seq-*`). Nunca arcoíris.
- **Divergente** = signo respecto a una referencia: azul y rojo con gris neutro en el centro.
- **Estado** solo cuando el color significa bien/mal, y siempre con icono y texto.
- El texto nunca lleva el color de la serie: etiquetas y valores en tinta (`--ink`, `--ink-2`), con una marca de color al lado.
- Leyenda siempre que haya 2 o más series; etiquetas directas con moderación.
- Un solo eje vertical por gráfico (nada de doble eje).
- Marcas: líneas de 2px, puntos de radio ≥ 4 con anillo de 2px del color de la superficie, áreas al ~10-15% de opacidad, barras ≤ 24px con esquina redondeada de 4px en el extremo de datos, rejilla de 1px sólida.

## Tipografía

- Texto de lectura: Source Serif 4, 19px, interlineado 1.72, medida de 42rem.
- Títulos, interfaz, figuras y ejercicios: Inter.
- Código: JetBrains Mono.
- Matemáticas: KaTeX (con las macros de `docs/NOTATION.md`).

## Composición de una lección

- Columna de texto de 42rem; a la derecha, columna de margen de 15rem para `<MarginNote>`.
- Las figuras e interactivos son "wide" por defecto: ocupan texto + margen.
- En pantallas estrechas el margen se integra en el texto y la barra lateral pasa a un panel.

## Interactivos

- Marco común (`<Widget>`): lienzo + panel de controles (lateral o inferior) + lecturas en vivo + pie con ayuda y "Restablecer".
- Controles con etiquetas que nombran el símbolo matemático ("Tasa de aprendizaje $\eta$").
- Respuesta inmediata (sin botón "calcular") salvo cálculos costosos.
- Accesibles por teclado: los puntos arrastrables aceptan flechas; los controles son nativos.
- Funcionan desde 360px de ancho.
- Deterministas: aleatoriedad con semilla (`rng(seed)`), con botón "Nuevas muestras" si procede.

## Movimiento

Animaciones cortas (120 a 520 ms) con `--ease-out`. Las transiciones de estado matemático (por ejemplo, aplicar una matriz) se animan con `useTween` para que el ojo siga la transformación. Nada se mueve solo indefinidamente salvo simulaciones que el usuario ha puesto en marcha.
