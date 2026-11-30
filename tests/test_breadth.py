from scanner import breadth


def week(s, a, r):
    return {"w": "x", "s": list(s), "n": sum(s), "a": a, "r": r}


def test_parts_and_score_follow_the_formula():
    prior = week([25, 25, 25, 25], a=40, r=50)
    now = week([10, 60, 10, 20], a=70, r=60)
    pt = breadth.parts(now, prior)
    assert pt["above"] == 70.0
    assert pt["net"] == 70.0  # (60 - 20) / 100 -> 40% -> (40 + 100) / 2
    assert pt["rs"] == 60.0
    assert pt["momentum"] == 100.0  # 50 + 2.5 x 30, clipped
    assert breadth.score(pt) == 75


def test_momentum_is_left_out_without_a_prior_week():
    pt = breadth.parts(week([0, 50, 0, 50], a=50, r=50), None)
    assert pt["momentum"] is None
    assert breadth.score(pt) == 50


def test_zone_thresholds():
    assert breadth.zone(60) == "healthy"
    assert breadth.zone(59) == "neutral"
    assert breadth.zone(40) == "neutral"
    assert breadth.zone(39) == "weak"


def test_summary_reports_change_over_momentum_window():
    hist = [week([25, 25, 25, 25], a=50, r=50) for _ in range(4)]
    hist.append(week([0, 100, 0, 0], a=100, r=100))
    breadth.add_scores(hist)
    out = breadth.summary(hist)
    assert out["score"] == 100 and out["zone"] == "healthy"
    assert out["change"] == 100 - hist[0]["sc"]


def test_rotation_compares_group_average_rs():
    sectors = [{"t": "XLK", "rs": 5.0}, {"t": "XLY", "rs": 3.0}, {"t": "XLU", "rs": -2.0}]
    out = breadth.rotation(sectors)
    assert out["cyclical"] == 4.0 and out["defensive"] == -2.0 and out["lead"] == "cyclical"
    assert breadth.rotation([{"t": "XLK", "rs": 1.0}]) is None
