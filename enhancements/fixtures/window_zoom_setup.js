// The shortcut handler consumes keys on window capture. Observe before it binds.
(() => {
  const track = event => {
    if (event.isTrusted && event.ctrlKey && (event.code === 'Equal' || event.code === 'Minus')) {
      window.window_zoom_probe.record?.(event);
    }
  };
  window.window_zoom_probe = {
    dispose() {
      for (const type of ['keydown','keyup']) window.removeEventListener(type, track, true);
      delete window.window_zoom_probe;
    }
  };
  for (const type of ['keydown','keyup']) window.addEventListener(type, track, true);
})();
