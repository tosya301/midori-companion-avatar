// Transitional support for a still-running pre-voice server. Only a local launcher
// with a matching, short-lived rendezvous file can offer a speech service.
// No URL parameters, port scanning, cross-origin fetches or access to chat APIs.
export async function existingVoiceSession() {
  if (location.hostname !== '127.0.0.1' || location.protocol !== 'http:') return;
  let frame, channel;
  try {
    const descriptor = await fetch(new URL('./voice-session.local.json', import.meta.url), {
      mode: 'same-origin', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(1000),
    });
    if (!descriptor.ok) return;
    const { port, parent, proof } = await descriptor.json();
    if (parent !== location.origin || !Number.isInteger(port) || port < 1024 || port > 65535 ||
        String(port) === location.port || !/^[a-f0-9]{64}$/.test(proof)) return;
    const origin = 'http://127.0.0.1:' + port;
    frame = document.createElement('iframe');
    frame.hidden = true;
    frame.title = '本机语音';
    frame.referrerPolicy = 'no-referrer';
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
    frame.src = origin + '/voice';
    channel = new MessageChannel();
    const service = channel.port1;
    const hello = await new Promise((resolve, reject) => {
      const timer = setTimeout(reject, 1600);
      service.onmessage = ({ data }) => { clearTimeout(timer); resolve(data); };
      frame.addEventListener('load', () => {
        frame.contentWindow.postMessage('midori.voice', origin, [channel.port2]);
      }, { once: true });
      document.body.append(frame);
    });
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(hello.nonce));
    if (Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('') !== proof ||
        !/^[a-f0-9]{16}$/.test(hello.panel)) throw new Error();
    service.onmessage = null;
    return {
      flags: { panel: hello.panel, device: !!hello.device, voxcpm2: !!hello.voxcpm2, quick_setup: true },
      post(action, body, signal) {
        return new Promise((resolve, reject) => {
          const ch = new MessageChannel();
          const done = () => { ch.port1.close(); clearTimeout(timer); signal?.removeEventListener('abort', abort); };
          const abort = () => {
            ch.port1.postMessage('abort');
            done();
            reject(new Error('voice_restart'));
          };
          const timer = setTimeout(abort, action === 'render' ? 96000 : 6500);
          if (signal?.aborted) return abort();
          signal?.addEventListener('abort', abort, {once:true});
          ch.port1.onmessage = ({data}) => {
            done();
            if (data?.ok !== true) return reject(new Error(data?.code || 'voice_restart'));
            resolve(data);
          };
          service.postMessage({ action, body }, [ch.port2]);
        });
      },
      close() { service.close(); frame.remove(); },
    };
  } catch {
    frame?.remove();
    channel?.port1.close();
    return;
  }
}
