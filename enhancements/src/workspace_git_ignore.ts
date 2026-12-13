import type {git_run} from "./git_graph_data";
import {create_git_runner} from "./git_graph_runtime";
import {load_graph_settings} from "./git_graph_settings";

type runner = {run:git_run; cancel():void};
type entry = {cwd:string; relative:string};
type group = Map<string,string>;

// Verbose output includes paths restored by a negative rule. Only positive
// matches decorate a label. Keeping the index enabled protects tracked files.
export async function ignored_paths(run:git_run,cwd:string,paths:group):Promise<Set<string>> {
  const ignored = new Set<string>();
  if (!paths.size) return ignored;
  const stdin = [...paths.keys()].join("\0") + "\0";
  const result = await run(cwd,["check-ignore","-v","-z","--stdin"],{stdin});
  const fields = result.split("\0");
  for (let i=0; i+3<fields.length; i+=4) {
    const pattern = fields[i+2], path = paths.get(fields[i+3]);
    if (path && pattern && !pattern.startsWith("!")) ignored.add(path);
  }
  return ignored;
}

function explorer_runner(root:string):runner {
  const runtime = window as unknown as {reqnode(name:string):any};
  const executable = load_graph_settings(localStorage,root).git_path;
  return create_git_runner({child_process:runtime.reqnode("child_process"),process:runtime.reqnode("process")},{executable});
}

// Only retain the virtual tree's current viewport. Repainting selection or
// hovering an existing row must not launch another Git process.
export function create_ignore_decorations(paint:(path:string,ignored:boolean)=>void,make_runner=explorer_runner) {
  let root = "", revision = 0, pending:number|undefined, active:runner|undefined;
  let visible = new Map<string,entry>();
  const states = new Map<string,boolean>();

  function cancel() {
    revision++;
    if (pending !== undefined) window.clearTimeout(pending);
    pending = undefined;
    active?.cancel();
    active = undefined;
  }

  async function check(request:number) {
    pending = undefined;
    const groups = new Map<string,group>();
    for (const [path,{cwd,relative}] of visible) {
      if (states.has(path)) continue;
      let paths = groups.get(cwd);
      if (!paths) groups.set(cwd, paths = new Map());
      paths.set(relative,path);
    }
    for (const [cwd,paths] of groups) {
      let ignored = new Set<string>();
      try {
        active ??= make_runner(root);
        ignored = await ignored_paths(active.run,cwd,paths);
      } catch {
        // Exit 1, non-repositories and unavailable Git all leave normal labels.
      }
      if (request !== revision) return;
      for (const path of paths.values()) {
        states.set(path,ignored.has(path));
        paint(path,ignored.has(path));
      }
    }
    active = undefined;
  }

  function schedule() {
    cancel();
    const request = revision;
    if (visible.size) pending = window.setTimeout(()=>void check(request),500);
  }

  function reset() {
    cancel();
    visible.clear();
    states.clear();
    root = "";
  }

  function update(workspace:string,rows:Map<string,entry>) {
    if (workspace !== root) { reset(); root = workspace; }
    const changed = rows.size !== visible.size || [...rows].some(([path,item])=>visible.get(path)?.cwd !== item.cwd);
    for (const path of states.keys()) {
      if (rows.get(path)?.cwd !== visible.get(path)?.cwd) states.delete(path);
    }
    visible = rows;
    for (const path of rows.keys()) if (states.has(path)) paint(path,states.get(path)!);
    if (changed) schedule();
  }

  function invalidate() { states.clear(); schedule(); }
  return {update, invalidate, reset};
}
