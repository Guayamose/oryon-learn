from pathlib import Path
import json

root = Path('src/widgets/m20/l17')
data = json.loads((root / 'nf4-weights.json').read_text(encoding='utf-8'))
template = (root / 'nf4_lab_template.py').read_text(encoding='utf-8')
code = template.replace('__WEIGHTS_JSON__', json.dumps(data['values'], separators=(',', ':')))
intro = '''Estos 512 valores son los primeros elementos contiguos del tensor `model.layers.0.self_attn.q_proj.weight` de [Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct), revisión `7ae557604adf67be50417f59c2c2f167def9a775`. El SHA-256 de los 1024 bytes BF16 originales es `861548f7b00eb685bfa001da4ab30b9140c23bcb188b96c122be05ce0b97058b`; los números reproducidos a continuación son la conversión exacta a float64 de esos BF16. No representan todos los pesos del modelo.

Construimos los niveles a partir de cuantiles de una normal y los contrastamos con la tabla del [apéndice E de QLoRA](https://arxiv.org/html/2305.14314). El cero exacto hace asimétrico el mapa. Escoger niveles en cuantiles y usar vecino más próximo no hace equiprobables las celdas: serían necesarios límites en cuantiles. Cada bloque usa su máximo absoluto; el bloque nulo se reconstruye exactamente. El INT4 aquí usa 15 valores simétricos únicos y un código redundante; FP4 usa sus 15 valores distintos. La doble cuantización usa un mapa entero simétrico didáctico, no los códigos dinámicos exactos de bitsandbytes.

Lloyd-Max se ajusta con los primeros 256 valores normalizados por bloques de 64 y se evalúa en los siguientes 256. La separación evita medir sobre los mismos elementos, pero son pesos de una sola matriz y no garantiza generalización a otras. El código guarda cada índice en un byte para facilitar la lectura: no mide memoria de un empaquetado físico de cuatro bits.
'''
fence = '```'
out = Path('.reports/codex/m20-l17/nf4-lab.md')
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(intro + '\n' + fence + 'python run title="NF4 por bloques y doble cuantización"\n' + code + fence + '\n', encoding='utf-8')
assert out.read_text(encoding='utf-8').count(fence) == 2
print('Generado:', out)
