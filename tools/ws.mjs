// The server side of WebSocket (RFC 6455) in its smallest useful form: short text messages, nothing else. No dependency.
// Longer, split or binary messages end the connection.
import { createHash } from 'node:crypto';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11', MAX = 4096;

function frame(op, data) {
  const n = data.length, head = n < 126 ? Buffer.from([0x80 | op, n]) : Buffer.from([0x80 | op, 126, n >> 8, n & 255]);
  return Buffer.concat([head, data]);
}

// Answers an 'upgrade' request. Returns { send(object), close(), onMessage, onClose }, or null when it is no WebSocket.
export function accept(req, socket, first = Buffer.alloc(0)) {
  const key = req.headers['sec-websocket-key'];
  if (req.headers.upgrade?.toLowerCase() !== 'websocket' || !key || req.headers['sec-websocket-version'] !== '13') { socket.destroy(); return null; }
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash('sha1').update(key + GUID).digest('base64')}\r\n\r\n`);
  socket.setNoDelay(true); socket.setTimeout(0);
  let buf = Buffer.alloc(0), over = false;
  const ws = {
    onMessage: null, onClose: null, get open() { return !over; },
    send(o) { if (!over) socket.write(frame(1, Buffer.from(JSON.stringify(o)))); },
    close() { if (over) return; socket.end(frame(8, Buffer.alloc(0))); end(); },
  };
  function end() { if (over) return; over = true; ws.onClose?.(); setTimeout(() => socket.destroy(), 200).unref(); }
  function take(data) {
    buf = Buffer.concat([buf, data]);
    while (!over && buf.length >= 2) {
      const op = buf[0] & 15, whole = buf[0] & 128, masked = buf[1] & 128; let n = buf[1] & 127, at = 2;
      if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); at = 4; }
      if (!masked || !whole || n === 127 || n > MAX || ![1, 8, 9, 10].includes(op)) return ws.close();
      if (buf.length < at + 4 + n) return;
      const mask = buf.subarray(at, at + 4), body = Buffer.from(buf.subarray(at + 4, at + 4 + n)); for (let i = 0; i < n; i++) body[i] ^= mask[i & 3];
      buf = buf.subarray(at + 4 + n);
      if (op === 8) return ws.close();
      if (op === 9) socket.write(frame(10, body));
      if (op === 1) { let o; try { o = JSON.parse(body.toString()); } catch { return ws.close(); } if (o && typeof o === 'object') ws.onMessage?.(o); }
    }
  }
  socket.on('data', take); socket.on('close', end); socket.on('error', end);
  queueMicrotask(() => { if (first.length) take(first); });
  return ws;
}
