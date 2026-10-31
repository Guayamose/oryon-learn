// Textos de ejemplo del paisaje del LCP (m08-l13). El código es un módulo de juguete escrito para la lección,
// con el tipo de duplicación que aparece en repositorios reales (una función copiada y retocada).
import { rng } from '@/widgets/kit';

export const CODE_SAMPLE = `import json
import numpy as np


def load_train(path, max_len=512):
    """Lee el fichero de entrenamiento y devuelve una lista de ejemplos."""
    examples = []
    with open(path, encoding="utf-8") as f:
        for line in f:
            record = json.loads(line)
            text = record["text"].strip()
            if not text:
                continue
            tokens = text.split()[:max_len]
            examples.append({"tokens": tokens, "label": int(record["label"])})
    return examples


def load_valid(path, max_len=512):
    """Lee el fichero de validación y devuelve una lista de ejemplos."""
    examples = []
    with open(path, encoding="utf-8") as f:
        for line in f:
            record = json.loads(line)
            text = record["text"].strip()
            if not text:
                continue
            tokens = text.split()[:max_len]
            examples.append({"tokens": tokens, "label": int(record["label"])})
    return examples


def build_vocab(examples, min_count=2):
    counts = {}
    for ex in examples:
        for tok in ex["tokens"]:
            counts[tok] = counts.get(tok, 0) + 1
    vocab = {"<pad>": 0, "<unk>": 1}
    for tok, c in sorted(counts.items()):
        if c >= min_count:
            vocab[tok] = len(vocab)
    return vocab


def encode(examples, vocab, max_len=512):
    ids = np.zeros((len(examples), max_len), dtype=np.int64)
    for i, ex in enumerate(examples):
        for j, tok in enumerate(ex["tokens"][:max_len]):
            ids[i, j] = vocab.get(tok, vocab["<unk>"])
    return ids


def accuracy(pred, gold):
    pred = np.asarray(pred)
    gold = np.asarray(gold)
    return float((pred == gold).mean())


if __name__ == "__main__":
    train = load_train("data/train.jsonl")
    valid = load_valid("data/valid.jsonl")
    vocab = build_vocab(train)
    x_train = encode(train, vocab)
    x_valid = encode(valid, vocab)
    print(len(vocab), x_train.shape, x_valid.shape)
`;

export const QUIJOTE = `En un lugar de la Mancha, de cuyo nombre no quiero acordarme, no ha mucho tiempo que vivía un hidalgo de los de lanza en astillero, adarga antigua, rocín flaco y galgo corredor. Una olla de algo más vaca que carnero, salpicón las más noches, duelos y quebrantos los sábados, lantejas los viernes, algún palomino de añadidura los domingos, consumían las tres partes de su hacienda. El resto della concluían sayo de velarte, calzas de velludo para las fiestas, con sus pantuflos de lo mesmo, y los días de entresemana se honraba con su vellorí de lo más fino. Tenía en su casa una ama que pasaba de los cuarenta, y una sobrina que no llegaba a los veinte, y un mozo de campo y plaza, que así ensillaba el rocín como tomaba la podadera. Frisaba la edad de nuestro hidalgo con los cincuenta años; era de complexión recia, seco de carnes, enjuto de rostro, gran madrugador y amigo de la caza.`;

/** ADN sintético: aleatorio uniforme con una repetición de 60 bases copiada tres veces (una copia con una mutación) y un tándem. */
export function syntheticDna(): string {
  const r = rng(13);
  const base = (k: number) => Array.from({ length: k }, () => 'ACGT'[Math.floor(r.uniform() * 4)]).join('');
  const rep = base(60);
  const mut = rep.slice(0, 31) + (rep[31] === 'A' ? 'C' : 'A') + rep.slice(32);
  const tandem = 'CAG'.repeat(9);
  return base(260) + rep + base(300) + tandem + base(240) + mut + base(280) + rep + base(200);
}
