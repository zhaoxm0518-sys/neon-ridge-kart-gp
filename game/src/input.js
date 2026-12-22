// input.js — keyboard + mouse driving: arrows/WASD steer and pedal,
// Shift drifts, Space fires the held item, mouse position can steer.
export function createInput(canvas, handlers) {
  const input = {
    left: false, right: false, up: false, down: false,
    drift: false, mouseSteer: 0, mouseDown: false,
  };
  const keys = new Set();
  function sync() {
    input.left = keys.has('ArrowLeft') || keys.has('KeyA');
    input.right = keys.has('ArrowRight') || keys.has('KeyD');
    input.up = keys.has('ArrowUp') || keys.has('KeyW');
    input.down = keys.has('ArrowDown') || keys.has('KeyS');
    input.drift = keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyX');
  }
  window.addEventListener('keydown', (event) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (event.repeat) return;
    keys.add(event.code);
    sync();
    if (event.code === 'Space' || event.code === 'KeyE') handlers.onItem();
    if (event.code === 'Enter') handlers.onConfirm();
    if (event.code === 'KeyR') handlers.onRestart();
    if (event.code === 'KeyM') handlers.onMute();
    if (event.code === 'KeyP' || event.code === 'Escape') handlers.onPause();
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
    sync();
  });
  window.addEventListener('blur', () => { keys.clear(); sync(); input.mouseSteer = 0; });
  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    const rel = (event.clientX - rect.left) / rect.width;
    input.mouseSteer = input.mouseDown ? Math.max(-1, Math.min(1, (rel - 0.5) * 2.4)) : 0;
  });
  canvas.addEventListener('pointerdown', (event) => {
    input.mouseDown = true;
    input.up = true;
    handlers.onPointer(event);
  });
  window.addEventListener('pointerup', () => {
    input.mouseDown = false;
    input.mouseSteer = 0;
    sync();
  });
  return input;
}
