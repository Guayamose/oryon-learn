# Hoja de ruta de Atlas

Estado vivo del proyecto. Se actualiza al cerrar cada hito. Si una sesión se corta, se retoma desde aquí.

## Decisiones fijas

- Plataforma personal (un usuario), en local y, en el futuro, desplegable en Google Cloud (no desplegar sin pedirlo).
- Sin servicios de pago dentro de la app.
- Stack: Astro 7 + React 19 + MDX + KaTeX + Pyodide (navegador) + Jupyter local (GPU) + D3 + three.js.
- Commits locales con la identidad del usuario, sin coautoría.

## Fases

| Fase | Contenido | Estado |
|---|---|---|
| 0 | Plataforma: diseño, lecciones MDX, Python en navegador y GPU local, ejercicios, progreso, buscador | hecho |
| 0b | Kit de interactivos y guías (contenido, notación, diseño, kit) y comprobador de lecciones | hecho |
| 1 | Diseño del temario completo (m00 a m31 + proyectos) | hecho: 46 módulos (32 + 14 proyectos), 969 lecciones |
| 1b | Resolución de prerrequisitos entre módulos (requiresExternal a ids), grafo sin ciclos | hecho: 5162 conceptos, grafo acíclico |
| 2 | Páginas de la app: grafo de conceptos, progreso (exportar e importar), laboratorio, glosario, notación | hecho |
| 3 | Módulo piloto m02 Álgebra lineal completo (25 lecciones) con revisión adversarial | hecho: 25 de 25 |
| 4 | Resto de módulos en orden de dependencias: m00, m01, m03 a m09, después bloques II a VII y proyectos | en curso: m00 l01 a l06 completas |
| 5 | Pruebas de extremo a extremo, rendimiento, accesibilidad y preparación del despliegue (sin desplegar) | pendiente |

## Proceso de producción de una lección

1. Autor (esfuerzo alto): escribe el MDX y los widgets siguiendo `docs/CONTENT_GUIDE.md`; `node scripts/qa/check-lesson.mjs <id>` sin errores; revisa capturas.
2. Revisor independiente (esfuerzo alto): comprueba matemáticas (recalculando con Python), pedagogía y cobertura, y calidad visual; corrige él mismo y vuelve a comprobar.
3. `status: completa` cuando todo pasa.

Decisión del usuario (2026-10-26): de tres revisiones a un revisor que corrige, para reducir el coste por lección de unos 1,5 M a unos 0,8 a 0,9 M de tokens. Las lecciones m02-l01 a l03 se hicieron con tres revisiones.

## Estado al pausar (2026-10-26 14:55)

Pausa pedida por el usuario para apagar el ordenador. Flujos detenidos de forma ordenada; borradores guardados.

- m02: l01 a l22 completas. l23, l24 y l25 escritas y pendientes de revisión.
  - Prueba A/B: **l23 y l24 las escribió Sonnet** (autor) y l22 y l25 Opus. Al reanudar, revisarlas con el revisor Opus y comparar profundidad, rigor e interactivos con las de referencia (l03, l10) antes de decidir si se adopta Sonnet como autor.
- m00: l01 a l06 escritas (borradores en revisión), sin revisar.
- Para reanudar: arrancar `npm run dev` (y `npm run lab` si hacen falta celdas de GPU), y decir a Claude «continúa». El siguiente lote (`node scripts/production/next-batch.mjs`) recoge primero las lecciones en revisión: sus autores continúan desde el borrador y después pasa el revisor.

## Política de modelos

**Autor y revisor con Opus** (decisión del usuario, 2026-10-26 17:40). La prueba A/B mostró que los borradores de Sonnet (m02-l23 y l24) llegan con más problemas (16 y 12 frente a 9,9 de media con Opus) aunque el revisor Opus los deja al mismo nivel. La política mixta queda disponible con `next-batch.mjs --mixed`. El revisor no se suprime: en unas 20 de 26 lecciones de autor Opus encontró errores reales (enunciados matemáticos falsos, hipótesis que faltaban, datos erróneos, interactivos que contradecían el texto, ejercicios con la respuesta adelantada).

## Bucle de producción (autónomo)

Cada ciclo del bucle hace lo siguiente:

1. `node scripts/production/next-batch.mjs --status` para ver el estado.
2. Si hay un flujo de producción en marcha, esperar a que termine.
3. Si ha terminado: `node scripts/qa/check-all.mjs <módulo>` para confirmar 0 errores; commit de las lecciones `completa` y sus widgets (con la identidad del usuario, sin coautoría).
4. Si se cortó por el límite de uso del plan: el mensaje del fallo indica la hora de reinicio («resets 9:50am»). Programar el despertar para esa hora exacta (encadenando esperas de hasta 1 h) y reanudar el mismo flujo (`resumeFromRunId`). Los autores continúan desde sus borradores. Mantener al mínimo el consumo propio del bucle para no gastar la ventana.
5. Lanzar el siguiente lote: `node scripts/production/next-batch.mjs` da los args (cada lección admite `authorModel`, por ejemplo `sonnet`); el flujo es `scripts/production/lesson-production-fast.workflow.js` (autor y un revisor independiente que corrige). El flujo de tres revisiones (`lesson-production.workflow.js`) queda para lecciones que lo necesiten.
6. Actualizar el registro de esta hoja de ruta.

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
