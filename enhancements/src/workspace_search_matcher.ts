import {workspace_text} from "./workspace_i18n";
/** Pure text matching, no access to DOM or file system, can be shared by browser and Node Worker. */
import {compile_workspace_globs} from './workspace_glob';
export type search_query_options = {query: string; regex?: boolean; case_sensitive?: boolean; whole_word?: boolean; path_glob?:boolean};
export type search_captured_match = {start: number; end: number; line: number; column: number; end_line: number; end_column: number; text: string; preview: string; preview_ranges: {start: number; end: number}[]; captures: (string | undefined)[]; groups?: Record<string, string | undefined>};
export type search_match_reply = {matches: search_captured_match[]};
export const DEFAULT_SEARCH_REGEX = true;
export type search_path_match = {index:number;start:number;end:number};
/** Shared syntax with document search; only execute possible time-consuming regular expressions in isolated Worker. */
export function collect_path_matches(paths:string[],options:search_query_options):search_path_match[]{
  if(options.path_glob){
    const match=compile_workspace_globs(options.query,!!options.case_sensitive,true,false),matches:search_path_match[]=[];
    for(let index=0;index<paths.length;index++)if(match(paths[index]))matches.push({index,start:0,end:paths[index].length});
    return matches;
  }
  const expression=query_expression(options),matches:search_path_match[]=[];
  for(let index=0;index<paths.length;index++){
    expression.lastIndex=0;const found=expression.exec(paths[index]);
    if(found)matches.push({index,start:found.index,end:found.index+found[0].length});
  }
  return matches;
}
const escape_regex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");

export function query_expression(options: search_query_options): RegExp {
  if (!options.query) throw new Error(workspace_text("search_matcher_enter_search_content"));
  const pattern = options.regex ? options.query : escape_regex(options.query).replace(/\r?\n/gu, "\\r?\\n");
  try { return new RegExp(pattern, "gmu" + (options.case_sensitive ? "" : "i")); }
  catch (error) { throw new Error(workspace_text("search_matcher_invalid_regular_expression") + String(error instanceof Error ? error.message : error)); }
}

export function line_starts(text: string): number[] {
  const starts = [0]; const newline = /\r\n|\r|\n/gu; let match: RegExpExecArray | null;
  while ((match = newline.exec(text))) starts.push(match.index + match[0].length);
  return starts;
}
function position(starts: number[], offset: number): {line: number; column: number} {
  let low = 0; let high = starts.length;
  while (low + 1 < high) { const middle = (low + high) >>> 1; if (starts[middle] <= offset) low = middle; else high = middle; }
  return {line: low + 1, column: offset - starts[low] + 1};
}
// Editors treat CRLF as one newline. Raw offsets remain authoritative for replacement.
function editor_offset(text: string, offset: number): number {
  return text[offset] === "\n" && text[offset - 1] === "\r" ? offset - 1 : offset;
}

function editor_range(text: string, starts: number[], start: number, end: number) {
  const begin = position(starts, editor_offset(text, start));
  const finish = position(starts, editor_offset(text, end));
  return {line: begin.line, column: begin.column, end_line: finish.line, end_column: finish.column};
}

type captured_location = Pick<search_captured_match, 'start'|'end'|'line'|'column'|'end_line'|'end_column'|'text'>;

export function current_search_target(text: string, match: captured_location) {
  if (match.end > text.length || text.slice(match.start, match.end) !== match.text) return;
  const range = editor_range(text, line_starts(text), match.start, match.end);
  if (match.line !== range.line || match.column !== range.column || match.end_line !== range.end_line || match.end_column !== range.end_column) return;
  return {...range, expected_text: text.slice(editor_offset(text, match.start), editor_offset(text, match.end))};
}

export function whole_word(text: string, start: number, end: number): boolean {
  const before = start ? [...text.slice(Math.max(0, start - 2), start)].at(-1) || "" : "";
  const after = text.slice(end)[Symbol.iterator]().next().value || "";
  return !/[\p{L}\p{N}_]/u.test(before) && !/[\p{L}\p{N}_]/u.test(after);
}
export function capture_match(text: string, starts: number[], found: RegExpExecArray): search_captured_match {
  const start = found.index; const end = start + found[0].length;
  const range = editor_range(text, starts, start, end);
  const preview_start = Math.max(starts[range.line - 1], start - 80); const preview_end = Math.min(starts[range.end_line] ?? text.length, preview_start + 400);
  const preview = text.slice(preview_start, preview_end).replace(/[\r\n]+$/u, "");
  return {start, end, ...range, text: found[0], preview, preview_ranges: [{start: Math.min(start - preview_start, preview.length), end: Math.min(end - preview_start, preview.length)}], captures: Array.from(found), groups: found.groups ? {...found.groups} : undefined};
}

export function collect_search_matches(text: string, options: search_query_options): search_match_reply {
  const expression = query_expression(options); let starts: number[] | undefined; const matches: search_captured_match[] = [];
  let found: RegExpExecArray | null;
  while ((found = expression.exec(text))) {
    if (!found[0].length) expression.lastIndex += text.codePointAt(expression.lastIndex)! > 0xffff ? 2 : 1;
    if (options.whole_word && !whole_word(text, found.index, found.index + found[0].length)) continue;
    starts ||= line_starts(text);
    matches.push(capture_match(text, starts, found));
  }
  return {matches};
}
