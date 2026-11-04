"""Reproduce los datos públicos del interactivo desde una revisión inmutable."""
import csv
import hashlib
import json
from pathlib import Path
from huggingface_hub import hf_hub_download

REVISION = "32a5444eda2a18d4f3e3ab63f49128ad54d35528"
REPO = "HuggingFaceTB/smol-training-playbook"
FILES = {
    "wsd_loss.csv": "f1887fcc043738564126d9ade09dedbeb09893dcf97e1cf2a3a635028b130634",
    "wsd_evals.csv": "2fd32ecdfda0b2b3788ad74f13a3da47693285c70566abf5183a533823009566",
}
out = {"revision": REVISION, "files": FILES, "loss": {}, "eval": {}}
for filename, expected in FILES.items():
    path = Path(hf_hub_download(REPO, f"app/src/content/assets/data/{filename}", repo_type="space", revision=REVISION))
    assert hashlib.sha256(path.read_bytes()).hexdigest() == expected
    with path.open(encoding="utf-8", newline="") as source:
        for row in csv.DictReader(source):
            run = row["run_name"]
            point = [int(float(row["tokens"])), float(row["loss" if filename == "wsd_loss.csv" else "value"])]
            if filename == "wsd_loss.csv":
                out["loss"].setdefault(run, []).append(point)
            else:
                out["eval"].setdefault(run, {}).setdefault(row["metric"], []).append(point)
for points in out["loss"].values():
    points.sort()
for metrics in out["eval"].values():
    for points in metrics.values():
        points.sort()
target = Path(__file__).with_name("wsd-published.json")
target.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(f"Guardado {target}: {sum(map(len, out['loss'].values()))} pérdidas y {sum(len(p) for m in out['eval'].values() for p in m.values())} evaluaciones")
