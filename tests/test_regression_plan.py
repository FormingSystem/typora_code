"""Check selection, missing coverage and the limits of baseline comparisons."""
import sys
import unittest
from unittest.mock import patch
from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess

sys.dont_write_bytecode = True
import run_regression
from regression_plan import NATIVE_BASELINE, core_scripts, failure_review, regression_plan


def suite(case_id, script, implementation, level="functional"):
    return {"id": case_id, "script": script, "implementation": [implementation],
            "requirements": ["R1"], "design": "design.md", "level": level, "related_modules": ["files"]}


class RegressionPlanTest(unittest.TestCase):
    def setUp(self):
        self.cases = [suite(name, "native.ps1", "shared.ts", "system") for name in NATIVE_BASELINE]
        self.cases.extend([suite("core", "unit.mjs", "a.ts", "unit"),
                           suite("ui", "ui.cjs", "b.ts"),
                           suite("optional", "optional.py", "c.ts", "system"),
                           suite("old", "legacy.py", "d.ts", "functional")])

    def plan(self, changed=(), requirements=(), requested=(), full_catalog=False):
        return regression_plan(self.cases, changed, requirements, requested, {"unit.mjs"}, {"ui.cjs"}, full_catalog)

    def test_old_suites_always_run(self):
        cases = {c["id"]: c["phase"] for c in self.plan()["cases"]}
        self.assertEqual(cases, {**dict.fromkeys(NATIVE_BASELINE, "additional"), "core":"core", "ui":"ui", "old":"additional"})

    def test_full_catalog_includes_other_system_cases(self):
        cases = {c["id"]: c["reasons"] for c in self.plan(full_catalog=True)["cases"]}
        self.assertIn("full system catalog", cases["optional"])
        self.assertIn("functional baseline", cases["old"])

    def test_requirement_and_changed_input_select_same_extra_case_once(self):
        cases = [c for c in self.plan(["c.ts"], ["R1"], ["optional"])["cases"] if c["id"] == "optional"]
        self.assertEqual(len(cases), 1)
        self.assertEqual(set(cases[0]["reasons"]), {"requirement R1", "changed c.ts", "explicit test"})

    def test_unknown_or_unmapped_inputs_are_visible(self):
        result = self.plan(["enhancements/src/new.ts"], ["R2"])
        self.assertEqual(result["unmapped_requirements"], ["R2"])
        self.assertEqual(result["unmapped_implementation"], ["enhancements/src/new.ts"])
        with self.assertRaises(ValueError):
            self.plan(requested=["missing"])

    def test_nested_core_scripts_are_counted_and_cycles_are_rejected(self):
        scripts = {"check:core": "node scripts/one.mjs && npm run extra", "extra": "python -X utf8 scripts/two.py"}
        self.assertEqual(core_scripts(scripts), {"enhancements/scripts/one.mjs", "enhancements/scripts/two.py"})
        with self.assertRaises(ValueError):
            core_scripts({"check:core":"npm run check:core"})

    def test_committing_identical_inputs_preserves_candidate_identity(self):
        cache = Path(__file__).resolve().parents[1] / ".cache"
        cache.mkdir(exist_ok=True)
        with TemporaryDirectory(dir=cache) as directory, patch.object(run_regression, "ROOT", Path(directory)):
            def git(*args):
                subprocess.run(["git", "-c", "user.name=Test", "-c", "user.email=test@example.invalid",
                                "-c", "commit.gpgSign=false", *args], cwd=directory, check=True,
                               stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
            git("init")
            git("commit", "--allow-empty", "-m", "fixture")
            source = Path(directory) / "feature.ts"
            source.write_bytes(b"first")
            before = run_regression.candidate()
            git("add", "--", source.name)
            git("commit", "-m", "record feature")
            recorded = run_regression.candidate()
            self.assertNotEqual(before["revision"], recorded["revision"])
            self.assertEqual(before["input_sha256"], recorded["input_sha256"])
            source.write_bytes(b"second")
            self.assertNotEqual(before["input_sha256"], run_regression.candidate()["input_sha256"])

    def test_previous_failure_does_not_auto_waive_a_failure(self):
        candidate = {"key":"case", "status":"failed", "log":"new.log", "method":"new"}
        baseline = {"run_id":"old", "candidate":{"revision":"abc"},
                    "results":{"case":{"status":"failed", "log":"old.log", "method":"old"}}}
        review = failure_review(candidate, [], baseline)
        self.assertEqual(review["change_relationship"], "undetermined")
        self.assertEqual(review["prior_observation"]["log"], "old.log")
        self.assertIs(review["prior_observation"]["same_entry_script"], False)
        self.assertIsNone(review["prior_observation"]["same_runtime"])
        candidate.update(method="old", fixture_sha256="different", runtime="Windows 11")
        baseline["results"]["case"].update(fixture_sha256="original", runtime="Windows 10")
        compared = failure_review(candidate, [], baseline)["prior_observation"]
        self.assertTrue(compared["same_entry_script"])
        self.assertFalse(compared["same_fixture"])
        self.assertFalse(compared["same_runtime"])


if __name__ == "__main__":
    unittest.main()
