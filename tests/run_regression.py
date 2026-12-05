"""Build and run the existing core, full Electron and affected catalog suites."""
import argparse
import atexit
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import platform
import subprocess
import sys
import uuid

sys.dont_write_bytecode = True
from regression_plan import case_inputs, core_scripts, failure_review, regression_plan

ROOT = Path(__file__).resolve().parents[1]
PACKAGE = ROOT / "enhancements"
CACHE = ROOT / ".cache/issue_tracking/runs"
CATALOG = PACKAGE / "tests/test_catalog.json"
QUALITY = "scripts/run_quality.mjs"
UI = "scripts/test_ui.mjs"


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def save(path, value):
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temporary.replace(path)


def git(*args):
    return subprocess.check_output(["git", "-c", "core.safecrlf=false", "-C", str(ROOT), *args])


def repository_changes(commit):
    raw = git("diff", "--no-ext-diff", "--find-renames", "--name-status", "-z", commit, "--")
    fields = iter(os.fsdecode(raw).split("\0")[:-1])
    paths, renames, deleted = set(), {}, set()
    for status in fields:
        path = next(fields)
        if status.startswith("R"):
            target = next(fields)
            renames[path] = target
            paths.add(target)
        elif status == "D":
            deleted.add(path)
        paths.add(path)
    untracked = git("ls-files", "--others", "--exclude-standard", "-z")
    paths.update(os.fsdecode(untracked).split("\0")[:-1])
    return {"changed": sorted(paths), "renames": renames, "deleted": sorted(deleted)}


def previous_case_inputs(commit, changes):
    old_paths = set(changes["deleted"]).union(changes["renames"])
    catalog = "enhancements/tests/test_catalog.json"
    if not old_paths or not git("ls-tree", "--name-only", commit, "--", catalog):
        return {}
    cases = json.loads(git("show", f"{commit}:{catalog}"))["suites"]
    return {case["id"]: sorted(matches) for case in cases if (matches := old_paths & case_inputs(case))}


def fingerprint(path):
    if path.is_symlink():
        return "link/" + hashlib.sha256(os.fsencode(os.readlink(path))).hexdigest()
    return hashlib.sha256(path.read_bytes()).hexdigest() if path.is_file() else None


def candidate():
    head = git("rev-parse", "HEAD").decode().strip()
    paths = git("ls-files", "--cached", "--others", "--exclude-standard", "-z")
    files = {}
    for raw_name in set(paths.split(b"\0")) - {b""}:
        name = os.fsdecode(raw_name)
        digest = fingerprint(ROOT / name)
        if digest is not None:
            files[name] = digest
    identity = hashlib.sha256(json.dumps(files, sort_keys=True).encode("utf-8")).hexdigest()
    return {"revision": head, "changed_files": {name: files.get(name) for name in repository_changes(head)["changed"]},
            "input_sha256": identity, "asset_manifest": files.get("enhancements/dist/SHA256SUMS")}


def baseline_command(script):
    if os.name == "nt":
        return [os.environ["COMSPEC"], "/d", "/c", "npm", "run", script]
    return ["npm", "run", script]


def execute(key, command, output, cwd=PACKAGE):
    logfile = output / (key + ".log")
    print(f"[regression] {key} -> {logfile}", flush=True)
    start = datetime.now(timezone.utc)
    with logfile.open("xb") as log:
        try:
            code = subprocess.run(command, cwd=cwd, stdout=log, stderr=subprocess.STDOUT).returncode
            status = "passed" if code == 0 else "failed"
        except OSError as error:
            log.write(str(error).encode("utf-8"))
            status, code = "blocked", None
    return {"key": key, "status": status, "exit_code": code, "log": str(logfile),
            "command": command, "seconds": (datetime.now(timezone.utc) - start).total_seconds()}


def collect_ui(output, names):
    detail = output / "ui_cases.json"
    actual = {r["name"]: r for r in read_json(detail)["results"]} if detail.exists() else {}
    for name in names:
        case = actual.get(name, {})
        status = ("not_run" if not case or case.get("skip_reason") else "timeout" if case.get("timed_out")
                  else "passed" if case["passed"] else "failed")
        yield {"method": fingerprint(PACKAGE / "scripts" / name), "key": "ui/" + name, "status": status, "log": case.get("evidence") or str(output / "ui.log"),
               "details": case}


def run_core(output):
    core = execute("core", baseline_command("check"), output)
    if core["status"] == "passed":
        with Path(core["log"]).open(encoding="utf-8", errors="replace") as log:
            skips = [line.strip() for line in log if line.lstrip().startswith(("SKIP:", "Windows ConPTY test skipped", "terminal: Windows ConPTY test skipped"))]
        if skips:
            core.update(status="partial", skipped=skips)
    return core


def run_additional(output, extras, catalog, environment):
    detail = output / "additional"
    batch = execute("additional", ["node", QUALITY, "--ids", ",".join(extras), "--report-dir", str(detail)], output)
    receipts = detail / "report.json"
    actual = {r["id"]: r for r in read_json(receipts)["results"]} if receipts.exists() else {}
    statuses = {row["status"] for row in actual.values()}
    if set(actual) == set(extras) and statuses <= {"passed", "not_run"} and "not_run" in statuses:
        batch["status"] = "partial"
    yield batch
    for case_id in extras:
        row = actual.get(case_id, {})
        native = row.get("native_cases") or []
        hashes = row.get("source_hashes", {})
        entry = catalog[case_id]
        fixture = entry.get("fixture") or entry["script"]
        fixture_hash = hashes.get(fixture) if fixture.startswith("enhancements/fixtures/") else None
        if native:
            fixture_hash = native[0].get("fixture_sha256")
        yield {"key": case_id, "status": row.get("status", "not_run"),
               "log": str(detail / row["log"]) if row.get("log") else str(output / "additional.log"),
               "runtime": {**environment, "host": row.get("host")},
               "fixture_sha256": fixture_hash, "details": row, "method": hashes.get(entry["script"])}


def run_phases(output, names, report, plan, catalog, record):
    extras = [case["id"] for case in plan["cases"] if case["phase"] == "additional"]
    record(execute("build", baseline_command("build"), output))
    report["candidate"] = candidate()
    if report["results"]["build"]["status"] == "passed":
        record(run_core(output))
        record(execute("ui", ["node", UI, "--json-report", str(output / "ui_cases.json")], output))
        for row in collect_ui(output, names):
            row["runtime"] = report["environment"]
            report["results"][row["key"]] = row
        if report["results"]["core"]["status"] != "passed":
            # The npm chain stops on its first error. Rerun its mapped cases independently.
            report["core_reruns"] = [case["id"] for case in plan["cases"] if case["phase"] == "core"]
            extras.extend(report["core_reruns"])

        for row in run_additional(output, extras, catalog, report["environment"]):
            record(row)
    else:
        for phase in ("core", "ui", "additional"):
            record({"key": phase, "status": "not_run", "reason": "candidate build failed"})


def finish_report(output, report, plan, previous):
    target = output / "report.json"
    final = candidate()
    report["final_revision"] = final["revision"]
    report["candidate_unchanged"] = report["candidate"]["input_sha256"] == final["input_sha256"]
    failures = [r for r in report["results"].values() if r["status"] != "passed"]
    review = []
    for row in failures:
        relevant = [c for c in plan["cases"] if c["id"] == row["key"] or
                    row["key"] == "ui/" + Path(c["script"]).name or c["phase"] == row["key"]]
        review.append(failure_review(row, relevant, previous))
    if plan["unmapped_requirements"] or plan["unmapped_implementation"]:
        review.append({"key": "coverage", "unmapped_requirements": plan["unmapped_requirements"],
                       "unmapped_implementation": plan["unmapped_implementation"], "assessment": "pending"})
    if not report["candidate_unchanged"]:
        review.append({"key": "candidate", "assessment": "inputs or assets changed during testing"})
    report["status"] = "needs_review" if review else "passed"
    save(target, report)
    if review:
        save(output / "review.json", review)
    print(f"[regression] {report['status']}: {target}", flush=True)
    return 0 if report["status"] == "passed" else 1


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="HEAD", help="Commit to compare with the current working tree")
    parser.add_argument("--requirement", action="append", default=[])
    parser.add_argument("--case", dest="cases", action="append", default=[])
    parser.add_argument("--compare", type=Path, help="Prior regression report to reference when diagnosing failures")
    parser.add_argument("--plan", action="store_true")
    parser.add_argument("--full-catalog", action="store_true", help="Also select every registered system case")
    args = parser.parse_args()

    base = git("rev-parse", "--verify", "--end-of-options", args.base + "^{commit}").decode().strip()
    changes = repository_changes(base)
    subprocess.run(["node", "scripts/check_test_catalog.mjs"], cwd=PACKAGE, check=True, stdout=sys.stderr)
    cases = read_json(CATALOG)["suites"]
    names = json.loads(subprocess.check_output(["node", UI, "--list-json"], cwd=PACKAGE))
    ui = {"enhancements/scripts/" + name for name in names}
    plan = regression_plan(cases, changes["changed"], args.requirement, args.cases,
                           core_scripts(read_json(PACKAGE / "package.json")["scripts"]), ui, args.full_catalog,
                           renames=changes["renames"], previous_inputs=previous_case_inputs(base, changes))
    if args.plan:
        print(json.dumps({"base": base, **changes, "ui_scripts": len(ui), **plan}, ensure_ascii=False, indent=2))
        return 1 if plan["unmapped_requirements"] or plan["unmapped_implementation"] else 0

    previous = read_json(args.compare) if args.compare else None
    if previous is not None and (previous.get("schema") != "regression-1" or not isinstance(previous.get("results"), dict)):
        parser.error("--compare requires a regression-1 report")
    run_id = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ") + "_" + uuid.uuid4().hex[:10]
    output = CACHE / ("regression_" + run_id)
    output.mkdir(parents=True, exist_ok=False)
    target = output / "report.json"
    report = {"schema": "regression-1", "run_id": run_id, "status": "running", "base": base,
              "environment": {"platform": platform.platform(), "python": platform.python_version(),
                              "node": subprocess.check_output(["node", "--version"], text=True).strip(),
                              "electron": read_json(PACKAGE / "node_modules/electron/package.json")["version"]},
              **changes, "selection": plan, "results": {}, "prior_report": str(args.compare.resolve()) if args.compare else None}

    def record(row):
        report["results"][row["key"]] = row
        save(target, report)

    def interrupted_report():
        if report["status"] != "running":
            return
        report["status"] = "interrupted"
        for row in collect_ui(output, names):
            report["results"].setdefault(row["key"], row)
        save(target, report)

    atexit.register(interrupted_report)
    print(f"[regression] report {target}", flush=True)
    save(target, report)
    run_phases(output, names, report, plan, {case["id"]: case for case in cases}, record)
    return finish_report(output, report, plan, previous)


if __name__ == "__main__":
    raise SystemExit(main())
