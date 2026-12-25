import { reported_skip } from "./quality_dispatch.mjs";
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { readdirSync, mkdirSync, appendFileSync, writeFileSync, renameSync, existsSync, readFileSync } from "node:fs";
import { dirname, join, delimiter } from "node:path";
import { fileURLToPath } from "node:url";

const script_directory = dirname(fileURLToPath(import.meta.url));
const package_directory = dirname(script_directory);
const require = createRequire(import.meta.url);
const configured_timeout_ms = Number.parseInt(process.env.TYPORA_UI_TEST_TIMEOUT_MS ?? "", 10);
const test_timeout_ms = Number.isFinite(configured_timeout_ms) && configured_timeout_ms >= 1_000
  ? configured_timeout_ms
  : 180_000;
const host_fixture_environment = Object.freeze([
  "ELECTRON_RUN_AS_NODE",
  "TYPORA_LOOKUP_CODEMIRROR_DIR",
  "TYPORA_PREVIEW_TEST_ROOT",
  "TYPORA_RESOURCES_DIR",
  "TYPORA_TEST_USER_DATA",
]);

// Keep this list explicit. Each entry is an isolated hidden-Electron fixture that
// creates its own temporary workspace and does not launch or modify real Typora.
const ui_tests = Object.freeze([
  "test_visual_code.cjs",
  "test_monaco_clipboard.cjs",
  "test_monaco_selection_highlight.cjs",
  "test_reading_selection_highlight.cjs",
  "test_workspace_onboarding.cjs",
  "test_code_editor_colors.cjs",
  "test_code_analysis_colors.cjs",
  "test_workspace_vscode_ui.cjs",
  "test_mermaid_theme.cjs",
  "test_remote_workspace_picker.cjs",
  "test_reading_performance.cjs",
  "test_git_markdown_diff.cjs",
  "test_git_presentation.cjs",
  "test_workspace_colors.cjs",
  "test_workspace_color_settings.cjs",
  "test_workspace_theme_pair.cjs",
  "test_workspace_popup_refresh.cjs",
  "test_remote_ssh_directory.cjs",
  "test_reading_code_copy.cjs",
  "test_reading_image_layout.cjs",
  "test_animated_images.cjs",
  "test_reading_native_gif_links.cjs",
  "test_workspace_settings.cjs",
  "test_git_responsiveness.cjs",
  "test_workspace_link_preview.cjs",
  "test_workspace_preview_dock.cjs",
  "test_workspace_quick_open.cjs",
  "test_workspace_go_line.cjs",
  "test_workspace_command_center.cjs",
  "test_workspace_recent.cjs",
  "test_community_plugins_ui.cjs",
  "test_language_support_ui.cjs",
  "test_commit_hover_markdown.cjs",
  "test_workspace_switch.cjs",
  "test_git_graph_columns.cjs",
  "test_workspace_scrollbars.cjs",
  "test_scrollbar_fade.cjs",
  "test_git_branch_picker.cjs",
  "test_workspace_update_ui.cjs",
  "test_workspace_stability.cjs",
  "test_diff_overview.cjs",
  "test_git_graph_i18n.cjs",
  "test_git_graph_interaction.cjs",
  "test_git_scm_actions.cjs",
  "test_git_discard_confirmation.cjs",
  "test_git_scm_ref_picker.cjs",
  "test_git_quick_actions.cjs",
  "test_git_diff_toolbar.cjs",
  "test_git_revision_reader.cjs",
  "test_git_graph_pull_request.cjs",
  "test_git_graph_ref_colors.cjs",
  "test_git_graph_settings_view.cjs",
  "test_git_graph_visibility.cjs",
  "test_interaction.cjs",
  "test_reading_code_geometry.cjs",
  "test_reading_code_wheel.cjs",
  "test_reading_media_viewer.cjs",
  "test_reading_image_windows.cjs",
  "test_workspace_startup.cjs",
  "test_workspace_breadcrumbs.cjs",
  "test_reading_minimap.cjs",
  "test_reading_lifecycle.cjs",
  "test_reading_link_hover.cjs",
  "test_scm_history_layout.cjs",
  "test_git_diff_source.cjs",
  "test_scm_file_icons.cjs",
  "test_scm_sidebar_layout.cjs",
  "test_scm_vscode_geometry.cjs",
  "test_markdown_color.cjs",
  "test_terminal_interaction.cjs",
  "test_terminal_theme.cjs",
  "test_terminal_panel.cjs",
  "test_terminal_visibility.cjs",
  "test_terminal_geometry.cjs",
  "test_terminal_conpty.cjs",
  "test_terminal_composition.cjs",
  "test_terminal_capture.cjs",
  "test_workspace_activity.cjs",
  "test_workspace_core_smoke.cjs",
  "test_workspace_diff_status.cjs",
  "test_workspace_editor_status.cjs",
  "test_workspace_explorer.cjs",
  "test_workspace_explorer_history.cjs",
  "test_workspace_file_editing.cjs",
  "test_workspace_file_icons.cjs",
  "test_workspace_files_search.cjs",
  "test_workspace_first_frame.cjs",
  "test_startup_presentation.cjs",
  "test_workspace_footer.cjs",
  "test_workspace_document_margin.cjs",
  "test_workspace_lookup_preview.cjs",
  "test_workspace_outline.cjs",
  "test_workspace_source_outline.cjs",
  "test_source_outline_settings.cjs",
  "test_workspace_preferences.cjs",
  "test_workspace_selection_search.cjs",
  "test_workspace_shortcuts.cjs",
  "test_workspace_zoom.cjs",
  "test_wheel_zoom.cjs",
  "test_appearance_restore.cjs",
  "test_workspace_sidebar_sash.cjs",
  "test_workspace_source_lifecycle.cjs",
  "test_workspace_titlebar.cjs",
  "test_workspace_titlebar_entries.cjs",
  "test_workspace_view_layout.cjs",
  "test_workspace_tab_controls.cjs",
  "test_workspace_editor_actions.cjs",
  "test_workspace_file_header.cjs",
  "test_workspace_interaction.cjs",
  "test_workspace_interaction_defaults.cjs",
  "test_workspace_quick_open_performance.cjs",
  "test_workspace_drag.cjs",
  "test_workspace_detached_window.cjs",
  "test_workspace_document_transfer.cjs",
  "test_workspace_widgets.cjs",
  "test_workspace_escape_focus.cjs",
  "test_workspace_dismissal.cjs",
]);

// This is still a useful focused test, but it starts a real shell through the
// terminal runtime found in TYPORA_TEST_USER_DATA. Keep it outside the isolated
// suite so `npm run check:ui` never depends on a Typora installation or profile.
const excluded_ui_tests = new Map([
  ["test_remote_ssh_accounts.cjs", "Node-only connection directory and credential isolation"],
  ["test_remote_ssh_service.cjs", "Node-only connection validation and lifecycle tests"],
  ["test_remote_ssh_live.cjs", "requires explicitly authorized SSH target and transient authentication"],
  ["test_workspace_clangd_outline.cjs", "requires installed clangd; run npm run check:clangd-ui"],
  ["test_terminal_shells.cjs", "requires installed terminal runtime; exercises every detected real Shell"],
]);

function classify_test_files() {
  const discovered = readdirSync(script_directory)
    .filter((name) => /^test_.*\.cjs$/u.test(name))
    .sort();
  const classified = new Set([...ui_tests, ...excluded_ui_tests.keys()]);
  const missing = [...classified].filter((name) => !discovered.includes(name));
  const unclassified = discovered.filter((name) => !classified.has(name));
  if (missing.length || unclassified.length) {
    const messages = [];
    if (missing.length) messages.push(`missing classified tests: ${missing.join(", ")}`);
    if (unclassified.length) messages.push(`unclassified tests: ${unclassified.join(", ")}`);
    throw new Error(messages.join("; "));
  }
}

function selected_tests(arguments_) {
  if (!arguments_.length) return [...ui_tests];
  const unknown = arguments_.filter((name) => !ui_tests.includes(name));
  if (unknown.length) {
    throw new Error(`unknown or non-isolated UI test: ${unknown.join(", ")}`);
  }
  return [...new Set(arguments_)];
}

function print_list() {
  console.log("Isolated hidden-Electron UI tests:");
  for (const name of ui_tests) console.log(`  ${name}`);
  console.log("\nExcluded from the isolated suite:");
  for (const [name, reason] of excluded_ui_tests) console.log(`  ${name}: ${reason}`);
}

function run_test(electron_executable, name, position, total) {
  return new Promise((resolve) => {
    const artifact = (...args) => {
      const result = spawnSync("python", ["-X", "utf8", join(script_directory, "manage_test_artifacts.py"), ...args], {encoding:"utf8", windowsHide:true});
      if (result.status !== 0) throw Error(result.stderr || "Test artifact operation failed");
      return result.stdout.trim();
    };
    const artifact_root = artifact("create", "--pid", String(process.pid), "--keep-json");
    const evidence = join(artifact_root, "evidence");mkdirSync(evidence);
    const started_at = performance.now();
    const child_environment = { ...process.env };
    for (const name of host_fixture_environment) delete child_environment[name];
    for (const key of ["TEMP", "TMP", "TMPDIR"]) child_environment[key] = join(artifact_root, "work");
    child_environment.GIT_CEILING_DIRECTORIES = [child_environment.GIT_CEILING_DIRECTORIES, artifact_root].filter(Boolean).join(delimiter);
    console.log(`\n[UI ${position}/${total}] ${name}`);
    const child = spawn(electron_executable, ["--lang="+(process.env.TYPORA_UI_TEST_LOCALE || "zh-CN"), join(script_directory, name)], {
      cwd: package_directory,
      env: child_environment,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    for (const [stream, target, filename] of [[child.stdout,process.stdout,"stdout.log"],[child.stderr,process.stderr,"stderr.log"]]) {
      stream.on("data", data => {target.write(data);appendFileSync(join(evidence, filename), data);});
    }
    let spawn_error;
    try {
      if (child.pid) artifact("claim", artifact_root, "--pid", String(child.pid), "--child");
    } catch (error) {
      spawn_error = error;
      if (process.platform === "win32" && child.pid) spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true });
      else child.kill("SIGKILL");
    }
    let timed_out = false;
    const timeout = setTimeout(() => {
      timed_out = true;
      console.error(`[UI TIMEOUT] ${name} exceeded ${test_timeout_ms} ms`);
      if(process.platform === "win32") spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], {windowsHide:true});
      else child.kill("SIGKILL");
    }, test_timeout_ms);
    child.once("error", (error) => {
      spawn_error = error;
    });
    child.once("close", (code, signal) => {
      clearTimeout(timeout);
      const duration_ms = Math.round(performance.now() - started_at);
      const stdout = join(evidence, "stdout.log");
      const skip_reason = existsSync(stdout) ? reported_skip(readFileSync(stdout, "utf8")) : undefined;
      const passed = !spawn_error && !timed_out && code === 0 && !skip_reason;
      console.log(`[UI ${passed ? "PASS" : skip_reason ? "SKIP" : "FAIL"}] ${name} (${duration_ms} ms)`);
      let cleanup_error;
      try {artifact("finish", artifact_root, "--pid", String(process.pid), "--status", passed ? "passed" : skip_reason ? "not_run" : "failed");}
      catch(error){cleanup_error=error.message;console.error(`[UI CLEANUP FAIL] ${cleanup_error}`);}
      console.log(`Evidence: ${evidence}`);
      resolve({ name, passed:passed&&!cleanup_error, code, signal, duration_ms, timed_out, evidence, skip_reason, error: spawn_error?.message || cleanup_error });
    });
  });
}

classify_test_files();

const arguments_ = process.argv.slice(2);
const report_file = arguments_[0] === "--json-report" ? arguments_.splice(0, 2)[1] : undefined;
if (process.argv[2] === "--json-report" && !report_file) throw Error("Missing report path");
if (arguments_.length === 1 && arguments_[0] === "--list-json") {
  console.log(JSON.stringify(ui_tests));
  process.exit(0);
}
if (arguments_.includes("--help")) {
  console.log("Usage: npm run check:ui -- [test_name.cjs ...]\n       npm run check:ui -- --list");
  process.exit(0);
}
if (arguments_.includes("--list")) {
  if (arguments_.length !== 1) throw new Error("--list cannot be combined with test names");
  print_list();
  process.exit(0);
}

const tests = selected_tests(arguments_);
const electron_executable = require("electron");
const electron_version = require("electron/package.json").version;
console.log(`Electron ${electron_version}: ${electron_executable}`);
console.log(`Running ${tests.length} isolated UI tests sequentially (${test_timeout_ms} ms timeout per test).`);

const suite_started_at = performance.now();
const results = [];
if (report_file) writeFileSync(report_file, JSON.stringify({results}), {flag:"wx"});
for (const [index, name] of tests.entries()) {
  results.push(await run_test(electron_executable, name, index + 1, tests.length));
  if (report_file) {
    const temporary = report_file + ".tmp";
    writeFileSync(temporary, JSON.stringify({results}, null, 2));
    renameSync(temporary, report_file);
  }
}

const failures = results.filter((result) => !result.passed);
const duration_ms = Math.round(performance.now() - suite_started_at);
console.log(`\nUI test summary: ${results.length - failures.length} passed, ${failures.length} failed (${duration_ms} ms).`);
for (const failure of failures) {
  console.error(`  ${failure.name}: code=${failure.code ?? "none"}, signal=${failure.signal ?? "none"}${failure.timed_out ? ", timed out" : ""}${failure.error ? `, ${failure.error}` : ""}`);
}
if (failures.length) process.exitCode = 1;
