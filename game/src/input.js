// input.js — keyboard + mouse steering, unified into flight controls.
export function createInput(canvas) {
  const keys = new Set();
  const input = {
    keys, mouseX: 0.5, mouseY: 0.5, mouseSteerUntil: 0, clicked: null,
    pressed(code) { return keys.has(code); },
  };
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) input.justPressed?.add(e.code);
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = (e.clientX - r.left) / r.width;
    input.mouseY = (e.clientY - r.top) / r.height;
    input.mouseSteerUntil = performance.now() + 2600;
  });
  canvas.addEventListener('pointerdown', (e) => {
    const r = canvas.getBoundingClientRect();
    input.clicked = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
    input.mouseSteerUntil = performance.now() + 2600;
  });
  input.justPressed = new Set();
  return input;
}

// Keyboard wins while held; otherwise the mouse position flies the plane.
export function readFlightControls(input) {
  const k = input.keys;
  let pitch = 0, roll = 0, throttle = 0;
  if (k.has('ArrowUp')) pitch += 1;
  if (k.has('ArrowDown')) pitch -= 1;
  if (k.has('KeyA') || k.has('ArrowLeft')) roll -= 1;
  if (k.has('KeyD') || k.has('ArrowRight')) roll += 1;
  if (k.has('KeyW') || k.has('ShiftLeft') || k.has('ShiftRight')) throttle += 1;
  if (k.has('KeyS') || k.has('ControlLeft') || k.has('ControlRight')) throttle -= 1;
  if (pitch === 0 && roll === 0 && performance.now() < input.mouseSteerUntil) {
    roll = Math.max(-1, Math.min(1, (input.mouseX - 0.5) * 2.6));
    pitch = Math.max(-1, Math.min(1, (0.5 - input.mouseY) * 2.4));
    if (Math.abs(roll) < 0.09) roll = 0;
    if (Math.abs(pitch) < 0.09) pitch = 0;
  }
  return { pitchInput: pitch, rollInput: roll, throttleDelta: throttle };
}
