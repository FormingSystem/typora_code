/** The new window for tag transfer only receives the specified document, and cannot simultaneously restore all editors by directory. */
export const TRANSFER_WINDOW_ANCHOR_PREFIX = "#typora-code-window-";
export const TRANSFER_TOKEN_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
export const IMAGE_WINDOW_ANCHOR_PREFIX = "#typora-code-image-";
export function image_window_token(initial_file:string|undefined, anchor:string):string {
  if(initial_file || !anchor.startsWith(IMAGE_WINDOW_ANCHOR_PREFIX))return "";
  const token=anchor.slice(IMAGE_WINDOW_ANCHOR_PREFIX.length);
  return TRANSFER_TOKEN_PATTERN.test(token)?token:"";
}
export function window_transfer_token(initial_file: string | undefined, anchor: string): string {
  if (initial_file || !anchor.startsWith(TRANSFER_WINDOW_ANCHOR_PREFIX)) return "";
  const token = anchor.slice(TRANSFER_WINDOW_ANCHOR_PREFIX.length);
  return TRANSFER_TOKEN_PATTERN.test(token) ? token : "";
}
