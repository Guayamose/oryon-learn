"""Cuenta tokens reales en el texto compartido, sin normalización Unicode."""
import json
from importlib.metadata import version
from pathlib import Path

import tiktoken

TEXT = "La inteligencia artificial aprende de datos. Los modelos de lenguaje predicen el siguiente token.\n"
rows = [{"name": "Caracteres Unicode", "tokens": len(TEXT), "ids": None}]
for name, encoding_name in (("GPT-2", "gpt2"), ("cl100k", "cl100k_base"), ("o200k", "o200k_base")):
    encoding = tiktoken.get_encoding(encoding_name)
    ids = encoding.encode(TEXT, disallowed_special=())
    assert encoding.decode(ids) == TEXT
    rows.append({"name": name, "encoding": encoding_name, "tokens": len(ids), "ids": ids})
result = {"text": TEXT, "bytes": len(TEXT.encode("utf-8")), "characters": len(TEXT),
          "tiktoken_version": version("tiktoken"), "rows": rows,
          "source": "https://github.com/openai/tiktoken"}
Path(__file__).with_name("tokenizer-counts.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(json.dumps(result, ensure_ascii=False, indent=2))
