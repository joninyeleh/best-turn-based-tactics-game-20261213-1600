// Mouse and keyboard input, translated to canvas coordinates for the controller.

export function attachInput(canvas, handlers) {
  const toCanvasCoords = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  canvas.addEventListener('mousemove', (event) => {
    const { x, y } = toCanvasCoords(event);
    handlers.onHover(x, y);
  });
  canvas.addEventListener('click', (event) => {
    const { x, y } = toCanvasCoords(event);
    handlers.onClick(x, y);
  });
  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    handlers.onCancel();
  });
  window.addEventListener('keydown', (event) => {
    const key = event.key;
    if (['Tab', ' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key)) {
      event.preventDefault();
    }
    handlers.onKey(key, event);
  });
}

export function buttonAt(buttons, x, y) {
  for (let i = buttons.length - 1; i >= 0; i--) {
    const b = buttons[i];
    if (b.enabled !== false && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b;
  }
  return null;
}
