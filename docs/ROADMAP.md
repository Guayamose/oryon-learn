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
| 1 | Diseño del temario completo (m00 a m31 + proyectos) | en curso: 14 de 33 diseñados, resto relanzado |
| 1b | Resolución de prerrequisitos entre módulos (requiresExternal a ids), grafo sin ciclos, revisión de cobertura por bloque | pendiente |
| 2 | Páginas de la app: grafo de conceptos, progreso (exportar e importar), laboratorio, glosario, notación | pendiente |
| 3 | Módulo piloto m02 Álgebra lineal completo (25 lecciones) con revisión adversarial | pendiente |
| 4 | Resto de módulos en orden de dependencias: m00, m01, m03 a m09, después bloques II a VII y proyectos | pendiente |
| 5 | Pruebas de extremo a extremo, rendimiento, accesibilidad y preparación del despliegue (sin desplegar) | pendiente |

## Proceso de producción de una lección

1. Autor: escribe el MDX y los widgets siguiendo `docs/CONTENT_GUIDE.md`; `node scripts/qa/check-lesson.mjs <id>` sin errores; revisa capturas.
2. Revisión en paralelo con tres enfoques: corrección matemática, pedagogía y cobertura, calidad visual e interactiva.
3. Corrección de los hallazgos y nueva comprobación.
4. `status: completa` cuando todo pasa.

## Cómo arrancar

```
npm install
npm run setup:pyodide      # una vez: Python del navegador sin conexión
npm run dev                # http://localhost:4321
npm run lab                # opcional: laboratorio local con GPU (abre el enlace que imprime)
```

## Registro

- 2026-10-25: plataforma base, kit de interactivos, guías, comprobador. Diseño del temario interrumpido por límite de sesión del plan y relanzado a las 14:00.
