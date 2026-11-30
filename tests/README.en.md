[Simplified Chinese](README.md)

# Feature regression testing

Start at the repository root. Install the locked npm dependencies in `enhancements/` and prepare Python 3, Node.js, Git and any required native test hosts.

```powershell
python -X utf8 tests/run_regression.py --plan --requirement R088
python -X utf8 tests/run_regression.py --requirement R088
```

The first command lists case IDs, selection reasons and coverage gaps. The second builds the candidate, runs the complete core checks, every default Electron suite, every cataloged unit and functional case, five standing native regressions and affected system cases. Use `--full-catalog` to include the remaining system cases and evaluate each prerequisite. From `enhancements/`, use `npm run check:all -- --requirement R088`. A failed stage retains its evidence and later independent stages still run. A build failure marks dependent stages as unexecuted.

By default the runner compares the working tree, including untracked source, with HEAD. Use `--base <pre-change-commit>` to include committed changes. Repeat `--requirement` to select several requirements. The catalog maps changed implementation files, test scripts, native fixtures and wrappers to cases. Trace indirect consumers of shared services and add `--case <case-id>` as needed. Reports identify unmapped product files and requested requirements.

## Test levels

| Level | Observation | Example |
| --- | --- | --- |
| Unit | Deterministic output for a given input, including boundary and cancellation cases | Check raw offsets and valid editor locations for UTF-16, CRLF and zero-width matches |
| Functional | Observable state, disk bytes or rendered output through production controls or services | Restore a file with staged and unstaged changes in a disposable Git repository and inspect the index and working tree independently |
| System | Integration across an isolated host, installation or process boundary | Check the active model after Git restore, paths after a split-editor move, search selections, and images, diagrams and minimap colors in Typora |

The [test catalog](../enhancements/tests/test_catalog.json) owns requirements, design references, prerequisites, steps, expected results, levels and execution routes. The five standing native cases cover Git restore, Git image comparisons, moving files open in splits, search navigation and Markdown media. Requirements and change impact select additional areas. Physical input, remote services and credentials have separate prerequisites. On Windows set `TYPORA_NATIVE_TEST_ROOT` to the Typora installation used as a copy source. Add verified alternatives using `TYPORA_NATIVE_TEST_ROOTS`. The test runner isolates hosts, profiles and temporary documents and reports missing conditions.

List cases or rerun selected IDs from `enhancements/`.

```powershell
npm run test:quality -- --requirement R088 --list
npm run test:quality -- --ids TC-files-drag-native-001,TC-git-interactions-native-001
```

## Failure and requirement review

Each run writes `report.json` under the repository’s `.cache/issue_tracking/runs/regression_<run-id>/`. It contains build and core outcomes, individual Electron results, additional case IDs, requirement links, selection reasons, exit codes, logs and candidate identity. The existing core command chain stops at its first failure. The report keeps the original group result, then reruns its cataloged cases individually to establish which failures reproduce. Open `ui_cases.json` for each Electron suite’s evidence directory and `additional/report.json` for additional cases and available host and fixture verification. Review skipped cases, timeouts and changed inputs.

1. Preserve the first failed receipt. Record the triggering steps, failing assertion and expected and actual observations in the run’s `review.json`.
2. Check the requirement design, entry point and state owner. When an accepted requirement changed, identify the superseding clause and date.
3. Reproduce with comparable fixtures, inputs, host and dependencies on the candidate and the last known baseline. Pass `--compare <previous-report.json>` to reference prior observations. Establish causality using the execution path and evidence.
4. Record the finding and evidence, such as a new regression, pre-existing failure, obsolete assertion, missing fixture port or unmet prerequisite. Keep the assertion when fixing a real defect. Replace an invalid check with the observable requirement and rerun the affected old behavior. Record unresolved evidence and next steps.

[Test design](../docs/stability_testing.en.md#r0391) · [Issue index](../docs/stability_issues.en.md)
