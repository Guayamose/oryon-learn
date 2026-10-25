"""Candidatos de concepto para cada requisito externo pendiente (búsqueda léxica TF-IDF de n-gramas de caracteres).

Uso: .venv\\Scripts\\python.exe scripts/curriculum/candidates.py
Lee  src/content/modules/*.json
Escribe scripts/curriculum/out/batches/batch-NN.json: lotes de requisitos con sus candidatos, listos para resolver.
"""

import glob
import json
import os
import unicodedata

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import linear_kernel

ROOT = os.path.join(os.path.dirname(__file__), "..", "..")
OUT = os.path.join(ROOT, "scripts", "curriculum", "out", "batches")
os.makedirs(OUT, exist_ok=True)
BATCH = 70


def norm(s):
    return "".join(c for c in unicodedata.normalize("NFD", s.lower()) if unicodedata.category(c) != "Mn")


mods = [json.load(open(f, encoding="utf-8")) for f in sorted(glob.glob(os.path.join(ROOT, "src", "content", "modules", "*.json")))]
concepts = []
for m in mods:
    titles = {l["id"]: l["title"] for l in m["lessons"]}
    for c in m["concepts"]:
        concepts.append(
            {
                "id": c["id"],
                "module": m["id"],
                "text": norm(f'{c["name"]} {c["nameEn"]} {c["description"]} {titles.get(c["lesson"], "")}'),
                "label": f'{c["name"]} ({c["nameEn"]}): {c["description"]}'[:150],
                "lesson": c["lesson"],
            }
        )

vec = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), sublinear_tf=True, min_df=1)
X = vec.fit_transform([c["text"] for c in concepts])
by_module = {}
for i, c in enumerate(concepts):
    by_module.setdefault(c["module"], []).append(i)

items = []
for m in mods:
    for l in m["lessons"]:
        for idx, r in enumerate(l.get("requiresExternal", [])):
            q = vec.transform([norm(r["text"])])
            sims = linear_kernel(q, X).ravel()
            target = by_module.get(r["module"], [])
            local = sorted(target, key=lambda i: -sims[i])[:8]
            glob_best = [i for i in sims.argsort()[::-1][:12] if concepts[i]["module"] != m["id"] and i not in local][:3]
            items.append(
                {
                    "lesson": l["id"],
                    "idx": idx,
                    "from": f'{l["id"]} {l["title"]}',
                    "module": r["module"],
                    "text": r["text"],
                    "candidates": [
                        {"id": concepts[i]["id"], "label": concepts[i]["label"], "score": round(float(sims[i]), 3)} for i in local + glob_best
                    ],
                }
            )

for f in glob.glob(os.path.join(OUT, "*.json")):
    os.remove(f)
for b in range(0, len(items), BATCH):
    with open(os.path.join(OUT, f"batch-{b // BATCH:02d}.json"), "w", encoding="utf-8") as fh:
        json.dump(items[b : b + BATCH], fh, ensure_ascii=False, separators=(",", ":"))
print(f"{len(items)} requisitos en {(len(items) + BATCH - 1) // BATCH} lotes")
