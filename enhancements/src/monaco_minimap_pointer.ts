// The host can silently drop capture after setPointerCapture succeeds. Follow the
// active pointer on its own window, leaving all scrolling decisions to Monaco.
class minimap_pointer_monitor {
  private finish?: () => void;

  // Monaco's minimap imports this monitor by name and calls its public API.
  startMonitoring(target: Element, pointer_id: number, buttons: number,
                  move: (event: PointerEvent) => void, stopped: () => void): void {
    this.dispose();
    const owner = target.ownerDocument.defaultView;
    if (!owner) { stopped(); return; }

    const controller = new AbortController();
    const options = {capture: true, signal: controller.signal};
    const finish = () => {
      this.finish = undefined;
      controller.abort();
      try {
        if (target.hasPointerCapture(pointer_id)) target.releasePointerCapture(pointer_id);
      } catch { /* A detached slider or an expired pointer may already be gone. */ }
      stopped();
    };
    this.finish = finish;
    const end_pointer = (event: PointerEvent) => {
      if (event.pointerId === pointer_id) finish();
    };
    owner.addEventListener("pointermove", event => {
      if (event.pointerId !== pointer_id) return;
      if (event.buttons !== buttons) { finish(); return; }
      event.preventDefault();
      move(event);
    }, options);
    owner.addEventListener("pointerdown", end_pointer, options);
    owner.addEventListener("pointerup", end_pointer, options);
    owner.addEventListener("pointercancel", end_pointer, options);
    owner.addEventListener("blur", finish, {signal: controller.signal});
    owner.addEventListener("pagehide", finish, {signal: controller.signal});
    try { target.setPointerCapture(pointer_id); }
    catch { /* The window still receives the drag within this document. */ }
  }

  dispose(): void { this.finish?.(); }
}

export { minimap_pointer_monitor as GlobalPointerMoveMonitor };
