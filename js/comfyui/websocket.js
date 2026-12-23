// websocket.js - the ComfyUI /ws protocol: progress, executing, executed and errors.

// The server sends [type, data] JSON frames. Anything else is ignored, not guessed.
export function parseEvent(raw) {
  let message;
  try {
    message = typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch (error) {
    return { type: 'unknown', data: null };
  }
  if (!Array.isArray(message) || message.length < 2) return { type: 'unknown', data: null };
  const type = String(message[0]);
  const data = message[1] || {};
  if (type === 'status') {
    const queue = data.status && data.status.exec_info && data.status.exec_info.queue_remaining;
    return { type, data: { queueRemaining: Number(queue) || 0 } };
  }
  if (type === 'progress') {
    const value = Number(data.value) || 0;
    const max = Number(data.max) || 0;
    return { type, data: { promptId: data.prompt_id || '', value, max, ratio: max > 0 ? value / max : 0 } };
  }
  if (type === 'executing') {
    // A null node means the prompt finished.
    return { type, data: { promptId: data.prompt_id || '', node: data.node === null ? null : String(data.node || '') } };
  }
  if (type === 'executed') {
    const images = [];
    for (const image of (data.output && data.output.images) || []) {
      if (image && image.filename) images.push({ filename: image.filename, subfolder: image.subfolder || '', type: image.type || 'output' });
    }
    return { type, data: { promptId: data.prompt_id || '', node: String(data.node || ''), images } };
  }
  if (type === 'execution_error') {
    return { type, data: { promptId: data.prompt_id || '', message: String(data.exception_message || 'Generation failed.') } };
  }
  return { type: 'unknown', data: null };
}

// Wraps a WebSocket implementation so it can be tested without a network.
export function createSocketConnection({ url, clientId, WebSocketImpl, onEvent, onOpen, onClose, retryDelay = 3000 }) {
  if (typeof WebSocketImpl !== 'function') return { ok: false, error: 'No WebSocket support in this browser.' };
  let socket = null;
  let closed = false;
  let timer = null;

  const connect = () => {
    socket = new WebSocketImpl(url + '?clientId=' + encodeURIComponent(clientId || 'anime-studio'));
    socket.onopen = () => { if (onOpen) onOpen(); };
    socket.onmessage = (event) => {
      const parsed = parseEvent(event && event.data);
      if (parsed.type !== 'unknown' && onEvent) onEvent(parsed);
    };
    socket.onclose = () => {
      if (onClose) onClose();
      if (!closed && retryDelay > 0) {
        timer = setTimeout(connect, retryDelay);
      }
    };
    socket.onerror = () => { /* onclose follows and drives the retry */ };
  };

  connect();

  return {
    ok: true,
    close() {
      closed = true;
      if (timer) clearTimeout(timer);
      if (socket && socket.close) socket.close();
    },
  };
}
