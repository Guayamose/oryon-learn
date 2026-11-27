# Comparador de difusión textual

`text_diffusion_10000.pt` contiene los pesos de la política compacta entrenada
para Oryon Learn, sus estadísticas y dos vectores de referencia. La copia
portátil conserva los valores del checkpoint original y sustituye rutas locales
por nombres relativos y huellas; el archivo de metadatos registra ambos SHA-256.
El formato PyTorch debe cargarse solo desde una fuente de confianza.

El codificador de lenguaje **no está incluido** en ese archivo. El laboratorio
obtiene por separado `sentence-transformers/all-MiniLM-L6-v2`, revisión
`1110a243fdf4706b3f48f1d95db1a4f5529b4d41`. Su [ficha oficial](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2)
declara licencia Apache-2.0 y acredita a sus autores. La simulación, la recogida
programada y la política se documentan en las lecciones p13-l01, p13-l07 y
p13-l09. El archivo no contiene los pesos de SmolVLA.
