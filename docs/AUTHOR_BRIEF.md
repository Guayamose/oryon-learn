# Ficha del autor de lecciones (resumen operativo)

Resumen de todo lo que necesitas para escribir una lección de Atlas. Las guías completas (`docs/CONTENT_GUIDE.md`, `docs/WIDGET_KIT.md`, `docs/DESIGN_SYSTEM.md`) están para consultar un detalle concreto, no para leerlas enteras.

## Referencias: imítalas

Lecciones terminadas que fijan el listón (estructura, densidad, tono, interactivos, ejercicios):

- `src/content/lessons/m02/l03-transformaciones-lineales.mdx` con sus widgets en `src/widgets/m02/l03/` (en particular `GridTransformer.tsx` y `DerivativeMatrix.tsx`).
- `src/content/lessons/m02/l10-autovalores-autovectores.mdx` con `src/widgets/m02/l10/` (en particular `EigenHunt.tsx`).

Lee una de las dos lecciones entera y dos widgets antes de empezar. Copia sus patrones; no hace falta reinventar nada.

## Lector y listón

Un único usuario técnico con base universitaria sólida que quiere nivel especialista y construir cosas reales (su GPT, AlphaZero, quant, investigación). Profundidad de especialista, rigor total (hipótesis completas, demostraciones de verdad), intuición visual primero, código desde cero y luego librerías. Calidad de publicación al nivel de Distill.pub y Brilliant. Nada de relleno ni afirmaciones sin comprobar.

## Ficheros

- MDX: `src/content/lessons/<mNN>/l<NN>-<slug>.mdx` con frontmatter `lesson: <id>` y `status: revision`. Empieza directamente por el primer `##`: el título, el resumen, los objetivos, los prerrequisitos y las fuentes los pone la página desde el JSON del módulo.
- Widgets: `src/widgets/<mNN>/l<NN>/<Nombre>.tsx` (uno por interactivo) y `lib.ts` si hace falta. Nada fuera de esas rutas.

## Estructura habitual

Motivación (problema real), intuición con el primer interactivo pronto, definiciones y resultados (`<Definition>`, `<Theorem>`, `<Proof>`), más interactivos de descubrimiento, implementación desde cero (celdas), versión con librerías, errores típicos (`<Warning>`), ejercicios, resumen con `<KeyIdea>`. Entre 3000 y 6000 palabras de prosa.

## Reglas que el comprobador hace cumplir

1. Cada concepto del diseño marcado exactamente una vez con `<Concept id="mNN.x">texto</Concept>` donde se define.
2. Prerrequisitos de otras lecciones con `<Ref to="mNN.concepto">texto</Ref>` (o `to="mNN-lNN"`).
3. Dentro de `{...}`, toda cadena con `\` va en `String.raw`: `options={[String.raw`$\mat{A}$`, "texto"]}`. Los atributos con comillas normales (`question="... $\vb{x}$ ..."`) sí conservan las barras.
4. Interactivos: `import X from '@/widgets/mNN/lNN/X';` tras el frontmatter y `<Figure title="..." interactive caption="..."><X client:visible /></Figure>`.
5. Celdas: ```` ```python run title="..." ```` (navegador, Pyodide) o `run runtime=local` (PyTorch/GPU). Se ejecutan en orden en **Pyodide real** (sin BLAS, un hilo, reloj grueso): cada celda menos de 5 s; las afirmaciones de rendimiento deben ser ciertas allí. Los `import` de nivel superior de cada celda se hacen por adelantado (en el navegador, cuando la celda se acerca a la pantalla; en el comprobador, antes de medir): importar sympy o matplotlib no cuenta en esos 5 s, así que no hace falta repartir las importaciones en celdas aparte.
6. Ejercicios con `id` único: `Quiz` (con `optionNotes` por opción), `NumericExercise` (respuesta verificada con Python), `CodeExercise` (la solución pasa los tests `test_*` y el código inicial no), `ProofExercise` (distractores plausibles con nota), `Derivation`.
7. Prohibido el guion largo y el semilargo (— –).
8. Nunca edites LaTeX con la shell (sed, heredoc, echo): solo con las herramientas de edición de ficheros.

## Widgets (kit en `@/widgets/kit`)

- `Widget` (marco con `controls`, `readouts`, `hint`, `onReset`), `Plot` con `Arrow`, `DraggableVector`, `Draggable`, `FunctionGraph`, `Curve`, `Polygon`, `TransformedGrid`, `Contours`, `Label`; `Slider`, `Toggle`, `Segmented`, `Readout`, `LiveTex`, `Legend`, `MatrixInput`; `useStepper` + `Player`; `LineChart`, `Histogram`, `ScatterPlot`; 3D en `@/widgets/kit/Scene3D`.
- Colores solo con tokens: `var(--viz-1..8)` y `ROLE` (e₁ naranja `--viz-2`, e₂ aguamarina `--viz-3`, vector principal azul `--viz-1`). En canvas o 3D, `useThemeTokens()`.
- Estado inicial que ya enseña algo, lecturas en vivo de lo que importa, `hint` breve, botón Restablecer.
- Rejillas propias con columnas `minmax(0, 1fr)` y `min-width: 0` (si no, no encogen en móvil). Coordenadas SVG calculadas a mano redondeadas a centésimas (evita avisos de hidratación).
- Aleatoriedad con `rng(seed)`. Debe verse bien en oscuro y a 390 px.

## Comprobación (obligatoria, y sé eficiente)

```
node scripts/qa/check-lesson.mjs <id>            # añade --local si hay celdas runtime=local
node scripts/qa/check-lesson.mjs <id> --no-shots --show-output   # imprime lo que calcula cada celda
node scripts/qa/shot.mjs <ruta> --selector "figure.interactive >> nth=K" [--theme dark] [--width 390 --height 844]
```

Hasta 0 errores. El comprobador también falla si el HTML sale cortado (un widget que lanza en SSR) y guarda la salida de cada celda en `.reports/check/<id>.json`: úsala para cuadrar las cifras del texto con lo que calculan las celdas, sin ejecutores propios. Las celdas viven en un módulo `__main__` real, como en Jupyter: `pickle` de clases definidas en una celda e `inspect.getsource` de funciones y métodos funcionan (de una clase entera, no: Python busca las clases en el fichero del módulo).

Celdas locales en Windows: al escribir ficheros de texto pasa siempre `encoding="utf-8"` (con acentos, `Path.write_text` sin él rompe el módulo), y a un subproceso de Python dale `PYTHONUTF8=1` en el entorno para que imprima acentos. Revisa cada figura de cerca una vez terminada (claro, oscuro, 390 px), no en cada pequeño cambio. Verifica con `.venv\Scripts\python.exe` las respuestas numéricas y las cifras del texto.
