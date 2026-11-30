"""Market health score: fixed formulas over the stocks in the weekly scan.

Ported from the idea of the breadth skills in tradermonty/claude-trading-skills,
but computed only from this scanner's own stage data. No AI is involved.

Each week has these counts over stocks that have a stage that week:
    n  stocks with a stage
    s  stocks in stage 1..4
    a  stocks closing above their 30-week MA
    r  stocks with Mansfield RS above 0

The score is the plain average of four parts, each 0-100:
    above     % of stocks above MA30
    net       Stage 2 minus Stage 4, as % of stocks, mapped from -100..100 to 0..100
    rs        % of stocks with RS above 0
    momentum  50 + scale x (change in `above` over `momentum_weeks` weeks), clipped to 0..100
"""

from __future__ import annotations

from .config import BREADTH, CYCLICAL, DEFENSIVE, BreadthParams


def _clip(x: float) -> float:
    return max(0.0, min(100.0, x))


def parts(week: dict, prior: dict | None, p: BreadthParams = BREADTH) -> dict | None:
    n = week["n"]
    if not n:
        return None
    above = 100.0 * week["a"] / n
    s = week["s"]
    out = {
        "above": above,
        "net": (100.0 * (s[1] - s[3]) / n + 100.0) / 2.0,
        "rs": 100.0 * week["r"] / n,
        "momentum": None,
    }
    if prior and prior["n"]:
        prior_above = 100.0 * prior["a"] / prior["n"]
        out["momentum"] = _clip(50.0 + p.momentum_scale * (above - prior_above))
    return out


def score(pt: dict) -> int:
    vals = [v for v in pt.values() if v is not None]
    return round(sum(vals) / len(vals))


def zone(value: int, p: BreadthParams = BREADTH) -> str:
    if value >= p.healthy:
        return "healthy"
    if value < p.weak:
        return "weak"
    return "neutral"


def add_scores(history: list[dict], p: BreadthParams = BREADTH) -> list[dict]:
    """Add the weekly score `sc` to each history entry (oldest first)."""
    for i, week in enumerate(history):
        prior = history[i - p.momentum_weeks] if i >= p.momentum_weeks else None
        pt = parts(week, prior, p)
        week["sc"] = score(pt) if pt else None
    return history


def summary(history: list[dict], p: BreadthParams = BREADTH) -> dict | None:
    """Latest week's score, its parts, and the change from `momentum_weeks` ago."""
    if not history:
        return None
    i = len(history) - 1
    prior = history[i - p.momentum_weeks] if i >= p.momentum_weeks else None
    pt = parts(history[i], prior, p)
    if not pt:
        return None
    value = score(pt)
    before = prior.get("sc") if prior else None
    return {
        "score": value,
        "zone": zone(value, p),
        "parts": {k: None if v is None else round(v, 1) for k, v in pt.items()},
        "change": None if before is None else value - before,
        "healthy": p.healthy,
        "weak": p.weak,
    }


def rotation(sectors: list[dict]) -> dict | None:
    """Average Mansfield RS of cyclical vs defensive sector ETFs."""

    def avg(group: list[str]):
        vals = [s["rs"] for s in sectors if s["t"] in group and s.get("rs") is not None]
        return round(sum(vals) / len(vals), 1) if vals else None

    cyc, dfn = avg(CYCLICAL), avg(DEFENSIVE)
    if cyc is None or dfn is None:
        return None
    return {
        "cyclical": cyc,
        "defensive": dfn,
        "lead": "cyclical" if cyc > dfn else "defensive",
        "groups": {"cyclical": CYCLICAL, "defensive": DEFENSIVE},
    }
