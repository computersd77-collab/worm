// Frozen archived wire encoder before allocation optimization.
const WebSocket={OPEN:1};
class Packet {
  constructor(type) {
    this.parts = [Buffer.from([type])];
  }
  u8(v) {
    this.parts.push(Buffer.from([v & 255]));
    return this;
  }
  i16(v) {
    const b = Buffer.alloc(2);
    b.writeInt16BE(v);
    this.parts.push(b);
    return this;
  }
  i32(v) {
    const b = Buffer.alloc(4);
    b.writeInt32BE(v | 0);
    this.parts.push(b);
    return this;
  }
  f32(v) {
    const b = Buffer.alloc(4);
    b.writeFloatBE(v);
    this.parts.push(b);
    return this;
  }
  count(v) {
    const bytes = [v & 127];
    while ((v >>>= 7)) bytes.unshift((v & 127) | 128);
    bytes.forEach((v) => this.u8(v));
    return this;
  }
  coord(v) {
    const n = Math.max(
      0,
      Math.min(16777215, Math.round((v / 10000 + 1) * 8388608)),
    );
    return this.u8(n >>> 16)
      .u8(n >>> 8)
      .u8(n);
  }
  text(s) {
    this.u8(s.length);
    for (let i = 0; i < s.length; i++) this.i16((s.charCodeAt(i) << 16) >> 16);
    return this;
  }
  send(ws) {
    if (ws.readyState === WebSocket.OPEN) ws.send(Buffer.concat(this.parts));
  }
}
module.exports={Packet};
