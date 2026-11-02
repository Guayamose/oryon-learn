# Hoja de ruta de Oryon Learn (antes Atlas)

Estado vivo del proyecto. Se actualiza al cerrar cada hito. Si una sesión se corta, se retoma desde aquí.

## Decisiones fijas

- Plataforma personal (un usuario), en local y, en el futuro, desplegable en Google Cloud (no desplegar sin pedirlo).
- Sin servicios de pago dentro de la app.
- Stack: Astro 7 + React 19 + MDX + KaTeX + Pyodide (navegador) + Jupyter local (GPU) + D3 + three.js.
- Commits locales con la identidad del usuario, sin coautoría.
- Identidad visual: Oryon Learn, con el Oryon Design Kit (ver docs/DESIGN_SYSTEM.md).

## Fases

| Fase | Contenido | Estado |
|---|---|---|
| 0 | Plataforma: diseño, lecciones MDX, Python en navegador y GPU local, ejercicios, progreso, buscador | hecho |
| 0b | Kit de interactivos y guías (contenido, notación, diseño, kit) y comprobador de lecciones | hecho |
| 1 | Diseño del temario completo (m00 a m31 + proyectos) | hecho: 46 módulos (32 + 14 proyectos), 969 lecciones |
| 1b | Resolución de prerrequisitos entre módulos (requiresExternal a ids), grafo sin ciclos | hecho: 5162 conceptos, grafo acíclico |
| 2 | Páginas de la app: grafo de conceptos, progreso (exportar e importar), laboratorio, glosario, notación | hecho |
| 3 | Módulo piloto m02 Álgebra lineal completo (25 lecciones) con revisión adversarial | hecho: 25 de 25 |
| 4 | Resto de módulos en orden de dependencias: m00, m01, m03 a m09, después bloques II a VII y proyectos | en curso: m00 11 de 24 completas |
| 5 | Pruebas de extremo a extremo, rendimiento, accesibilidad y preparación del despliegue (sin desplegar) | pendiente |

## Proceso de producción de una lección

1. Autor (esfuerzo alto): escribe el MDX y los widgets siguiendo `docs/CONTENT_GUIDE.md`; `node scripts/qa/check-lesson.mjs <id>` sin errores; revisa capturas.
2. Revisor independiente (esfuerzo alto): comprueba matemáticas (recalculando con Python), pedagogía y cobertura, y calidad visual; corrige él mismo y vuelve a comprobar.
3. `status: completa` cuando todo pasa.

Decisión del usuario (2026-10-26): de tres revisiones a un revisor que corrige, para reducir el coste por lección de unos 1,5 M a unos 0,8 a 0,9 M de tokens. Las lecciones m02-l01 a l03 se hicieron con tres revisiones.

## Estado al pausar (2026-10-27 16:10)

Pausa pedida por el usuario para apagar el ordenador. Flujos y bucle detenidos; borradores de Claude guardados en git.

- 65 lecciones completas: m02 (25), m00 (24), m01 l01 a l12, p14 l01 y l02.
- m01 l13 a l16: el autor terminó; falta el revisor. Al reanudar, lanzarlas con `skipAuthor: true`.
- m01-l17: el autor no terminó; al reanudar va con autor (continúa desde su borrador).
- Codex (sin commit, en disco): p14 l03, l04 y l05 escritas por Codex y pendientes de la revisión cruzada de Opus (la de l03 se cortó a mitad); Codex seguía con p14-l06.

## Cómo pausar y reanudar

- Pausar: pedir a Claude que pare. Claude detiene el flujo y el bucle, guarda en git los borradores y las lecciones completas y apaga el servidor y el laboratorio.
- Reanudar: decir a Claude «continúa». Claude arranca `npm run dev` y `npm run lab`, lanza el siguiente lote con `node scripts/production/next-batch.mjs` (las lecciones en `revision` cuyo autor ya terminó van con `skipAuthor: true`, directas al revisor) y reactiva el bucle.

## Política de modelos

**Política mixta** (decisión del usuario, 2026-10-28, para subir el ritmo): Sonnet escribe las lecciones de nivel repaso y núcleo; Opus escribe las avanzadas y de investigación y revisa todas. Es el comportamiento por defecto de `next-batch.mjs` (con `--opus`, todos los autores con Opus). Antes (2026-10-26 17:40) se usaba Opus para todo. La prueba A/B mostró que los borradores de Sonnet (m02-l23 y l24) llegan con más problemas (16 y 12 frente a 9,9 de media con Opus), pero el revisor Opus los deja al mismo nivel. El revisor no se suprime: en unas 20 de 26 lecciones de autor Opus encontró errores reales (enunciados matemáticos falsos, hipótesis que faltaban, datos erróneos, interactivos que contradecían el texto, ejercicios con la respuesta adelantada).

## Bucle de producción (autónomo)

Cada ciclo del bucle hace lo siguiente:

1. `node scripts/production/next-batch.mjs --status` para ver el estado.
2. Si hay un flujo de producción en marcha, esperar a que termine.
3. Si ha terminado: `node scripts/qa/check-all.mjs <módulo>` para confirmar 0 errores; commit de las lecciones `completa` y sus widgets (con la identidad del usuario, sin coautoría).
4. Si se cortó por el límite de uso del plan: el mensaje del fallo indica la hora de reinicio («resets 9:50am»). Programar el despertar para esa hora exacta (encadenando esperas de hasta 1 h) y reanudar el mismo flujo (`resumeFromRunId`). Los autores continúan desde sus borradores. Mantener al mínimo el consumo propio del bucle para no gastar la ventana.
5. Lanzar el siguiente lote (decisión del usuario, 2026-10-28: subir el ritmo; dos lotes de Claude en paralelo mientras no se toque el límite del plan, el segundo con `--skip 6` para no coger las lecciones del primero): `node scripts/production/next-batch.mjs` da los args (cada lección admite `authorModel`, por ejemplo `sonnet`); el flujo es `scripts/production/lesson-production-fast.workflow.js` (autor y un revisor independiente que corrige). El flujo de tres revisiones (`lesson-production.workflow.js`) queda para lecciones que lo necesiten.
6. Actualizar el registro de esta hoja de ruta.
7. Lecciones de Codex (módulos de `scripts/production/claims.json`): decisión del usuario (2026-10-28): **cada sesión de Codex se autorrevisa y Claude no revisa sus lecciones**, para centrar la cuota en las suyas. Las que estén en `completa` y sin commit: `check-lesson <id> --no-shots --no-python` (sin gasto de modelo) y, con 0 errores, commit indicando que son de Codex. Si alguna vez se quiere una revisión cruzada, el mecanismo sigue disponible: ids en el campo `review` de `claims.json` y args con `next-batch.mjs --ids <ids> --author-notes "..."`. El piloto (p14-l01) mostró que sin esa revisión no llegan al listón. Leer `.reports/codex/log.md` y `.reports/codex/kit-issues.md` y atender lo que afecte al kit.

## Trabajo en paralelo con Codex

Desde el 2026-11-01, tres hilos de Codex, uno por área: Deep Learning (codex1), Procesos estocásticos, cuant y causalidad (codex2) y Grandes modelos, agentes y refuerzo (codex3); Claude hace Matemáticas, Machine Learning y los proyectos finales. Los hilos leen solos `AGENTS.md` (antes `docs/CODEX.md`): hacen sus lecciones en orden, con autor y revisión, sin git. El reparto está en `scripts/production/claims.json`; Claude nunca toca esas áreas, hace los commits de todos y revisa algunas lecciones de cada tema que terminen. Todo lo que usa la GPU pasa por `scripts/qa/gpu_run.py` (un proceso a la vez, corte a 5 GB de RAM, 45 min o menos de 1,5 GB libres en el equipo); `check-lesson.mjs --local` ya lo usa. El servidor de desarrollo es compartido: antes de arrancarlo, comprobar si ya responde.

## Cómo arrancar

```
npm install
npm run setup:pyodide      # una vez: Python del navegador sin conexión
npm run dev                # http://localhost:4321
npm run lab                # opcional: laboratorio local con GPU (abre el enlace que imprime)
```

## Registro

- 2026-10-25: plataforma base, kit de interactivos, guías, comprobador. Diseño del temario interrumpido por límite de sesión del plan y relanzado a las 14:00.
- 2026-10-25 14:45: segundo corte por límite de sesión del plan (reinicio 18:50). Relanzado a las 20:41: lecciones piloto m02-l01 a l03 continúan desde sus borradores.
- 2026-10-26 01:00: piloto l01 a l03 completo (45 a 58 correcciones por lección). QA con Pyodide real. Lote l04 a l09 lanzado. Coste medido: unos 1,5 M de tokens por lección.
- 2026-10-26 05:05: proceso de producción cambiado a autor + un revisor que corrige. Lote m02 l04 a l09 relanzado con el nuevo proceso.
- 2026-10-26 05:45: m02-l04 a l09 completas con el proceso rápido (0 errores). Lote l10 a l15 lanzado.
- 2026-10-26 07:05: m02-l10 a l15 completas. Coste real del proceso rápido: unos 0,55 M de tokens por lección escrita desde cero. Lote l16 a l21 lanzado.
- 2026-10-26 13:40: corte de 08:03 a 13:40 sin reanudar (el bucle comparte cuota). Mejoras: ficha docs/AUTHOR_BRIEF.md con lecciones de referencia, despertar a la hora exacta de reinicio, prueba A/B de autor Sonnet con revisor Opus en m02-l23 y l24. Decisión del usuario: sin límite de interactivos ni ejercicios.
- 2026-10-26 14:55: pausa por apagado. m02 l01 a l22 completas; l23 a l25 y m00 l01 a l06 en revisión. Prueba A/B (Sonnet en l23 y l24) pendiente de evaluar.
- 2026-10-26 17:30: m02 completo (25 de 25) y m00 l01 a l06 completas: 31 lecciones. Prueba A/B evaluada; política mixta Sonnet (repaso y núcleo) y Opus (avanzadas) con revisor Opus. Precarga de paquetes en Pyodide al acercarse a una celda.
- 2026-10-26 17:40: decisión del usuario: Opus como autor y revisor. El lote m00 l07 a l12 (autores Sonnet en l08 a l12, revisor Opus) se deja terminar; los siguientes lotes, todo Opus.
- 2026-10-26 19:50: pausa por apagado. 36 lecciones completas (m02 entero y m00 11 de 24); m00-l07 pendiente de revisión.
- 2026-10-27 05:50: reanudado. Lote m00-l07 (solo revisión) y l13 a l17 lanzado, todo Opus (run wf_fec39b43-e2e).
- 2026-10-27 07:30: m00-l07 y l13 a l17 completas (8 a 22 correcciones por lección): 42 lecciones. Lote l18 a l23 lanzado. Mejoras a partir de lo que reportaron los agentes: el comprobador detecta páginas cortadas por un fallo en SSR y guarda la salida de las celdas (--show-output); capturas con reintento ante recargas HMR y figuras altas bien medidas; Pyodide con un `__main__` real (pickle, inspect); `useWidth`, `useNarrow` y formato en el kit; código sin ligaduras.
- 2026-10-27 09:05: m00 l18 a l23 completas: 48 lecciones (m00 23 de 24). Lote m00-l24 y m01 l01 a l05 lanzado. En m00-l21 el clasificador de seguridad cortó al autor al escribir el interior de cargas pickle maliciosas; la lección se terminó con enfoque defensivo (weights_only, listas permitidas, safetensors) y el interactivo de opcodes quedó fuera del repositorio (copia en el scratchpad de la sesión). Desde ahora, el encargo pide enfoque defensivo en temas de seguridad.

- 2026-10-27 13:25: el lote m00-l24 y m01 l01 a l05 se cortó a las 09:30 por el límite de sesión (reinicio 10:40) y no se reanudó hasta las 13:25 (unas 2,5 h perdidas). Reanudado con resumeFromRunId; los autores continúan desde sus borradores.

- 2026-10-27 15:45: m00 completo (24) y m01 l01 a l11 completas. Codex en paralelo: piloto p14-l01 y l02, que la revisión cruzada de Opus juzgó claramente inferiores al listón tal como llegaron (prosa genérica, sin cifras del paper, interactivos sin modelo, un exponente inventado) y dejó completas con 11 y 16 correcciones. La revisión cruzada cuesta unos 0,15 M de tokens por lección, mucho menos que escribirla. 64 lecciones completas. Lote m01 l12 a l17 en marcha.

- 2026-10-27 23:20: reanudado. Lote m01 l13 a l16 (solo revisión), l17 y l18, y revisión cruzada de p14 l03 a l05 (Codex). Arreglado un choque: la revisión cruzada dejó p14-l03 en `revision` y Codex la volvió a coger; ahora las lecciones en revisión cruzada se excluyen con el campo `review` de `claims.json`.

- 2026-10-28 00:50: revisión cruzada de p14 l03 a l05 (Codex). l03 llegó al listón; l04 y l05 no: sus laboratorios no producían el resultado del diseño y la lección lo tapaba con un control sintético e interactivos con datos inventados. Opus rehízo los laboratorios con experimentos reales (unos 0,21 M de tokens por lección). Añadida a docs/CODEX.md una regla explícita contra datos inventados. Codex terminó p14 y sigue con p13.

- 2026-10-28 01:15: el usuario pide subir el ritmo como sea. Tres lotes de Claude en paralelo (m01 l19 a l22 con m03 l01 y l02; m03 l03 a l08; m03 l09 a l14, ya con autores Sonnet en repaso y núcleo), Codex en p13 y opción de más sesiones de Codex (codex2, codex3). Si se toca el límite del plan, volver a dos lotes.

- 2026-10-28 01:30: decisión del usuario: las lecciones de Codex se autorrevisan en su propia sesión y Claude deja de revisarlas (se termina solo la revisión ya en marcha de p14 l06 a l08). docs/CODEX.md refuerza la fase de revisor con comprobaciones contra datos inventados.

- 2026-10-28 04:45: error de reparto corregido. Codex cogía los proyectos desde el final y p10 y p11 dependen de p05 y p06 (el GPT propio) y p13 de p07 y p09, que no existían: codex3 y codex4 se quedaron atascados. Reasignados: codex3 a p06, codex4 a p05, codex a p07. p10, p11 y p13 quedan en `aparcados` (en claims.json) hasta que exista su base; entonces se asignan a mano a una sesión de Codex. Servidor de desarrollo en una ventana propia («Servidor Atlas (no cerrar)») para que no caiga con la sesión de Claude.

- 2026-10-28 13:45: 108 completas (commit de p05-l05 y p12-l05 de Codex). Las 30 lecciones de Codex en `revision` no son trabajo a medias: el log las marca BLOQUEADA, escritas y autorrevisadas pero sin el experimento largo que exige su listón (preentrenar el GPT de p06, DDPM con FID en p07, benchmark propio revisado en p05...); Codex no inventa resultados y pasa a la siguiente con `--skip`. Los hilos de Codex no escriben desde las 11:36 (codex1 y codex3 se cortaron a las 08:24 por «Selected model is at capacity»); siguen dos entrenamientos lanzados por ellos (p12-l06 y p09-l06). Había 4 servidores `astro dev` del mismo proyecto (puertos 4321 a 4324, abiertos por Codex hacia las 05:30): se pisaban la caché de contenido, servían lecciones antiguas sin figuras y ocupaban unos 7 GB. Se cerraron y queda uno solo en 4321 con salida en `.reports/dev.log`. Lanzado el lote de Claude m03-l15 a l20.

- 2026-10-28 15:10: pausa (el usuario apaga el ordenador). 120 completas. Criterio nuevo en docs/CODEX.md: los entrenamientos completos los hace el lector; el autor verifica el laboratorio con una ejecución corta (30 min de GPU como máximo) y no deja lecciones BLOQUEADA por eso. Commits: m03-l15, l16, l17 y l20; de Codex, p06-l02 a l05, l08 y l09 y p07-l01 y l02 (estaban bien, solo faltaba el entrenamiento largo; p06-l08 y l09 son cortas, unas 1.300 palabras, sin revisión de cobertura). Codex cerró sus hilos a las 14:35; se pararon sus entrenamientos de p09-l06 y p12-l06. Al reanudar:
  1. m03-l18 y l19 están en `revision` con el autor terminado: `next-batch.mjs` las da con `skipAuthor`.
  2. Las otras 18 BLOQUEADA de Codex necesitan un revisor de Claude antes de pasar a `completa`: tienen frases del proceso de producción en el texto («el entrenamiento sigue pendiente», OOM, GPU compartida) y p05-l02 a l04 dependen de scripts y datos de `.reports/codex/` (ignorado por git). Ids: p05-l02, l03, l04, l06, l07, l08, l09; p06-l06, l07; p07-l03 a l09; p08-l02, l03. Args con `next-batch.mjs --ids ...` añadiendo a mano en cada lección `authorNotes` (en PowerShell las comillas de `--author-notes` cortan el texto): quitar o reescribir para el lector toda frase del estado de producción; ninguna dependencia de `.reports/` (integrar el código como celda o escribir en un directorio del lector); sin entrenamientos largos ni descargas grandes al verificar; nunca inventar datos; revisión normal del listón; terminar en `completa`. Las de p05 llegaron a empezar la revisión y pueden tener cambios a medias en disco.
  3. Pendientes de Codex sin empezar o a medias: p08-l04 a l08, p09-l06 a l08, p12-l06 a l09 y los aparcados p10, p11 y p13.

- 2026-10-29 06:40: el 29/10 hacia las 06:05 el ordenador se colgó por lanzar dos lotes a la vez (14 agentes) con WSL ocupando 15 GB: la RAM se agotó y el pagefile llenó el disco. Desde entonces (decisión del usuario): **modo ligero**. Solo módulos de teoría, en orden desde m04, dejando para el final los que más usan GPU (m15 a m24). Nada de GPU: el usuario renderiza vídeo en ella y no puede caerse. Un solo lote cada vez: 4 lecciones si hay 8 GB de RAM disponibles o más, 2 entre 5 y 8, ninguno por debajo de 5 (esperar). (Antes 6 y 4; a las 10:05 un lote de 4 revisores con capturas bajó la RAM a 2,5 GB y hubo que pararlo.) Cada lección lleva en `authorNotes` las notas de MODO LIGERO (ver el lote m04-l01 a l04). Vigilante de RAM y disco activo durante cada lote; si la RAM baja de 3 GB o el disco de 20 GB, parar el lote. Se borraron las carpetas de trabajo de Codex de lecciones terminadas (16 GB). Quedan para más adelante, de uno en uno y con la máquina libre: repaso a fondo de p06-l02 a l05, l08 y l09 y p07-l01 y l02 (marcadas completas con una pasada rápida; p06-l02, p07-l01 y p07-l02 tienen cambios a medias sin commit) y las 6 de Codex a medias (p08-l04, p09-l06, p10-l02, p11-l01, p12-l06, p13-l01). 139 completas.

- 2026-10-29 14:45: m04 completo (24 lecciones, en modo ligero desde las 08:16; el revisor corrigió entre 5 y 27 fallos por lección). 163 completas. Se reinicia el servidor Astro entre lotes cuando pasa de 2 GB. Corregido el token inexistente --ink-1 en tres widgets de m03. Pendientes del kit señalados por los revisores: el Plot recorta las marcas y rótulos fuera del área interior (varias lecciones implementan su propio AxisTicks o Frame en lib.ts), ROLE.v y ROLE.w se confunden en oscuro, la regla de segmentedWrap en layout bottom descoloca rejillas propias, Select y Button no renderizan TeX, y shot.mjs no puede capturar estados que requieren interacción. Sigue m05.

- 2026-10-29 16:02: pausa pedida por el usuario. 167 completas (m00 a m04 completos, m05 l01 a l04). Lote m05-l05 a l08 parado a medias: los cuatro MDX están escritos en disco con status revision; el autor de l06 terminó (reanudar l06 con skipAuthor) y los de l05, l07 y l08 continúan desde su borrador. Servidor y laboratorio apagados. Al reanudar en modo ligero: arrancar servidor y laboratorio, comprobar RAM (4 lecciones con 8 GB o más, 2 entre 5 y 8), args con notes = MODO LIGERO (texto en el lote m04) y vigilante de RAM y disco.

- 2026-10-30 06:05: modo nocturno (el usuario ha cerrado todo y duerme; pidió máximo avance sin colgar el PC). WSL apagado y GPU libre: dos lotes de teoría de 4 a la vez sin GPU y un lote de proyectos de 2 con GPU (3 GB de VRAM y 30 min por lección). Primero el repaso a fondo de las 8 lecciones de Codex marcadas con la pasada rápida y después las 6 a medias. Vigilante de RAM y disco y un aviso cada hora (minuto 23) que reanuda el ciclo si el límite de uso lo corta. 187 completas.

- 2026-10-31 13:55: punto de desarrollo estable pedido por el usuario («terminar lo empezado sin añadir nada nuevo»). 273 completas y ninguna a medias: m00 a m07 completos, m08 l01 a l30 (faltan l31 a l33), y cerradas las 6 lecciones que Codex dejó a medias (p08-l04, p09-l06, p10-l02, p11-l01, p12-l06 y p13-l01). Comprobaciones finales: ningún carácter de control ni guion largo o semilargo en lecciones y widgets, todas las lecciones guardadas con status completa, git sin lecciones sueltas y sin procesos de agentes vivos. Lo aprendido estos dos días:
  - Capacidad que funciona con WSL apagado: dos lotes de teoría de 4 y una lección de proyecto con GPU a la vez (9 agentes).
  - En Windows, `.venv\Scripts\python.exe` es un lanzador que crea un proceso hijo: vigilar su PID desde fuera no sirve. Los proyectos llevan dentro de cada script un hilo que mide su propio RSS y corta a 3,5 GB (el revisor de p12-l06 llegó a 10 GB con el solucionador de Conecta 4, que tenía la tabla de transposición sin límite; ya está acotada).
  - El aviso horario de reanudación vive solo mientras la sesión de Claude Code está abierta: si se cierra, no se reanuda nada tras un corte por límite de uso.
  - El revisor puede marcar `status: completa` antes de terminar: si se corta, la revisión se repite entera (skipAuthor) antes de guardar.
  - Ningún agente puede matar procesos que no haya lanzado (uno cerró el laboratorio Jupyter con `taskkill /IM python.exe`).
- 2026-10-31 16:20: revisión de diseño pedida por el usuario. Atlas pasa a llamarse **Oryon Learn** y adopta el Oryon Design Kit 1.3 (está en WSL, `Oryon-MVP/Oryon-Design-Kit`). Hecho:
  - Logo Oryon Learn construido como el de Oryon Flow (firma Oryon intacta y LEARN con la geometría de FLOW) en horizontal, compacta, isotipo e iconos; se regenera con `scripts/brand/build-oryon-learn.mjs`.
  - Base visual del kit: blanco, offblack y un solo azul (fuera los colores por bloque), Inter Tight en titulares de peso 450, etiquetas en JetBrains Mono, líneas finas. La lectura de lecciones sigue en serifa (`--font-prose`, un solo cambio si se prefiere Inter).
  - Portada nueva: onda de partículas de Flow, acción «Empezar el itinerario» o «Continuar», cifras reales y el itinerario en 7 etapas con los proyectos intercalados donde ya son posibles y el estado de cada módulo (disponible, cuántas listas, en preparación).
  - Mapa nuevo (antes «Grafo», que salía como cuadrícula porque las dependencias por conceptos tienen ciclos): columnas por etapa, prerrequisitos declarados y directos, resaltado de lo que necesita y lo que abre cada módulo, ficha del módulo y la ruta hacia un objetivo dibujada sobre el mismo mapa.
  - Progreso, laboratorio, glosario y notación conservan su estructura; solo cambian de piel. Corregido el índice de las lecciones, que mostraba el TeX crudo de los títulos con fórmulas.
  - Las claves internas (`atlas-progress`, `atlas-theme`, nombre del paquete) no cambian para no perder el progreso guardado.
- 2026-10-31 18:30: revisión profunda aplicada a petición del usuario. **Norma: los textos hablan como si el temario estuviera al 100 %**, pero los indicadores de estado («disponible», «en preparación», «X de Y listas») se quedan durante el desarrollo porque le sirven al usuario; al terminar todo saldrá como disponible. Los textos del temario hablan de tú: 8 agentes reescribieron 2 716 frases de las especificaciones que decían «el usuario» (interactivos, resúmenes, motivación, laboratorios), dejando los usos del dominio (usuarios de un recomendador, turno del usuario en un chat, privacidad de los usuarios...). Además: página de módulo con la estructura de la explicación del mapa, contraste del azul en texto pequeño (`--accent`), Progreso por etapas (los bloques I a VII ya no se ven), 29 errores de tipos corregidos (uno era un fallo real: el interactivo de m04-l13 rompía al mostrar $e^{itk}$), pruebas unitarias con vitest (itinerario con el temario real, ruta, normas de texto) y pruebas de la web del diseño. Los prerrequisitos no se tocan: los proyectos al final tienen sentido.
  - Al producir lecciones nuevas: nada de «el usuario» en los textos; la prueba `tests/unit/content.test.ts` vigila las frases típicas.
- 2026-11-01: disco. C: tenía 11,6 GB libres de 940 (el disco virtual de WSL ocupa 500 GB y no se encoge solo; `pagefile.sys` llegó a 37 GB con los picos de RAM). Borrados con permiso del usuario los temporales de los agentes de lecciones ya completas, `.reports/shots`, las ejecuciones de Codex, la caché de uv y temporales de Windows: 30 GB libres. Reiniciar debería devolver `pagefile.sys` a su tamaño normal.
- 2026-11-01: reparto nuevo con tres hilos de Codex (ver «Trabajo en paralelo con Codex»). Los hilos antiguos de Codex se borraron y sus proyectos pasan a Claude. `docs/CODEX.md` pasa a `AGENTS.md` (Codex lo lee solo al abrir el proyecto) con el reparto, el turno de GPU, el límite de RAM y el disco. Los mensajes a los hilos son encargos cortos y naturales: qué área, qué temas, hacerlo todo sin parar y revisar cada lección.
- 2026-11-01 06:00: los tres hilos de Codex arrancan (m15, m19 y m26). Con WSL encendido (de 5 a 12 GB) y los hilos haciendo capturas, la RAM libre bajó dos veces a unos 2 GB con un solo agente de Claude; el usuario decide parar todos los agentes de Claude para dejar sitio a Codex. Pendiente al retomar: m08-l31 (el autor dejó tres widgets en `src/widgets/m08/l31/`, sin MDX; continúa desde ellos), l32 y l33 sin empezar.
- 2026-11-02: comprobación automática de las 79 lecciones de Codex (m15, m19, m26) con su prueba corta (`ORYON_QUICK=1`, dependencias en `.reports/codex/<id>/deps`): 79 de 79 con 0 errores; commit. Revisión a fondo de muestra (m15-l22, m19-l11, m26-l30): matemáticas, cifras de papers y datos bien; 37 problemas, 1 grave (DeepAR absurdo sin explicar en m26-l30), por cobertura del diseño, experimentos sin interpretar, interactivos poco instructivos y distractores de relleno. Informes en `.reports/codex/revision-<id>.md`. Decisión del usuario: no arreglarlas ahora; al terminar el temario se revisa todo a fondo.
- 2026-11-02 04:30: el usuario deja el PC libre (WSL solo con su hilo de Claude). Decisión del usuario: un solo agente por lección que escribe y se revisa (`scripts/production/lesson-production-single.workflow.js`, que busca expresamente esos cuatro fallos), 6 a la vez, listas de 24 y ciclo cada hora. 05:45: m08-l31 y l32 y m09-l01 a l03 completas (0 errores). 06:45: m08-l33 (Algoritmos completo) y m09-l04 a l07 completas. Hacia las 07:00 se agotó el límite de 5 horas (13 lecciones del lote sin hacer, m09-l09 a l13 a medias en disco). 10:00: m09-l08 completa; producción parada con el disco a 14,9 GB por volcados de fallos de WSL (33 GB en `%TEMP%\wsl-crashes`, del servidor de VS Code en WSL; borrarlos necesita permiso del usuario). 13:23: retomada a petición del usuario con 20,4 GB; el disco bajó a 18 GB y se mantiene la lista en curso (corte a 12 GB; no se lanzan listas nuevas por debajo de 20). 15:00: m09-l09 a l15 y l17 a l19 completas. 15:45: con permiso del usuario se borran los volcados de WSL (33 GB). 15:52: la RAM disponible bajó a 0,4 GB (WSL subió a 17 GB y un agente lanzó `tsc --noEmit -p .`, de 3 GB): lista parada, procesos huérfanos de mis agentes cerrados y prohibido en el flujo comprobar tipos del proyecto entero. Desde entonces el ciclo solo lanza con 6 GB disponibles y usa 4 agentes si WSL pasa de 10 GB. 16:45: m09-l16 y l20 completas; l21 a l26 a medias en disco. 17:19: retomada (el usuario liberó WSL y disco: 140 GB). 19:00: m09-l21, l23, l24 y l26 completas; otra vez el límite de 5 horas (17 lecciones de m10 sin empezar). 20:50: m10-l01 completa. m09-l22 y l25 están completas según su agente, pero su comprobación local la corta `gpu_run` por falta de RAM libre (WSL en 14,6 GB): se repite cuando haya RAM. m10-l02 a l05 a medias en disco.

## Decisiones pendientes del usuario

- TransformerLens no está en `.venv`: p11-l01 lo detecta y se salta la comparación de equivalencia. ¿Añadirlo a `labs/requirements.txt`?
- Ficheros sueltos sin git: `src/widgets/p09/l06/SoftPolicy.tsx` y `LearningCurves.tsx` (interactivos viejos de Codex que ya no se usan), `MUJOCO_LOG.TXT` (registro de MuJoCo en la raíz) y `scripts/production/codex-runner.mjs`. ¿Borrar, guardar o ignorar?
- WSL: su disco virtual ocupa 500 GB y no se encoge solo. Mirar con permiso cuánto ocupa de verdad por dentro y, si hay mucha diferencia, compactarlo con WSL apagado.
- m00-l21: ¿añadir un interactivo con la anatomía de un pickle manipulado (opcodes con una llamada inocua, `print`) o dejar la lección solo con la parte defensiva? Por defecto se deja defensiva.
