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

describe('fft-radix4-interleaved', function () {
  for (const size of [4, 8, 16, 32, 64, 1024, 4096]) {
    it('random f64 size ' + size + ' vs. idft', function () {
      const fft = lib.radix4Interleaved(size);
      const data = new Float64Array(2 * size);
      const out = new Float64Array(2 * size);
      const refReal = new Float64Array(size);
      const refImag = new Float64Array(size);

      for (let i = 0; i < size; i++) {
        refReal[i] = data[2 * i] = Math.random() - 0.5;
        refImag[i] = data[2 * i + 1] = Math.random() - 0.5;
      }

      fft.transform(out, data);

      const outReal = new Float64Array(size);
      const outImag = new Float64Array(size);
      for (let i = 0; i < size; i++) {
        outReal[i] = out[2 * i];
        outImag[i] = out[2 * i + 1];
      }

      const res = lib.idft(outReal, outImag);
      compare(res[0], refReal, 'real', 1e-12);
      compare(res[1], refImag, 'imag', 1e-12);
    });
  }

  it('random f32 size 256 vs. idft', function () {
    const size = 256;
    const fft = lib.radix4Interleaved(size);
    const data = new Float32Array(2 * size);
    const out = new Float32Array(2 * size);
    const refReal = new Float64Array(size);
    const refImag = new Float64Array(size);

    for (let i = 0; i < size; i++) {
      data[2 * i] = Math.random() - 0.5;
      data[2 * i + 1] = Math.random() - 0.5;
      refReal[i] = data[2 * i];
      refImag[i] = data[2 * i + 1];
    }

    fft.transform(out, data);

    const outReal = new Float64Array(size);
    const outImag = new Float64Array(size);
    for (let i = 0; i < size; i++) {
      outReal[i] = out[2 * i];
      outImag[i] = out[2 * i + 1];
    }

    const res = lib.idft(outReal, outImag);
    compare(res[0], refReal, 'real', 1e-6);
    compare(res[1], refImag, 'imag', 1e-6);
  });

  it('rejects non-power-of-2 or < 4 sizes', function () {
    expect(() => lib.radix4Interleaved(2)).to.throw();
    expect(() => lib.radix4Interleaved(6)).to.throw();
    expect(() => lib.radix4Interleaved(0)).to.throw();
  });
});
