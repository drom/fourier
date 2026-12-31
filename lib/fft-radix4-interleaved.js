'use strict';

/**
 * Interleaved Radix-4 (mixed Radix-2/4) DIT FFT.
 * Input/output layout: interleaved [re0, im0, re1, im1, ...] (length 2 * size).
 * Out-of-place transform(out, data) fuses digit-reversal into stage 1.
 */
function createFFT (size) {
  if (size < 4 || (size & (size - 1)) !== 0) {
    throw new Error('FFT size must be a power of 2 >= 4');
  }

  const log2N = Math.round(Math.log2(size));
  const oddPow = (log2N & 1) === 1;
  const tw = new Float64Array(size * 2);

  // Twiddle table: tw[2*k] = cos(2*pi*k/N), tw[2*k+1] = -sin(2*pi*k/N)
  const twoPiByN = 2 * Math.PI / size;
  for (let k = 0; k < size; k++) {
    const angle = twoPiByN * k;
    tw[k << 1] = Math.cos(angle);
    tw[(k << 1) + 1] = -Math.sin(angle);
  }

  // Stage-1 permutation table (float indices = 2 * element index)
  const stage1Groups = oddPow ? (size >> 1) : (size >> 2);
  const perm = new Int32Array(stage1Groups);
  const numRadix4Stages = oddPow ? ((log2N - 1) >> 1) : ((log2N >> 1) - 1);

  for (let g = 0; g < stage1Groups; g++) {
    let x = g;
    let rev = 0;
    for (let s = 0; s < numRadix4Stages; s++) {
      rev = (rev << 2) | (x & 3);
      x >>= 2;
    }
    perm[g] = rev << 1;
  }

  const size2 = size << 1;
  const quarter2 = size >> 1; // 2 * (size / 4)
  const half2 = size;         // 2 * (size / 2)
  const threeQuarter2 = quarter2 * 3;

  function transform (out, data) {
    let step, leg;

    if (oddPow) {
      // Stage 1: radix-2 (no twiddles), fused with digit-reversal
      for (let g = 0; g < stage1Groups; g++) {
        const p = perm[g];
        const a0r = data[p];
        const a0i = data[p + 1];
        const a1r = data[p + half2];
        const a1i = data[p + half2 + 1];
        const o = g << 2;
        out[o] = a0r + a1r;
        out[o + 1] = a0i + a1i;
        out[o + 2] = a0r - a1r;
        out[o + 3] = a0i - a1i;
      }
      leg = 4;            // 2 complex elements = 4 floats
      step = size >> 2;   // twiddle index step (in floats: 2 * (size / 8))
    } else {
      // Stage 1: radix-4 (no twiddles), fused with base-4 digit-reversal
      for (let g = 0; g < stage1Groups; g++) {
        const p = perm[g];
        const p1 = p + quarter2;
        const p2 = p + half2;
        const p3 = p + threeQuarter2;

        const r0 = data[p];
        const i0 = data[p + 1];
        const r1 = data[p1];
        const i1 = data[p1 + 1];
        const r2 = data[p2];
        const i2 = data[p2 + 1];
        const r3 = data[p3];
        const i3 = data[p3 + 1];

        const t0r = r0 + r2;
        const t0i = i0 + i2;
        const t1r = r1 + r3;
        const t1i = i1 + i3;
        const t2r = r0 - r2;
        const t2i = i0 - i2;
        const t3r = r1 - r3;
        const t3i = i1 - i3;

        const o = g << 3;
        out[o] = t0r + t1r;
        out[o + 1] = t0i + t1i;
        out[o + 2] = t2r + t3i;
        out[o + 3] = t2i - t3r;
        out[o + 4] = t0r - t1r;
        out[o + 5] = t0i - t1i;
        out[o + 6] = t2r - t3i;
        out[o + 7] = t2i + t3r;
      }
      leg = 8;            // 4 complex elements = 8 floats
      step = size >> 3;   // twiddle index step (in floats: 2 * (size / 16))
    }

    // Remaining stages: in-place radix-4 on `out`
    for (let width = leg << 2; width <= size2; width <<= 2) {
      const leg2 = leg << 1;
      const leg3 = leg + leg2;
      const step2 = step << 1;
      const step3 = step + step2;

      for (let i = 0; i < size2; i += width) {
        // j = 0: all twiddles = 1, skip complex multiplies
        {
          const a0 = i;
          const a1 = a0 + leg;
          const a2 = a0 + leg2;
          const a3 = a0 + leg3;

          const r0 = out[a0];
          const i0 = out[a0 + 1];
          const r1 = out[a1];
          const i1 = out[a1 + 1];
          const r2 = out[a2];
          const i2 = out[a2 + 1];
          const r3 = out[a3];
          const i3 = out[a3 + 1];

          const t0r = r0 + r2;
          const t0i = i0 + i2;
          const t1r = r1 + r3;
          const t1i = i1 + i3;
          const t2r = r0 - r2;
          const t2i = i0 - i2;
          const t3r = r1 - r3;
          const t3i = i1 - i3;

          out[a0] = t0r + t1r;
          out[a0 + 1] = t0i + t1i;
          out[a1] = t2r + t3i;
          out[a1 + 1] = t2i - t3r;
          out[a2] = t0r - t1r;
          out[a2 + 1] = t0i - t1i;
          out[a3] = t2r - t3i;
          out[a3 + 1] = t2i + t3r;
        }

        // j > 0: apply twiddles to legs 1, 2, 3 (leg 0 has W^0 = 1)
        let k1 = step;
        let k2 = step2;
        let k3 = step3;
        const ileg = i + leg;
        for (let a0 = i + 2; a0 < ileg; a0 += 2) {
          const a1 = a0 + leg;
          const a2 = a0 + leg2;
          const a3 = a0 + leg3;

          const r0 = out[a0];
          const i0 = out[a0 + 1];

          const y1r = out[a1];
          const y1i = out[a1 + 1];
          const w1r = tw[k1];
          const w1i = tw[k1 + 1];
          const r1 = y1r * w1r - y1i * w1i;
          const i1 = y1r * w1i + y1i * w1r;

          const y2r = out[a2];
          const y2i = out[a2 + 1];
          const w2r = tw[k2];
          const w2i = tw[k2 + 1];
          const r2 = y2r * w2r - y2i * w2i;
          const i2 = y2r * w2i + y2i * w2r;

          const y3r = out[a3];
          const y3i = out[a3 + 1];
          const w3r = tw[k3];
          const w3i = tw[k3 + 1];
          const r3 = y3r * w3r - y3i * w3i;
          const i3 = y3r * w3i + y3i * w3r;

          const t0r = r0 + r2;
          const t0i = i0 + i2;
          const t1r = r1 + r3;
          const t1i = i1 + i3;
          const t2r = r0 - r2;
          const t2i = i0 - i2;
          const t3r = r1 - r3;
          const t3i = i1 - i3;

          out[a0] = t0r + t1r;
          out[a0 + 1] = t0i + t1i;
          out[a1] = t2r + t3i;
          out[a1 + 1] = t2i - t3r;
          out[a2] = t0r - t1r;
          out[a2 + 1] = t0i - t1i;
          out[a3] = t2r - t3i;
          out[a3 + 1] = t2i + t3r;

          k1 += step;
          k2 += step2;
          k3 += step3;
        }
      }

      leg <<= 2;
      step >>= 2;
    }

    return out;
  }

  return {
    size: size,
    transform: transform
  };
}

module.exports = createFFT;
