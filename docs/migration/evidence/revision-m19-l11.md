# Revisión a fondo de m19-l11 (Claude, 02/11/2026)

**Veredicto: aceptable con arreglos.** 13 problemas reales: 0 graves, 7 medios, 6 leves. Cifras fiables y sin datos inventados. Los fallos están en cobertura del diseño y pedagogía.

**Comprobado y correcto:** las 21 cifras de la galería (Ho tabla 1, Lucas tabla 1, Ansari tabla 1, Choi tabla 4), Nalisnick (2,958 y 1,833 bpd) y el 5,24 de Ho; `fid-bias-data.json` se reproduce exactamente; `truncation-metrics.json` sale igual desde el `.npz`; `ood-data.json` corresponde a la versión actual de la lección 3; la figura 2D calcula en vivo (con colapso, precisión 0,95 y recall 0,34); cotas del IS, fórmula W₂, cota de Chebyshev 2/(dε²), insesgadez de MMD², el 2048 del ejercicio numérico y los tests del ejercicio de código.

## Medios
1. **Sesgo del FID sin cuantificar** (l.73), aunque es objetivo del diseño. Los datos del widget muestran que cae como 1/n (d=32: 18,88, 9,53, 4,67, 2,32) y el texto no lo dice.
2. **Paradoja fuera de distribución sin explicar con la tipicidad** (l.37-39): falta que el conjunto típico es bilateral (una verosimilitud demasiado alta también es atípica), el test de tipicidad y la corrección por complejidad (error típico 3). Texto y widget lo sustituyen por avisos.
3. **Partes del recorrido sin cubrir:** el CLIP score no se define; de Stein (l.117) falta la conclusión concreta (recomiendan DINOv2-ViT-L/14 y critican la dependencia de Inception); PRD (Sajjadi), que la galería usa como F₁/₈ y F₈, nunca se define.
4. **Galería sin ejemplos aprovechados:** en el estudio de Lucas, ordenar por NLL devuelve «No hay NLL exacta para ordenar». El texto no comenta las discrepancias del estudio de Ho: Gated PixelCNN tiene NLL 3,03 y FID 65,93 frente a ≤3,70 y 13,51 de la difusión con objetivo L; entre los dos objetivos de difusión, la cota 3,70 frente a 3,75 contradice el FID 13,51 frente a 3,17. El objetivo 1 («con ejemplos») queda sin cumplir.
5. **El ensayo de truncamiento contradice lo publicado sin comentarlo.** Kynkäänniemi (fig. 5): con ψ=0, recall nulo y precisión alta; al quitar truncamiento baja la precisión. En el ensayo, con 128 muestras, ψ=0 da precisión 0 y ψ=0,5 tiene menos precisión que ψ=1 (0,523 frente a 0,555). Además las cuatro métricas ordenan igual, así que no muestra ningún desacuerdo.
6. **Figura de FID y tamaño de muestra:** en el estado inicial con MMD² (d=8, n=64) el intervalo es [−0,030, −0,006] y excluye el 0; lo excluye en 3 de 16 celdas, cuando al 95 % se esperaría menos de una. Con 64 réplicas no se ve que KID quede centrado en 0, como pide el diseño. El pie habla de «dispersión de réplicas» frente a «bootstrap de una muestra» y el widget no muestra ninguna de las dos.
7. **Ejercicios fáciles:** distractores triviales («Cero para cualquier núcleo», «IS siempre vale K», «usar solo IS»); la pista del ejercicio numérico da el paso clave; la respuesta correcta del Quiz se apoya en que KID es preferible con pocas muestras, algo que el texto nunca argumenta (el recorrido pide explicar cuándo preferir KID).

## Leves
1. l.101 «insesgadez respecto a la MMD poblacional»: debe ser MMD².
2. Definición de MMD (l.83): falta la condición de integrabilidad (con el núcleo cúbico hacen falta momentos de orden 6).
3. Las citas a Theis, Heusel, Parmar, Kynkäänniemi y Stein no llevan ninguna cifra.
4. La galería (l.23) aparece antes de que se definan IS, FID, KID y PRD.
5. Figura de FID y tamaño de muestra: sin etiqueta en el eje Y; marcas en 64, 128, 192 y 256, de modo que n=32 no tiene marca y 192 no es un dato.
6. Faltan las `<Ref>` del diseño: truncamiento (se usa ψ sin explicarlo), colapso de modos, sesgo del estimador, bootstrap y verosimilitud por importancia. Queda un `__pycache__` en `src/widgets/m19/l11/`.

**Sin verificar:** regenerar `ood-data.json` (necesita GPU). En la ejecución corta el clasificador acierta un 7,8 % (por debajo del azar): demuestra que el recorrido funciona, no que las métricas tengan sentido.
