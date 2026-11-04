"""Extrae 512 valores BF16 de un safetensors sin cargar el modelo completo."""
import hashlib, json, os, struct
from pathlib import Path

MODEL = 'Qwen/Qwen2.5-0.5B-Instruct'
REVISION = '7ae557604adf67be50417f59c2c2f167def9a775'
TENSOR = 'model.layers.0.self_attn.q_proj.weight'
COUNT = 512
cache = Path(os.getenv('HF_HUB_CACHE', str(Path.home() / '.cache/huggingface/hub')))
source = cache / ('models--' + MODEL.replace('/', '--')) / 'snapshots' / REVISION / 'model.safetensors'
with source.open('rb') as f:
    header_size = struct.unpack('<Q', f.read(8))[0]
    header = json.loads(f.read(header_size))
    spec = header[TENSOR]
    if spec['dtype'] != 'BF16' or spec['shape'] != [896, 896]:
        raise ValueError('Tensor o dtype inesperado')
    f.seek(8 + header_size + spec['data_offsets'][0])
    raw = f.read(COUNT * 2)
    if len(raw) != COUNT * 2: raise ValueError('El bloque está incompleto')
values = [struct.unpack('<f', struct.pack('<I', n << 16))[0] for n in struct.unpack('<' + 'H' * COUNT, raw)]
result = {'model': MODEL, 'revision': REVISION, 'tensor': TENSOR, 'tensor_shape': spec['shape'],
          'dtype': 'BF16', 'flat_offset': 0, 'count': COUNT,
          'raw_bf16_le_sha256': hashlib.sha256(raw).hexdigest(),
          'resolved_cache_blob_name': source.resolve().name,
          'values': values}
out = Path('src/widgets/m20/l17/nf4-weights.json')
out.write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
print('Bloque:', result['tensor'], result['count'], 'SHA-256:', result['raw_bf16_le_sha256'])
