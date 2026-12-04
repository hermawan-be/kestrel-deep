// Kestrel Deep — input: keyboard thrust/rotate/actions and mouse waypoint,
// site selection and canvas buttons. One object holds the whole input state,
// and the main loop reads it; nothing here touches game rules.

// Keys the game listens to, by their code (layout-independent).
const ACTION_KEYS = {
  thrust: ['KeyW', 'ArrowUp'],
  brake: ['KeyS', 'ArrowDown'],
  turnLeft: ['KeyA', 'ArrowLeft'],
  turnRight: ['KeyD', 'ArrowRight'],
  scan: ['KeyE'],
  mine: ['KeyM'],
  refine: ['KeyR'],
  dock: ['KeyF'],
  confirm: ['Enter', 'Space'],
  restart: ['KeyR'],
};

function createInput(canvas) {
  const input = {
    keys: {}, // key code -> true while held
    pressed: {}, // key code -> true only on the frame it went down
    mouseX: VIEW_WIDTH / 2,
    mouseY: VIEW_HEIGHT / 2,
    clicked: false, // true only on the frame the mouse went down
    clickX: 0,
    clickY: 0,
    waypoint: null, // { x, y } in world space, or null
    hoverButton: null, // id of the canvas button under the mouse, or null
  };

  window.addEventListener('keydown', function (event) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(event.code) !== -1) {
      event.preventDefault();
    }
    if (!input.keys[event.code]) input.pressed[event.code] = true;
    input.keys[event.code] = true;
  });
  window.addEventListener('keyup', function (event) {
    input.keys[event.code] = false;
  });
  window.addEventListener('blur', function () {
    input.keys = {};
  });

  canvas.addEventListener('mousemove', function (event) {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = (event.clientX - rect.left) * (VIEW_WIDTH / rect.width);
    input.mouseY = (event.clientY - rect.top) * (VIEW_HEIGHT / rect.height);
  });
  canvas.addEventListener('mousedown', function (event) {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = (event.clientX - rect.left) * (VIEW_WIDTH / rect.width);
    input.mouseY = (event.clientY - rect.top) * (VIEW_HEIGHT / rect.height);
    input.clicked = true;
    input.clickX = input.mouseX;
    input.clickY = input.mouseY;
  });

  return input;
}

// True while any of the codes in the group is held.
function keyHeld(input, group) {
  return ACTION_KEYS[group].some(function (code) { return input.keys[code]; });
}

// True only on the frame a key in the group went down.
function keyPressed(input, group) {
  return ACTION_KEYS[group].some(function (code) { return input.pressed[code]; });
}

// Clear the per-frame edges (pressed keys, click) at the end of each update.
function endFrameInput(input) {
  input.pressed = {};
  input.clicked = false;
}

// Convert a screen point (logical canvas pixels) to world space through the camera.
function screenToWorld(camera, screenX, screenY) {
  return {
    x: camera.x + screenX - VIEW_WIDTH / 2,
    y: camera.y + screenY - VIEW_HEIGHT / 2,
  };
}

// Convert a world point to screen space through the camera.
function worldToScreen(camera, worldX, worldY) {
  return {
    x: worldX - camera.x + VIEW_WIDTH / 2,
    y: worldY - camera.y + VIEW_HEIGHT / 2,
  };
}

// A clickable canvas button: a rectangle with an id, a label and a callback.
// Buttons are rebuilt every frame by the renderer; input checks the click against them.
function createButtons() {
  return [];
}

function addButton(buttons, id, label, x, y, w, h, enabled, onClick) {
  buttons.push({ id: id, label: label, x: x, y: y, w: w, h: h, enabled: enabled, onClick: onClick });
  return buttons[buttons.length - 1];
}

// If the player clicked a button this frame, run it and report which one.
function handleButtonClick(input, buttons) {
  if (!input.clicked) return null;
  for (let i = 0; i < buttons.length; i++) {
    const b = buttons[i];
    if (!b.enabled) continue;
    if (input.clickX >= b.x && input.clickX <= b.x + b.w &&
        input.clickY >= b.y && input.clickY <= b.y + b.h) {
      b.onClick();
      return b.id;
    }
  }
  return null;
}

// Which button, if any, the mouse is hovering right now.
function hoverButtonAt(input, buttons) {
  for (let i = 0; i < buttons.length; i++) {
    const b = buttons[i];
    if (!b.enabled) continue;
    if (input.mouseX >= b.x && input.mouseX <= b.x + b.w &&
        input.mouseY >= b.y && input.mouseY <= b.y + b.h) {
      return b.id;
    }
  }
  return null;
}
