import { bindPortraitPointer } from './portrait-pointer.mjs';
import { getAvatar, expressionIntent } from './catalog.mjs';
import { normalizeMotion } from './expression-controls.mjs';
import { createAvatarContextRecovery } from './avatar-context-recovery.mjs';
import { CompanionBehavior } from './behavior.mjs';
import { getBuiltinCharacter } from './builtin-characters.mjs';

let webGLAvailable;
function supportsWebGL() {
  if (webGLAvailable === undefined) {
    const context = document.createElement('canvas').getContext('webgl2');
    webGLAvailable = Boolean(context);
    context?.getExtension('WEBGL_lose_context')?.loseContext();
  }
  return webGLAvailable;
}

const root = new URL('../../', import.meta.url);
const bounded = value => Math.max(0, Math.min(1, Number(value) || 0));

async function readAsset(url, json = false) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`角色资源加载失败 (${response.status})`);
  return json ? response.json() : response.text();
}

function parseSvg(text) {
  const parsed = new DOMParser().parseFromString(text, 'image/svg+xml');
  if (parsed.querySelector('parsererror') || parsed.documentElement.localName !== 'svg') throw new Error('角色 SVG 格式无效');
  return document.importNode(parsed.documentElement, true);
}

function stagingFor(element, bounds) {
  const staging = document.createElement('div');
  staging.setAttribute('aria-hidden', 'true');
  // A layout-bearing stage is needed by WebGL resize and SVG geometry reads.
  // It never intercepts input or changes the visible artwork during preparation.
  Object.assign(staging.style, { position: 'fixed', left: '-10000px', top: '0', visibility: 'hidden',
    pointerEvents: 'none', width: `${Math.max(1, bounds?.width || 644)}px`, height: `${Math.max(1, bounds?.height || 669)}px` });
  staging.append(element); document.body.append(staging);
  return staging;
}

export async function createAvatarRenderer({ id, audio, mouthInput, readEnergy = () => 0, contextRunning = () => false,
  bounds, onError = () => {}, onRecovery = () => {} } = {}) {
  if (id === 'white-stage') {
    const { createWhite } = await import('../../assets/atelier/new-white.mjs');
    return createWhite({ audio, mouthInput, bounds, readEnergy });
  }
  let config = getAvatar(id);
  // Keep the former V4 portrait usable on machines with WebGL2 disabled.
  if (id === 'green' && !supportsWebGL()) {
    config = { ...config, renderer: 'svg', expressions: config.expressions.filter(key => key !== 'confused') };
  }
  if (!config || !['mesh', 'svg'].includes(config.renderer)) throw new Error('未知的动态角色');
  const element = document.createElement('div');
  element.id = 'avatarSwayFrame';
  element.className = 'avatar-frame avatar-sway-frame avatar-modern-frame is-active';
  element.dataset.renderer = config.renderer;
  element.dataset.characterId = id;
  element.setAttribute('aria-hidden', 'true');
  let player = null, disposed = false, started = false, expression = 'neutral', intent = expressionIntent('neutral');
  let motion = normalizeMotion(), runtime = {}, frozen = false, waiting = false, manual = false;
  let envelope = 0, previousSample = 0, fallback = null, boundsUrl = null, actionTimer = 0;
  const abort = new AbortController();
  const builtin = getBuiltinCharacter(config.sourceId);
  motion = normalizeMotion({ strength: builtin.motionStrength });
  let accessories = {};
  const behavior = new CompanionBehavior({
    getIdleSmile: () => config.expressions.includes('cat') ? 'cat' : 'grin',
    getIdleExpressions: () => builtin.idleExpressions || null,
    onChange(next) {
      if (manual) return;
      intent = next; expression = next.expression; player?.apply(next);
    },
  });
  const currentAudio = () => {
    const playing = Boolean(started && !document.hidden && (mouthInput?.streamPlaying?.() ||
      (audio && audio.dataset?.originalKind !== 'music' && !audio.paused && !audio.ended && !waiting
       && audio.readyState >= 2 && contextRunning())));
    const now = performance.now();
    const dt = Math.min(.2, Math.max(0, (now - previousSample) / 1000)); previousSample = now;
    const raw = playing ? bounded(readEnergy() * 12) : 0;
    const timeConstant = raw > envelope ? .045 : .11;
    envelope += (raw - envelope) * (1 - Math.exp(-dt / timeConstant));
    if (!playing) envelope = 0;
    // The same clock that paints the portrait advances the mature host cycle.
    // Hidden tabs have no render callback and resume without replaying missed turns.
    behavior.setBusy({ speaking: playing, thinking: runtime.replying === true,
      hidden: !started || document.hidden, preview: manual });
    behavior.tick();
    return { playing, level: envelope };
  };
  const state = () => {
    const render = player?.getState();
    return { ...render, id, manual, expression, intent: { ...intent }, motion: { ...motion },
      renderer: config.renderer, started, recovery: recovery?.snapshot(), cycle: behavior.getState(), render };
  };
  const applyState = () => {
    player?.setMouthInput?.(mouthInput);
    player?.apply(intent); player?.setMotion(motion); player?.setAccessories?.(accessories);
    player?.setRuntime(runtime); player?.setHidden(!started || document.hidden);
    player?.setSpeaking(currentAudio().playing);
    if (frozen) { player?.cancelCheek?.(); player?.leave(); }
  };
  const canvasElement = () => {
    const canvas = document.createElement('canvas'); canvas.className = 'avatar-render-surface';
    canvas.setAttribute('aria-hidden', 'true'); canvas.style.width = '100%'; canvas.style.height = '100%';
    canvas.style.display = 'block';
    return canvas;
  };
  async function prepareMesh() {
    const canvas = canvasElement();
    recovery.protect(canvas);
    const staging = stagingFor(canvas, element.isConnected ? element.getBoundingClientRect() : bounds);
    let next;
    try {
      const options = { canvas, readAudio: currentAudio };
      if (config.sourceId === 'default') {
        const { createPortraitPlayer } = await import('./v4-player.mjs');
        next = await createPortraitPlayer(options);
      } else {
        const { createNewMeshPlayer } = await import('./new-mesh-player.mjs');
        next = await createNewMeshPlayer({ ...options, sourceId: config.sourceId });
      }
      next.setHidden(true);
      return { canvas, player: next };
    } catch (error) { next?.dispose(); recovery.release(canvas); throw error; }
    finally { staging.remove(); }
  }
  function disposePrepared(next) { next.player.dispose(); recovery.release(next.canvas); }
  function commitMesh(next) {
    const previous = player;
    element.replaceChildren(next.canvas); player = next.player; previous?.dispose();
    recovery.watch(next.canvas, { id });
    element.dataset.recovery = 'ready'; fallback = null;
    applyState(); onRecovery(state());
  }
  const recovery = config.renderer === 'mesh' ? createAvatarContextRecovery({
    prepare: prepareMesh, commit: commitMesh, disposePrepared,
    isBlocked: () => disposed || !started || document.hidden,
    suspend: () => {
      player?.setHidden(true); element.dataset.recovery = 'lost';
      if (element.dataset.boundsSrc) {
        fallback = document.createElement('img'); fallback.src = element.dataset.boundsSrc;
        fallback.className = 'avatar-context-fallback'; fallback.alt = ''; element.append(fallback);
      }
      onRecovery(state());
    },
    onError: error => { element.dataset.recovery = 'failed'; onError(error); },
  }) : null;
  try {
    if (config.renderer === 'mesh') {
      const next = await prepareMesh();
      // One transparent capture supplies hit masks for the existing icon guard
      // and close-distance mode. It is not a substitute for the live renderer.
      element.dataset.boundsSrc = next.canvas.toDataURL('image/png');
      commitMesh(next);
    } else {
      const base = new URL('assets/characters/v4/', root);
      const [svgText, mouthData, expressionData, closedText, character, module] = await Promise.all([
        readAsset(new URL('motion/assets/milky-green-v4-talking.svg', base)),
        readAsset(new URL('motion/assets/mouth-rig.json', base), true),
        readAsset(new URL('motion/assets/expression-rig.json', base), true),
        readAsset(new URL('motion/assets/closed-reference.svg', base)),
        readAsset(new URL('character.json', base), true), import('./motion-player.mjs'),
      ]);
      const svg = parseSvg(svgText), closed = parseSvg(closedText);
      svg.setAttribute('viewBox', character.desktopViewport.join(' '));
      svg.setAttribute('width', character.desktopViewport[2]); svg.setAttribute('height', character.desktopViewport[3]);
      svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
      svg.classList.add('avatar-render-surface');
      element.append(svg);
      boundsUrl = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }));
      element.dataset.boundsSrc = boundsUrl;
      const staging = stagingFor(element, bounds);
      try { player = module.createMotionPlayer({ svg, mouthData, expressionData, closedSourceSvg: closed, readAudio: currentAudio }); player.setHidden(true); }
      finally { staging.remove(); }
    }
    const syncAudio = event => {
      if (['waiting', 'seeking', 'emptied', 'abort', 'error'].includes(event.type)) waiting = true;
      if (['playing', 'canplay', 'seeked'].includes(event.type)) waiting = false;
      player?.setSpeaking(currentAudio().playing);
    };
    for (const name of ['play', 'playing', 'canplay', 'pause', 'ended', 'waiting', 'seeking', 'seeked', 'error', 'abort', 'emptied']) {
      audio?.addEventListener(name, syncAudio, { signal: abort.signal });
    }
    document.addEventListener('visibilitychange', () => {
      player?.setHidden(!started || document.hidden); envelope = 0; previousSample = performance.now();
      if (!document.hidden) { player?.setSpeaking(currentAudio().playing); recovery?.notify(); }
    }, { signal: abort.signal });
  } catch (error) { player?.dispose(); recovery?.dispose(); abort.abort(); if (boundsUrl) URL.revokeObjectURL(boundsUrl); throw error; }
  return {
    element,
    start() {
      if (disposed || started) return;
      started = true;
      applyState();
      if (player.hitTest) bindPortraitPointer(element.closest('#avatar'), this, abort.signal);
      recovery?.notify();
    },
    setExpression(key) {
      if (key === 'auto') {
        clearTimeout(actionTimer);
        manual = false;
        intent = behavior.getState();
        expression = intent.expression;
        player?.apply(intent);
        return state();
      }
      if (!config.expressions.includes(key)) throw new Error('当前角色不支持这个表情');
      clearTimeout(actionTimer);
      intent = expressionIntent(key, expression);
      // Winks are an eye overlay; the selected base expression is retained.
      if (!intent.action) { manual = true; expression = key; }
      player?.apply(intent);
      if (intent.action) actionTimer = setTimeout(() => { intent = expressionIntent(expression); player?.apply(intent); }, Math.max(0, intent.actionUntil - Date.now()));
      return state();
    },
    setAccessories(next) {
      if (!config.accessories.includes('glasses')) throw new Error('当前角色不支持眼镜');
      accessories = { glasses: next?.glasses === true };
      player?.setAccessories?.(accessories);
    },
    cheekPoint: side => player?.cheekPoint?.(side),
    beginCheek: (x, y) => player?.beginCheek?.(x, y),
    moveCheek: (x, y) => player?.moveCheek?.(x, y),
    endCheek: () => player?.endCheek?.(),
    cancelCheek: () => player?.cancelCheek?.(),
    hit: (x, y, hover) => player?.hitTest?.(x, y, hover),
    hover(inside) { player?.hover?.(inside); behavior.hover(inside); },
    pet() { player?.pet?.(); behavior.click(); },
    setMotion(next) { motion = normalizeMotion(next, motion); player?.setMotion(motion); return state(); },
    setRuntime(next) { runtime = next || {}; player?.setRuntime(runtime); },
    setFrozen(value) { frozen = Boolean(value); if (frozen) { player?.cancelCheek?.(); player?.leave(); } },
    point(x, y) { behavior.mouseActivity(); if (!frozen) player?.point(x, y); },
    activity() { behavior.mouseActivity(); },
    pointCursor(cursor) {
      if (frozen) return;
      const rect = element.firstElementChild.getBoundingClientRect();
      // Match the portrait's contained art.
      const aspect = player.viewport?.width / player.viewport?.height;
      const width = Math.min(rect.width, rect.height * aspect) || rect.width;
      const box = { left: rect.left + (rect.width - width) / 2, top: rect.top, width, height: rect.height };
      const target = player?.gazeTarget?.({ ...cursor, gazeBounds: { x: 0, y: 0, width: innerWidth, height: innerHeight } }, box);
      if (target) player.point(target.x, target.y);
      else player.point((cursor.x - box.left - width * .5) / Math.max(1, width * .5),
        (cursor.y - box.top - box.height * .38) / Math.max(1, box.height * .55));
    },
    leave() { player?.leave(); }, getState: state,
    dispose() {
      if (disposed) return; disposed = true; started = false; clearTimeout(actionTimer); abort.abort(); behavior.dispose(); recovery?.dispose(); player?.dispose();
      fallback?.remove(); if (boundsUrl) URL.revokeObjectURL(boundsUrl);
    },
  };
}
