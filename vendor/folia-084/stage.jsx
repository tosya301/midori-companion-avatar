// Midori's same-origin, playback-only host for four Folia 0.8.4 renderers.
import React, {lazy, Suspense} from 'react';
import {createRoot} from 'react-dom/client';
import {motionValue} from 'framer-motion';
import {DAYLIGHT_THEME, DEFAULT_THEME} from './src/services/baseThemes';
import {DEFAULT_LUMIERE_TUNING} from './src/types';
import {DEFAULT_METAPHOR_TUNING} from './src/components/visualizer/metaphor/types';
import {DEFAULT_NEBBIA_TUNING} from './src/components/visualizer/nebbia/types';
import {defaults as tune} from './src/components/visualizer/tune/tuning';
import {playbackPosition} from '../../lyrics-stage/clock.mjs';
import {lineAt} from '../../lyrics-stage/aurora/timeline.mjs';
import {toFoliaLines} from './timeline.mjs';
import './stage.css';

const effects = new Map([
  ['tune', [lazy(() => import('./src/components/visualizer/tune/VisualizerTune')), {
    ...tune, scene: 'snow',
  }]],
  ['nebbia', [lazy(() => import('./src/components/visualizer/nebbia/VisualizerNebbia')), {
    nebbiaTuning: {
      ...DEFAULT_NEBBIA_TUNING, layouts: ['ribbon'], behind: 'night', glass: 'snow',
      snow: 2.3, snowSize: 1.6, snowMelt: .4, writeSpeed: 1.8, spot: .28,
      neon: 1.42, mist: .89, appear: ['write'], hold: .75,
    },
  }]],
  ['lumiere', [lazy(() => import('./src/components/visualizer/lumiere/VisualizerLumiere')), {
    lumiereTuning: {
      ...DEFAULT_LUMIERE_TUNING, renderQuality: 'full', seamlessTransitions: false,
      bloom: .58, textBloom: .58,
    },
  }]],
  ['metaphor', [lazy(() => import('./src/components/visualizer/metaphor/VisualizerMetaphor')), {
    metaphorTuning: { ...DEFAULT_METAPHOR_TUNING, cameraMotion: .15, grain: .77 },
  }]],
]);
const mode = new URLSearchParams(location.search).get('visualizer');
const [Effect, settings] = effects.get(mode) || [];
const stage = document.querySelector('#stage');
const root = createRoot(stage);
const currentTime = motionValue(0);
// Midori supplies lyrics and a clock only. Do not request system audio or microphone access.
const audioPower = motionValue(0);
const audioBands = Object.fromEntries(['bass', 'lowMid', 'mid', 'vocal', 'treble'].map(k => [k, motionValue(0)]));

class CatchRenderError extends React.Component {
  state = {failed: false};
  static getDerivedStateFromError() { return {failed: true}; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

let state, identity, daylight, paused, lineIndex, frame;
let lines = [];
function draw(index, stopped) {
  lineIndex = index;
  paused = stopped;
  const {track} = state;
  stage.dataset.line = String(index);
  stage.dataset.paused = String(stopped);
  if (!track || !lines.length) {
    root.render(null);
    return;
  }
  const fallback = <div id="fallback">{lines[index]?.fullText}</div>;
  root.render(
    <CatchRenderError fallback={fallback}>
      <Suspense fallback={null}>
        <Effect {...settings} currentTime={currentTime} currentLineIndex={index} lines={lines}
          isDaylight={daylight} theme={daylight ? DAYLIGHT_THEME : DEFAULT_THEME}
          audioPower={audioPower} audioBands={audioBands} showText paused={stopped}
          seed={track.id || track.title} songTitle={track.title} songArtist={track.artist}
          songAlbum={track.album} isPlayerChromeHidden />
      </Suspense>
    </CatchRenderError>
  );
}

function tick() {
  frame = 0;
  const position = playbackPosition(state);
  currentTime.set(position / 1000);
  const index = lineAt(lines, currentTime.get());
  const stopped = document.hidden || !lines.length || !state.track || !state.playback?.isPlaying
    || position >= (state.track.durationMs || Infinity);
  if (index !== lineIndex || stopped !== paused) draw(index, stopped);
  if (!stopped) frame = requestAnimationFrame(tick);
}

function sync() {
  cancelAnimationFrame(frame);
  if (state) tick();
}

function receive(event) {
  const data = event.data;
  if (event.source !== window.parent || event.origin !== location.origin
    || data?.type !== 'midori-lyrics-state' || data.mode !== mode || !data.state) return;
  state = data.state;
  const rows = state.track ? state.lyrics?.lines || [] : [];
  const key = JSON.stringify([state.track?.id, state.track?.title, state.track?.artist,
    state.track?.album, state.track?.durationMs, rows]);
  if (key !== identity) {
    lines = toFoliaLines(rows, state.track?.durationMs);
    identity = key;
    lineIndex = undefined;
  }
  if (daylight !== (data.theme !== 'night')) {
    daylight = data.theme !== 'night';
    lineIndex = undefined;
  }
  sync();
}

if (Effect && window.parent !== window) {
  stage.dataset.effect = mode;
  window.addEventListener('message', receive);
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pagehide', () => {
    cancelAnimationFrame(frame);
    window.removeEventListener('message', receive);
    document.removeEventListener('visibilitychange', sync);
    root.unmount();
  }, {once: true});
  window.parent.postMessage({type: 'midori-lyrics-ready', engine: 'folia', mode}, location.origin);
}
