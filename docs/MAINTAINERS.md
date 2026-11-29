# Notas de mantenimiento

Notas internas que antes estaban en el README: cómo continuar el trabajo en otro ordenador y cómo se coordina la producción. El README público está en la raíz.


Plataforma personal de aprendizaje de matemáticas, machine learning, deep learning, grandes modelos, refuerzo y finanzas cuantitativas. Astro, React, MDX, KaTeX, Pyodide y laboratorio Jupyter local.

El temario contiene 969 lecciones completas en español y en inglés, distribuidas en 46 módulos y proyectos. `completa` es el estado de producción. Las comprobaciones técnicas y las revisiones por muestras no sustituyen una auditoría matemática exhaustiva de todas las lecciones.

## Continuar en otro ordenador

Lee [el documento de continuación](migration/CONTINUAR.md) y utiliza [el prompt preparado](migration/PROMPT.txt). Conservan las instrucciones y evidencias del traslado, con instantáneas históricas anteriores al cierre del temario y de sus traducciones.

## Arranque

Desde la raíz del clon, con Node compatible con `package.json`:

```powershell
npm ci
npm run setup:pyodide
npm run dev
```

Abre `http://localhost:4321`. El laboratorio GPU es opcional para navegar y se configura como explica [CONTINUAR.md](migration/CONTINUAR.md).

El selector ES / EN abre la misma página en el otro idioma. La edición en inglés está bajo `/en/` y utiliza el mismo progreso. Las 969 lecciones tienen traducción completa, incluidos sus interactivos y ejercicios.

## Trabajo y comprobaciones

Las instrucciones de producción están en [AGENTS.md](../AGENTS.md), el reparto en `scripts/production/claims.json` y los diseños en `src/content/modules/`.

```powershell
node scripts/production/next-batch.mjs --status
npm run validate:curriculum
npm run validate:translations
npm test
```

Las pruebas de navegador necesitan el servidor. Las comprobaciones de GPU y de mucha RAM pueden ejecutarse directamente; no hay un límite de recursos impuesto por el proyecto.

El repositorio conserva el código, los datos integrados en widgets y el historial. Los entornos, modelos descargados, checkpoints, credenciales, resultados temporales y el progreso del navegador se mantienen fuera de Git.
