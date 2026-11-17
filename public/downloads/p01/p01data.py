"""Datos y contratos mínimos para el proyecto p01. Sin acceso point-in-time retrospectivo implícito."""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Protocol
import hashlib
import io
import json
import re
import urllib.request
import zipfile
import numpy as np
import pandas as pd

YAHOO = "https://query1.finance.yahoo.com/v8/finance/chart/AAPL?period1=1577836800&period2=1704067200&interval=1d&events=div%2Csplits"
FRENCH = "https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/ftp/F-F_Research_Data_Factors_CSV.zip"
PRICES = "https://github.com/Johnbrick123/sp500-data/releases/download/data/prices.parquet"
MEMBERS = "https://github.com/Johnbrick123/sp500-data/releases/download/data/membership_intervals.parquet"
PRICE_SHA = "488b1fd7da79c07ce9552f13fc841f2338e83f3e475b0dc7d381781cfa5e9b39"
MEMBER_SHA = "83141f0c7d9eb69793db60694432426ea94eaa8c92e7e50c741bb5f605c48d54"

def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()

def fetch(url: str, path: Path, expected: str | None = None) -> bytes:
    """Caché explícita; un hash fijado impide aceptar una revisión distinta."""
    path = Path(path)
    if path.exists():
        data = path.read_bytes()
    else:
        req = urllib.request.Request(url, headers={"User-Agent":"Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=90) as response:
            data = response.read()
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    if expected and sha256(data) != expected:
        raise ValueError(f"Hash inesperado para {path}; conserva o consigue la versión fijada")
    return data

def yahoo_aapl(raw: bytes) -> pd.DataFrame:
    x = json.loads(raw)["chart"]["result"][0]
    dates = pd.to_datetime(x["timestamp"], unit="s", utc=True).tz_convert("America/New_York").tz_localize(None).normalize()
    q = x["indicators"]["quote"][0]
    out = pd.DataFrame({"fecha":dates, "cierre_split":q["close"], "cierre_ajustado":x["indicators"]["adjclose"][0]["adjclose"]}).set_index("fecha")
    out["dividendo_split"] = 0.
    out["split"] = 1.
    for e in x.get("events", {}).get("dividends", {}).values():
        d = pd.Timestamp(e["date"], unit="s", tz="UTC").tz_convert("America/New_York").tz_localize(None).normalize()
        if d in out.index: out.loc[d, "dividendo_split"] += e["amount"]
    for e in x.get("events", {}).get("splits", {}).values():
        d = pd.Timestamp(e["date"], unit="s", tz="UTC").tz_convert("America/New_York").tz_localize(None).normalize()
        if d in out.index: out.loc[d, "split"] *= e["numerator"] / e["denominator"]
    out = out.dropna(subset=["cierre_split", "cierre_ajustado"]).sort_index()
    if out.index.has_duplicates or (out[["cierre_split","cierre_ajustado","split"]] <= 0).any().any(): raise ValueError("Precios o calendario inválidos")
    # Yahoo ya ajusta por splits: revertimos los splits posteriores de este intervalo.
    posterior = out["split"].iloc[::-1].cumprod().iloc[::-1] / out["split"]
    out["cierre_reconstruido"] = out["cierre_split"] * posterior
    out["dividendo_reconstruido"] = out["dividendo_split"] * posterior
    return out

def total_return(prices, dividends, splits):
    """Split es nuevas acciones por acción previa; dividendo por acción posterior al split."""
    p=np.asarray(prices,float); d=np.asarray(dividends,float); s=np.asarray(splits,float)
    if not (p.ndim==d.ndim==s.ndim==1 and len(p)==len(d)==len(s)) or np.any(p<=0) or np.any(s<=0) or not np.isfinite(np.r_[p,d,s]).all():
        raise ValueError("Entradas inválidas")
    r=np.full(len(p),np.nan)
    if len(p)>1: r[1:]=s[1:]*(p[1:]+d[1:])/p[:-1]-1
    return r

def french_monthly(raw: bytes) -> pd.DataFrame:
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        name=next(n for n in z.namelist() if n.lower().endswith(".csv"))
        text=z.read(name).decode("latin-1")
    rows=[]
    for line in text.splitlines():
        if re.match(r"^\s*\d{6}\s*,",line):
            a=line.split(",")
            if len(a)>=5: rows.append((pd.to_datetime(a[0].strip(),format="%Y%m"),*[float(v.strip())/100 for v in a[1:5]]))
    if not rows: raise ValueError("No se encontró tabla mensual de factores")
    return pd.DataFrame(rows,columns=["mes","mkt_rf","smb","hml","rf"])

def asof_versions(frame: pd.DataFrame, cutoff):
    """Selecciona la última versión disponible de cada clave y fecha de observación."""
    needed={"activo","fecha","disponible","valor"}
    if not needed.issubset(frame.columns): raise ValueError("Faltan columnas")
    x=frame.copy(); x["disponible"]=pd.to_datetime(x["disponible"],utc=True); cut=pd.to_datetime(cutoff,utc=True)
    x=x[x.disponible<=cut].sort_values(["activo","fecha","disponible"],kind="stable")
    if x.duplicated(["activo","fecha","disponible"]).any(): raise ValueError("Versiones ambiguas")
    return x.drop_duplicates(["activo","fecha"],keep="last")

def compare_universes(price_path, membership_path, start="2015-01-01", end="2020-12-31"):
    """Comparación descriptiva: miembros previos y miembros retrospectivos del corte."""
    import pyarrow.parquet as pq
    start=pd.Timestamp(start); end=pd.Timestamp(end)
    members=pd.read_parquet(membership_path)
    if not {"ticker","start","end"}.issubset(members): raise ValueError("Membresía incompleta")
    members=members.copy(); members["end"]=members["end"].fillna(pd.Timestamp("2100-01-01"))
    current=set(members.loc[(members.start<=end)&(end<members.end),"ticker"])
    # Un año anterior permite establecer el cierre precedente del primer día evaluado.
    filt=[("date",">=",start-pd.Timedelta(days=370)),("date","<=",end)]
    p=pq.read_table(price_path,columns=["date","ticker","adj_close","source"],filters=filt).to_pandas()
    if p.duplicated(["ticker","date"]).any(): raise ValueError("Precios duplicados")
    p=p.sort_values(["ticker","date"]); p["prev_date"]=p.groupby("ticker").date.shift()
    p["ret"]=p.groupby("ticker").adj_close.pct_change(fill_method=None)
    sessions=np.sort(p.date.unique()); prev=pd.Series(sessions,index=sessions).shift()
    p["exchange_prev"]=p.date.map(prev)
    valid=(p.prev_date==p.exchange_prev)&p.ret.notna()&np.isfinite(p.ret)&(p.adj_close>0)
    p=p[valid & (p.date>=start) & (p.date<=end)]
    joined=p.merge(members,on="ticker",how="left")
    historic=joined[(joined.start<=joined.prev_date)&(joined.prev_date<joined.end)]
    if historic.duplicated(["ticker","date"]).any(): raise ValueError("Intervalos de membresía solapados")
    selected=p[p.ticker.isin(current)]
    a=historic.groupby("date").ret.agg(["mean","count"]).rename(columns={"mean":"historico","count":"n_historico"})
    b=selected.groupby("date").ret.agg(["mean","count"]).rename(columns={"mean":"corte","count":"n_corte"})
    out=a.join(b,how="inner")
    return out,{"miembros_corte":len(current),"fuentes":p.source.value_counts().to_dict(),
                "sesiones":len(out),"observaciones_historicas":len(historic)}

@dataclass(frozen=True)
class Order:
    symbol: str
    quantity: float
    created_at: pd.Timestamp

@dataclass(frozen=True)
class Fill:
    symbol: str
    quantity: float
    price: float
    cost: float
    executed_at: pd.Timestamp

class DataSource(Protocol):
    def history(self, symbol: str, asof: pd.Timestamp) -> pd.DataFrame: ...
class Signal(Protocol):
    def decide(self, history: pd.DataFrame) -> float: ...
class Portfolio(Protocol):
    def target(self, signals: dict[str,float]) -> dict[str,float]: ...
class Execution(Protocol):
    def fill(self, order: Order, market: pd.DataFrame) -> Fill: ...
class Ledger(Protocol):
    def apply(self, fill: Fill) -> None: ...
    def equity(self, marks: dict[str,float]) -> float: ...
class Analysis(Protocol):
    def report(self, equity: pd.Series) -> dict: ...
