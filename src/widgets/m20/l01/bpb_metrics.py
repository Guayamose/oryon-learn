"""Métricas de una secuencia con logprobabilidades condicionales naturales."""
import math


def metrics(token_logprobs, text):
    if not isinstance(text, str) or not text:
        raise ValueError("Se necesita texto no vacío")
    if not token_logprobs:
        raise ValueError("Se necesita una logprobabilidad por token")
    if any(not math.isfinite(value) or value > 0 for value in token_logprobs):
        raise ValueError("Las logprobabilidades deben ser finitas y no positivas")
    nbytes = len(text.encode("utf-8"))
    negative_log_likelihood = -math.fsum(token_logprobs)
    nats_per_token = negative_log_likelihood / len(token_logprobs)
    return {"tokens": len(token_logprobs), "bytes": nbytes,
            "log_probability": -negative_log_likelihood,
            "nats_per_token": nats_per_token,
            "perplexity": math.exp(nats_per_token),
            "bits_per_byte": negative_log_likelihood / (nbytes * math.log(2))}


assert len("aé🙂".encode("utf-8")) == 7
assert abs(metrics([-math.log(2)], "aé🙂")["bits_per_byte"] - 1/7) < 1e-15
