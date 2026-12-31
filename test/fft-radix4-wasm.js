'use strict';

const expect = require('chai').expect;
const lib = require('../lib');

function compare (a, b, label, tol) {
  expect(a.length, label + ' length').to.equal(b.length);
  let err = 0;
  for (let i = 0; i < a.length; i++) {
    err += Math.abs(a[i] - b[i]);
  }
  err /= a.length;
  expect(err, label + ' error').to.be.at.most(tol);
}

describe('fft-radix4-wasm', function () {
  const modes = [
    { name: 'f64 scalar', opts: { type: 'f64', simd: false }, tol: 1e-12 },
    { name: 'f32 scalar', opts: { type: 'f32', simd: false }, tol: 1e-6 }
  ];
  if (lib.radix4Wasm.hasSimd()) {
    modes.push(
      { name: 'f64 simd', opts: { type: 'f64', simd: true }, tol: 1e-12 },
      { name: 'f32 simd', opts: { type: 'f32', simd: true }, tol: 1e-6 }
    );
  }

  for (const mode of modes) {
    for (const size of [4, 8, 16, 32, 64, 1024, 4096]) {
      it(mode.name + ' random size ' + size + ' vs. idft', function () {
        const fft = lib.radix4Wasm(size, mode.opts);
        const refReal = new Float64Array(size);
        const refImag = new Float64Array(size);

        for (let i = 0; i < size; i++) {
          fft.input[2 * i] = Math.random() - 0.5;
          fft.input[2 * i + 1] = Math.random() - 0.5;
          refReal[i] = fft.input[2 * i];
          refImag[i] = fft.input[2 * i + 1];
        }

        fft.transform();

        const outReal = new Float64Array(size);
        const outImag = new Float64Array(size);
        for (let i = 0; i < size; i++) {
          outReal[i] = fft.output[2 * i];
          outImag[i] = fft.output[2 * i + 1];
        }

        const res = lib.idft(outReal, outImag);
        compare(res[0], refReal, 'real', mode.tol);
        compare(res[1], refImag, 'imag', mode.tol);
      });
    }
  }

  it('rejects invalid sizes or types', function () {
    expect(() => lib.radix4Wasm(2)).to.throw();
    expect(() => lib.radix4Wasm(6)).to.throw();
    expect(() => lib.radix4Wasm(0)).to.throw();
    expect(() => lib.radix4Wasm(16, { type: 'i32' })).to.throw();
  });
});
