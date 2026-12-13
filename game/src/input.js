// Keyboard and mouse for Emberlight. Held keys become a movement vector;
// a click becomes a walk order (main.js pathfinds it); buttons on the
// overlays are plain canvas rectangles the renderer registers each frame,
// so what you see is exactly what you can click.

export function createInput(canvas, hooks) {
  const held = new Set();
  const state = {
    moveX: 0,
    moveY: 0,
    mouseX: -1,
    mouseY: -1,
    mouseDown: false,
    buttons: [],   // {x, y, w, h, id} in CSS pixels, set by the renderer
    hoverId: null,
  };

  const refreshVector = () => {
    const left = held.has('arrowleft') || held.has('a');
    const right = held.has('arrowright') || held.has('d');
    const up = held.has('arrowup') || held.has('w');
    const down = held.has('arrowdown') || held.has('s');
    state.moveX = (right ? 1 : 0) - (left ? 1 : 0);
    state.moveY = (down ? 1 : 0) - (up ? 1 : 0);
    if (state.moveX || state.moveY) hooks.onManualMove();
  };

  window.addEventListener('keydown', (event) => {
    const k = event.key.toLowerCase();
    if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(k)) event.preventDefault();
    if (event.repeat) return;
    held.add(k);
    refreshVector();
    hooks.onKey(k, event);
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.key.toLowerCase());
    refreshVector();
  });
  window.addEventListener('blur', () => { held.clear(); refreshVector(); });

  const toLocal = (event) => {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  canvas.addEventListener('pointermove', (event) => {
    const p = toLocal(event);
    state.mouseX = p.x;
    state.mouseY = p.y;
    const hit = state.buttons.find((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
    state.hoverId = hit ? hit.id : null;
    canvas.style.cursor = hit ? 'pointer' : 'crosshair';
  });
  canvas.addEventListener('pointerdown', (event) => {
    const p = toLocal(event);
    state.mouseDown = true;
    hooks.onPointerDown(p.x, p.y, state.buttons);
  });
  window.addEventListener('pointerup', () => { state.mouseDown = false; });
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    hooks.onWheel(event.deltaY);
  }, { passive: false });

  return state;
}
