// Audio callbacks only update the latest sample. The render clock consumes it
// once per pose, so audio buffers cannot schedule competing animation frames.
const SILENCE = Object.freeze({ level: 0, form: 0 });
const SAMPLE_LIFETIME_MS = 250;

export function createMeshSpeech(controller, poses) {
  let sample = SILENCE, expires = -Infinity, active = false;
  function save(level, form) {
    sample = { level, form };
    expires = performance.now() + SAMPLE_LIFETIME_MS;
  }
  function stop() { sample = SILENCE; expires = -Infinity; }
  function write(speaking, audio = SILENCE) {
    // Restarting release on every silent frame overrides expression mouths.
    if (!speaking && !active) return;
    active = speaking;
    controller.setSpeech({ active, level: audio.level || 0, form: audio.form || 0 });
  }
  return {
    mouth: {
      poseNames: Object.keys(poses),
      setLevel(level) { save(Math.max(0, Math.min(1, Number(level) || 0)), 0); },
      setPose(name) {
        if (!Object.hasOwn(poses, name)) throw new Error('Unknown speech pose: ' + name);
        save(...poses[name]);
      },
      stop, dispose: stop,
    },
    read(playing) { return playing && performance.now() <= expires ? sample : SILENCE; },
    write,
    silence() { stop(); write(false); },
  };
}
