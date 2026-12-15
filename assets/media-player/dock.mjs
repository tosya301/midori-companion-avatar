// Player heading plus two 1px borders. Keep in sync with .youtube-player-dock.
const HEADING = 36;
const ASPECT = 16 / 9;
const MIN_WIDTH = 280;

function read(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Storage is optional. */ }
}

function fittedWidth(width) {
  const byHeight = (window.innerHeight - HEADING - 2) * ASPECT + 2;
  const max = Math.max(1, Math.floor(Math.min(window.innerWidth, byHeight)));
  return Math.min(max, Math.max(MIN_WIDTH, Math.round(width)));
}

function widthDelta(direction, dx, dy) {
  const x = direction.includes('e') ? dx : direction.includes('w') ? -dx : 0;
  const y = direction.includes('s') ? dy * ASPECT : direction.includes('n') ? -dy * ASPECT : 0;
  return Math.abs(x) >= Math.abs(y) ? x : y;
}

export function setupPlayerDock({ dock, toggle, heading, platform }) {
  if (!dock) return () => {};
  const prefix = 'midori' + platform + 'Player';
  const positionKey = prefix + 'PositionV1';
  const sizeKey = prefix + 'SizeV1';
  const stored = read(positionKey);
  const size = read(sizeKey);
  let position = Number.isFinite(stored?.left) && Number.isFinite(stored?.top) ? stored : null;
  let width = Number.isFinite(size?.width) && size.width > 0 ? size.width : null;
  let gesture = null;

  function place(left, top, rect) {
    // Restore saved coordinates even before an initially hidden iframe opens.
    const w = rect.width || parseFloat(dock.style.width) || Math.min(420, window.innerWidth);
    const h = rect.height || HEADING + 2 + (w - 2) / ASPECT;
    const x = Math.max(0, Math.min(Math.round(left), Math.floor(window.innerWidth - w)));
    const y = Math.max(0, Math.min(Math.round(top), Math.floor(window.innerHeight - h)));
    Object.assign(dock.style, { left: x + 'px', top: y + 'px', right: 'auto', bottom: 'auto' });
  }

  // A temporary viewport change or a minimized drag must not become the
  // user's preferred expanded geometry. Persist only completed gestures.
  function layout() {
    if (dock.dataset.minimized === 'true') {
      const box = dock.getBoundingClientRect();
      place(box.left, box.top, box);
      return;
    }
    dock.style.width = width ? fittedWidth(width) + 'px' : '';
    if (position) place(position.left, position.top, dock.getBoundingClientRect());
    else Object.assign(dock.style, { left: '', top: '', right: '', bottom: '' });
  }

  function move(event) {
    if (gesture?.pointerId !== event.pointerId) return;
    const { direction, start, x, y } = gesture;
    const dx = event.clientX - x, dy = event.clientY - y;
    if (direction) {
      dock.style.width = fittedWidth(start.width + widthDelta(direction, dx, dy)) + 'px';
      const rect = dock.getBoundingClientRect();
      place(direction.includes('w') ? start.right - rect.width : start.left,
        direction.includes('n') ? start.bottom - rect.height : start.top, rect);
    } else {
      place(start.left + dx, start.top + dy, start);
    }
    event.preventDefault();
  }

  function finish(event) {
    if (!gesture || (event?.pointerId != null && event.pointerId !== gesture.pointerId)) return;
    const { direction, cursor, controller } = gesture;
    gesture = null;
    controller.abort();
    if (direction) document.documentElement.style.cursor = cursor;
    delete dock.dataset.dragging;
    delete dock.dataset.resizing;
    if (dock.hidden || dock.dataset.minimized === 'true') return;
    const rect = dock.getBoundingClientRect();
    if (direction) {
      width = rect.width;
      write(sizeKey, { width });
    }
    position = { left: rect.left, top: rect.top };
    write(positionKey, position);
  }

  function begin(event, direction = '') {
    if (gesture || event.button !== 0 || event.target.closest('button')) return;
    if (direction && dock.dataset.minimized === 'true') return;
    const start = dock.getBoundingClientRect();
    const controller = new AbortController();
    const { signal } = controller;
    const cursor = document.documentElement.style.cursor;
    gesture = { direction, start, cursor, controller, pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    dock.dataset[direction ? 'resizing' : 'dragging'] = 'true';
    if (direction) document.documentElement.style.cursor = getComputedStyle(event.currentTarget).cursor;
    place(start.left, start.top, start);
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    handle.addEventListener('pointermove', move, { signal });
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      handle.addEventListener(name, finish, { signal });
    }
    window.addEventListener('blur', finish, { signal });
    event.preventDefault();
  }

  function setMinimized(minimized) {
    finish();
    if (minimized) {
      dock.dataset.minimized = 'true';
      Object.assign(dock.style, { left: '', top: '', right: '', bottom: '' });
    } else {
      delete dock.dataset.minimized;
      layout();
    }
    const action = minimized ? '恢复' : '最小化';
    if (!toggle) return;
    toggle.setAttribute('aria-pressed', String(minimized));
    toggle.setAttribute('aria-label', action + ' ' + platform + ' 播放器');
    toggle.title = action + '播放器';
  }

  heading?.addEventListener('pointerdown', event => begin(event));
  const attribute = 'data-' + platform.toLowerCase() + '-resize';
  for (const handle of dock.querySelectorAll('[' + attribute + ']')) {
    handle.addEventListener('pointerdown', event => begin(event, handle.getAttribute(attribute)));
  }
  toggle?.addEventListener('click', () => setMinimized(dock.dataset.minimized !== 'true'));
  window.addEventListener('resize', layout);
  layout();
  return setMinimized;
}
