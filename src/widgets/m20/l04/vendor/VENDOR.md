# Dependencias de la arena

- `tiktoken` 1.0.22, MIT, https://github.com/dqbd/tiktoken. Se incluyen el runtime lite WASM y los rangos GPT-2 y cl100k; las licencias constan en LICENSE-tiktoken.txt.
- `@sctg/sentencepiece-js` 1.3.3, Apache-2.0, https://github.com/sctg-development/sentencepiece-js. Se retiraron los tres modelos preincluidos y los imports de Node, se sustituyó el nombre aleatorio temporal por uno determinista y se adaptó la decodificación de base64 al navegador. La licencia consta en LICENSE-sentencepiece.txt.
- Los dos modelos SentencePiece son resultados propios del laboratorio `tokenizers_lab.py` de esta lección, con FLORES-200 dev y parámetros en arena-data.json. No son modelos de lenguaje.
