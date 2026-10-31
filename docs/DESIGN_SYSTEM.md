# Sistema de diseño de Oryon Learn

La identidad visual sigue el **Oryon Design Kit 1.3** (familia Oryon y Oryon Flow): azul #1478D5, offblack #141314 y blanco; Inter Tight en titulares de peso moderado, Inter en la interfaz y JetBrains Mono en etiquetas y datos; mucho aire, líneas finas y la onda de partículas de Flow como firma. Para la lectura de las lecciones se mantienen las referencias de Distill.pub (tipografía de lectura, figuras integradas en el texto, notas al margen) y Brilliant (interactividad inmediata, ejercicios con respuesta instantánea). El listón: cada pantalla debería poder publicarse tal cual.

## Identidad

- **Firma:** Oryon Learn, construida como Oryon Flow: firma Oryon original (isotipo y letras sin modificar) y la palabra de producto LEARN en azul con la geometría de FLOW (L de FLOW, E derivada de la F con su corte en ángulo, A nueva con el grosor y los remates de la W, R y N de Oryon). La geometría vive en `src/lib/brand/oryon-learn.ts`; `node scripts/brand/build-oryon-learn.mjs` regenera los SVG y PNG de `public/brand/oryon-learn` (horizontal y compacta en offblack y azul, blanco y azul, offblack, blanco y azul) y el favicon.
- **Cabecera:** la firma horizontal; en pantallas estrechas, solo el isotipo.
- **Onda de partículas:** `src/components/brand/ParticleWave.astro` monta `src/lib/brand/flow-hero.js` (copia del kit, con el tema «sistema» de esta web). Se usa en la portada, desvanecida hacia el texto para no restarle lectura. Respeta prefers-reduced-motion.
- **Un solo azul:** los bloques del temario ya no tienen color propio; el azul marca lo que importa (acción principal, proyectos, lo que necesita un módulo en el mapa, tu progreso).
- **Contraste:** el azul de marca (`--brand`, 4,49:1 sobre blanco) es para superficies, trazos, puntos y botones. El texto pequeño en azul (etiquetas, números de etapa, códigos de proyecto) usa `--accent`, el azul oscuro del kit (6:1 sobre blanco y azul claro 7,4:1 en oscuro).
- **Estado del contenido:** durante el desarrollo la web muestra qué está disponible, en parte o en preparación (portada, mapa, módulo, ruta y lecciones sin texto); cuando el temario esté completo todo aparecerá como disponible. Los textos del temario sí hablan como si estuviera completo y le hablan al lector de tú, nunca de «el usuario».
- **Una sola forma de ordenar:** las etapas del itinerario (portada, mapa, migas, progreso). Los bloques I a VII quedan solo como dato interno; los números de módulo son identificadores fijos (los usan las URL, las referencias entre lecciones y el progreso guardado) y no siguen el orden de estudio.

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
| Marca | `--brand` (#1478D5), `--brand-dark`, `--brand-deep`, `--brand-light`, `--brand-soft` |
| Acento de interfaz | `--accent` (azul oscuro, legible en texto pequeño), `--accent-hover`, `--accent-soft` |
| Categórica (identidad) | `--viz-1` a `--viz-8` (azul, naranja, aguamarina, amarillo, magenta, verde, violeta, rojo) |
| Secuencial (magnitud) | `--seq-100` a `--seq-700` (azul) |
| Divergente (signo) | `--div-neg` (azul), `--div-mid` (gris), `--div-pos` (rojo) |
| Estado | `--status-good`, `--status-warning`, `--status-serious`, `--status-critical`, `--success-ink`, `--danger-ink` |
| Sintaxis | `--syn-*` |
| Tipografía | `--font-display` (titulares), `--font-sans` (interfaz y figuras), `--font-prose` (lectura de lecciones), `--font-serif`, `--font-mono` (código y etiquetas), `--weight-display`, `--weight-heading` |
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

- Titulares: Inter Tight, peso 450 en títulos de página (los da `h1` por defecto) y 500 a 560 en los de sección.
- Interfaz, entradillas, figuras y ejercicios: Inter.
- Texto de lectura de las lecciones: `--font-prose`, hoy Source Serif 4 a 19px con interlineado 1.72 y medida de 42rem (casa con KaTeX en textos largos). Cambiar ese token a `var(--font-sans)` pasa todas las lecciones a Inter.
- Etiquetas técnicas (`.eyebrow`), números y datos: JetBrains Mono en mayúsculas espaciadas.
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

## Portada, itinerario y mapa

- **Página de módulo:** misma estructura que la explicación del mapa: título y pregunta central; cifras (lecciones, duración, conceptos, hechas por ti) con empezar o continuar, ver en el mapa y qué me falta; dónde encaja (solo prerrequisitos directos); de qué va y para qué te sirve; lecciones en filas compactas; proyecto final; diagnóstico y referencias.
- **Itinerario:** `src/data/itinerary.ts` define las etapas; `src/lib/itinerary.ts` intercala cada proyecto justo después del último módulo que necesita y calcula los prerrequisitos directos entre módulos. Lo usan la portada, el mapa y la miga de pan de cada módulo.
- **Portada:** breve. Arriba, la onda de partículas, un titular corto, una línea de apoyo y la acción principal («Empezar el itinerario» o «Continuar»). Debajo, qué es, qué podrás hacer sin ayuda al terminar (cada punto enlaza a sus proyectos), cómo se aprende y el itinerario como índice: número, título, tamaño, estado (disponible, cuántas listas, en preparación) y tu progreso.
- **Mapa:** una columna por etapa con nombres cortos de una línea (`SHORT_TITLES` en `src/data/itinerary.ts`; el título completo va en la ficha). En reposo, una sola línea recorre el itinerario en orden, con partículas que avanzan por ella y en azul el tramo completado. Al señalar un módulo aparecen solo sus dependencias directas, por encima de todo y con un halo del color del fondo (azul lo que necesita, tinta lo que abre), y se tiñen sus antecesores y sucesores. En un ordenador el mapa entero cabe en la ventana, con la leyenda en el hueco libre de abajo a la izquierda. Al pulsar un módulo, su explicación aparece debajo del mapa, a todo el ancho, y la página baja hasta ella. Va de lo esencial a lo detallado: título y pregunta central, cuatro cifras (lecciones, duración, disponibles, hechas por ti) con la acción de empezar o continuar; dónde encaja (lo que necesita, el módulo y lo que abre, navegables); de qué va y para qué sirve (recortados, con «Leer más»); sus lecciones en columnas y su proyecto final. Se cierra con Esc, con la X o pulsando en vacío, y vuelve al mapa. En pantallas estrechas el mapa se desplaza en horizontal. La ruta hacia un objetivo se dibuja sobre el mismo mapa.
