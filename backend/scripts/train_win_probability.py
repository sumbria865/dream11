import argparse
import json
import zipfile
from datetime import datetime
from pathlib import Path
from typing import Any

from sklearn.linear_model import LogisticRegression
from sklearn.metrics import brier_score_loss, log_loss, roc_auc_score
from sklearn.preprocessing import StandardScaler

FEATURES = (
    "runs_required",
    "balls_remaining",
    "wickets_remaining",
    "current_run_rate",
    "required_run_rate",
    "run_rate_gap",
    "target",
    "innings_progress",
)
DATASET_URL = "https://cricsheet.org/downloads/t20s_json.zip"
LICENSE_NAME = "Open Data Commons Attribution License (ODC-BY) 1.0"


def _features(
    runs: int,
    legal_balls: int,
    wickets: int,
    target: int,
    balls_limit: int,
) -> dict[str, float]:
    balls_remaining = max(0, balls_limit - legal_balls)
    runs_required = max(0, target - runs)
    current_rate = runs * 6 / legal_balls if legal_balls else 0.0
    required_rate = runs_required * 6 / balls_remaining if balls_remaining else 0.0
    return {
        "runs_required": float(runs_required),
        "balls_remaining": float(balls_remaining),
        "wickets_remaining": float(max(0, 10 - wickets)),
        "current_run_rate": current_rate,
        "required_run_rate": required_rate,
        "run_rate_gap": required_rate - current_rate,
        "target": float(target),
        "innings_progress": legal_balls / balls_limit if balls_limit else 0.0,
    }


def _match_examples(match: dict[str, Any]) -> tuple[int, int, list[dict[str, float]]] | None:
    info = match.get("info", {})
    outcome = info.get("outcome", {})
    if (
        info.get("gender") != "male"
        or info.get("match_type") not in {"T20", "IT20"}
        or info.get("method")
        or outcome.get("winner") not in info.get("teams", [])
    ):
        return None

    innings = match.get("innings", [])
    if len(innings) < 2 or any(item.get("super_over") for item in innings):
        return None
    chase = innings[1]
    target_data = chase.get("target", {})
    target = target_data.get("runs")
    overs_limit = target_data.get("overs") or info.get("overs")
    if not isinstance(target, int) or not isinstance(overs_limit, int) or target <= 0:
        return None
    year = datetime.fromisoformat(info["dates"][0]).year
    label = int(outcome["winner"] == chase.get("team"))
    balls_limit = overs_limit * int(info.get("balls_per_over", 6))
    runs = legal_balls = wickets = 0
    examples = []

    for over in chase.get("overs", []):
        for delivery in over.get("deliveries", []):
            runs_data = delivery.get("runs", {})
            runs += int(runs_data.get("total", 0))
            extras = delivery.get("extras", {})
            if not extras.get("wides") and not extras.get("noballs"):
                legal_balls += 1
            wickets += sum(
                1 for dismissal in delivery.get("wickets", [])
                if dismissal.get("kind") != "retired hurt"
            )
            if runs < target and legal_balls < balls_limit and wickets < 10:
                examples.append(_features(runs, legal_balls, wickets, target, balls_limit))

    if not examples:
        return None
    return year, label, examples


def _read_dataset(
    archive: Path,
) -> tuple[list[list[float]], list[int], list[int], list[str]]:
    vectors: list[list[float]] = []
    labels: list[int] = []
    years: list[int] = []
    match_ids: list[str] = []
    with zipfile.ZipFile(archive) as source:
        for name in source.namelist():
            if not name.lower().endswith(".json"):
                continue
            try:
                match = json.loads(source.read(name))
                match_examples = _match_examples(match)
            except (KeyError, TypeError, ValueError, json.JSONDecodeError):
                continue
            if match_examples is None:
                continue
            year, label, examples = match_examples
            for example in examples:
                vectors.append([example[key] for key in FEATURES])
                labels.append(label)
                years.append(year)
                match_ids.append(Path(name).stem)
    return vectors, labels, years, match_ids


def train(archive: Path, output: Path, train_through: int) -> dict[str, Any]:
    vectors, labels, years, match_ids = _read_dataset(archive)
    train_indexes = [i for i, year in enumerate(years) if year <= train_through]
    test_indexes = [i for i, year in enumerate(years) if year > train_through]
    if not train_indexes or not test_indexes:
        raise ValueError("The archive needs completed male T20 matches on both sides of the time split.")

    x_train = [vectors[i] for i in train_indexes]
    y_train = [labels[i] for i in train_indexes]
    x_test = [vectors[i] for i in test_indexes]
    y_test = [labels[i] for i in test_indexes]
    scaler = StandardScaler().fit(x_train)
    x_train_scaled = scaler.transform(x_train)
    x_test_scaled = scaler.transform(x_test)
    model = LogisticRegression(C=0.5, max_iter=1000, random_state=42)
    model.fit(x_train_scaled, y_train)
    probabilities = model.predict_proba(x_test_scaled)[:, 1]
    baseline = sum(y_train) / len(y_train)
    train_years = [years[i] for i in train_indexes]
    test_years = [years[i] for i in test_indexes]

    result = {
        "model": "T20 chase logistic regression",
        "features": list(FEATURES),
        "means": scaler.mean_.tolist(),
        "scales": scaler.scale_.tolist(),
        "coefficients": model.coef_[0].tolist(),
        "intercept": float(model.intercept_[0]),
        "training": {
            "dataset": "Cricsheet T20 and T20I JSON ball-by-ball data, male matches",
            "dataset_url": DATASET_URL,
            "license": LICENSE_NAME,
            "attribution": "Cricsheet (https://cricsheet.org/), ODC-BY 1.0",
            "train_through_year": train_through,
            "training_years": [min(train_years), max(train_years)],
            "test_years": [min(test_years), max(test_years)],
            "training_states": len(train_indexes),
            "test_states": len(test_indexes),
            "training_matches": len({match_ids[i] for i in train_indexes}),
            "test_matches": len({match_ids[i] for i in test_indexes}),
            "test_brier_score": float(brier_score_loss(y_test, probabilities)),
            "baseline_brier_score": float(
                brier_score_loss(y_test, [baseline] * len(y_test))
            ),
            "test_log_loss": float(log_loss(y_test, probabilities)),
            "test_roc_auc": float(roc_auc_score(y_test, probabilities)),
        },
    }
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description="Train a time-split T20 chase win-probability model.")
    parser.add_argument("--archive", required=True, type=Path, help="Cricsheet JSON ZIP archive")
    parser.add_argument(
        "--output",
        type=Path,
        default=Path(__file__).parents[1] / "app" / "data" / "t20_win_probability.json",
    )
    parser.add_argument("--train-through", type=int, default=2022)
    arguments = parser.parse_args()
    result = train(arguments.archive, arguments.output, arguments.train_through)
    print(json.dumps(result["training"], indent=2))


if __name__ == "__main__":
    main()
