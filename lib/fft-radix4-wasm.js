'use strict';

/**
 * Pure-JS WebAssembly binary emitter for scalar f64 interleaved Radix-4
 * (mixed Radix-2/4) DIT FFT. Zero external dependencies.
 *
 * Linear memory layout:
 *   [0 .. 16*N)            input  (Float64Array, length 2*N)
 *   [16*N .. 32*N)         output (Float64Array, length 2*N)
 *   [32*N .. 48*N)         twiddles [cos, -sin, ...] (Float64Array, length 2*N)
 *   [48*N .. 48*N + 4*G)   stage-1 perm byte offsets (Int32Array, length G)
 */

function uleb (v) {
  const out = [];
  do {
    let b = v & 0x7f;
    v >>>= 7;
    if (v !== 0) { b |= 0x80; }
    out.push(b);
  } while (v !== 0);
  return out;
}

function sleb (v) {
  const out = [];
  let more = true;
  while (more) {
    let b = v & 0x7f;
    v >>= 7;
    if ((v === 0 && (b & 0x40) === 0) || (v === -1 && (b & 0x40) !== 0)) {
      more = false;
    } else {
      b |= 0x80;
    }
    out.push(b);
  }
  return out;
}

function section (id, bytes) {
  return [id, ...uleb(bytes.length), ...bytes];
}

function str (s) {
  const bytes = [];
  for (let i = 0; i < s.length; i++) {
    bytes.push(s.charCodeAt(i));
  }
  return [...uleb(bytes.length), ...bytes];
}

// Feature-detect 128-bit WASM SIMD via minimal valid module containing v128.const
const SIMD_PROBE = new Uint8Array([
  0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
  0x01, 0x05, 0x01, 0x60, 0x00, 0x01, 0x7b,
  0x03, 0x02, 0x01, 0x00,
  0x0a, 0x16, 0x01, 0x14, 0x00,
  0xfd, 0x0c, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  0x0b
]);

let simdSupported = null;
function hasSimd () {
  if (simdSupported === null) {
    simdSupported = typeof WebAssembly !== 'undefined' && WebAssembly.validate(SIMD_PROBE);
  }
  return simdSupported;
}

function buildWasmSimdModule (size, pages) {
  const log2N = Math.round(Math.log2(size));
  const oddPow = (log2N & 1) === 1;
  const stage1Groups = oddPow ? (size >> 1) : (size >> 2);

  const sizeBytes = size * 16;
  const outBase = sizeBytes;
  const outEnd = outBase + sizeBytes;
  const twBase = sizeBytes * 2;
  const permBase = sizeBytes * 3;
  const permEnd = permBase + stage1Groups * 4;
  const quarterBytes = size * 4;
  const halfBytes = size * 8;
  const threeQuarterBytes = size * 12;

  // i32 locals (0..18)
  const iG = 0;
  const iP = 1;
  const iO = 2;
  const iLeg = 3;
  const iLeg2 = 4;
  const iLeg3 = 5;
  const iStep = 6;
  const iStep2 = 7;
  const iStep3 = 8;
  const iWidth = 9;
  const iIdx = 10;
  const iIleg = 11;
  const iA0 = 12;
  const iA1 = 13;
  const iA2 = 14;
  const iA3 = 15;
  const iK1 = 16;
  const iK2 = 17;
  const iK3 = 18;
  const NUM_I32 = 19;

  // v128 locals (19..30)
  const vX0 = 19;
  const vX1 = 20;
  const vX2 = 21;
  const vX3 = 22;
  const vT0 = 23;
  const vT1 = 24;
  const vT2 = 25;
  const vT3 = 26;
  const vTmp = 27;
  const vSignLo = 28;
  const vSignHi = 29;
  const NUM_V128 = 11;

  const SWAP = [8, 9, 10, 11, 12, 13, 14, 15, 0, 1, 2, 3, 4, 5, 6, 7];
  const SIGN_LO_BYTES = [0, 0, 0, 0, 0, 0, 0, 0x80, 0, 0, 0, 0, 0, 0, 0, 0];
  const SIGN_HI_BYTES = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0x80];

  const code = [];
  const emit = (...bs) => {
    for (let i = 0; i < bs.length; i++) { code.push(bs[i]); }
  };
  const i32Const = (v) => { code.push(0x41, ...sleb(v)); };
  const lget = (idx) => { code.push(0x20, ...uleb(idx)); };
  const lset = (idx) => { code.push(0x21, ...uleb(idx)); };
  const ltee = (idx) => { code.push(0x22, ...uleb(idx)); };
  const i32Load = (off) => { code.push(0x28, 2, ...uleb(off)); };

  const v128Load = (off) => { code.push(0xfd, 0x00, 4, ...uleb(off)); };
  const v128Load64Splat = (off) => { code.push(0xfd, 0x0a, 3, ...uleb(off)); };
  const v128Store = (off) => { code.push(0xfd, 0x0b, 4, ...uleb(off)); };
  const v128Const = (bytes16) => { code.push(0xfd, 0x0c, ...bytes16); };
  const i8x16Shuffle = (lanes16) => { code.push(0xfd, 0x0d, ...lanes16); };
  const v128Xor = () => { code.push(0xfd, 0x51); };
  const f64x2Add = () => { code.push(0xfd, 0xf0, 0x01); };
  const f64x2Sub = () => { code.push(0xfd, 0xf1, 0x01); };
  const f64x2Mul = () => { code.push(0xfd, 0xf2, 0x01); };

  const I32_LT_U = 0x49;
  const I32_LE_U = 0x4d;
  const I32_GE_U = 0x4f;
  const I32_ADD = 0x6a;
  const I32_SHL = 0x74;
  const I32_SHR_U = 0x76;
  const BLOCK = 0x02;
  const LOOP = 0x03;
  const VOID = 0x40;
  const END = 0x0b;
  const BR = 0x0c;
  const BR_IF = 0x0d;

  // Init sign masks in registers once
  v128Const(SIGN_LO_BYTES); lset(vSignLo);
  v128Const(SIGN_HI_BYTES); lset(vSignHi);

  function emitRadix4ButterflySimd (addr0, off0, addr1, off1, addr2, off2, addr3, off3) {
    // t0 = x0 + x2, t1 = x1 + x3, t2 = x0 - x2, t3 = x1 - x3
    lget(vX0); lget(vX2); f64x2Add(); lset(vT0);
    lget(vX1); lget(vX3); f64x2Add(); lset(vT1);
    lget(vX0); lget(vX2); f64x2Sub(); lset(vT2);
    lget(vX1); lget(vX3); f64x2Sub(); lset(vT3);

    // t3rot = [t3.im, -t3.re]
    lget(vT3); lget(vT3); i8x16Shuffle(SWAP);
    lget(vSignHi); v128Xor(); lset(vT3);

    // out[0] = t0 + t1
    lget(addr0); lget(vT0); lget(vT1); f64x2Add(); v128Store(off0);
    // out[1] = t2 + t3rot
    lget(addr1); lget(vT2); lget(vT3); f64x2Add(); v128Store(off1);
    // out[2] = t0 - t1
    lget(addr2); lget(vT0); lget(vT1); f64x2Sub(); v128Store(off2);
    // out[3] = t2 - t3rot
    lget(addr3); lget(vT2); lget(vT3); f64x2Sub(); v128Store(off3);
  }

  function emitComplexMulLoadSimd (addrLocal, twLocal, dstLocal) {
    // y = [yr, yi]
    lget(addrLocal); v128Load(0); ltee(vTmp);
    // [yr*wr, yi*wr]
    lget(twLocal); v128Load64Splat(0); f64x2Mul();
    // [-yi, yr] * [wi, wi] = [-yi*wi, yr*wi]
    lget(vTmp); lget(vTmp); i8x16Shuffle(SWAP);
    lget(vSignLo); v128Xor();
    lget(twLocal); v128Load64Splat(8); f64x2Mul();
    // [yr*wr - yi*wi, yi*wr + yr*wi]
    f64x2Add(); lset(dstLocal);
  }

  // ---- Stage 1: fused digit-reversal + radix-2 or radix-4 (no twiddles) ----
  i32Const(permBase); lset(iG);
  i32Const(outBase); lset(iO);

  emit(LOOP, VOID);
  if (oddPow) {
    lget(iG); i32Load(0); lset(iP);
    lget(iP); v128Load(0); lset(vX0);
    lget(iP); v128Load(halfBytes); lset(vX1);

    lget(iO); lget(vX0); lget(vX1); f64x2Add(); v128Store(0);
    lget(iO); lget(vX0); lget(vX1); f64x2Sub(); v128Store(16);

    lget(iO); i32Const(32); emit(I32_ADD); lset(iO);
  } else {
    lget(iG); i32Load(0); lset(iP);
    lget(iP); v128Load(0); lset(vX0);
    lget(iP); v128Load(quarterBytes); lset(vX1);
    lget(iP); v128Load(halfBytes); lset(vX2);
    lget(iP); v128Load(threeQuarterBytes); lset(vX3);

    emitRadix4ButterflySimd(iO, 0, iO, 16, iO, 32, iO, 48);

    lget(iO); i32Const(64); emit(I32_ADD); lset(iO);
  }
  lget(iG); i32Const(4); emit(I32_ADD); ltee(iG);
  i32Const(permEnd); emit(I32_LT_U); emit(BR_IF, 0);
  emit(END);

  // ---- Remaining stages: in-place radix-4 on outBase ----
  if (size > 4) {
    i32Const(oddPow ? 32 : 64); lset(iLeg);
    i32Const(oddPow ? (size * 2) : size); lset(iStep);
    i32Const(oddPow ? 128 : 256); lset(iWidth);

    emit(LOOP, VOID); // stage loop
    lget(iLeg); i32Const(1); emit(I32_SHL); ltee(iLeg2);
    lget(iLeg); emit(I32_ADD); lset(iLeg3);
    lget(iStep); i32Const(1); emit(I32_SHL); ltee(iStep2);
    lget(iStep); emit(I32_ADD); lset(iStep3);

    i32Const(outBase); lset(iIdx);
    emit(LOOP, VOID); // group loop

    // j = 0: no twiddle multiplies
    lget(iIdx); ltee(iA0);
    lget(iLeg); emit(I32_ADD); lset(iA1);
    lget(iA0); lget(iLeg2); emit(I32_ADD); lset(iA2);
    lget(iA0); lget(iLeg3); emit(I32_ADD); lset(iA3);

    lget(iA0); v128Load(0); lset(vX0);
    lget(iA1); v128Load(0); lset(vX1);
    lget(iA2); v128Load(0); lset(vX2);
    lget(iA3); v128Load(0); lset(vX3);

    emitRadix4ButterflySimd(iA0, 0, iA1, 0, iA2, 0, iA3, 0);

    // j > 0: inner butterfly loop
    i32Const(twBase); lget(iStep); emit(I32_ADD); lset(iK1);
    i32Const(twBase); lget(iStep2); emit(I32_ADD); lset(iK2);
    i32Const(twBase); lget(iStep3); emit(I32_ADD); lset(iK3);
    lget(iIdx); lget(iLeg); emit(I32_ADD); lset(iIleg);
    lget(iIdx); i32Const(16); emit(I32_ADD); lset(iA0);

    emit(BLOCK, VOID);
    emit(LOOP, VOID);
    lget(iA0); lget(iIleg); emit(I32_GE_U); emit(BR_IF, 1);

    lget(iA0); lget(iLeg); emit(I32_ADD); lset(iA1);
    lget(iA0); lget(iLeg2); emit(I32_ADD); lset(iA2);
    lget(iA0); lget(iLeg3); emit(I32_ADD); lset(iA3);

    lget(iA0); v128Load(0); lset(vX0);
    emitComplexMulLoadSimd(iA1, iK1, vX1);
    emitComplexMulLoadSimd(iA2, iK2, vX2);
    emitComplexMulLoadSimd(iA3, iK3, vX3);

    emitRadix4ButterflySimd(iA0, 0, iA1, 0, iA2, 0, iA3, 0);

    lget(iK1); lget(iStep); emit(I32_ADD); lset(iK1);
    lget(iK2); lget(iStep2); emit(I32_ADD); lset(iK2);
    lget(iK3); lget(iStep3); emit(I32_ADD); lset(iK3);
    lget(iA0); i32Const(16); emit(I32_ADD); lset(iA0);
    emit(BR, 0);
    emit(END); // loop
    emit(END); // block

    lget(iIdx); lget(iWidth); emit(I32_ADD); ltee(iIdx);
    i32Const(outEnd); emit(I32_LT_U); emit(BR_IF, 0);
    emit(END); // group loop

    lget(iLeg); i32Const(2); emit(I32_SHL); lset(iLeg);
    lget(iStep); i32Const(2); emit(I32_SHR_U); lset(iStep);
    lget(iWidth); i32Const(2); emit(I32_SHL); ltee(iWidth);
    i32Const(sizeBytes); emit(I32_LE_U); emit(BR_IF, 0);
    emit(END); // stage loop
  }

  emit(END); // function end

  const locals = [
    0x02,
    ...uleb(NUM_I32), 0x7f,  // i32
    ...uleb(NUM_V128), 0x7b  // v128
  ];
  const funcBody = [...locals, ...code];

  const wasmBytes = [
    0x00, 0x61, 0x73, 0x6d, // magic
    0x01, 0x00, 0x00, 0x00, // version 1
    ...section(1, [0x01, 0x60, 0x00, 0x00]),
    ...section(2, [0x01, ...str('env'), ...str('memory'), 0x02, 0x00, ...uleb(pages)]),
    ...section(3, [0x01, 0x00]),
    ...section(7, [0x01, ...str('transform'), 0x00, 0x00]),
    ...section(10, [0x01, ...uleb(funcBody.length), ...funcBody])
  ];

  return new Uint8Array(wasmBytes);
}

function buildWasmModule (size, pages) {
  const log2N = Math.round(Math.log2(size));
  const oddPow = (log2N & 1) === 1;
  const stage1Groups = oddPow ? (size >> 1) : (size >> 2);

  const sizeBytes = size * 16;
  const outBase = sizeBytes;
  const outEnd = outBase + sizeBytes;
  const twBase = sizeBytes * 2;
  const permBase = sizeBytes * 3;
  const permEnd = permBase + stage1Groups * 4;
  const quarterBytes = size * 4;
  const halfBytes = size * 8;
  const threeQuarterBytes = size * 12;

  // Local indices:
  // i32 locals (0..18)
  const iG = 0;
  const iP = 1;
  const iO = 2;
  const iLeg = 3;
  const iLeg2 = 4;
  const iLeg3 = 5;
  const iStep = 6;
  const iStep2 = 7;
  const iStep3 = 8;
  const iWidth = 9;
  const iIdx = 10;
  const iIleg = 11;
  const iA0 = 12;
  const iA1 = 13;
  const iA2 = 14;
  const iA3 = 15;
  const iK1 = 16;
  const iK2 = 17;
  const iK3 = 18;
  const NUM_I32 = 19;

  // f64 locals (19..38)
  const fR0 = 19;
  const fI0 = 20;
  const fR1 = 21;
  const fI1 = 22;
  const fR2 = 23;
  const fI2 = 24;
  const fR3 = 25;
  const fI3 = 26;
  const fT0r = 27;
  const fT0i = 28;
  const fT1r = 29;
  const fT1i = 30;
  const fT2r = 31;
  const fT2i = 32;
  const fT3r = 33;
  const fT3i = 34;
  const fYr = 35;
  const fYi = 36;
  const fWr = 37;
  const fWi = 38;
  const NUM_F64 = 20;

  const code = [];
  const emit = (...bs) => {
    for (let i = 0; i < bs.length; i++) { code.push(bs[i]); }
  };
  const i32Const = (v) => { code.push(0x41, ...sleb(v)); };
  const lget = (idx) => { code.push(0x20, ...uleb(idx)); };
  const lset = (idx) => { code.push(0x21, ...uleb(idx)); };
  const ltee = (idx) => { code.push(0x22, ...uleb(idx)); };
  const i32Load = (off) => { code.push(0x28, 2, ...uleb(off)); };
  const f64Load = (off) => { code.push(0x2b, 3, ...uleb(off)); };
  const f64Store = (off) => { code.push(0x39, 3, ...uleb(off)); };

  const I32_LT_U = 0x49;
  const I32_LE_U = 0x4d;
  const I32_GE_U = 0x4f;
  const I32_ADD = 0x6a;
  const I32_SHL = 0x74;
  const I32_SHR_U = 0x76;
  const F64_ADD = 0xa0;
  const F64_SUB = 0xa1;
  const F64_MUL = 0xa2;
  const BLOCK = 0x02;
  const LOOP = 0x03;
  const VOID = 0x40;
  const END = 0x0b;
  const BR = 0x0c;
  const BR_IF = 0x0d;

  // Emit radix-4 butterfly from (fR0..fI3) and store to (addr0..addr3)
  function emitRadix4Butterfly (addr0, off0, addr1, off1, addr2, off2, addr3, off3) {
    // t0 = x0 + x2, t1 = x1 + x3, t2 = x0 - x2, t3 = x1 - x3
    lget(fR0); lget(fR2); emit(F64_ADD); lset(fT0r);
    lget(fI0); lget(fI2); emit(F64_ADD); lset(fT0i);
    lget(fR1); lget(fR3); emit(F64_ADD); lset(fT1r);
    lget(fI1); lget(fI3); emit(F64_ADD); lset(fT1i);
    lget(fR0); lget(fR2); emit(F64_SUB); lset(fT2r);
    lget(fI0); lget(fI2); emit(F64_SUB); lset(fT2i);
    lget(fR1); lget(fR3); emit(F64_SUB); lset(fT3r);
    lget(fI1); lget(fI3); emit(F64_SUB); lset(fT3i);

    // out[0] = t0 + t1
    lget(addr0); lget(fT0r); lget(fT1r); emit(F64_ADD); f64Store(off0);
    lget(addr0); lget(fT0i); lget(fT1i); emit(F64_ADD); f64Store(off0 + 8);
    // out[1] = (t2r + t3i, t2i - t3r)
    lget(addr1); lget(fT2r); lget(fT3i); emit(F64_ADD); f64Store(off1);
    lget(addr1); lget(fT2i); lget(fT3r); emit(F64_SUB); f64Store(off1 + 8);
    // out[2] = t0 - t1
    lget(addr2); lget(fT0r); lget(fT1r); emit(F64_SUB); f64Store(off2);
    lget(addr2); lget(fT0i); lget(fT1i); emit(F64_SUB); f64Store(off2 + 8);
    // out[3] = (t2r - t3i, t2i + t3r)
    lget(addr3); lget(fT2r); lget(fT3i); emit(F64_SUB); f64Store(off3);
    lget(addr3); lget(fT2i); lget(fT3r); emit(F64_ADD); f64Store(off3 + 8);
  }

  function emitComplexMulLoad (addrLocal, twLocal, dstRe, dstIm) {
    lget(addrLocal); f64Load(0); lset(fYr);
    lget(addrLocal); f64Load(8); lset(fYi);
    lget(twLocal); f64Load(0); lset(fWr);
    lget(twLocal); f64Load(8); lset(fWi);
    // dstRe = yr * wr - yi * wi
    lget(fYr); lget(fWr); emit(F64_MUL);
    lget(fYi); lget(fWi); emit(F64_MUL);
    emit(F64_SUB); lset(dstRe);
    // dstIm = yr * wi + yi * wr
    lget(fYr); lget(fWi); emit(F64_MUL);
    lget(fYi); lget(fWr); emit(F64_MUL);
    emit(F64_ADD); lset(dstIm);
  }

  // ---- Stage 1: fused digit-reversal + radix-2 or radix-4 (no twiddles) ----
  i32Const(permBase); lset(iG);
  i32Const(outBase); lset(iO);

  emit(LOOP, VOID);
  if (oddPow) {
    lget(iG); i32Load(0); lset(iP);
    lget(iP); f64Load(0); lset(fR0);
    lget(iP); f64Load(8); lset(fI0);
    lget(iP); f64Load(halfBytes); lset(fR1);
    lget(iP); f64Load(halfBytes + 8); lset(fI1);

    lget(iO); lget(fR0); lget(fR1); emit(F64_ADD); f64Store(0);
    lget(iO); lget(fI0); lget(fI1); emit(F64_ADD); f64Store(8);
    lget(iO); lget(fR0); lget(fR1); emit(F64_SUB); f64Store(16);
    lget(iO); lget(fI0); lget(fI1); emit(F64_SUB); f64Store(24);

    lget(iO); i32Const(32); emit(I32_ADD); lset(iO);
  } else {
    lget(iG); i32Load(0); lset(iP);
    lget(iP); f64Load(0); lset(fR0);
    lget(iP); f64Load(8); lset(fI0);
    lget(iP); f64Load(quarterBytes); lset(fR1);
    lget(iP); f64Load(quarterBytes + 8); lset(fI1);
    lget(iP); f64Load(halfBytes); lset(fR2);
    lget(iP); f64Load(halfBytes + 8); lset(fI2);
    lget(iP); f64Load(threeQuarterBytes); lset(fR3);
    lget(iP); f64Load(threeQuarterBytes + 8); lset(fI3);

    emitRadix4Butterfly(iO, 0, iO, 16, iO, 32, iO, 48);

    lget(iO); i32Const(64); emit(I32_ADD); lset(iO);
  }
  lget(iG); i32Const(4); emit(I32_ADD); ltee(iG);
  i32Const(permEnd); emit(I32_LT_U); emit(BR_IF, 0);
  emit(END);

  // ---- Remaining stages: in-place radix-4 on outBase ----
  if (size > 4) {
    i32Const(oddPow ? 32 : 64); lset(iLeg);
    i32Const(oddPow ? (size * 2) : size); lset(iStep);
    i32Const(oddPow ? 128 : 256); lset(iWidth);

    emit(LOOP, VOID); // stage loop
    // leg2 = leg << 1, leg3 = leg + leg2
    lget(iLeg); i32Const(1); emit(I32_SHL); ltee(iLeg2);
    lget(iLeg); emit(I32_ADD); lset(iLeg3);
    // step2 = step << 1, step3 = step + step2
    lget(iStep); i32Const(1); emit(I32_SHL); ltee(iStep2);
    lget(iStep); emit(I32_ADD); lset(iStep3);

    i32Const(outBase); lset(iIdx);
    emit(LOOP, VOID); // group loop (i = outBase; i < outEnd; i += width)

    // j = 0: no twiddle multiplies
    lget(iIdx); ltee(iA0);
    lget(iLeg); emit(I32_ADD); lset(iA1);
    lget(iA0); lget(iLeg2); emit(I32_ADD); lset(iA2);
    lget(iA0); lget(iLeg3); emit(I32_ADD); lset(iA3);

    lget(iA0); f64Load(0); lset(fR0);
    lget(iA0); f64Load(8); lset(fI0);
    lget(iA1); f64Load(0); lset(fR1);
    lget(iA1); f64Load(8); lset(fI1);
    lget(iA2); f64Load(0); lset(fR2);
    lget(iA2); f64Load(8); lset(fI2);
    lget(iA3); f64Load(0); lset(fR3);
    lget(iA3); f64Load(8); lset(fI3);

    emitRadix4Butterfly(iA0, 0, iA1, 0, iA2, 0, iA3, 0);

    // j > 0: inner butterfly loop
    i32Const(twBase); lget(iStep); emit(I32_ADD); lset(iK1);
    i32Const(twBase); lget(iStep2); emit(I32_ADD); lset(iK2);
    i32Const(twBase); lget(iStep3); emit(I32_ADD); lset(iK3);
    lget(iIdx); lget(iLeg); emit(I32_ADD); lset(iIleg);
    lget(iIdx); i32Const(16); emit(I32_ADD); lset(iA0);

    emit(BLOCK, VOID);
    emit(LOOP, VOID);
    lget(iA0); lget(iIleg); emit(I32_GE_U); emit(BR_IF, 1);

    lget(iA0); lget(iLeg); emit(I32_ADD); lset(iA1);
    lget(iA0); lget(iLeg2); emit(I32_ADD); lset(iA2);
    lget(iA0); lget(iLeg3); emit(I32_ADD); lset(iA3);

    lget(iA0); f64Load(0); lset(fR0);
    lget(iA0); f64Load(8); lset(fI0);
    emitComplexMulLoad(iA1, iK1, fR1, fI1);
    emitComplexMulLoad(iA2, iK2, fR2, fI2);
    emitComplexMulLoad(iA3, iK3, fR3, fI3);

    emitRadix4Butterfly(iA0, 0, iA1, 0, iA2, 0, iA3, 0);

    lget(iK1); lget(iStep); emit(I32_ADD); lset(iK1);
    lget(iK2); lget(iStep2); emit(I32_ADD); lset(iK2);
    lget(iK3); lget(iStep3); emit(I32_ADD); lset(iK3);
    lget(iA0); i32Const(16); emit(I32_ADD); lset(iA0);
    emit(BR, 0);
    emit(END); // loop
    emit(END); // block

    lget(iIdx); lget(iWidth); emit(I32_ADD); ltee(iIdx);
    i32Const(outEnd); emit(I32_LT_U); emit(BR_IF, 0);
    emit(END); // group loop

    lget(iLeg); i32Const(2); emit(I32_SHL); lset(iLeg);
    lget(iStep); i32Const(2); emit(I32_SHR_U); lset(iStep);
    lget(iWidth); i32Const(2); emit(I32_SHL); ltee(iWidth);
    i32Const(sizeBytes); emit(I32_LE_U); emit(BR_IF, 0);
    emit(END); // stage loop
  }

  emit(END); // function end

  const locals = [
    0x02,
    ...uleb(NUM_I32), 0x7f, // i32
    ...uleb(NUM_F64), 0x7c  // f64
  ];
  const funcBody = [...locals, ...code];

  const wasmBytes = [
    0x00, 0x61, 0x73, 0x6d, // magic
    0x01, 0x00, 0x00, 0x00, // version 1
    // Type section: () -> ()
    ...section(1, [0x01, 0x60, 0x00, 0x00]),
    // Import section: env.memory
    ...section(2, [0x01, ...str('env'), ...str('memory'), 0x02, 0x00, ...uleb(pages)]),
    // Function section: 1 func of type 0
    ...section(3, [0x01, 0x00]),
    // Export section: "transform" -> func 0
    ...section(7, [0x01, ...str('transform'), 0x00, 0x00]),
    // Code section
    ...section(10, [0x01, ...uleb(funcBody.length), ...funcBody])
  ];

  return new Uint8Array(wasmBytes);
}

function createWasmFFT (size, opts) {
  if (size < 4 || (size & (size - 1)) !== 0) {
    throw new Error('FFT size must be a power of 2 >= 4');
  }

  const useSimd = (opts && opts.simd !== undefined) ? Boolean(opts.simd) : hasSimd();
  const log2N = Math.round(Math.log2(size));
  const oddPow = (log2N & 1) === 1;
  const stage1Groups = oddPow ? (size >> 1) : (size >> 2);

  const sizeBytes = size * 16;
  const outBase = sizeBytes;
  const twBase = sizeBytes * 2;
  const permBase = sizeBytes * 3;
  const totalBytes = permBase + stage1Groups * 4;
  const pages = Math.max(1, Math.ceil(totalBytes / 65536));

  const memory = new WebAssembly.Memory({ initial: pages });
  const bytes = useSimd ? buildWasmSimdModule(size, pages) : buildWasmModule(size, pages);
  const instance = new WebAssembly.Instance(
    new WebAssembly.Module(bytes),
    { env: { memory: memory } }
  );

  // Populate twiddle table
  const tw = new Float64Array(memory.buffer, twBase, size * 2);
  const twoPiByN = 2 * Math.PI / size;
  for (let k = 0; k < size; k++) {
    const angle = twoPiByN * k;
    tw[k << 1] = Math.cos(angle);
    tw[(k << 1) + 1] = -Math.sin(angle);
  }

  // Populate stage-1 permutation byte offsets
  const perm = new Int32Array(memory.buffer, permBase, stage1Groups);
  const numRadix4Stages = oddPow ? ((log2N - 1) >> 1) : ((log2N >> 1) - 1);
  for (let g = 0; g < stage1Groups; g++) {
    let x = g;
    let rev = 0;
    for (let s = 0; s < numRadix4Stages; s++) {
      rev = (rev << 2) | (x & 3);
      x >>= 2;
    }
    perm[g] = rev << 4; // byte offset into inBase (0)
  }

  const input = new Float64Array(memory.buffer, 0, size * 2);
  const output = new Float64Array(memory.buffer, outBase, size * 2);

  return {
    size: size,
    simd: useSimd,
    memory: memory,
    wasmBytes: bytes,
    input: input,
    output: output,
    transform: instance.exports.transform
  };
}

createWasmFFT.hasSimd = hasSimd;

module.exports = createWasmFFT;
