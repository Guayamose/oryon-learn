"""Exporta reconstrucciones calculadas en la celda de la lección."""
import json
from pathlib import Path
folder=Path('src/widgets/m19/l28');scope={}
exec(compile((folder/'var_digits.py').read_text(encoding='utf-8'),'var_digits.py','exec'),scope)
image=scope['DIGITS'][0];tokens,encoded=scope['encode'](image)
record={'source':'sklearn.datasets.load_digits(), imagen de índice 0; intensidades divididas entre 16',
        'image':image.tolist(),'sides':list(scope['SIDES']),'codebook':scope['CODEBOOK'].tolist(),
        'tokens':[idx.tolist() for idx in tokens],
        'reconstructions':[x.tolist() for x in scope['decode'](tokens)]}
(folder/'digit-scales.json').write_text(json.dumps(record,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
