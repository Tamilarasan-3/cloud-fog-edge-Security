import argparse
import csv
from collections import Counter
from pathlib import Path

import joblib
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import classification_report
from sklearn.model_selection import train_test_split

from app.risk import FEATURE_NAMES, MODEL_PATH

VALID_LEVELS = {"Low", "Guarded", "High", "Critical"}
LIMITS = {
    "failed_logins": (0, 10000),
    "patch_age_days": (0, 3650),
    "exposed_services": (0, 1000),
    "anomaly_score": (0, 1),
    "data_sensitivity": (1, 5),
}


def load_dataset(csv_path: Path) -> tuple[list[list[float]], list[str]]:
    with csv_path.open(newline="", encoding="utf-8-sig") as source:
        reader = csv.DictReader(source)
        required_columns = {*FEATURE_NAMES, "risk_level"}
        missing = required_columns - set(reader.fieldnames or [])
        if missing:
            raise ValueError(f"CSV is missing columns: {', '.join(sorted(missing))}")

        features = []
        labels = []
        for row_number, row in enumerate(reader, start=2):
            try:
                values = [float(row[name]) for name in FEATURE_NAMES]
            except (TypeError, ValueError) as error:
                raise ValueError(f"Invalid numeric feature on CSV row {row_number}") from error
            for name, value in zip(FEATURE_NAMES, values):
                minimum, maximum = LIMITS[name]
                if not minimum <= value <= maximum:
                    raise ValueError(f"{name} out of range on CSV row {row_number}")
            label = row["risk_level"].strip()
            if label not in VALID_LEVELS:
                raise ValueError(f"Invalid risk_level on CSV row {row_number}: {label}")
            features.append(values)
            labels.append(label)

    counts = Counter(labels)
    if len(features) < 20 or len(counts) < 2 or min(counts.values(), default=0) < 2:
        raise ValueError("Provide at least 20 labeled rows, two risk levels, and two rows per level")
    return features, labels


def train(csv_path: Path, output_path: Path) -> None:
    features, labels = load_dataset(csv_path)
    train_features, test_features, train_labels, test_labels = train_test_split(
        features,
        labels,
        test_size=0.25,
        random_state=42,
        stratify=labels,
    )
    model = RandomForestClassifier(
        n_estimators=300,
        class_weight="balanced_subsample",
        min_samples_leaf=2,
        random_state=42,
        n_jobs=-1,
    )
    model.fit(train_features, train_labels)
    print(classification_report(test_labels, model.predict(test_features), zero_division=0))
    model.fit(features, labels)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump({"model": model, "feature_names": list(FEATURE_NAMES)}, output_path)
    print(f"Saved model to {output_path}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Train the Sentinel risk classifier from labeled telemetry.")
    parser.add_argument("csv_path", type=Path, help="Labeled CSV; do not use synthetic dashboard telemetry")
    parser.add_argument("--output", type=Path, default=MODEL_PATH)
    arguments = parser.parse_args()
    train(arguments.csv_path, arguments.output)


if __name__ == "__main__":
    main()
