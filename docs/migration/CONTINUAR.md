# Continuación en el sobremesa

Instantánea preparada para el traslado solicitado por Rafa. Referencia: auditoría del 16 de noviembre de 2026. La carpeta del clon es la raíz de trabajo; las rutas absolutas del portátil que aparecen en notas antiguas son referencias históricas.

## Intención del usuario

El proyecto se ha trasladado a un repositorio privado para trabajar en el sobremesa, con 64 GB de RAM. La instrucción vigente para la primera sesión es leer el proyecto, explicar brevemente su situación y esperar a que el usuario decida qué encargar. No se debe iniciar producción, correcciones, instalaciones ni comprobaciones pesadas por leer este documento. El usuario conoce los contenidos pendientes y prefiere respuestas claras y breves.

Esta entrega no declara que todo esté terminado ni validado. El traslado no cambia estados de lecciones, diseños, reparto ni límites de recursos. No hay una petición de desplegar la web.

## Estado que se debe recuperar

- 46 módulos y proyectos, 969 lecciones diseñadas, 5162 conceptos.
- 575 lecciones con `status: completa`.
- `m12-l22` y `m12-l23` con `status: revision`.
- 392 lecciones sin MDX. Recalcula el estado con `node scripts/production/next-batch.mjs --status`.
- `m13` tiene escritas l15 a l20; faltan l01 a l14. `m14` solo tiene l01. `m18` no tiene MDX. Estos huecos afectan a muchos prerrequisitos del material avanzado ya escrito.

Lee `AGENTS.md`, `docs/AUTHOR_BRIEF.md`, `docs/NOTATION.md`, `docs/ROADMAP.md` y `scripts/production/claims.json`. El registro reciente de ROADMAP tiene decisiones útiles; sus tablas iniciales están desactualizadas. Respeta el reparto y comprueba qué hilos están activos antes de tocar sus áreas.

## Preparar el entorno sin copiar el del portátil

Esta sección es una referencia para un encargo posterior de preparación. No se ejecuta durante el diagnóstico inicial.

Antes de instalar, inspecciona lo que ya esté configurado en el sobremesa y reutiliza lo compatible. No sobrescribas otros proyectos ni entornos.

En el portátil funcionaban Node 24.14.0, npm 11.9.0 y Python 3.13.1 para Windows. PyTorch era 2.11.0+cu128 y torchvision 0.26.0+cu128. Son versiones observadas, no una declaración de compatibilidad con cualquier GPU. `python-environment-windows.txt` conserva las versiones de las distribuciones instaladas en `.venv`; es una referencia del entorno de origen, no un lock multiplataforma.

Desde la raíz del clon:

```powershell
npm ci
npm run setup:pyodide
npx playwright install chromium
```

Para laboratorios, prepara `.venv` con Python compatible, instala PyTorch apropiado para la GPU y las dependencias de `labs/requirements.txt`. Ese fichero contiene paquetes específicos de Windows, como `triton-windows`; adapta la instalación si el sobremesa usa otro sistema. La lista general no incluye necesariamente cada dependencia adicional de los laboratorios de todas las lecciones. Sigue también sus celdas e instrucciones. Por ejemplo, ROADMAP registra que faltaba TransformerLens en el entorno del portátil y se saltaba una comparación de p11-l01.

Comprueba las versiones y CUDA antes de verificar laboratorios. Después:

```powershell
npm run dev
npm run lab
```

Reutiliza el servidor si ya responde en `http://localhost:4321`. La conexión a Jupyter se configura con el enlace que imprime `npm run lab`. El token se genera en este ordenador; no reutilices ni publiques el del portátil.

No se trasladan `node_modules`, `.venv`, `public/pyodide`, `.lab`, modelos, checkpoints ni la carpeta completa `.reports`. El código y los datos de publicación integrados en `src/widgets` sí forman parte del repositorio. Los resultados temporales se regeneran con las celdas; si necesitas un checkpoint de una lección anterior, produce primero ese artefacto con su laboratorio. Las evidencias seleccionadas del portátil están en `evidence/`.

El progreso personal y los borradores de ejercicios viven en el almacenamiento del navegador. El progreso se puede exportar e importar desde la aplicación; no forma parte de este clon.

## Comprobaciones realizadas y pendientes

La auditoría está resumida en `evidence/audit-results.json`:

- Validación del temario: 0 errores y 0 avisos.
- Pruebas unitarias: 9 de 9 pasan.
- Validación estática de los 577 MDX: las 575 completas pasan; m12-l22 tiene una incidencia de cadenas con barras y m12-l23 tiene 19. Este control no ejecutó todos los laboratorios ni certifica las matemáticas.
- Navegador: 20 pruebas de escritorio y nueve de móvil pasaron. La suite de 40 se interrumpió por RAM libre inferior a 1,5 GB. No fue una suite completa con resultado satisfactorio.
- La comprobación global de tipos se interrumpió por ese mismo límite. No se hizo una nueva compilación de producción.
- Los últimos informes de m11-l20, m12-l20 y m13-l18 registran comprobaciones locales interrumpidas por recursos o espera de turno. Hay que repetirlas; no son prueba de un fallo matemático.

Quedan pendientes las comprobaciones locales, el cierre de las dos lecciones en revisión, la comprobación de tipos, la compilación de producción y la suite completa de navegador. Se abordarán cuando el usuario lo encargue, conservando el guardián. El hardware más potente no autoriza aumentar los límites de `gpu_run.py` ni ejecutar entrenamientos completos de autor.

## Calidad conocida

Los informes `evidence/revision-m15-l22.md`, `revision-m19-l11.md` y `revision-m26-l30.md` son del 2 de noviembre. Documentaron 37 problemas, uno grave. Algunos detalles pueden haber cambiado: contrasta cada punto con el MDX y los widgets actuales antes de corregir o darlo por cerrado. ROADMAP registra la decisión de aplazar estos arreglos y hacer revisión global al terminar el temario. No hay una decisión nueva de rehacer todas las lecciones antes de continuar.

- **m15-l22:** derivaciones, cobertura del diseño, interpretación de los experimentos y gráficos.
- **m19-l11:** cobertura de las métricas, interpretación de resultados y calidad de ejercicios.
- **m26-l30:** DeepAR obtiene MASE 4,80 con 24 meses de historia, frente a 0,595 de ETS y 0,963 del ingenuo estacional en los datos actuales de la ejecución corta. El texto declara sus límites, pero sigue faltando un diagnóstico del resultado.

Hay además un patrón transversal confirmado en 261 Quiz con respuesta única numérica examinados de m15, m17, m20, m22, m26 y m27: la correcta está en posición 0 y `Quiz.tsx` no baraja las opciones. La propuesta de corregirlo en el componente está documentada en ROADMAP y seguía pendiente de decisión. Incluye este problema en la revisión, sin convertir aciertos por posición en evidencia de dominio.

Otros hallazgos para revisar después:

- `CodeExercise.tsx` guarda con `atlas-code:${id}` sin la lección. `slogdet-lu` y `softmax-vjp` se repiten entre lecciones y comparten almacenamiento. Ver `evidence/code-id-collisions.json`.
- La página de una lección sin contenido también incorpora el botón para marcarla como dominada.
- La importación de progreso comprueba poca estructura antes de persistir los datos.
- El servidor del portátil registró 98 avisos `Invalid hook call` durante las pruebas, aunque las 29 pruebas completadas pasaron. Causa y efecto pendientes; no afirmes una causa sin reproducirla.

La auditoría editorial fue por muestras. Las cifras de longitud y el control estático no sustituyen la revisión matemática, pedagógica y visual de AGENTS.

## Primera sesión en el sobremesa

1. Leer el proyecto y las evidencias e inspeccionar el estado actual con operaciones ligeras de solo lectura.
2. Dar al usuario un resumen breve de lo terminado, lo que está en revisión, los problemas de calidad documentados y las comprobaciones pendientes.
3. Esperar sus instrucciones. La lista de pendientes de este documento es contexto, no una orden de ejecución. No activar el bucle autónomo de producción de AGENTS durante esta sesión de diagnóstico.

Los hilos de autoría conservan la norma de AGENTS sobre Git. La autorización expresa de este traslado permitió publicar esta instantánea privada; no cambia por sí sola el reparto de responsabilidades de los hilos de lecciones.
