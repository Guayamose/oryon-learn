# Oryon Learn

Plataforma personal de aprendizaje de matemáticas, machine learning, deep learning, grandes modelos, refuerzo y finanzas cuantitativas. Astro, React, MDX, KaTeX, Pyodide y laboratorio Jupyter local.

El temario contiene 969 lecciones diseñadas en 46 módulos y proyectos. En la instantánea del traslado hay 575 completas, dos en revisión y 392 sin escribir. `completa` es el estado de producción; la auditoría editorial global sigue pendiente.

## Continuar en otro ordenador

Lee [el documento de continuación](docs/migration/CONTINUAR.md) y utiliza [el prompt preparado](docs/migration/PROMPT.txt). Incluyen los pendientes y las evidencias de calidad que antes estaban solo en `.reports/`.

## Arranque

Desde la raíz del clon, con Node compatible con `package.json`:

```powershell
npm ci
npm run setup:pyodide
npm run dev
```

Abre `http://localhost:4321`. El laboratorio GPU es opcional para navegar y se configura como explica [CONTINUAR.md](docs/migration/CONTINUAR.md).

El selector ES / EN abre la misma página en el otro idioma. La edición en inglés está bajo `/en/` y utiliza el mismo progreso. Las lecciones publicadas cuya traducción está pendiente enlazan con la edición española.

## Trabajo y comprobaciones

Las instrucciones de producción están en [AGENTS.md](AGENTS.md), el reparto en `scripts/production/claims.json` y los diseños en `src/content/modules/`.

```powershell
node scripts/production/next-batch.mjs --status
npm run validate:curriculum
npm run validate:translations
npm test
```

Las pruebas de navegador necesitan el servidor. Las comprobaciones de GPU y de mucha RAM pueden ejecutarse directamente; no hay un límite de recursos impuesto por el proyecto.

El repositorio conserva el código, los datos integrados en widgets y el historial. Los entornos, modelos descargados, checkpoints, credenciales, resultados temporales y el progreso del navegador se mantienen fuera de Git.
