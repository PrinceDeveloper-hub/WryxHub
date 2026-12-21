//! Incremental SHA-256 (pure TypeScript) for streaming file transfer
//! verification in the browser without buffering whole files in memory.
//!
//! Matches FIPS 180-4 / `sha256sum` output; tested against known vectors.

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

const INITIAL_STATE = new Uint32Array([
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
]);

function rotr(value: number, shift: number): number {
  return (value >>> shift) | (value << (32 - shift));
}

export class Sha256 {
  private readonly state = new Uint32Array(INITIAL_STATE);
  private readonly block = new Uint8Array(64);
  private blockLength = 0;
  private totalBytes = 0;
  private finalized = false;

  update(data: Uint8Array): this {
    if (this.finalized) throw new Error('Sha256 has already been finalized');
    this.totalBytes += data.length;
    let offset = 0;
    if (this.blockLength > 0) {
      const needed = 64 - this.blockLength;
      if (data.length < needed) {
        this.block.set(data, this.blockLength);
        this.blockLength += data.length;
        return this;
      }
      this.block.set(data.subarray(0, needed), this.blockLength);
      this.compress(this.block);
      this.blockLength = 0;
      offset = needed;
    }
    while (offset + 64 <= data.length) {
      this.compress(data.subarray(offset, offset + 64));
      offset += 64;
    }
    if (offset < data.length) {
      this.block.set(data.subarray(offset), 0);
      this.blockLength = data.length - offset;
    }
    return this;
  }

  digest(): Uint8Array {
    if (this.finalized) throw new Error('Sha256 has already been finalized');
    this.finalized = true;
    const totalBits = this.totalBytes * 8;
    const bitLo = totalBits >>> 0;
    const bitHi = Math.floor(totalBits / 0x100000000) >>> 0;

    let length = this.blockLength;
    this.block[length++] = 0x80;
    if (length > 56) {
      while (length < 64) this.block[length++] = 0;
      this.compress(this.block);
      length = 0;
    }
    while (length < 56) this.block[length++] = 0;
    this.block[56] = (bitHi >>> 24) & 0xff;
    this.block[57] = (bitHi >>> 16) & 0xff;
    this.block[58] = (bitHi >>> 8) & 0xff;
    this.block[59] = bitHi & 0xff;
    this.block[60] = (bitLo >>> 24) & 0xff;
    this.block[61] = (bitLo >>> 16) & 0xff;
    this.block[62] = (bitLo >>> 8) & 0xff;
    this.block[63] = bitLo & 0xff;
    this.compress(this.block);

    const output = new Uint8Array(32);
    for (let index = 0; index < 8; index += 1) {
      const word = this.state[index];
      output[index * 4] = (word >>> 24) & 0xff;
      output[index * 4 + 1] = (word >>> 16) & 0xff;
      output[index * 4 + 2] = (word >>> 8) & 0xff;
      output[index * 4 + 3] = word & 0xff;
    }
    return output;
  }

  hex(): string {
    const digest = this.digest();
    let output = '';
    for (let index = 0; index < digest.length; index += 1) {
      output += digest[index].toString(16).padStart(2, '0');
    }
    return output;
  }

  private compress(block: Uint8Array): void {
    const w = new Uint32Array(64);
    for (let index = 0; index < 16; index += 1) {
      const base = index * 4;
      w[index] =
        ((block[base] << 24) | (block[base + 1] << 16) | (block[base + 2] << 8) | block[base + 3]) >>> 0;
    }
    for (let index = 16; index < 64; index += 1) {
      const w15 = w[index - 15];
      const w2 = w[index - 2];
      const s0 = rotr(w15, 7) ^ rotr(w15, 18) ^ (w15 >>> 3);
      const s1 = rotr(w2, 17) ^ rotr(w2, 19) ^ (w2 >>> 10);
      w[index] = (w[index - 16] + s0 + w[index - 7] + s1) >>> 0;
    }

    let a = this.state[0];
    let b = this.state[1];
    let c = this.state[2];
    let d = this.state[3];
    let e = this.state[4];
    let f = this.state[5];
    let g = this.state[6];
    let h = this.state[7];

    for (let index = 0; index < 64; index += 1) {
      const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + s1 + ch + K[index] + w[index]) >>> 0;
      const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (s0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    this.state[0] = (this.state[0] + a) >>> 0;
    this.state[1] = (this.state[1] + b) >>> 0;
    this.state[2] = (this.state[2] + c) >>> 0;
    this.state[3] = (this.state[3] + d) >>> 0;
    this.state[4] = (this.state[4] + e) >>> 0;
    this.state[5] = (this.state[5] + f) >>> 0;
    this.state[6] = (this.state[6] + g) >>> 0;
    this.state[7] = (this.state[7] + h) >>> 0;
  }
}

export function sha256HexBytes(data: Uint8Array): string {
  return new Sha256().update(data).hex();
}

export function isSha256Hex(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{64}$/i.test(value);
}
