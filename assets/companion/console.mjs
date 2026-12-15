import { getAvatar } from '../../src/avatar/catalog.mjs';
import { EXPRESSIONS } from '../../src/avatar/expression-controls.mjs';

const KEY = 'midoriCompanionV1';
const $ = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const pressed = (el, value) => el.setAttribute('aria-pressed', String(value));

function preferences() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(KEY)); } catch {}
  return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
}

export function initCompanion({ setPanel, setApps, freeze, select, preview, layout }) {
  const saved = preferences();
  const capture = !!document.documentElement.dataset.bg;
  const store = (key, value) => {
    if (capture || saved[key] === value) return;
    saved[key] = value;
    try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch {}
  };
  const api = window.midoriAvatar;
  const singing = $('#singLyrics');
  function setSinging(enabled) {
    singing.setAttribute('aria-checked', String(enabled));
    api.setSinging(enabled);
  }
  setSinging(saved.singing !== false);
  singing.onclick = () => {
    const enabled = singing.getAttribute('aria-checked') !== 'true';
    setSinging(enabled);
    store('singing', enabled);
  };
  const narrow = matchMedia('(max-width: 820px)');
  const short = matchMedia('(max-height: 650px)');
  const appsKey = () => short.matches ? 'compactApps' : 'apps';
  // Keep layout choices on this history entry. A new visit starts clean.
  const entry = capture ? {} : { ...history.state?.midoriLayout };
  function rememberLayout(key, value) {
    if (capture || entry[key] === value) return;
    entry[key] = value;
    try { history.replaceState({ ...history.state, midoriLayout: entry }, ''); } catch {}
  }
  const panelKey = () => narrow.matches ? 'smallPanel' : 'panel';
  const restorePanel = () => setPanel(entry[panelKey()] === true);
  const body = document.body;
  const views = all('.views button');
  const statusRow = $('.status-row');
  let idleTimer;

  function wake() {
    clearTimeout(idleTimer);
    body.classList.remove('is-quiet');
    if (body.dataset.view !== 'immersive' || document.hidden) return;
    idleTimer = setTimeout(() => {
      if ($('dialog[open], #spotifyLyricsMenu[data-open="true"], #controlCard:not([aria-hidden=true]), .avatar-toolbar :focus-visible, .audition-bar :focus-visible, #modeToggleBtn:focus-visible')) return;
      body.classList.add('is-quiet');
    }, 3200);
  }
  function show(view) {
    body.dataset.view = view;
    const host = view === 'full' ? $('.avatar-shell') : $('.mode-toggle-frame');
    if (statusRow.parentElement !== host) host.prepend(statusRow);
    for (const button of views) pressed(button, button.dataset.view === view);
    const hideApps = view !== 'full' || (saved[appsKey()] ?? short.matches);
    if (hideApps !== ($('#siteIconDock').dataset.collapsed === 'true')) setApps(hideApps);
    layout();
    wake();
  }
  for (const button of views) button.onclick = () => {
    rememberLayout('view', button.dataset.view);
    show(button.dataset.view);
  };
  for (const name of ['pointermove', 'pointerdown', 'focusin', 'visibilitychange', 'close']) {
    document.addEventListener(name, () => {
      if (body.dataset.view === 'immersive') wake();
    }, { passive: true, capture: true });
  }
  document.addEventListener('keydown', event => {
    if (body.dataset.view === 'immersive') wake();
    if (event.key !== 'Escape' || event.isComposing || $('dialog[open]') || body.classList.contains('gachikoi-active')) return;
    if (!$('#wardrobe').hidden) wardrobe(false);
    else if (narrow.matches && $('#panelToggleBtn').ariaExpanded === 'true') $('#collapsePanelBtn').click();
  }, true);
  document.addEventListener('pointerdown', event => {
    if (narrow.matches && $('#panelToggleBtn').ariaExpanded === 'true' &&
        !event.target.closest('#controlCard, #panelToggleBtn, dialog, #spotifyLyricsMenu, .avatar-toolbar, #modeToggleBtn')) $('#collapsePanelBtn').click();
  });
  // Only a layout breakpoint or a manual toggle changes the console state.
  narrow.addEventListener('change', () => {
    if (!$('#connectionsDialog[open]')) restorePanel();
  });
  short.addEventListener('change', () => show(body.dataset.view));
  for (const el of all('#panelToggleBtn, #collapsePanelBtn')) {
    el.addEventListener('click', () => rememberLayout(panelKey(), $('#panelToggleBtn').ariaExpanded === 'false'));
  }
  $('#siteIconToggleBtn').addEventListener('click', () => store(appsKey(), $('#siteIconDock').dataset.collapsed === 'true'));
  $('#freezeBtn').addEventListener('click', () => store('freeze', api.getState().frozen));
  if (saved.freeze === true) freeze();
  const volume = $('#volumeSlider');
  if (Number.isFinite(saved.volume)) {
    volume.value = saved.volume;
    volume.dispatchEvent(new Event('input'));
  }
  volume.addEventListener('change', () => store('volume', volume.valueAsNumber));
  restorePanel();
  show(views.find(b => b.dataset.view === entry.view)?.dataset.view || body.dataset.view);

  const dialog = $('#wardrobe');
  const zoom = $('#gachikoiBtn');
  const glasses = $('#glassesBtn');
  const strength = $('#motionStrength');
  const hint = $('#portraitHint');
  let current, currentPortrait, restoring = true;
  function wardrobe(open) {
    dialog.hidden = !open;
    $('#controlCard').scrollTop = 0;
    (open ? $('#closeWardrobe') : $('#customizeBtn')).focus({preventScroll: true});
  }
  $('#customizeBtn').onclick = () => wardrobe(true);
  $('#closeWardrobe').onclick = () => wardrobe(false);
  $('#zoomPortrait').onclick = () => zoom.click();
  new MutationObserver(() => {
    const active = zoom.ariaPressed === 'true';
    pressed($('#zoomPortrait'), active);
    store('zoom', active);
  }).observe(zoom, { attributes: true, attributeFilter: ['aria-pressed'] });

  async function choose(id) {
    if (api.getState().requestedId === id && current) return;
    if ((await select(id)) === false && api.getState().requestedId === current) {
      hint.textContent = '立绘加载失败，请稍后重试。';
    }
  }
  $('#randomPortrait').onclick = () => {
    const options = api.catalog.filter(item => item.id !== currentPortrait);
    void choose(options[Math.floor(Math.random() * options.length)].id);
  };
  for (const list of all('.portrait-list')) {
    for (const {id, label} of api.catalog) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.portrait = id;
      button.title = label;
      button.setAttribute('aria-label', label);
      const img = new Image();
      img.src = new URL(id + '.webp', import.meta.url);
      img.alt = '';
      button.append(img);
      if (list.classList.contains('gallery')) button.append(label);
      button.onclick = () => void choose(id === 'white' ? 'white-stage' : id);
      list.append(button);
    }
  }
  function syncExpression(state) {
    for (const btn of all('[data-expression]')) pressed(btn, btn.dataset.expression === (state.manual ? state.expression : 'auto'));
  }
  function render({detail: state}) {
    if (current === state.id) { syncExpression(state); return; }
    current = state.id;
    if (!preview) store('portrait', current);
    const config = getAvatar(current);
    currentPortrait = config.portraitId || current;
    $('#portraitName').textContent = config.label;
    for (const btn of all('[data-portrait]')) pressed(btn, btn.dataset.portrait === currentPortrait);
    $('#mouthControls').hidden = !['mesh', 'studio'].includes(state.renderer);
    glasses.hidden = !config.accessories.includes('glasses');
    if (!glasses.hidden) {
      const checked = saved['glasses.' + current] ?? state.accessories?.glasses ?? false;
      api.setAccessories({ glasses: checked });
      pressed(glasses, checked);
    }
    const value = saved['motion.' + currentPortrait];
    strength.value = Number.isFinite(value) ? value : state.motion.strength;
    $('output[for="motionStrength"]').value = strength.value + '%';
    if (state.renderer !== 'studio' && Number.isFinite(value)) api.setMotion({strength: strength.valueAsNumber});
    const list = $('.expression-list');
    list.replaceChildren();
    for (const {key, label} of [{key:'auto', label:'自动'}, ...EXPRESSIONS]) {
      if (key !== 'auto' && !config.expressions.includes(key)) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.expression = key;
      button.textContent = label;
      button.onclick = () => api.setExpression(key);
      list.append(button);
    }
    syncExpression(state);
    hint.textContent = current === 'white-stage' ? '' : '轻触立绘互动，双击眨眼。' + (['white','green'].includes(currentPortrait) ? '拖动脸颊可以捏脸。' : '') + '长按笑脸可打开近距离菜单。';
    if (restoring && saved.zoom === true && !preview && !capture) zoom.click();
    restoring = false;
  }
  window.addEventListener('midori:avatar-change', render);
  glasses.onclick = () => {
    const checked = glasses.ariaPressed !== 'true';
    api.setAccessories({glasses: checked});
    pressed(glasses, checked); store('glasses.' + current, checked);
  };
  strength.oninput = () => {
    api.setMotion({strength: strength.valueAsNumber});
    $('output[for="motionStrength"]').value = strength.value + '%';
  };
  strength.onchange = () => store('motion.' + currentPortrait, strength.valueAsNumber);
  const initial = preview || getAvatar(saved.portrait)?.id || 'white-stage';
  void select(initial).then(result => {
    if (result === false && initial !== 'green' && !api.getState().requestedId) void select('green');
  });
}
