/**
 * PBKDF2-HMAC-SHA256 em JavaScript puro. O navegador só oferece crypto.subtle em páginas seguras (https/localhost);
 * abrindo o app por http://IP-da-rede (npm run dev -- --host) ele não existe e o login travava. O resultado é idêntico.
 */
const primes = (n: number) => { const r: number[] = []; for (let p = 2; r.length < n; p++) if (r.every((q) => p % q)) r.push(p); return r; };
const frac32 = (x: number) => Math.floor((x - Math.floor(x)) * 2 ** 32) >>> 0;
const K = new Uint32Array(primes(64).map((p) => frac32(Math.cbrt(p))));
const H0 = new Uint32Array(primes(8).map((p) => frac32(Math.sqrt(p))));

const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

function compress(s: Uint32Array, w: Uint32Array, out: Uint32Array) {
  for (let i = 16; i < 64; i++) {
    const a = w[i - 15], b = w[i - 2];
    w[i] = (w[i - 16] + (rotr(a, 7) ^ rotr(a, 18) ^ (a >>> 3)) + w[i - 7] + (rotr(b, 17) ^ rotr(b, 19) ^ (b >>> 10))) | 0;
  }
  let a = s[0], b = s[1], c = s[2], d = s[3], e = s[4], f = s[5], g = s[6], h = s[7];
  for (let i = 0; i < 64; i++) {
    const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
    const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
    h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
  }
  out[0] = (s[0] + a) | 0; out[1] = (s[1] + b) | 0; out[2] = (s[2] + c) | 0; out[3] = (s[3] + d) | 0;
  out[4] = (s[4] + e) | 0; out[5] = (s[5] + f) | 0; out[6] = (s[6] + g) | 0; out[7] = (s[7] + h) | 0;
}

/** Estado depois de processar um bloco de 64 bytes (ipad/opad). */
function stateAfter(block: Uint8Array): Uint32Array {
  const w = new Uint32Array(64);
  for (let i = 0; i < 16; i++) w[i] = (block[i * 4] << 24) | (block[i * 4 + 1] << 16) | (block[i * 4 + 2] << 8) | block[i * 4 + 3];
  const out = new Uint32Array(8);
  compress(H0, w, out);
  return out;
}

/** Aceita senha de até 64 bytes e mensagem de até 55 bytes (cabe em 1 bloco): o suficiente para PIN e sal de 16 bytes. */
export function pbkdf2Sha256(password: Uint8Array, salt: Uint8Array, iterations: number): Uint8Array {
  if (password.length > 64) throw new Error('senha longa demais');
  const ip = new Uint8Array(64).fill(0x36), op = new Uint8Array(64).fill(0x5c);
  password.forEach((b, i) => { ip[i] ^= b; op[i] ^= b; });
  const inner = stateAfter(ip), outer = stateAfter(op);

  const w = new Uint32Array(64);
  const tmp = new Uint32Array(8);
  const digest = new Uint32Array(8);
  const hmac = (msg: Uint8Array) => {
    // interno: H(ipad || msg)
    w.fill(0);
    for (let i = 0; i < msg.length; i++) w[i >> 2] |= msg[i] << (24 - (i & 3) * 8);
    w[msg.length >> 2] |= 0x80 << (24 - (msg.length & 3) * 8);
    w[15] = (64 + msg.length) * 8;
    compress(inner, w, tmp);
    // externo: H(opad || interno)
    w.fill(0);
    for (let i = 0; i < 8; i++) w[i] = tmp[i];
    w[8] = 0x80000000;
    w[15] = (64 + 32) * 8;
    compress(outer, w, digest);
  };
  const bytes = (d: Uint32Array) => { const r = new Uint8Array(32); for (let i = 0; i < 8; i++) { r[i * 4] = d[i] >>> 24; r[i * 4 + 1] = d[i] >>> 16; r[i * 4 + 2] = d[i] >>> 8; r[i * 4 + 3] = d[i]; } return r; };

  const first = new Uint8Array(salt.length + 4);
  first.set(salt); first[salt.length + 3] = 1;
  hmac(first);
  const u = new Uint32Array(digest);
  const t = new Uint32Array(digest);
  for (let i = 1; i < iterations; i++) {
    hmac(bytes(u));
    for (let j = 0; j < 8; j++) { u[j] = digest[j]; t[j] ^= digest[j]; }
  }
  return bytes(t);
}
