"""SI properties, parts and an independent first-law check for each run."""
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CP = 3800.0       # J/(kg K), assumed water/glycol blend
RHO = 1030.0      # kg/m^3
PACK = 31000.0    # J/K, effective thermal capacity of the active pack region
PARTS = ("engine", "drive", "body", "front", "rear", "pump", "tank", "rad", "fan", "plate",
         "tires", "brakes", "diff")


def air(t, rh):
    """Ideal mixture. Saturation pressure from a Magnus approximation in Pa."""
    vapor = rh / 100 * 610.94 * math.exp(17.625 * t / (t + 243.04))
    dry_density = (101325 - vapor) / (287.05 * (273.15 + t))
    vapor_density = vapor / (461.5 * (273.15 + t))
    density = dry_density + vapor_density
    cp = (1005 * dry_density + 1860 * vapor_density) / density
    return dict(rho=density, aircp=cp, vapor=vapor)


def catalog():
    data = json.loads((ROOT / "catalog.json").read_text(encoding="utf8"))
    data.update(cp=CP, rho=RHO, pack=PACK, parts=list(PARTS))
    for track in data["tracks"]:
        track.update(air(track["temp"], track["rh"]))
    return data


def validate_run(data, run):
    """Rebuild the design in Python and compare integrated flows with final temperatures."""
    pick = run["build"]
    def index(key, options):
        n = pick[key]
        if type(n) is not int or not 0 <= n < len(options):
            raise ValueError("Invalid selection")
        return options[n]

    selected = {k: index(k, data[k]) for k in PARTS}
    track = index("track", data["tracks"])
    budget = index("level", data["budgets"])
    plant = selected["engine"]
    cost = data["chassis"]["cost"] + sum(p["cost"] for p in selected.values())
    if (run["kind"] == "race" and cost > budget) or (pick["plate"] and not plant["battery"]):
        raise ValueError("Incompatible configuration")
    m = (selected["tank"]["litres"] + 2) * RHO / 1000
    mass = m + data["chassis"]["kg"] + sum(p["kg"] for p in selected.values())
    is_ev = plant["family"] == "Electric"
    if type(pick["laps"]) is not int or pick["laps"] not in (1, 2, 3):
        raise ValueError("Invalid race length")
    scale = pick.get("fuelScale", 10)
    if type(scale) is not int or scale not in (1, 10):
        raise ValueError("Invalid race fuel scale")
    fuel = 0 if is_ev else 2 + 1.5 * pick["laps"] * scale
    mass += fuel
    t = track["temp"]
    start = (max(20, t + 15) if is_ev else 78, max(12, t + 9) if is_ev else 54, max(t, 30))
    caps = (plant["capacity"], m * CP, PACK if plant["battery"] else 0)
    vals = ("hot", "water", "cell", "heat", "out", "time", "work", "aux", "peak")
    if not all(math.isfinite(float(run[k])) and abs(run[k]) < 1e13 for k in vals):
        raise ValueError("Invalid telemetry")
    stored = sum(c * (run[key] - initial)
                 for key, initial, c in zip(vals[:3], start, caps))
    residual = run["heat"] - run["out"] - stored
    ok = abs(residual) < max(0.1, abs(run["heat"]) * 1e-6)
    input_residual = None
    if "fuelUsed" in run or "electricJ" in run:
        fuel_kg, electric_j = run.get("fuelUsed"), run.get("electricJ")
        if any(type(x) not in (int, float) or not 0 <= x < 1e13 for x in (fuel_kg, electric_j)):
            raise ValueError("Invalid source energy")
        required = run["work"] / plant["eta"] + (0 if is_ev else 2400 * run["time"])
        fraction = 0 if is_ev else 0.77 if plant["battery"] else 1
        input_residual = fuel_kg * 43e6 + electric_j - required
        tol = max(0.1, abs(required) * 1e-6)
        ok = ok and abs(input_residual) < tol and abs(fuel_kg * 43e6 - required * fraction) < tol
    draw = min(fuel, scale * run.get("fuelUsed", 0)) if run["kind"] == "race" else 0
    return dict(tankDraw=draw, finishMass=mass-draw, id=str(run["id"])[:60], stored=stored, residual=residual, mass=mass,
                cost=cost, ok=ok, inputResidual=input_residual)
