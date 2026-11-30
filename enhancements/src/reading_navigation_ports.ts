import type {reading_location} from "./reading_history";
import type {line_target} from './workspace_line_target';

/** Editor only provides its own position; history and keyboard shortcuts are still managed uniformly by the reading navigator. */
export type navigation_editor_port = {
  line_target?():line_target|undefined;
  capture(): reading_location | null;
  restore(location: reading_location, signal: AbortSignal): Promise<boolean>;
};
const ports=new Map<NonNullable<reading_location['kind']>,navigation_editor_port>();
type navigation_notice = boolean | 'departure';
const listeners = new Set<(notice: navigation_notice) => void>();
export function register_navigation_editor(port: navigation_editor_port,kind:NonNullable<reading_location['kind']>='source'): () => void {
  ports.set(kind,port);
  return () => { if (ports.get(kind)===port) ports.delete(kind); };
}
const editor_port:navigation_editor_port={
  line_target(){for(const port of ports.values()){const target=port.line_target?.();if(target)return target;}},
  capture(){for(const port of ports.values()){const location=port.capture();if(location)return location;}return null;},
  async restore(location,signal){return location.kind?await ports.get(location.kind)?.restore(location,signal)??false:false;}
};
export function navigation_editor(): navigation_editor_port { return editor_port; }
export function capture_navigation_editor(kind:NonNullable<reading_location['kind']>):reading_location|null { return ports.get(kind)?.capture()??null; }
export function notify_navigation_selection(notice: navigation_notice = false): void { for (const listener of listeners) listener(notice); }
export function observe_navigation_selection(listener: (notice: navigation_notice) => void): () => void {
  listeners.add(listener); return () => listeners.delete(listener);
}
