// Keyboard and mouse. Arrow keys / WASD fly, Space drops, C swaps the
// camera, G lowers the gear, F flaps, M mutes, P pauses. Mouse drag looks
// around in the cockpit; the wheel is the throttle.
export function createInput() {
  const keys = new Set();
  const input = {
    keys,
    turn: 0,
    pitch: 0,
    throttleUp: false,
    throttleDown: false,
    drop: false, // edge: set true on the keydown frame, main.js clears it
    dropQueued: false,
    cameraToggle: false,
    gearToggle: false,
    flapsToggle: false,
    muteToggle: false,
    pauseToggle: false,
    confirm: false,
    lookX: 0,
    lookY: 0,
    wheel: 0,
  };

  function down(e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.key.toLowerCase());
    if (e.key === ' ') input.dropQueued = true;
    if (e.key.toLowerCase() === 'c') input.cameraToggle = true;
    if (e.key.toLowerCase() === 'g') input.gearToggle = true;
    if (e.key.toLowerCase() === 'f') input.flapsToggle = true;
    if (e.key.toLowerCase() === 'm') input.muteToggle = true;
    if (e.key.toLowerCase() === 'p') input.pauseToggle = true;
    if (e.key === 'Enter') input.confirm = true;
  }

  function up(e) {
    keys.add(e.key.toLowerCase());
    keys.delete(e.key.toLowerCase());
  }

  function poll() {
    const k = keys;
    input.turn = (k.has('arrowleft') || k.has('a') ? -1 : 0) + (k.has('arrowright') || k.has('d') ? 1 : 0);
    input.pitch = (k.has('arrowup') || k.has('w') ? 1 : 0) + (k.has('arrowdown') || k.has('s') ? -1 : 0);
    input.throttleUp = k.has('shift');
    input.throttleDown = k.has('control');
    input.drop = input.dropQueued;
    input.dropQueued = false;
  }

  function attach() {
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('wheel', (e) => { input.wheel = Math.sign(e.deltaY); }, { passive: true });
    window.addEventListener('blur', () => keys.clear());
  }

  return { input, poll, attach };
}
