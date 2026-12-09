from typing import Dict, Tuple
from sqlalchemy.orm import Session
from sqlalchemy import select
from .models import TransitionCount

STATES = ["L0","L1","L2","L3","L4"]
SMOOTHING = 1.0  # Laplace smoothing for unseen transitions

# sensible default prior (rows sum to 1) used to seed the table
DEFAULT_MATRIX = [
    # to  L0    L1    L2    L3    L4
    [0.90,0.06,0.03,0.01,0.00], # from L0
    [0.40,0.35,0.18,0.06,0.01], # L1
    [0.15,0.15,0.35,0.25,0.10], # L2
    [0.05,0.05,0.15,0.40,0.35], # L3
    [0.02,0.02,0.06,0.20,0.70], # L4
]


def ensure_transition_table(db: Session):
    existing = db.execute(select(TransitionCount)).scalars().first()
    if existing:
        return
    # seed with prior counts equivalent to DEFAULT_MATRIX * 20 (pseudo-counts)
    for i, frm in enumerate(STATES):
        for j, to in enumerate(STATES):
            db.add(TransitionCount(from_state=frm, to_state=to, count=round(DEFAULT_MATRIX[i][j]*20, 3)))
    db.commit()


def get_matrix(db: Session) -> Dict[str, Dict[str, float]]:
    ensure_transition_table(db)
    rows = db.execute(select(TransitionCount)).scalars().all()
    counts = {s: {t: SMOOTHING for t in STATES} for s in STATES}  # smoothing
    for r in rows:
        if r.from_state in counts and r.to_state in counts[r.from_state]:
            counts[r.from_state][r.to_state] += float(r.count)
    matrix = {}
    for frm in STATES:
        total = sum(counts[frm].values())
        matrix[frm] = {to: round(counts[frm][to] / total, 4) for to in STATES}
    return matrix


def get_raw_counts(db: Session) -> list[dict]:
    ensure_transition_table(db)
    rows = db.execute(select(TransitionCount).order_by(TransitionCount.from_state, TransitionCount.to_state)).scalars().all()
    return [{"from_state": r.from_state, "to_state": r.to_state, "count": round(float(r.count),3)} for r in rows]


def predict_next(current_state: str, db: Session) -> Tuple[str, float, Dict[str, float]]:
    if current_state not in STATES:
        current_state = "L0"
    matrix = get_matrix(db)
    dist = matrix[current_state]
    next_state = max(dist, key=dist.get)
    return next_state, float(dist[next_state]), dist


def update_transition(db: Session, from_state: str, to_state: str, weight: float = 1.0):
    if from_state not in STATES or to_state not in STATES:
        return False
    ensure_transition_table(db)
    row = db.execute(select(TransitionCount).where(TransitionCount.from_state==from_state, TransitionCount.to_state==to_state)).scalars().first()
    if row:
        row.count = float(row.count) + float(weight)
    else:
        db.add(TransitionCount(from_state=from_state, to_state=to_state, count=float(weight)))
    db.commit()
    return True


def explain_limitations() -> list[str]:
    return [
        "First-order Markov assumption: next state depends only on the current state, not full history.",
        "Transition probabilities are estimated from observed/simulated counts and may be biased by small samples.",
        "Laplace smoothing avoids zero probabilities but can overestimate rare transitions.",
        "Concept drift (new attack patterns) requires periodic review/retraining; this MVP does not auto-retrain the classifier from feedback.",
    ]
