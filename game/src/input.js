// Keyboard and mouse, sampled once a frame. WASD or the arrow keys fly the
// ship, S brakes, a mouse click sets a course on the map, Space confirms on the
// title and end screens, P pauses, M mutes.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let click = null;
  let clickPending = false;

  function onKeyDown(event) {
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Space' || event.code === 'Enter') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (event.code === 'KeyM') actions |= ACTION_MUTE;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
  }

  function onKeyUp(event) {
    keys.delete(event.code);
  }

  function onMouseDown(event) {
    const rect = canvas.getBoundingClientRect();
    click = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    clickPending = true;
  }

  function onBlur() {
    keys.clear();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousedown', onMouseDown);

  /** Thrust, turn and brake for this frame, from the keys held down. */
  function direction() {
    const thrust = keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0;
    const turn = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0)
      - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    const brake = keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0;
    return { thrust, turn, brake };
  }

  /** Actions pressed since the last call (confirm, pause, mute), then cleared. */
  function takeActions() {
    const taken = actions;
    actions = 0;
    return taken;
  }

  /** The mouse click since the last call, in canvas pixels, or null. */
  function takeClick() {
    if (click === null || !clickPending) return null;
    clickPending = false;
    return click;
  }

  return { direction, takeActions, takeClick };
}
