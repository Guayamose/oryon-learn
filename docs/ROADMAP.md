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
| 3 | Módulo piloto m02 Álgebra lineal completo (25 lecciones) con revisión adversarial | en curso: l01 a l03 completas; l04 a l09 en producción |
| 4 | Resto de módulos en orden de dependencias: m00, m01, m03 a m09, después bloques II a VII y proyectos | pendiente |
| 5 | Pruebas de extremo a extremo, rendimiento, accesibilidad y preparación del despliegue (sin desplegar) | pendiente |

## Proceso de producción de una lección

1. Autor: escribe el MDX y los widgets siguiendo `docs/CONTENT_GUIDE.md`; `node scripts/qa/check-lesson.mjs <id>` sin errores; revisa capturas.
2. Revisión en paralelo con tres enfoques: corrección matemática, pedagogía y cobertura, calidad visual e interactiva.
3. Corrección de los hallazgos y nueva comprobación.
4. `status: completa` cuando todo pasa.

## Bucle de producción (autónomo)

Cada ciclo del bucle hace lo siguiente:

1. `node scripts/production/next-batch.mjs --status` para ver el estado.
2. Si hay un flujo de producción en marcha, esperar a que termine.
3. Si ha terminado: `node scripts/qa/check-all.mjs <módulo>` para confirmar 0 errores; commit de las lecciones `completa` y sus widgets (con la identidad del usuario, sin coautoría).
4. Si se cortó por el límite de uso del plan: reanudar el mismo flujo (`resumeFromRunId`) cuando se reinicie el límite. Los autores continúan desde sus borradores.
5. Lanzar el siguiente lote: `node scripts/production/next-batch.mjs` da los args; el flujo es `scripts/production/lesson-production.workflow.js` (autor, tres revisiones independientes, corrección).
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
