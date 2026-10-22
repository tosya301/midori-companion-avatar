// Owns only WebGL surface recovery. Character choice, audio and user settings
// remain with the host; replacements use its normal prepare/commit lifecycle.
export function createAvatarContextRecovery({ prepare, commit, disposePrepared,
  isBlocked = () => false, suspend = () => {}, onError = () => {}, schedule = queueMicrotask } = {}) {
  let current = null, disposed = false, generation = 0, attempts = 0, failures = 0;
  const protectedCanvases = new WeakMap();

  function protect(canvas) {
    let state = protectedCanvases.get(canvas);
    if (state) return state;
    state = { lost: false, damaged: false };
    state.onLost = event => { event.preventDefault(); state.lost = true; state.damaged = true; };
    state.onRestored = () => { state.lost = false; };
    protectedCanvases.set(canvas, state);
    canvas.addEventListener('webglcontextlost', state.onLost);
    canvas.addEventListener('webglcontextrestored', state.onRestored);
    return state;
  }
  function release(canvas) {
    const state = protectedCanvases.get(canvas);
    if (!state) return;
    canvas.removeEventListener('webglcontextlost', state.onLost);
    canvas.removeEventListener('webglcontextrestored', state.onRestored);
    protectedCanvases.delete(canvas);
  }

  function detach() {
    if (!current) return;
    current.canvas.removeEventListener('webglcontextlost', current.onLost);
    current.canvas.removeEventListener('webglcontextrestored', current.onRestored);
    release(current.canvas);
    current = null;
  }
  function enqueue(own = current) {
    if (disposed || !own || current !== own || own.queued || own.running || !own.pending) return;
    own.queued = true;
    schedule(() => { own.queued = false; void recover(own); });
  }
  async function recover(own) {
    if (disposed || current !== own || !own.pending || own.running || isBlocked()) return;
    const loss = own.loss;
    own.pending = false; own.running = true; own.retryRequested = false; own.phase = 'restoring'; attempts++;
    let prepared = null;
    try {
      prepared = await prepare(own.descriptor);
      if (disposed || current !== own || own.loss !== loss) {
        if (prepared) disposePrepared(prepared);
        prepared = null;
        return;
      }
      if (!prepared || isBlocked()) {
        if (prepared) disposePrepared(prepared);
        prepared = null; own.pending = true; own.phase = 'lost';
        // Wait for the host's next lifecycle notification. A cancelled prepare
        // must not spin when the host has not committed its replacement yet.
        return;
      }
      commit(prepared);
      prepared = null;
      if (current === own) { own.phase = 'ready'; own.recoverable = false; }
    } catch (error) {
      if (prepared && current === own) disposePrepared(prepared);
      if (!disposed && current === own && own.loss === loss) {
        own.phase = 'failed'; own.pending = false; failures++;
        onError(error);
      }
    } finally {
      own.running = false;
      // A second loss/restore may have arrived while the old load was pending.
      if (current === own && (own.loss !== loss || (own.pending && own.retryRequested))) enqueue(own);
    }
  }

  return {
    // Install before WebGL construction: a GPU reset can also damage a hidden
    // replacement while the host is waiting for its textures to finish loading.
    protect(canvas) { if (!disposed) protect(canvas); },
    release,
    watch(canvas, descriptor) {
      if (disposed || current?.canvas === canvas) return;
      detach(); generation++;
      if (!canvas) return;
      const prior = protect(canvas);
      const own = current = { canvas, descriptor: { ...descriptor }, phase: 'ready', loss: 0,
        recoverable: false, pending: false, running: false, queued: false, retryRequested: false };
      own.onLost = event => {
        if (disposed || current !== own) return;
        event.preventDefault(); own.loss++; own.phase = 'lost'; own.recoverable = false; own.pending = false;
        suspend();
      };
      own.onRestored = () => {
        if (disposed || current !== own || own.phase === 'ready' || (own.recoverable && own.phase !== 'failed')) return;
        own.recoverable = true; own.pending = true; enqueue(own);
      };
      canvas.addEventListener('webglcontextlost', own.onLost);
      canvas.addEventListener('webglcontextrestored', own.onRestored);
      if (prior.damaged) {
        own.loss++; own.phase = 'lost'; suspend();
        if (!prior.lost) own.onRestored();
      }
    },
    notify() { if (current) current.retryRequested = true; enqueue(); },
    snapshot: () => ({ phase: current?.phase ?? 'none', generation, attempts, failures }),
    dispose() { if (disposed) return; disposed = true; detach(); },
  };
}
