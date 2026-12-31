'use strict';

/**
 * Pure-JS WebAssembly binary emitter for interleaved Radix-4 (mixed Radix-2/4)
 * DIT FFT supporting both f64 and f32, with automatic 128-bit SIMD
 * (f64x2 / 2-wide f32x4) and scalar fallback. Zero external dependencies.
 *
 * Linear memory layout (elemBytes = 16 for f64, 8 for f32):
 *   [0 .. elemBytes*N)                     input  (Float64/32Array, length 2*N)
 *   [elemBytes*N .. 2*elemBytes*N)         output (Float64/32Array, length 2*N)
 *   [2*elemBytes*N .. 3*elemBytes*N)       twiddles [cos, -sin, ...] (length 2*N)
 *   [3*elemBytes*N .. 3*elemBytes*N + 4*G) stage-1 perm byte offsets (Int32Array, length G)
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

function wrapModule (pages, locals, code) {
  const funcBody = [...locals, ...code];
  return new Uint8Array([
    0x00, 0x61, 0x73, 0x6d, // magic
    0x01, 0x00, 0x00, 0x00, // version 1
    ...section(1, [0x01, 0x60, 0x00, 0x00]),
    ...section(2, [0x01, ...str('env'), ...str('memory'), 0x02, 0x00, ...uleb(pages)]),
    ...section(3, [0x01, 0x00]),
    ...section(7, [0x01, ...str('transform'), 0x00, 0x00]),
    ...section(10, [0x01, ...uleb(funcBody.length), ...funcBody])
  ]);
}

function buildWasmScalarModule (size, pages, isF32) {
  const log2N = Math.round(Math.log2(size));
  const oddPow = (log2N & 1) === 1;
  const stage1Groups = oddPow ? (size >> 1) : (size >> 2);

  const floatBytes = isF32 ? 4 : 8;
  const elemBytes = floatBytes * 2;
  const align = isF32 ? 2 : 3;
  const F_TYPE = isF32 ? 0x7d : 0x7c;
  const F_LOAD = isF32 ? 0x2a : 0x2b;
  const F_STORE = isF32 ? 0x38 : 0x39;
  const F_ADD = isF32 ? 0x92 : 0xa0;
  const F_SUB = isF32 ? 0x93 : 0xa1;
  const F_MUL = isF32 ? 0x94 : 0xa2;

  const sizeBytes = size * elemBytes;
  const outBase = sizeBytes;
  const outEnd = outBase + sizeBytes;
  const twBase = sizeBytes * 2;
  const permBase = sizeBytes * 3;
  const permEnd = permBase + stage1Groups * 4;
  const quarterBytes = sizeBytes >> 2;
  const halfBytes = sizeBytes >> 1;
  const threeQuarterBytes = quarterBytes * 3;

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

  // float locals (19..38)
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
  const NUM_FLOAT = 20;

  const code = [];
  const emit = (...bs) => {
    for (let i = 0; i < bs.length; i++) { code.push(bs[i]); }
  };
  const i32Const = (v) => { code.push(0x41, ...sleb(v)); };
  const lget = (idx) => { code.push(0x20, ...uleb(idx)); };
  const lset = (idx) => { code.push(0x21, ...uleb(idx)); };
  const ltee = (idx) => { code.push(0x22, ...uleb(idx)); };
  const i32Load = (off) => { code.push(0x28, 2, ...uleb(off)); };
  const fLoad = (off) => { code.push(F_LOAD, align, ...uleb(off)); };
  const fStore = (off) => { code.push(F_STORE, align, ...uleb(off)); };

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

  function emitRadix4Butterfly (addr0, off0, addr1, off1, addr2, off2, addr3, off3) {
    lget(fR0); lget(fR2); emit(F_ADD); lset(fT0r);
    lget(fI0); lget(fI2); emit(F_ADD); lset(fT0i);
    lget(fR1); lget(fR3); emit(F_ADD); lset(fT1r);
    lget(fI1); lget(fI3); emit(F_ADD); lset(fT1i);
    lget(fR0); lget(fR2); emit(F_SUB); lset(fT2r);
    lget(fI0); lget(fI2); emit(F_SUB); lset(fT2i);
    lget(fR1); lget(fR3); emit(F_SUB); lset(fT3r);
    lget(fI1); lget(fI3); emit(F_SUB); lset(fT3i);

    lget(addr0); lget(fT0r); lget(fT1r); emit(F_ADD); fStore(off0);
    lget(addr0); lget(fT0i); lget(fT1i); emit(F_ADD); fStore(off0 + floatBytes);
    lget(addr1); lget(fT2r); lget(fT3i); emit(F_ADD); fStore(off1);
    lget(addr1); lget(fT2i); lget(fT3r); emit(F_SUB); fStore(off1 + floatBytes);
    lget(addr2); lget(fT0r); lget(fT1r); emit(F_SUB); fStore(off2);
    lget(addr2); lget(fT0i); lget(fT1i); emit(F_SUB); fStore(off2 + floatBytes);
    lget(addr3); lget(fT2r); lget(fT3i); emit(F_SUB); fStore(off3);
    lget(addr3); lget(fT2i); lget(fT3r); emit(F_ADD); fStore(off3 + floatBytes);
  }

  function emitComplexMulLoad (addrLocal, twLocal, dstRe, dstIm) {
    lget(addrLocal); fLoad(0); lset(fYr);
    lget(addrLocal); fLoad(floatBytes); lset(fYi);
    lget(twLocal); fLoad(0); lset(fWr);
    lget(twLocal); fLoad(floatBytes); lset(fWi);
    lget(fYr); lget(fWr); emit(F_MUL);
    lget(fYi); lget(fWi); emit(F_MUL);
    emit(F_SUB); lset(dstRe);
    lget(fYr); lget(fWi); emit(F_MUL);
    lget(fYi); lget(fWr); emit(F_MUL);
    emit(F_ADD); lset(dstIm);
  }

  // ---- Stage 1 ----
  i32Const(permBase); lset(iG);
  i32Const(outBase); lset(iO);

  emit(LOOP, VOID);
  if (oddPow) {
    lget(iG); i32Load(0); lset(iP);
    lget(iP); fLoad(0); lset(fR0);
    lget(iP); fLoad(floatBytes); lset(fI0);
    lget(iP); fLoad(halfBytes); lset(fR1);
    lget(iP); fLoad(halfBytes + floatBytes); lset(fI1);

    lget(iO); lget(fR0); lget(fR1); emit(F_ADD); fStore(0);
    lget(iO); lget(fI0); lget(fI1); emit(F_ADD); fStore(floatBytes);
    lget(iO); lget(fR0); lget(fR1); emit(F_SUB); fStore(elemBytes);
    lget(iO); lget(fI0); lget(fI1); emit(F_SUB); fStore(elemBytes + floatBytes);

    lget(iO); i32Const(elemBytes * 2); emit(I32_ADD); lset(iO);
  } else {
    lget(iG); i32Load(0); lset(iP);
    lget(iP); fLoad(0); lset(fR0);
    lget(iP); fLoad(floatBytes); lset(fI0);
    lget(iP); fLoad(quarterBytes); lset(fR1);
    lget(iP); fLoad(quarterBytes + floatBytes); lset(fI1);
    lget(iP); fLoad(halfBytes); lset(fR2);
    lget(iP); fLoad(halfBytes + floatBytes); lset(fI2);
    lget(iP); fLoad(threeQuarterBytes); lset(fR3);
    lget(iP); fLoad(threeQuarterBytes + floatBytes); lset(fI3);

    emitRadix4Butterfly(iO, 0, iO, elemBytes, iO, elemBytes * 2, iO, elemBytes * 3);

    lget(iO); i32Const(elemBytes * 4); emit(I32_ADD); lset(iO);
  }
  lget(iG); i32Const(4); emit(I32_ADD); ltee(iG);
  i32Const(permEnd); emit(I32_LT_U); emit(BR_IF, 0);
  emit(END);

  // ---- Remaining stages ----
  if (size > 4) {
    i32Const(oddPow ? elemBytes * 2 : elemBytes * 4); lset(iLeg);
    i32Const(oddPow ? (sizeBytes >> 3) : (sizeBytes >> 4)); lset(iStep);
    i32Const(oddPow ? elemBytes * 8 : elemBytes * 16); lset(iWidth);

    emit(LOOP, VOID);
    lget(iLeg); i32Const(1); emit(I32_SHL); ltee(iLeg2);
    lget(iLeg); emit(I32_ADD); lset(iLeg3);
    lget(iStep); i32Const(1); emit(I32_SHL); ltee(iStep2);
    lget(iStep); emit(I32_ADD); lset(iStep3);

    i32Const(outBase); lset(iIdx);
    emit(LOOP, VOID);

    // j = 0: no twiddle multiplies
    lget(iIdx); ltee(iA0);
    lget(iLeg); emit(I32_ADD); lset(iA1);
    lget(iA0); lget(iLeg2); emit(I32_ADD); lset(iA2);
    lget(iA0); lget(iLeg3); emit(I32_ADD); lset(iA3);

    lget(iA0); fLoad(0); lset(fR0);
    lget(iA0); fLoad(floatBytes); lset(fI0);
    lget(iA1); fLoad(0); lset(fR1);
    lget(iA1); fLoad(floatBytes); lset(fI1);
    lget(iA2); fLoad(0); lset(fR2);
    lget(iA2); fLoad(floatBytes); lset(fI2);
    lget(iA3); fLoad(0); lset(fR3);
    lget(iA3); fLoad(floatBytes); lset(fI3);

    emitRadix4Butterfly(iA0, 0, iA1, 0, iA2, 0, iA3, 0);

    // j > 0
    i32Const(twBase); lget(iStep); emit(I32_ADD); lset(iK1);
    i32Const(twBase); lget(iStep2); emit(I32_ADD); lset(iK2);
    i32Const(twBase); lget(iStep3); emit(I32_ADD); lset(iK3);
    lget(iIdx); lget(iLeg); emit(I32_ADD); lset(iIleg);
    lget(iIdx); i32Const(elemBytes); emit(I32_ADD); lset(iA0);

    emit(BLOCK, VOID);
    emit(LOOP, VOID);
    lget(iA0); lget(iIleg); emit(I32_GE_U); emit(BR_IF, 1);

    lget(iA0); lget(iLeg); emit(I32_ADD); lset(iA1);
    lget(iA0); lget(iLeg2); emit(I32_ADD); lset(iA2);
    lget(iA0); lget(iLeg3); emit(I32_ADD); lset(iA3);

    lget(iA0); fLoad(0); lset(fR0);
    lget(iA0); fLoad(floatBytes); lset(fI0);
    emitComplexMulLoad(iA1, iK1, fR1, fI1);
    emitComplexMulLoad(iA2, iK2, fR2, fI2);
    emitComplexMulLoad(iA3, iK3, fR3, fI3);

    emitRadix4Butterfly(iA0, 0, iA1, 0, iA2, 0, iA3, 0);

    lget(iK1); lget(iStep); emit(I32_ADD); lset(iK1);
    lget(iK2); lget(iStep2); emit(I32_ADD); lset(iK2);
    lget(iK3); lget(iStep3); emit(I32_ADD); lset(iK3);
    lget(iA0); i32Const(elemBytes); emit(I32_ADD); lset(iA0);
    emit(BR, 0);
    emit(END);
    emit(END);

    lget(iIdx); lget(iWidth); emit(I32_ADD); ltee(iIdx);
    i32Const(outEnd); emit(I32_LT_U); emit(BR_IF, 0);
    emit(END);

    lget(iLeg); i32Const(2); emit(I32_SHL); lset(iLeg);
    lget(iStep); i32Const(2); emit(I32_SHR_U); lset(iStep);
    lget(iWidth); i32Const(2); emit(I32_SHL); ltee(iWidth);
    i32Const(sizeBytes); emit(I32_LE_U); emit(BR_IF, 0);
    emit(END);
  }

  emit(END);

  const locals = [
    0x02,
    ...uleb(NUM_I32), 0x7f,
    ...uleb(NUM_FLOAT), F_TYPE
  ];
  return wrapModule(pages, locals, code);
}

function buildWasmSimdF64Module (size, pages) {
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

  v128Const(SIGN_LO_BYTES); lset(vSignLo);
  v128Const(SIGN_HI_BYTES); lset(vSignHi);

  function emitRadix4ButterflySimd (addr0, off0, addr1, off1, addr2, off2, addr3, off3) {
    lget(vX0); lget(vX2); f64x2Add(); lset(vT0);
    lget(vX1); lget(vX3); f64x2Add(); lset(vT1);
    lget(vX0); lget(vX2); f64x2Sub(); lset(vT2);
    lget(vX1); lget(vX3); f64x2Sub(); lset(vT3);

    lget(vT3); lget(vT3); i8x16Shuffle(SWAP);
    lget(vSignHi); v128Xor(); lset(vT3);

    lget(addr0); lget(vT0); lget(vT1); f64x2Add(); v128Store(off0);
    lget(addr1); lget(vT2); lget(vT3); f64x2Add(); v128Store(off1);
    lget(addr2); lget(vT0); lget(vT1); f64x2Sub(); v128Store(off2);
    lget(addr3); lget(vT2); lget(vT3); f64x2Sub(); v128Store(off3);
  }

  function emitComplexMulLoadSimd (addrLocal, twLocal, dstLocal) {
    lget(addrLocal); v128Load(0); ltee(vTmp);
    lget(twLocal); v128Load64Splat(0); f64x2Mul();
    lget(vTmp); lget(vTmp); i8x16Shuffle(SWAP);
    lget(vSignLo); v128Xor();
    lget(twLocal); v128Load64Splat(8); f64x2Mul();
    f64x2Add(); lset(dstLocal);
  }

  // ---- Stage 1 ----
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

  // ---- Remaining stages ----
  if (size > 4) {
    i32Const(oddPow ? 32 : 64); lset(iLeg);
    i32Const(oddPow ? (size * 2) : size); lset(iStep);
    i32Const(oddPow ? 128 : 256); lset(iWidth);

    emit(LOOP, VOID);
    lget(iLeg); i32Const(1); emit(I32_SHL); ltee(iLeg2);
    lget(iLeg); emit(I32_ADD); lset(iLeg3);
    lget(iStep); i32Const(1); emit(I32_SHL); ltee(iStep2);
    lget(iStep); emit(I32_ADD); lset(iStep3);

    i32Const(outBase); lset(iIdx);
    emit(LOOP, VOID);

    lget(iIdx); ltee(iA0);
    lget(iLeg); emit(I32_ADD); lset(iA1);
    lget(iA0); lget(iLeg2); emit(I32_ADD); lset(iA2);
    lget(iA0); lget(iLeg3); emit(I32_ADD); lset(iA3);

    lget(iA0); v128Load(0); lset(vX0);
    lget(iA1); v128Load(0); lset(vX1);
    lget(iA2); v128Load(0); lset(vX2);
    lget(iA3); v128Load(0); lset(vX3);

    emitRadix4ButterflySimd(iA0, 0, iA1, 0, iA2, 0, iA3, 0);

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
    emit(END);
    emit(END);

    lget(iIdx); lget(iWidth); emit(I32_ADD); ltee(iIdx);
    i32Const(outEnd); emit(I32_LT_U); emit(BR_IF, 0);
    emit(END);

    lget(iLeg); i32Const(2); emit(I32_SHL); lset(iLeg);
    lget(iStep); i32Const(2); emit(I32_SHR_U); lset(iStep);
    lget(iWidth); i32Const(2); emit(I32_SHL); ltee(iWidth);
    i32Const(sizeBytes); emit(I32_LE_U); emit(BR_IF, 0);
    emit(END);
  }

  emit(END);

  const locals = [
    0x02,
    ...uleb(NUM_I32), 0x7f,
    ...uleb(NUM_V128), 0x7b
  ];
  return wrapModule(pages, locals, code);
}

/**
 * 2-wide f32x4 SIMD emitter: processes 2 complex butterflies per v128
 * ([re0, im0, re1, im1]) in all radix-4 stages after stage 1.
 */
function buildWasmSimdF32Module (size, pages) {
  if (size === 4) {
    return buildWasmScalarModule(size, pages, true);
  }

  const log2N = Math.round(Math.log2(size));
  const oddPow = (log2N & 1) === 1;
  const stage1Groups = oddPow ? (size >> 1) : (size >> 2);

  const sizeBytes = size * 8;
  const outBase = sizeBytes;
  const outEnd = outBase + sizeBytes;
  const twBase = sizeBytes * 2;
  const permBase = sizeBytes * 3;
  const permEnd = permBase + stage1Groups * 4;
  const quarterBytes = size * 2;
  const halfBytes = size * 4;
  const threeQuarterBytes = size * 6;

  // i32 locals (0..20)
  const iG = 0;
  const iP = 1;
  const iO = 2;
  const iLeg = 3;
  const iLeg2 = 4;
  const iLeg3 = 5;
  const iStep = 6;
  const iStep2 = 7;
  const iStep3 = 8;
  const iStep4 = 9;
  const iStep6 = 10;
  const iWidth = 11;
  const iIdx = 12;
  const iIleg = 13;
  const iA0 = 14;
  const iA1 = 15;
  const iA2 = 16;
  const iA3 = 17;
  const iK1 = 18;
  const iK2 = 19;
  const iK3 = 20;
  const NUM_I32 = 21;

  // f32 locals for stage 1 (21..36)
  const fR0 = 21;
  const fI0 = 22;
  const fR1 = 23;
  const fI1 = 24;
  const fR2 = 25;
  const fI2 = 26;
  const fR3 = 27;
  const fI3 = 28;
  const fT0r = 29;
  const fT0i = 30;
  const fT1r = 31;
  const fT1i = 32;
  const fT2r = 33;
  const fT2i = 34;
  const fT3r = 35;
  const fT3i = 36;
  const NUM_F32 = 16;

  // v128 locals for 2-wide f32x4 stages (37..48)
  const vX0 = 37;
  const vX1 = 38;
  const vX2 = 39;
  const vX3 = 40;
  const vT0 = 41;
  const vT1 = 42;
  const vT2 = 43;
  const vT3 = 44;
  const vY = 45;
  const vW = 46;
  const vSignEven = 47;
  const vSignOdd = 48;
  const NUM_V128 = 12;

  const DUP_RE = [0, 1, 2, 3, 0, 1, 2, 3, 8, 9, 10, 11, 8, 9, 10, 11];
  const DUP_IM = [4, 5, 6, 7, 4, 5, 6, 7, 12, 13, 14, 15, 12, 13, 14, 15];
  const SWAP_F32 = [4, 5, 6, 7, 0, 1, 2, 3, 12, 13, 14, 15, 8, 9, 10, 11];
  const SIGN_EVEN_BYTES = [0, 0, 0, 0x80, 0, 0, 0, 0, 0, 0, 0, 0x80, 0, 0, 0, 0];
  const SIGN_ODD_BYTES = [0, 0, 0, 0, 0, 0, 0, 0x80, 0, 0, 0, 0, 0, 0, 0, 0x80];

  const code = [];
  const emit = (...bs) => {
    for (let i = 0; i < bs.length; i++) { code.push(bs[i]); }
  };
  const i32Const = (v) => { code.push(0x41, ...sleb(v)); };
  const lget = (idx) => { code.push(0x20, ...uleb(idx)); };
  const lset = (idx) => { code.push(0x21, ...uleb(idx)); };
  const ltee = (idx) => { code.push(0x22, ...uleb(idx)); };
  const i32Load = (off) => { code.push(0x28, 2, ...uleb(off)); };
  const f32Load = (off) => { code.push(0x2a, 2, ...uleb(off)); };
  const f32Store = (off) => { code.push(0x38, 2, ...uleb(off)); };

  const v128Load = (off) => { code.push(0xfd, 0x00, 4, ...uleb(off)); };
  const v128Store = (off) => { code.push(0xfd, 0x0b, 4, ...uleb(off)); };
  const v128Const = (bytes16) => { code.push(0xfd, 0x0c, ...bytes16); };
  const i8x16Shuffle = (lanes16) => { code.push(0xfd, 0x0d, ...lanes16); };
  const v128Xor = () => { code.push(0xfd, 0x51); };
  const v128Load64Zero = (off) => { code.push(0xfd, 0x5d, 3, ...uleb(off)); };
  const v128Load64Lane = (off, lane) => { code.push(0xfd, 0x57, 3, ...uleb(off), lane); };
  const f32x4Add = () => { code.push(0xfd, 0xe4, 0x01); };
  const f32x4Sub = () => { code.push(0xfd, 0xe5, 0x01); };
  const f32x4Mul = () => { code.push(0xfd, 0xe6, 0x01); };

  const I32_LT_U = 0x49;
  const I32_LE_U = 0x4d;
  const I32_ADD = 0x6a;
  const I32_SHL = 0x74;
  const I32_SHR_U = 0x76;
  const F32_ADD = 0x92;
  const F32_SUB = 0x93;
  const LOOP = 0x03;
  const VOID = 0x40;
  const END = 0x0b;
  const BR_IF = 0x0d;

  v128Const(SIGN_EVEN_BYTES); lset(vSignEven);
  v128Const(SIGN_ODD_BYTES); lset(vSignOdd);

  // ---- Stage 1: scalar f32 fused digit-reversal (no twiddles) ----
  i32Const(permBase); lset(iG);
  i32Const(outBase); lset(iO);

  emit(LOOP, VOID);
  if (oddPow) {
    lget(iG); i32Load(0); lset(iP);
    lget(iP); f32Load(0); lset(fR0);
    lget(iP); f32Load(4); lset(fI0);
    lget(iP); f32Load(halfBytes); lset(fR1);
    lget(iP); f32Load(halfBytes + 4); lset(fI1);

    lget(iO); lget(fR0); lget(fR1); emit(F32_ADD); f32Store(0);
    lget(iO); lget(fI0); lget(fI1); emit(F32_ADD); f32Store(4);
    lget(iO); lget(fR0); lget(fR1); emit(F32_SUB); f32Store(8);
    lget(iO); lget(fI0); lget(fI1); emit(F32_SUB); f32Store(12);

    lget(iO); i32Const(16); emit(I32_ADD); lset(iO);
  } else {
    lget(iG); i32Load(0); lset(iP);
    lget(iP); f32Load(0); lset(fR0);
    lget(iP); f32Load(4); lset(fI0);
    lget(iP); f32Load(quarterBytes); lset(fR1);
    lget(iP); f32Load(quarterBytes + 4); lset(fI1);
    lget(iP); f32Load(halfBytes); lset(fR2);
    lget(iP); f32Load(halfBytes + 4); lset(fI2);
    lget(iP); f32Load(threeQuarterBytes); lset(fR3);
    lget(iP); f32Load(threeQuarterBytes + 4); lset(fI3);

    lget(fR0); lget(fR2); emit(F32_ADD); lset(fT0r);
    lget(fI0); lget(fI2); emit(F32_ADD); lset(fT0i);
    lget(fR1); lget(fR3); emit(F32_ADD); lset(fT1r);
    lget(fI1); lget(fI3); emit(F32_ADD); lset(fT1i);
    lget(fR0); lget(fR2); emit(F32_SUB); lset(fT2r);
    lget(fI0); lget(fI2); emit(F32_SUB); lset(fT2i);
    lget(fR1); lget(fR3); emit(F32_SUB); lset(fT3r);
    lget(fI1); lget(fI3); emit(F32_SUB); lset(fT3i);

    lget(iO); lget(fT0r); lget(fT1r); emit(F32_ADD); f32Store(0);
    lget(iO); lget(fT0i); lget(fT1i); emit(F32_ADD); f32Store(4);
    lget(iO); lget(fT2r); lget(fT3i); emit(F32_ADD); f32Store(8);
    lget(iO); lget(fT2i); lget(fT3r); emit(F32_SUB); f32Store(12);
    lget(iO); lget(fT0r); lget(fT1r); emit(F32_SUB); f32Store(16);
    lget(iO); lget(fT0i); lget(fT1i); emit(F32_SUB); f32Store(20);
    lget(iO); lget(fT2r); lget(fT3i); emit(F32_SUB); f32Store(24);
    lget(iO); lget(fT2i); lget(fT3r); emit(F32_ADD); f32Store(28);

    lget(iO); i32Const(32); emit(I32_ADD); lset(iO);
  }
  lget(iG); i32Const(4); emit(I32_ADD); ltee(iG);
  i32Const(permEnd); emit(I32_LT_U); emit(BR_IF, 0);
  emit(END);

  // ---- Remaining stages: 2-wide f32x4 SIMD (leg >= 16 bytes always) ----
  function emitComplexMulLoad2x (addrLocal, twLocal, stepLocal, dstLocal) {
    // Load 2 twiddles: [wr0, wi0, wr1, wi1]
    lget(twLocal); lget(stepLocal); emit(I32_ADD);
    lget(twLocal); v128Load64Zero(0);
    v128Load64Lane(0, 1); lset(vW);

    // y = [r0, i0, r1, i1]
    lget(addrLocal); v128Load(0); ltee(vY);
    // y * [wr0, wr0, wr1, wr1]
    lget(vW); lget(vW); i8x16Shuffle(DUP_RE); f32x4Mul();
    // [-i0, r0, -i1, r1] * [wi0, wi0, wi1, wi1]
    lget(vY); lget(vY); i8x16Shuffle(SWAP_F32);
    lget(vSignEven); v128Xor();
    lget(vW); lget(vW); i8x16Shuffle(DUP_IM); f32x4Mul();
    f32x4Add(); lset(dstLocal);
  }

  i32Const(oddPow ? 16 : 32); lset(iLeg);
  i32Const(oddPow ? size : (size >> 1)); lset(iStep);
  i32Const(oddPow ? 64 : 128); lset(iWidth);

  emit(LOOP, VOID); // stage loop
  lget(iLeg); i32Const(1); emit(I32_SHL); ltee(iLeg2);
  lget(iLeg); emit(I32_ADD); lset(iLeg3);
  lget(iStep); i32Const(1); emit(I32_SHL); ltee(iStep2);
  lget(iStep); emit(I32_ADD); lset(iStep3);
  lget(iStep2); i32Const(1); emit(I32_SHL); lset(iStep4);
  lget(iStep3); i32Const(1); emit(I32_SHL); lset(iStep6);

  i32Const(outBase); lset(iIdx);
  emit(LOOP, VOID); // group loop

  i32Const(twBase); lset(iK1);
  i32Const(twBase); lset(iK2);
  i32Const(twBase); lset(iK3);
  lget(iIdx); lget(iLeg); emit(I32_ADD); lset(iIleg);
  lget(iIdx); lset(iA0);

  emit(LOOP, VOID); // 2-wide butterfly loop (a0 += 16)
  lget(iA0); lget(iLeg); emit(I32_ADD); lset(iA1);
  lget(iA0); lget(iLeg2); emit(I32_ADD); lset(iA2);
  lget(iA0); lget(iLeg3); emit(I32_ADD); lset(iA3);

  lget(iA0); v128Load(0); lset(vX0);
  emitComplexMulLoad2x(iA1, iK1, iStep, vX1);
  emitComplexMulLoad2x(iA2, iK2, iStep2, vX2);
  emitComplexMulLoad2x(iA3, iK3, iStep3, vX3);

  // 2-wide radix-4 butterfly
  lget(vX0); lget(vX2); f32x4Add(); lset(vT0);
  lget(vX1); lget(vX3); f32x4Add(); lset(vT1);
  lget(vX0); lget(vX2); f32x4Sub(); lset(vT2);
  lget(vX1); lget(vX3); f32x4Sub(); lset(vT3);

  lget(vT3); lget(vT3); i8x16Shuffle(SWAP_F32);
  lget(vSignOdd); v128Xor(); lset(vT3);

  lget(iA0); lget(vT0); lget(vT1); f32x4Add(); v128Store(0);
  lget(iA1); lget(vT2); lget(vT3); f32x4Add(); v128Store(0);
  lget(iA2); lget(vT0); lget(vT1); f32x4Sub(); v128Store(0);
  lget(iA3); lget(vT2); lget(vT3); f32x4Sub(); v128Store(0);

  lget(iK1); lget(iStep2); emit(I32_ADD); lset(iK1);
  lget(iK2); lget(iStep4); emit(I32_ADD); lset(iK2);
  lget(iK3); lget(iStep6); emit(I32_ADD); lset(iK3);
  lget(iA0); i32Const(16); emit(I32_ADD); ltee(iA0);
  lget(iIleg); emit(I32_LT_U); emit(BR_IF, 0);
  emit(END);

  lget(iIdx); lget(iWidth); emit(I32_ADD); ltee(iIdx);
  i32Const(outEnd); emit(I32_LT_U); emit(BR_IF, 0);
  emit(END);

  lget(iLeg); i32Const(2); emit(I32_SHL); lset(iLeg);
  lget(iStep); i32Const(2); emit(I32_SHR_U); lset(iStep);
  lget(iWidth); i32Const(2); emit(I32_SHL); ltee(iWidth);
  i32Const(sizeBytes); emit(I32_LE_U); emit(BR_IF, 0);
  emit(END);

  emit(END);

  const locals = [
    0x03,
    ...uleb(NUM_I32), 0x7f,
    ...uleb(NUM_F32), 0x7d,
    ...uleb(NUM_V128), 0x7b
  ];
  return wrapModule(pages, locals, code);
}

function createWasmFFT (size, opts) {
  if (size < 4 || (size & (size - 1)) !== 0) {
    throw new Error('FFT size must be a power of 2 >= 4');
  }

  const type = (opts && opts.type) || 'f64';
  if (type !== 'f64' && type !== 'f32') {
    throw new Error('FFT type must be "f64" or "f32"');
  }
  const isF32 = type === 'f32';
  const useSimd = (opts && opts.simd !== undefined) ? Boolean(opts.simd) : hasSimd();
  const log2N = Math.round(Math.log2(size));
  const oddPow = (log2N & 1) === 1;
  const stage1Groups = oddPow ? (size >> 1) : (size >> 2);

  const elemBytes = isF32 ? 8 : 16;
  const elemShift = isF32 ? 3 : 4;
  const sizeBytes = size * elemBytes;
  const outBase = sizeBytes;
  const twBase = sizeBytes * 2;
  const permBase = sizeBytes * 3;
  const totalBytes = permBase + stage1Groups * 4;
  const pages = Math.max(1, Math.ceil(totalBytes / 65536));

  const memory = new WebAssembly.Memory({ initial: pages });
  let bytes;
  if (useSimd) {
    bytes = isF32 ? buildWasmSimdF32Module(size, pages) : buildWasmSimdF64Module(size, pages);
  } else {
    bytes = buildWasmScalarModule(size, pages, isF32);
  }

  const instance = new WebAssembly.Instance(
    new WebAssembly.Module(bytes),
    { env: { memory: memory } }
  );

  const TypedArray = isF32 ? Float32Array : Float64Array;

  // Populate twiddle table
  const tw = new TypedArray(memory.buffer, twBase, size * 2);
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
    perm[g] = rev << elemShift;
  }

  const input = new TypedArray(memory.buffer, 0, size * 2);
  const output = new TypedArray(memory.buffer, outBase, size * 2);

  return {
    size: size,
    type: type,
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
