import json
import uuid
import random
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import List
import numpy as np
import pandas as pd
from joblib import dump
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, precision_recall_fscore_support, confusion_matrix, classification_report
from sklearn.model_selection import train_test_split

LABELS = ["L0", "L1", "L2", "L3", "L4"]
LABEL_NAMES = {
    "L0": "Normal",
    "L1": "Scanning/Recon",
    "L2": "Possible exploitation",
    "L3": "Attack in progress",
    "L4": "Compromised/critical impact",
}

FEATURES = [
    "failed_logins", "packet_count", "byte_count", "duration",
    "dst_port", "src_port_is_privileged", "protocol_tcp", "protocol_udp",
    "exposed_services", "anomaly_score", "patch_age_days", "data_sensitivity",
    "bytes_per_packet", "packets_per_second",
]

# Transparent mapping from common CICIDS-style labels to prototype risk states.
CICIDS_MAP = {
    "BENIGN": "L0",
    "PORTSCAN": "L1",
    "PATATOR": "L1",
    "FTP-PATATOR": "L1",
    "SSH-PATATOR": "L1",
    "DDOS": "L3",
    "DOS HULK": "L3",
    "DOS GOLDENEYE": "L3",
    "DOS SLOWLORIS": "L3",
    "DOS SLOWHTTPTEST": "L3",
    "DOS": "L3",
    "INFILTRATION": "L4",
    "HEARTBLEED": "L4",
    "WEB ATTACK � BRUTE FORCE": "L2",
    "WEB ATTACK � XSS": "L2",
    "WEB ATTACK � SQL INJECTION": "L3",
    "WEB ATTACK": "L2",
    "BOT": "L3",
}

RNG = random.Random(42)


def _choice(lst):
    return lst[RNG.randrange(len(lst))]


def generate_synthetic_dataset(n: int = 2400) -> pd.DataFrame:
    rows = []
    scenarios = ["normal"] * 10 + ["scan", "exploit", "attack", "compromised"]
    for _ in range(n):
        scenario = _choice(scenarios)
        proto = _choice(["TCP", "UDP", "ICMP"])
        src_priv = 1 if RNG.random() < 0.1 else 0
        if scenario == "normal":
            failed = int(RNG.expovariate(1/1.2)); packets = RNG.randint(1, 120); bytes_ = packets * RNG.randint(40, 900)
            duration = max(0.05, RNG.random()*30); dst = _choice([80,443,53,123,1883,8080]); exposed=RNG.randint(0,2)
            anomaly = min(1, abs(RNG.gauss(0.12,0.08))); patch=RNG.randint(0,60); sens=RNG.randint(1,3); label="L0"
        elif scenario == "scan":
            failed = RNG.randint(0,8); packets = RNG.randint(20, 400); bytes_ = packets * RNG.randint(40, 90)
            duration = max(0.01, RNG.random()*5); dst = RNG.randint(1, 1024); exposed=RNG.randint(1,5)
            anomaly = min(1, abs(RNG.gauss(0.45,0.12))); patch=RNG.randint(10,120); sens=RNG.randint(1,4); label="L1"
        elif scenario == "exploit":
            failed = RNG.randint(2,30); packets = RNG.randint(30, 600); bytes_ = packets * RNG.randint(80, 400)
            duration = max(0.05, RNG.random()*20); dst = _choice([22,80,443,445,3389,8080]); exposed=RNG.randint(2,8)
            anomaly = min(1, abs(RNG.gauss(0.65,0.1))); patch=RNG.randint(30,240); sens=RNG.randint(2,5); label="L2"
        elif scenario == "attack":
            failed = RNG.randint(10,120); packets = RNG.randint(200, 5000); bytes_ = packets * RNG.randint(100, 1500)
            duration = max(0.1, RNG.random()*60); dst = _choice([22,80,443,445,3389]); exposed=RNG.randint(3,10)
            anomaly = min(1, abs(RNG.gauss(0.82,0.08))); patch=RNG.randint(30,365); sens=RNG.randint(2,5); label="L3"
        else: # compromised
            failed = RNG.randint(5,60); packets = RNG.randint(300, 8000); bytes_ = packets * RNG.randint(200, 2000)
            duration = max(1, RNG.random()*120); dst = _choice([22,443,445,3389,5000]); exposed=RNG.randint(4,12)
            anomaly = min(1, abs(RNG.gauss(0.93,0.05))); patch=RNG.randint(60,500); sens=RNG.randint(3,5); label="L4"
        bpp = bytes_ / max(packets,1)
        pps = packets / max(duration,0.1)
        rows.append({
            "failed_logins": failed, "packet_count": packets, "byte_count": bytes_, "duration": round(duration,3),
            "dst_port": dst, "src_port_is_privileged": src_priv, "protocol_tcp": 1 if proto=="TCP" else 0,
            "protocol_udp": 1 if proto=="UDP" else 0, "exposed_services": exposed, "anomaly_score": round(anomaly,4),
            "patch_age_days": patch, "data_sensitivity": sens, "bytes_per_packet": round(bpp,3),
            "packets_per_second": round(pps,3), "label": label
        })
    return pd.DataFrame(rows)


def map_cicids_label(raw: str) -> str:
    key = str(raw).strip().upper()
    if key in CICIDS_MAP:
        return CICIDS_MAP[key]
    for k, v in CICIDS_MAP.items():
        if k in key:
            return v
    return "L0"


def load_cicids_csv(path: Path) -> pd.DataFrame:
    # Best-effort loader for a CICIDS2017-style CSV. Uses available columns; fills missing with safe defaults.
    df = pd.read_csv(path)
    # normalize column names
    cols = {c: c.strip().lower().replace(' ', '_') for c in df.columns}
    df = df.rename(columns=cols)
    label_col = None
    for cand in ["label", "class", "attack_label"]:
        if cand in df.columns:
            label_col = cand; break
    if label_col is None:
        raise ValueError("No label column found in CSV")
    out = pd.DataFrame()
    out["failed_logins"] = 0
    out["packet_count"] = df.get("total_fwd_packets", df.get("tot_fwd_pkts", pd.Series([10]*len(df)))).fillna(10).astype(float)
    out["byte_count"] = (df.get("total_length_of_fwd_packets", df.get("totlen_fwd_pkts", out["packet_count"]*500)) + df.get("total_length_of_bwd_packets", df.get("totlen_bwd_pkts", 0))).fillna(1000).astype(float)
    out["duration"] = (df.get("flow_duration", pd.Series([1000]*len(df))).fillna(1000).astype(float) / 1_000_000).clip(lower=0.01)
    out["dst_port"] = df.get("destination_port", df.get("dst_port", pd.Series([80]*len(df)))).fillna(80).astype(float)
    out["src_port_is_privileged"] = (df.get("source_port", df.get("src_port", pd.Series([50000]*len(df)))).fillna(50000).astype(float) < 1024).astype(int)
    proto = df.get("protocol", pd.Series([6]*len(df))).fillna(6).astype(float)
    out["protocol_tcp"] = (proto == 6).astype(int)
    out["protocol_udp"] = (proto == 17).astype(int)
    # derive proxies
    out["exposed_services"] = (out["dst_port"].isin([21,22,23,25,80,443,445,3389,8080])).astype(int) * 3 + 1
    # anomaly proxy from flow rates
    rate = (out["packet_count"] / out["duration"]).replace([np.inf, -np.inf], 0).fillna(0)
    out["anomaly_score"] = (rate / (rate.quantile(0.99) + 1)).clip(0,1)
    out["patch_age_days"] = 60
    out["data_sensitivity"] = 3
    out["bytes_per_packet"] = (out["byte_count"] / out["packet_count"].replace(0,1)).fillna(0)
    out["packets_per_second"] = (out["packet_count"] / out["duration"].replace(0,1)).fillna(0)
    out["label"] = df[label_col].apply(map_cicids_label)
    # keep numeric and sane
    for c in FEATURES:
        out[c] = pd.to_numeric(out[c], errors="coerce").fillna(0)
    return out[FEATURES + ["label"]]


def train_and_save(csv_path: Path | None = None, out_dir: Path | None = None) -> dict:
    base = Path(__file__).resolve().parents[1]
    data_dir = base / "data"
    model_dir = out_dir or (base / "models")
    data_dir.mkdir(parents=True, exist_ok=True)
    model_dir.mkdir(parents=True, exist_ok=True)

    if csv_path and Path(csv_path).exists():
        df = load_cicids_csv(Path(csv_path))
        source = str(csv_path)
    else:
        df = generate_synthetic_dataset(2400)
        source = "synthetic_generated"
    synth_path = data_dir / "synthetic_training.csv"
    if source == "synthetic_generated":
        df.to_csv(synth_path, index=False)

    X = df[FEATURES]
    y = df["label"]
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, random_state=42, stratify=y)
    clf = RandomForestClassifier(n_estimators=160, max_depth=14, random_state=42, class_weight="balanced", n_jobs=-1)
    clf.fit(X_train, y_train)
    preds = clf.predict(X_test)
    acc = float(accuracy_score(y_test, preds))
    precision, recall, f1, _ = precision_recall_fscore_support(y_test, preds, labels=LABELS, average="weighted", zero_division=0)
    cm = confusion_matrix(y_test, preds, labels=LABELS).tolist()
    report = classification_report(y_test, preds, labels=LABELS, output_dict=True, zero_division=0)

    metrics = {
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "data_source": source,
        "rows_total": int(len(df)),
        "rows_train": int(len(X_train)),
        "rows_test": int(len(X_test)),
        "labels": LABELS,
        "label_names": LABEL_NAMES,
        "features": FEATURES,
        "accuracy": round(acc, 4),
        "precision_weighted": round(float(precision), 4),
        "recall_weighted": round(float(recall), 4),
        "f1_weighted": round(float(f1), 4),
        "confusion_matrix": {"labels": LABELS, "matrix": cm},
        "per_class": {k: {"precision": round(v["precision"],4), "recall": round(v["recall"],4), "f1": round(v["f1-score"],4), "support": int(v["support"]) } for k,v in report.items() if k in LABELS},
        "model": "RandomForestClassifier (scikit-learn baseline)",
        "notes": "Metrics computed on held-out test split. Synthetic data used for demo when no CICIDS CSV supplied. L0-L4 are prototype risk mappings, not native dataset labels."
    }
    dump({"model": clf, "features": FEATURES, "labels": LABELS, "label_names": LABEL_NAMES, "metrics": metrics}, model_dir / "risk_model.joblib")
    (model_dir / "metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    return metrics


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("--csv", help="Path to CICIDS2017-style CSV", default=None)
    args = parser.parse_args()
    m = train_and_save(Path(args.csv) if args.csv else None)
    print(json.dumps({k: m[k] for k in ["accuracy","precision_weighted","recall_weighted","f1_weighted","rows_total","data_source"]}, indent=2))
