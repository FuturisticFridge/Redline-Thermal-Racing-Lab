"""Run from the app folder with python -m unittest discover -s tests -v."""
import json
from pathlib import Path
import shutil
import subprocess
import unittest

from engineering import air, catalog, validate_run


class Redline(unittest.TestCase):
    def test_air(self):
        dry, humid = air(35, 0), air(35, 95)
        self.assertGreater(dry["rho"], humid["rho"])
        self.assertLess(dry["aircp"], humid["aircp"])
        self.assertGreater(air(-12, 74)["rho"], air(41, 18)["rho"])

    def test_distribution(self):
        root = Path(__file__).resolve().parents[1]
        data = catalog()
        self.assertEqual(len(data["tracks"]), 4)
        self.assertEqual(len(data["engine"]), 6)
        self.assertEqual(data["engine"][5]["torque"], 825)
        self.assertEqual([e.get("nitrous", 0) for e in data["engine"]], [0, 4, 8, 0, 0, 8])
        for key in ("pump", "rad", "tank", "body", "drive", "front", "rear",
                    "tires", "brakes", "diff"):
            self.assertEqual(len(data[key]), 3)
        for i in range(4):
            self.assertGreater((root / "game" / f"track{i}.jpg").stat().st_size, 1000)
        for filename in ("index.html","race.js","model.js","vehicle.js","scenery.js",
                         "vendor/three.min.js","lab-ui.js","lab.css","view.js","main.js","audio.js","hud.js","ui.css","race.css"):
            self.assertTrue((root / "game" / filename).is_file(), filename)

    def setUp(self):
        self.data = catalog()
        build = dict.fromkeys(self.data["parts"], 0)
        build.update(level=0, track=0, laps=1)
        self.idle = dict(build=build, kind="race", id="test", hot=78, water=54, cell=41,
                         heat=0, out=0, time=0, work=0, aux=0, peak=78)

    def test_invalid_builds(self):
        for bad in ({"laps": True}, {"laps": 4}, {"laps": 5}, {"laps": 0}, {"brakes": -1},
                    {"diff": 3}, {"tires": 1.0}, {"plate": 1}, {"level": 2, "engine": 2},
                    {"fuelScale": True}, {"fuelScale": 0}, {"fuelScale": 2},
                    {"fuelScale": 1.0}, {"fuelScale": "10"}, {"fuelScale": None}):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                validate_run(self.data, dict(self.idle, build={**self.idle["build"], **bad}))

    def test_grid_mass(self):
        def grid(engine, laps, **options):
            build = dict(self.idle["build"], engine=engine, laps=laps)
            build.update(options)
            return validate_run(self.data, dict(self.idle, build=build))["mass"]
        for engine in range(6):
            per_lap = 0 if engine in (3, 4) else 1.5
            for laps in (1, 2, 3):
                real = grid(engine, laps, fuelScale=1)
                demo = grid(engine, laps, fuelScale=10)
                self.assertEqual(demo, grid(engine, laps))
                self.assertAlmostEqual(real-grid(engine, 1, fuelScale=1), per_lap*(laps-1))
                self.assertAlmostEqual(demo-real, per_lap*laps*9)

    def test_fuel_audit(self):
        # The same energy input in both modes. Only the on-road payload changes.
        for scale in (1, 10):
            build = dict(self.idle["build"], fuelScale=scale)
            for fuel in (.1, 4):
                work = fuel * 43e6 * self.data["engine"][0]["eta"]
                sample = dict(self.idle, build=build, work=work, fuelUsed=fuel, electricJ=0)
                audit = validate_run(self.data, sample)
                self.assertTrue(audit["ok"])
                draw = min(2 + 1.5*scale, fuel*scale)
                self.assertAlmostEqual(audit["tankDraw"], draw)
                self.assertAlmostEqual(audit["finishMass"], audit["mass"]-draw)
                bench = validate_run(self.data, dict(sample, kind="bench"))
                self.assertTrue(bench["ok"])
                self.assertEqual(bench["tankDraw"], 0)
                self.assertEqual(bench["finishMass"], bench["mass"])

    def test_input_validation(self):
        self.assertTrue(validate_run(self.data, self.idle)["ok"])
        for inputs in ({"fuelUsed": 0}, {"electricJ": 0},
                       {"fuelUsed": -1, "electricJ": 0},
                       {"fuelUsed": 0, "electricJ": float("inf")},
                       {"fuelUsed": float("nan"), "electricJ": 0}):
            with self.subTest(inputs=inputs), self.assertRaises(ValueError):
                validate_run(self.data, {**self.idle, **inputs})


@unittest.skipUnless(shutil.which("node"), "Node.js is needed for browser-model tests")
class Solver(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = catalog()
        result = subprocess.run(
            ["node", str(Path(__file__).with_name("simulation.cjs"))],
            input=json.dumps(cls.data), text=True, capture_output=True, timeout=60)
        if result.returncode:
            raise AssertionError(result.stderr)
        cls.runs = json.loads(result.stdout)
        cls.rows = cls.runs["out"]

    def test_simulations(self):
        bench = [r for r in self.rows if r["kind"] == "bench"]
        races = [r for r in self.rows if r["kind"] == "race" and not r["rival"]]
        rivals = [r for r in self.rows if r["rival"]]
        self.assertEqual(len(bench), 52)
        self.assertEqual(len(races), 21)
        self.assertEqual(len(rivals), 12)
        self.assertEqual({r["build"]["fuelScale"] for r in races}, {1, 10})
        successful_finishes = {(r["build"]["track"], r["build"]["laps"])
                               for r in races if not r["failed"]}
        self.assertEqual(successful_finishes,
                         {(t, n) for t in range(4) for n in (1, 2, 3)})
        self.assertTrue(any(r["failed"] for r in races))
        checks = [validate_run(self.data, row) for row in self.rows]
        for row, result in zip(self.rows, checks):
            with self.subTest(run=row["id"]):
                self.assertTrue(result["ok"])
                self.assertAlmostEqual(result["mass"], row["gridMass"])
                self.assertAlmostEqual(result["tankDraw"], row["tankDraw"])
                self.assertAlmostEqual(result["finishMass"], row["finishMass"])
                self.assertEqual(result["cost"], row["cost"])
        worst = max(abs(r["residual"]) for r in checks)
        input_worst = max(abs(r["inputResidual"]) for r in checks)
        self.assertLess(worst, .001)
        self.assertLess(input_worst, .001)
        print(f"\n{len(checks)} energy checks "
              f"({len(bench)} bench, {len(races)} player, {len(rivals)} rival)")
        print(f"Maximum residuals (thermal {worst:.3g} J, source {input_worst:.3g} J)")

    def test_reject_inconsistent_runs(self):
        sample = self.rows[0]
        self.assertFalse(validate_run(self.data, dict(sample, heat=sample["heat"]+100))["ok"])
        self.assertFalse(validate_run(self.data, dict(sample, fuelUsed=sample["fuelUsed"]+.1))["ok"])
        # Correct total input with an incorrect fuel-to-battery split.
        hybrid = next(r for r in self.rows if r["build"]["engine"] == 5)
        swapped = dict(hybrid, fuelUsed=0, electricJ=hybrid["electricJ"]+hybrid["fuelUsed"]*43e6)
        check = validate_run(self.data, swapped)
        self.assertLess(abs(check["inputResidual"]), .001)
        self.assertFalse(check["ok"])

    def test_ram_air_and_time_step(self):
        runs = self.runs
        self.assertLess(runs["peakFast"], runs["peakSlow"])
        self.assertGreater(runs["deratingSlow"], runs["deratingFast"])
        self.assertLess(runs["error"], .05)
        print(f"\n35% load at 45 and 207 km/h: {runs['peakSlow']:.2f} and {runs['peakFast']:.2f} C")
        print(f"45% load derating: {runs['deratingSlow']:.2f} and {runs['deratingFast']:.2f} s")
        print(f"Peak change after halving thermal step: {runs['error']:.5f} C")

    def test_compressor_response(self):
        belt, turbo = self.runs["compressorTests"]
        self.assertGreater(belt["loaded"], turbo["loaded"])
        self.assertLess(belt["lifted"]/belt["loaded"], turbo["lifted"]/turbo["loaded"])

    def test_nitrous(self):
        cases = self.runs["boostTests"]
        self.assertEqual([(row["engine"], row["seconds"]) for row in cases],
                         [(1, 4), (2, 8), (5, 8)])
        for row in cases:
            self.assertGreater(row["boosted"], row["plain"])
            self.assertAlmostEqual(row["workRatio"], 1.35)
            self.assertAlmostEqual(row["partial"], 1 + 1/60)
            self.assertAlmostEqual(row["added"], row["partial"] + row["seconds"])
            self.assertAlmostEqual(row["used"] + row["left"], row["seconds"] + row["added"])

    def test_rival_laps(self):
        traces = self.runs["rivalTests"]
        self.assertEqual(len(traces), 12)
        self.assertEqual({t["engine"] for t in traces}, set(range(6)))
        self.assertEqual({(t["track"], t["name"]) for t in traces},
                         {(i, name) for i in range(4) for name in ("Vega", "Ito", "Ortiz")})
        for trace in traces:
            with self.subTest(track=trace["track"], rival=trace["name"]):
                limit = self.data["engine"][trace["engine"]].get("nitrous", 0)
                splits = trace["splits"]
                self.assertEqual(len(splits), 3)
                for lap in splits:
                    self.assertGreater(lap["drift"], 0)
                    self.assertEqual(lap["used"] > 0, limit > 0)
                    self.assertLessEqual(lap["used"], limit + 1e-8)
                self.assertAlmostEqual(trace["used"], sum(x["used"] for x in splits))
                self.assertAlmostEqual(trace["added"], sum(x["used"] for x in splits[:-1]))

    def test_drift_and_wear(self):
        fwd, rwd, awd = self.runs["driftTests"]
        self.assertGreater(rwd["intensity"], awd["intensity"])
        self.assertGreater(awd["intensity"], fwd["intensity"])
        self.assertTrue(all(x["wear"] > 1 for x in (fwd, rwd, awd)))


if __name__ == "__main__":
    unittest.main()
