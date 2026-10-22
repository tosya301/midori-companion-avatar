const THINKING_DELAY_MS = 400;
const VOICE_PHASES = new Set(['starting', 'listening', 'transcribing', 'replying', 'speaking']);

// Resolve the host's conversation lifecycle, independently of audio amplitude.
// The caller owns the clock and animation; update never starts its own timer.
export function createPresenceState() {
  let lastNow = null;
  let lastBehavior = 'idle';
  let waitingSince = null;
  let waitingFallback = 'idle';

  function settle(behavior, conversational) {
    waitingSince = null;
    lastBehavior = behavior;
    return { behavior, conversational, pendingThinking: false };
  }

  return {
    update(runtime = {}, nowMs = 0, { playing = false, voice = null } = {}) {
      runtime ??= {};
      const now = Number.isFinite(nowMs) ? nowMs : (lastNow ?? 0);
      if (lastNow !== null && now < lastNow) waitingSince = null;
      lastNow = now;

      // Ordered voice-chat UI events take precedence over generic snapshots,
      // including an explicit idle event after cancellation.
      const voicePhase = (voice ?? runtime.voiceChat)?.phase ?? 'idle';
      const presentation = runtime.presentation?.phase ?? 'idle';
      const replying = Boolean(runtime.replying);
      const pending = Boolean(runtime.speechPending);
      const actualSpeech = Boolean(playing || runtime.speechPlaying);
      const conversational = actualSpeech || replying || pending
        || VOICE_PHASES.has(voicePhase)
        || presentation === 'waiting' || presentation === 'approval';

      if (actualSpeech) return settle('speaking', true);

      // Once playback has started, keep its pose between queued audio chunks.
      // A stale presentation by itself cannot keep a cancelled reply speaking.
      if (presentation === 'speaking' && (pending || replying || voicePhase === 'speaking')) {
        return settle('speaking', true);
      }

      if (presentation === 'approval') return settle('idle', true);
      if (voicePhase === 'starting' || voicePhase === 'listening') return settle('listening', true);

      const waiting = replying || pending || presentation === 'waiting'
        || voicePhase === 'transcribing' || voicePhase === 'replying' || voicePhase === 'speaking';
      if (!waiting) return settle('idle', conversational);

      if (waitingSince === null) {
        waitingSince = now;
        // Brief waits may retain a listening pose, never a finished speaking pose.
        waitingFallback = lastBehavior === 'listening' ? 'listening' : 'idle';
      }
      const pendingThinking = now - waitingSince < THINKING_DELAY_MS;
      const behavior = pendingThinking ? waitingFallback : 'thinking';
      lastBehavior = behavior;
      return { behavior, conversational: true, pendingThinking };
    },
  };
}
