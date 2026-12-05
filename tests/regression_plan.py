"""Select additional cases and retain evidence for regression review."""
import re


NATIVE_BASELINE = (
    "TC-files-drag-native-001", "TC-git-interactions-native-001",
    "TC-git-images-native-001", "TC-search-preview-native-001",
    "TC-reading-preview-media-native",
)


def core_scripts(scripts):
    """Resolve the existing npm core chain, including nested check commands."""
    paths = set()

    def visit(name, parents):
        if name in parents:
            raise ValueError(f"Recursive npm script: {name}")
        for step in scripts[name].split(" && "):
            words = step.split()
            if words[:2] == ["npm", "run"]:
                visit(words[2], parents | {name})
            else:
                paths.update("enhancements/" + word for word in words
                             if re.fullmatch(r"scripts/[\w.-]+\.(mjs|cjs|py|js)", word))

    visit("check:core", set())
    return paths


def case_inputs(case):
    files = [case["script"], *case["implementation"]]
    files.extend(case[key] for key in ("runner", "fixture") if case.get(key))
    return set(files)


def regression_plan(cases, changed, requirements, requested, core, ui, full_catalog=False, *,
                    renames=None, previous_inputs=None):
    known = {case["id"] for case in cases}
    unknown = (set(NATIVE_BASELINE) | set(requested)) - known
    if unknown:
        raise ValueError(f"Unknown test IDs: {sorted(unknown)}")
    requirements = set(requirements)
    covered = set()
    mapped_inputs = set()
    previous_inputs = previous_inputs or {}
    plan = []
    for case in cases:
        inputs = case_inputs(case)
        mapped_inputs.update(inputs)
        matches = sorted(inputs.intersection(changed))
        matched_requirements = sorted(requirements.intersection(case["requirements"]))
        covered.update(matched_requirements)
        reasons = []
        if case["level"] in {"unit", "functional"}:
            reasons.append(case["level"] + " baseline")
        elif full_catalog:
            reasons.append("full system catalog")
        if case["id"] in NATIVE_BASELINE:
            reasons.append("native baseline")
        if case["id"] in requested:
            reasons.append("explicit test")
        reasons.extend("requirement " + item for item in matched_requirements)
        reasons.extend("changed " + item for item in matches)
        reasons.extend("base mapping " + item for item in previous_inputs.get(case["id"], []) if item not in matches)
        entry = case["script"]
        if entry in ui and not case.get("fixture"):
            phase = "ui"
        elif entry in core and not case.get("runner") and not case.get("fixture"):
            phase = "core"
        elif reasons:
            phase = "additional"
        else:
            continue
        plan.append({"id": case["id"], "phase": phase, "level": case["level"],
                     "script": entry, "requirements": case["requirements"],
                     "design": case["design"], "related_modules": case["related_modules"],
                     "expected": case.get("expected", []),
                     "reasons": reasons or [phase + " baseline"]})
    unmapped = sorted(requirements - covered)
    mapped_renames = {old for old, new in (renames or {}).items() if new in mapped_inputs}
    unmapped_inputs = sorted(path for path in changed
                             if path.startswith(("enhancements/src/", "enhancements/vendor/"))
                             and path not in mapped_inputs and path not in mapped_renames)
    retired = {case_id: paths for case_id, paths in previous_inputs.items() if case_id not in known}
    return {"cases": plan, "unmapped_requirements": unmapped, "unmapped_implementation": unmapped_inputs,
            "base_only_case_inputs": retired}


def comparable(before, after, field):
    if before.get(field) is None or after.get(field) is None:
        return None
    return before[field] == after[field]


def failure_review(result, plan, previous):
    prior = (previous or {}).get("results", {}).get(result["key"])
    prior_observation = None
    if prior:
        prior_observation = {"run_id": previous["run_id"], "revision": (previous.get("candidate") or {}).get("revision"),
                             "status": prior["status"], "log": prior.get("log"),
                             "same_entry_script": comparable(prior, result, "method"),
                             "same_fixture": comparable(prior, result, "fixture_sha256"),
                             "same_runtime": comparable(prior, result, "runtime")}
    details = result.get("details", {})
    actual = (details.get("reason") or details.get("error") or details.get("skip_reason")
              or result.get("reason") or result["status"])
    return {"key": result["key"], "outcome": result["status"], "candidate_log": result.get("log"),
            "requirement_and_path_matches": plan, "prior_observation": prior_observation,
            "assessment": "pending", "expected": [e for case in plan for e in case.get("expected", [])],
            "actual": actual, "cause_and_evidence": "",
            "change_relationship": "undetermined", "rerun_report": ""}
