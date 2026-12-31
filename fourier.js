(function(){function r(e,n,t){function o(i,f){if(!n[i]){if(!e[i]){var c="function"==typeof require&&require;if(!f&&c)return c(i,!0);if(u)return u(i,!0);var a=new Error("Cannot find module '"+i+"'");throw a.code="MODULE_NOT_FOUND",a}var p=n[i]={exports:{}};e[i][0].call(p.exports,function(r){var n=e[i][1][r];return o(n||r)},p,p.exports,r,e,n,t)}return n[i].exports}for(var u="function"==typeof require&&require,i=0;i<t.length;i++)o(t[i]);return o}return r})()({1:[function(require,module,exports){
(function (global){(function (){
'use strict';

global.fourier = require('./index.js');

}).call(this)}).call(this,typeof global !== "undefined" ? global : typeof self !== "undefined" ? self : typeof window !== "undefined" ? window : {})
},{"./index.js":11}],2:[function(require,module,exports){
'use strict';

/**
Discrete Fourier transform (DFT).
(the slowest possible implementation)
Assumes `inpReal` and `inpImag` arrays have the same size.
*/
module.exports = function (inpReal, inpImag) {
  const outReal = [];
  const outImag = [];
  const sin = [];
  const cos = [];

  const N = inpReal.length;
  const twoPiByN = Math.PI / N * 2;

  /* initialize Sin / Cos tables */
  for (let k = 0; k < N; k++) {
    const angle = twoPiByN * k;
    sin.push(Math.sin(angle));
    cos.push(Math.cos(angle));
  }

  for (let k = 0; k < N; k++) {
    let sumReal = 0;
    let sumImag = 0;
    let nn = 0;
    for (let n = 0; n < N; n++) {
      sumReal +=  inpReal[n] * cos[nn] + inpImag[n] * sin[nn];
      sumImag += -inpReal[n] * sin[nn] + inpImag[n] * cos[nn];
      nn = (nn + k) % N;
    }
    outReal.push(sumReal);
    outImag.push(sumImag);
  }
  return [outReal, outImag];
};

},{}],3:[function(require,module,exports){
'use strict';

exports.alloc = function (size, base) {
  // allocate space for Real, Imag and Twiddles
  // Assumes Float data
  var byteSize,
    last,
    i;

  byteSize = (1 << base) * size * 13 / 4;
  i = 0x8000;
  last = i;
  for (; i < 0x10000000; i <<= 1) {
    if (byteSize & i) {
      last = i;
    }
  }
  byteSize = last << 1;
  // console.log('0x' + byteSize.toString(16));
  return new ArrayBuffer(byteSize);
};

exports.array2heap = function (input, arr, size, offset) {
  var i;
  for (i = 0; i < size; i++) {
    arr[i + offset] = input[i];
  }
};

exports.heap2array = function (arr, output, size, offset) {
  var i;
  for (i = 0; i < size; i++) {
    output[i] = arr[i + offset];
  }
};

exports.fft_f32_16_asm = function (stdlib, foreign, buffer) {
  'use asm';

  var sin = stdlib.Math.sin,
    fround = stdlib.Math.fround,
    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.39269908169872414;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 128,
      s1 = 160,
      s2 = 160,
      s3 = 192,
      s4 = 192;

    data[32] = 0.0;
    data[36] = 1.0;
    data[40] = 0.0;
    data[44] = -1.0;
    data[48] = 0.0;

    for (i = 1; (i | 0) < 4; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = fround(tmp);
      data[s1 >> 2] = fround(tmp);
      data[s4 >> 2] = fround(tmp);
      data[s2 >> 2] = fround(-tmp);
      data[s3 >> 2] = fround(-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = fround(0.0),
      sinkNq = fround(0.0),
      realj = fround(0.0),
      imagj = fround(0.0),
      realjh = fround(0.0),
      imagjh = fround(0.0),
      tmpReal = fround(0.0),
      tmpImag = fround(0.0);

    // element permutation
    for (i = 0; (i | 0) < 64; i = (i + 4) | 0) {
      // bit reversal
      x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 4; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {

        tmpReal = fround(data[i >> 2]);
        data[i >> 2] = fround(data[j >> 2]);
        data[j >> 2] = fround(tmpReal);

        tmpImag = fround(data[((i + 64) | 0) >> 2]);
        data[((i + 64) | 0) >> 2] = fround(data[((j + 64) | 0) >> 2]);
        data[((j + 64) | 0) >> 2] = fround(tmpImag);
      }
    }

    step = 32;
    half = 4;
    for (width = 8; (width | 0) <= 64; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 64; i = (i + width) | 0) {
        k = 128;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 4) | 0) {
          jh = (j + half) | 0;

          realj = fround(data[j >> 2]);
          imagj = fround(data[(j + 64) >> 2]);

          realjh = fround(data[jh >> 2]);
          imagjh = fround(data[(jh + 64) >> 2]);

          sink = fround(data[k >> 2]);
          sinkNq = fround(data[(k + 16) >> 2]);

          // complex multiplication
          tmpReal = fround(
            fround(
              fround(imagjh) *
              fround(sink)
            )
            +
            fround(
              fround(realjh) *
              fround(sinkNq)
            )
          );
          tmpImag = fround(
            fround(
              fround(imagjh) *
              fround(sinkNq)
            )
            -
            fround(
              fround(realjh) *
              fround(sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 2] = fround(realj - tmpReal);
          data[((jh + 64) | 0) >> 2] = fround(imagj - tmpImag);
          data[j >> 2] = fround(realj + tmpReal);
          data[((j + 64) | 0) >> 2] = fround(imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f32_32_asm = function (stdlib, foreign, buffer) {
  'use asm';

  var sin = stdlib.Math.sin,
    fround = stdlib.Math.fround,
    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.19634954084936207;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 256,
      s1 = 320,
      s2 = 320,
      s3 = 384,
      s4 = 384;

    data[64] = 0.0;
    data[72] = 1.0;
    data[80] = 0.0;
    data[88] = -1.0;
    data[96] = 0.0;

    for (i = 1; (i | 0) < 8; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = fround(tmp);
      data[s1 >> 2] = fround(tmp);
      data[s4 >> 2] = fround(tmp);
      data[s2 >> 2] = fround(-tmp);
      data[s3 >> 2] = fround(-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = fround(0.0),
      sinkNq = fround(0.0),
      realj = fround(0.0),
      imagj = fround(0.0),
      realjh = fround(0.0),
      imagjh = fround(0.0),
      tmpReal = fround(0.0),
      tmpImag = fround(0.0);

    // element permutation
    for (i = 0; (i | 0) < 128; i = (i + 4) | 0) {
      // bit reversal
      x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 5; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {

        tmpReal = fround(data[i >> 2]);
        data[i >> 2] = fround(data[j >> 2]);
        data[j >> 2] = fround(tmpReal);

        tmpImag = fround(data[((i + 128) | 0) >> 2]);
        data[((i + 128) | 0) >> 2] = fround(data[((j + 128) | 0) >> 2]);
        data[((j + 128) | 0) >> 2] = fround(tmpImag);
      }
    }

    step = 64;
    half = 4;
    for (width = 8; (width | 0) <= 128; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 128; i = (i + width) | 0) {
        k = 256;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 4) | 0) {
          jh = (j + half) | 0;

          realj = fround(data[j >> 2]);
          imagj = fround(data[(j + 128) >> 2]);

          realjh = fround(data[jh >> 2]);
          imagjh = fround(data[(jh + 128) >> 2]);

          sink = fround(data[k >> 2]);
          sinkNq = fround(data[(k + 32) >> 2]);

          // complex multiplication
          tmpReal = fround(
            fround(
              fround(imagjh) *
              fround(sink)
            )
            +
            fround(
              fround(realjh) *
              fround(sinkNq)
            )
          );
          tmpImag = fround(
            fround(
              fround(imagjh) *
              fround(sinkNq)
            )
            -
            fround(
              fround(realjh) *
              fround(sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 2] = fround(realj - tmpReal);
          data[((jh + 128) | 0) >> 2] = fround(imagj - tmpImag);
          data[j >> 2] = fround(realj + tmpReal);
          data[((j + 128) | 0) >> 2] = fround(imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f32_64_asm = function (stdlib, foreign, buffer) {
  'use asm';

  var sin = stdlib.Math.sin,
    fround = stdlib.Math.fround,
    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.09817477042468103;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 512,
      s1 = 640,
      s2 = 640,
      s3 = 768,
      s4 = 768;

    data[128] = 0.0;
    data[144] = 1.0;
    data[160] = 0.0;
    data[176] = -1.0;
    data[192] = 0.0;

    for (i = 1; (i | 0) < 16; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = fround(tmp);
      data[s1 >> 2] = fround(tmp);
      data[s4 >> 2] = fround(tmp);
      data[s2 >> 2] = fround(-tmp);
      data[s3 >> 2] = fround(-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = fround(0.0),
      sinkNq = fround(0.0),
      realj = fround(0.0),
      imagj = fround(0.0),
      realjh = fround(0.0),
      imagjh = fround(0.0),
      tmpReal = fround(0.0),
      tmpImag = fround(0.0);

    // element permutation
    for (i = 0; (i | 0) < 256; i = (i + 4) | 0) {
      // bit reversal
      x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 6; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {

        tmpReal = fround(data[i >> 2]);
        data[i >> 2] = fround(data[j >> 2]);
        data[j >> 2] = fround(tmpReal);

        tmpImag = fround(data[((i + 256) | 0) >> 2]);
        data[((i + 256) | 0) >> 2] = fround(data[((j + 256) | 0) >> 2]);
        data[((j + 256) | 0) >> 2] = fround(tmpImag);
      }
    }

    step = 128;
    half = 4;
    for (width = 8; (width | 0) <= 256; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 256; i = (i + width) | 0) {
        k = 512;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 4) | 0) {
          jh = (j + half) | 0;

          realj = fround(data[j >> 2]);
          imagj = fround(data[(j + 256) >> 2]);

          realjh = fround(data[jh >> 2]);
          imagjh = fround(data[(jh + 256) >> 2]);

          sink = fround(data[k >> 2]);
          sinkNq = fround(data[(k + 64) >> 2]);

          // complex multiplication
          tmpReal = fround(
            fround(
              fround(imagjh) *
              fround(sink)
            )
            +
            fround(
              fround(realjh) *
              fround(sinkNq)
            )
          );
          tmpImag = fround(
            fround(
              fround(imagjh) *
              fround(sinkNq)
            )
            -
            fround(
              fround(realjh) *
              fround(sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 2] = fround(realj - tmpReal);
          data[((jh + 256) | 0) >> 2] = fround(imagj - tmpImag);
          data[j >> 2] = fround(realj + tmpReal);
          data[((j + 256) | 0) >> 2] = fround(imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f32_128_asm = function (stdlib, foreign, buffer) {
  'use asm';

  var sin = stdlib.Math.sin,
    fround = stdlib.Math.fround,
    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.04908738521234052;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 1024,
      s1 = 1280,
      s2 = 1280,
      s3 = 1536,
      s4 = 1536;

    data[256] = 0.0;
    data[288] = 1.0;
    data[320] = 0.0;
    data[352] = -1.0;
    data[384] = 0.0;

    for (i = 1; (i | 0) < 32; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = fround(tmp);
      data[s1 >> 2] = fround(tmp);
      data[s4 >> 2] = fround(tmp);
      data[s2 >> 2] = fround(-tmp);
      data[s3 >> 2] = fround(-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = fround(0.0),
      sinkNq = fround(0.0),
      realj = fround(0.0),
      imagj = fround(0.0),
      realjh = fround(0.0),
      imagjh = fround(0.0),
      tmpReal = fround(0.0),
      tmpImag = fround(0.0);

    // element permutation
    for (i = 0; (i | 0) < 512; i = (i + 4) | 0) {
      // bit reversal
      x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 7; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {

        tmpReal = fround(data[i >> 2]);
        data[i >> 2] = fround(data[j >> 2]);
        data[j >> 2] = fround(tmpReal);

        tmpImag = fround(data[((i + 512) | 0) >> 2]);
        data[((i + 512) | 0) >> 2] = fround(data[((j + 512) | 0) >> 2]);
        data[((j + 512) | 0) >> 2] = fround(tmpImag);
      }
    }

    step = 256;
    half = 4;
    for (width = 8; (width | 0) <= 512; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 512; i = (i + width) | 0) {
        k = 1024;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 4) | 0) {
          jh = (j + half) | 0;

          realj = fround(data[j >> 2]);
          imagj = fround(data[(j + 512) >> 2]);

          realjh = fround(data[jh >> 2]);
          imagjh = fround(data[(jh + 512) >> 2]);

          sink = fround(data[k >> 2]);
          sinkNq = fround(data[(k + 128) >> 2]);

          // complex multiplication
          tmpReal = fround(
            fround(
              fround(imagjh) *
              fround(sink)
            )
            +
            fround(
              fround(realjh) *
              fround(sinkNq)
            )
          );
          tmpImag = fround(
            fround(
              fround(imagjh) *
              fround(sinkNq)
            )
            -
            fround(
              fround(realjh) *
              fround(sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 2] = fround(realj - tmpReal);
          data[((jh + 512) | 0) >> 2] = fround(imagj - tmpImag);
          data[j >> 2] = fround(realj + tmpReal);
          data[((j + 512) | 0) >> 2] = fround(imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f32_256_asm = function (stdlib, foreign, buffer) {
  'use asm';

  var sin = stdlib.Math.sin,
    fround = stdlib.Math.fround,
    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.02454369260617026;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 2048,
      s1 = 2560,
      s2 = 2560,
      s3 = 3072,
      s4 = 3072;

    data[512] = 0.0;
    data[576] = 1.0;
    data[640] = 0.0;
    data[704] = -1.0;
    data[768] = 0.0;

    for (i = 1; (i | 0) < 64; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = fround(tmp);
      data[s1 >> 2] = fround(tmp);
      data[s4 >> 2] = fround(tmp);
      data[s2 >> 2] = fround(-tmp);
      data[s3 >> 2] = fround(-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = fround(0.0),
      sinkNq = fround(0.0),
      realj = fround(0.0),
      imagj = fround(0.0),
      realjh = fround(0.0),
      imagjh = fround(0.0),
      tmpReal = fround(0.0),
      tmpImag = fround(0.0);

    // element permutation
    for (i = 0; (i | 0) < 1024; i = (i + 4) | 0) {
      // bit reversal
      x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 8; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {

        tmpReal = fround(data[i >> 2]);
        data[i >> 2] = fround(data[j >> 2]);
        data[j >> 2] = fround(tmpReal);

        tmpImag = fround(data[((i + 1024) | 0) >> 2]);
        data[((i + 1024) | 0) >> 2] = fround(data[((j + 1024) | 0) >> 2]);
        data[((j + 1024) | 0) >> 2] = fround(tmpImag);
      }
    }

    step = 512;
    half = 4;
    for (width = 8; (width | 0) <= 1024; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 1024; i = (i + width) | 0) {
        k = 2048;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 4) | 0) {
          jh = (j + half) | 0;

          realj = fround(data[j >> 2]);
          imagj = fround(data[(j + 1024) >> 2]);

          realjh = fround(data[jh >> 2]);
          imagjh = fround(data[(jh + 1024) >> 2]);

          sink = fround(data[k >> 2]);
          sinkNq = fround(data[(k + 256) >> 2]);

          // complex multiplication
          tmpReal = fround(
            fround(
              fround(imagjh) *
              fround(sink)
            )
            +
            fround(
              fround(realjh) *
              fround(sinkNq)
            )
          );
          tmpImag = fround(
            fround(
              fround(imagjh) *
              fround(sinkNq)
            )
            -
            fround(
              fround(realjh) *
              fround(sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 2] = fround(realj - tmpReal);
          data[((jh + 1024) | 0) >> 2] = fround(imagj - tmpImag);
          data[j >> 2] = fround(realj + tmpReal);
          data[((j + 1024) | 0) >> 2] = fround(imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f32_512_asm = function (stdlib, foreign, buffer) {
  'use asm';

  var sin = stdlib.Math.sin,
    fround = stdlib.Math.fround,
    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.01227184630308513;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 4096,
      s1 = 5120,
      s2 = 5120,
      s3 = 6144,
      s4 = 6144;

    data[1024] = 0.0;
    data[1152] = 1.0;
    data[1280] = 0.0;
    data[1408] = -1.0;
    data[1536] = 0.0;

    for (i = 1; (i | 0) < 128; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = fround(tmp);
      data[s1 >> 2] = fround(tmp);
      data[s4 >> 2] = fround(tmp);
      data[s2 >> 2] = fround(-tmp);
      data[s3 >> 2] = fround(-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = fround(0.0),
      sinkNq = fround(0.0),
      realj = fround(0.0),
      imagj = fround(0.0),
      realjh = fround(0.0),
      imagjh = fround(0.0),
      tmpReal = fround(0.0),
      tmpImag = fround(0.0);

    // element permutation
    for (i = 0; (i | 0) < 2048; i = (i + 4) | 0) {
      // bit reversal
      x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 9; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {

        tmpReal = fround(data[i >> 2]);
        data[i >> 2] = fround(data[j >> 2]);
        data[j >> 2] = fround(tmpReal);

        tmpImag = fround(data[((i + 2048) | 0) >> 2]);
        data[((i + 2048) | 0) >> 2] = fround(data[((j + 2048) | 0) >> 2]);
        data[((j + 2048) | 0) >> 2] = fround(tmpImag);
      }
    }

    step = 1024;
    half = 4;
    for (width = 8; (width | 0) <= 2048; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 2048; i = (i + width) | 0) {
        k = 4096;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 4) | 0) {
          jh = (j + half) | 0;

          realj = fround(data[j >> 2]);
          imagj = fround(data[(j + 2048) >> 2]);

          realjh = fround(data[jh >> 2]);
          imagjh = fround(data[(jh + 2048) >> 2]);

          sink = fround(data[k >> 2]);
          sinkNq = fround(data[(k + 512) >> 2]);

          // complex multiplication
          tmpReal = fround(
            fround(
              fround(imagjh) *
              fround(sink)
            )
            +
            fround(
              fround(realjh) *
              fround(sinkNq)
            )
          );
          tmpImag = fround(
            fround(
              fround(imagjh) *
              fround(sinkNq)
            )
            -
            fround(
              fround(realjh) *
              fround(sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 2] = fround(realj - tmpReal);
          data[((jh + 2048) | 0) >> 2] = fround(imagj - tmpImag);
          data[j >> 2] = fround(realj + tmpReal);
          data[((j + 2048) | 0) >> 2] = fround(imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f32_1024_asm = function (stdlib, foreign, buffer) {
  'use asm';

  var sin = stdlib.Math.sin,
    fround = stdlib.Math.fround,
    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.006135923151542565;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 8192,
      s1 = 10240,
      s2 = 10240,
      s3 = 12288,
      s4 = 12288;

    data[2048] = 0.0;
    data[2304] = 1.0;
    data[2560] = 0.0;
    data[2816] = -1.0;
    data[3072] = 0.0;

    for (i = 1; (i | 0) < 256; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = fround(tmp);
      data[s1 >> 2] = fround(tmp);
      data[s4 >> 2] = fround(tmp);
      data[s2 >> 2] = fround(-tmp);
      data[s3 >> 2] = fround(-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = fround(0.0),
      sinkNq = fround(0.0),
      realj = fround(0.0),
      imagj = fround(0.0),
      realjh = fround(0.0),
      imagjh = fround(0.0),
      tmpReal = fround(0.0),
      tmpImag = fround(0.0);

    // element permutation
    for (i = 0; (i | 0) < 4096; i = (i + 4) | 0) {
      // bit reversal
      x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 10; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {

        tmpReal = fround(data[i >> 2]);
        data[i >> 2] = fround(data[j >> 2]);
        data[j >> 2] = fround(tmpReal);

        tmpImag = fround(data[((i + 4096) | 0) >> 2]);
        data[((i + 4096) | 0) >> 2] = fround(data[((j + 4096) | 0) >> 2]);
        data[((j + 4096) | 0) >> 2] = fround(tmpImag);
      }
    }

    step = 2048;
    half = 4;
    for (width = 8; (width | 0) <= 4096; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 4096; i = (i + width) | 0) {
        k = 8192;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 4) | 0) {
          jh = (j + half) | 0;

          realj = fround(data[j >> 2]);
          imagj = fround(data[(j + 4096) >> 2]);

          realjh = fround(data[jh >> 2]);
          imagjh = fround(data[(jh + 4096) >> 2]);

          sink = fround(data[k >> 2]);
          sinkNq = fround(data[(k + 1024) >> 2]);

          // complex multiplication
          tmpReal = fround(
            fround(
              fround(imagjh) *
              fround(sink)
            )
            +
            fround(
              fround(realjh) *
              fround(sinkNq)
            )
          );
          tmpImag = fround(
            fround(
              fround(imagjh) *
              fround(sinkNq)
            )
            -
            fround(
              fround(realjh) *
              fround(sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 2] = fround(realj - tmpReal);
          data[((jh + 4096) | 0) >> 2] = fround(imagj - tmpImag);
          data[j >> 2] = fround(realj + tmpReal);
          data[((j + 4096) | 0) >> 2] = fround(imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f32_2048_asm = function (stdlib, foreign, buffer) {
  'use asm';

  var sin = stdlib.Math.sin,
    fround = stdlib.Math.fround,
    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.0030679615757712823;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 16384,
      s1 = 20480,
      s2 = 20480,
      s3 = 24576,
      s4 = 24576;

    data[4096] = 0.0;
    data[4608] = 1.0;
    data[5120] = 0.0;
    data[5632] = -1.0;
    data[6144] = 0.0;

    for (i = 1; (i | 0) < 512; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = fround(tmp);
      data[s1 >> 2] = fround(tmp);
      data[s4 >> 2] = fround(tmp);
      data[s2 >> 2] = fround(-tmp);
      data[s3 >> 2] = fround(-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = fround(0.0),
      sinkNq = fround(0.0),
      realj = fround(0.0),
      imagj = fround(0.0),
      realjh = fround(0.0),
      imagjh = fround(0.0),
      tmpReal = fround(0.0),
      tmpImag = fround(0.0);

    // element permutation
    for (i = 0; (i | 0) < 8192; i = (i + 4) | 0) {
      // bit reversal
      x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 11; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {

        tmpReal = fround(data[i >> 2]);
        data[i >> 2] = fround(data[j >> 2]);
        data[j >> 2] = fround(tmpReal);

        tmpImag = fround(data[((i + 8192) | 0) >> 2]);
        data[((i + 8192) | 0) >> 2] = fround(data[((j + 8192) | 0) >> 2]);
        data[((j + 8192) | 0) >> 2] = fround(tmpImag);
      }
    }

    step = 4096;
    half = 4;
    for (width = 8; (width | 0) <= 8192; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 8192; i = (i + width) | 0) {
        k = 16384;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 4) | 0) {
          jh = (j + half) | 0;

          realj = fround(data[j >> 2]);
          imagj = fround(data[(j + 8192) >> 2]);

          realjh = fround(data[jh >> 2]);
          imagjh = fround(data[(jh + 8192) >> 2]);

          sink = fround(data[k >> 2]);
          sinkNq = fround(data[(k + 2048) >> 2]);

          // complex multiplication
          tmpReal = fround(
            fround(
              fround(imagjh) *
              fround(sink)
            )
            +
            fround(
              fround(realjh) *
              fround(sinkNq)
            )
          );
          tmpImag = fround(
            fround(
              fround(imagjh) *
              fround(sinkNq)
            )
            -
            fround(
              fround(realjh) *
              fround(sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 2] = fround(realj - tmpReal);
          data[((jh + 8192) | 0) >> 2] = fround(imagj - tmpImag);
          data[j >> 2] = fround(realj + tmpReal);
          data[((j + 8192) | 0) >> 2] = fround(imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f32_4096_asm = function (stdlib, foreign, buffer) {
  'use asm';

  var sin = stdlib.Math.sin,
    fround = stdlib.Math.fround,
    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.0015339807878856412;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 32768,
      s1 = 40960,
      s2 = 40960,
      s3 = 49152,
      s4 = 49152;

    data[8192] = 0.0;
    data[9216] = 1.0;
    data[10240] = 0.0;
    data[11264] = -1.0;
    data[12288] = 0.0;

    for (i = 1; (i | 0) < 1024; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = fround(tmp);
      data[s1 >> 2] = fround(tmp);
      data[s4 >> 2] = fround(tmp);
      data[s2 >> 2] = fround(-tmp);
      data[s3 >> 2] = fround(-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = fround(0.0),
      sinkNq = fround(0.0),
      realj = fround(0.0),
      imagj = fround(0.0),
      realjh = fround(0.0),
      imagjh = fround(0.0),
      tmpReal = fround(0.0),
      tmpImag = fround(0.0);

    // element permutation
    for (i = 0; (i | 0) < 16384; i = (i + 4) | 0) {
      // bit reversal
      x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 12; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {

        tmpReal = fround(data[i >> 2]);
        data[i >> 2] = fround(data[j >> 2]);
        data[j >> 2] = fround(tmpReal);

        tmpImag = fround(data[((i + 16384) | 0) >> 2]);
        data[((i + 16384) | 0) >> 2] = fround(data[((j + 16384) | 0) >> 2]);
        data[((j + 16384) | 0) >> 2] = fround(tmpImag);
      }
    }

    step = 8192;
    half = 4;
    for (width = 8; (width | 0) <= 16384; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 16384; i = (i + width) | 0) {
        k = 32768;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 4) | 0) {
          jh = (j + half) | 0;

          realj = fround(data[j >> 2]);
          imagj = fround(data[(j + 16384) >> 2]);

          realjh = fround(data[jh >> 2]);
          imagjh = fround(data[(jh + 16384) >> 2]);

          sink = fround(data[k >> 2]);
          sinkNq = fround(data[(k + 4096) >> 2]);

          // complex multiplication
          tmpReal = fround(
            fround(
              fround(imagjh) *
              fround(sink)
            )
            +
            fround(
              fround(realjh) *
              fround(sinkNq)
            )
          );
          tmpImag = fround(
            fround(
              fround(imagjh) *
              fround(sinkNq)
            )
            -
            fround(
              fround(realjh) *
              fround(sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 2] = fround(realj - tmpReal);
          data[((jh + 16384) | 0) >> 2] = fround(imagj - tmpImag);
          data[j >> 2] = fround(realj + tmpReal);
          data[((j + 16384) | 0) >> 2] = fround(imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f32_8192_asm = function (stdlib, foreign, buffer) {
  'use asm';

  var sin = stdlib.Math.sin,
    fround = stdlib.Math.fround,
    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.0007669903939428206;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 65536,
      s1 = 81920,
      s2 = 81920,
      s3 = 98304,
      s4 = 98304;

    data[16384] = 0.0;
    data[18432] = 1.0;
    data[20480] = 0.0;
    data[22528] = -1.0;
    data[24576] = 0.0;

    for (i = 1; (i | 0) < 2048; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = fround(tmp);
      data[s1 >> 2] = fround(tmp);
      data[s4 >> 2] = fround(tmp);
      data[s2 >> 2] = fround(-tmp);
      data[s3 >> 2] = fround(-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = fround(0.0),
      sinkNq = fround(0.0),
      realj = fround(0.0),
      imagj = fround(0.0),
      realjh = fround(0.0),
      imagjh = fround(0.0),
      tmpReal = fround(0.0),
      tmpImag = fround(0.0);

    // element permutation
    for (i = 0; (i | 0) < 32768; i = (i + 4) | 0) {
      // bit reversal
      x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 13; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {

        tmpReal = fround(data[i >> 2]);
        data[i >> 2] = fround(data[j >> 2]);
        data[j >> 2] = fround(tmpReal);

        tmpImag = fround(data[((i + 32768) | 0) >> 2]);
        data[((i + 32768) | 0) >> 2] = fround(data[((j + 32768) | 0) >> 2]);
        data[((j + 32768) | 0) >> 2] = fround(tmpImag);
      }
    }

    step = 16384;
    half = 4;
    for (width = 8; (width | 0) <= 32768; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 32768; i = (i + width) | 0) {
        k = 65536;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 4) | 0) {
          jh = (j + half) | 0;

          realj = fround(data[j >> 2]);
          imagj = fround(data[(j + 32768) >> 2]);

          realjh = fround(data[jh >> 2]);
          imagjh = fround(data[(jh + 32768) >> 2]);

          sink = fround(data[k >> 2]);
          sinkNq = fround(data[(k + 8192) >> 2]);

          // complex multiplication
          tmpReal = fround(
            fround(
              fround(imagjh) *
              fround(sink)
            )
            +
            fround(
              fround(realjh) *
              fround(sinkNq)
            )
          );
          tmpImag = fround(
            fround(
              fround(imagjh) *
              fround(sinkNq)
            )
            -
            fround(
              fround(realjh) *
              fround(sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 2] = fround(realj - tmpReal);
          data[((jh + 32768) | 0) >> 2] = fround(imagj - tmpImag);
          data[j >> 2] = fround(realj + tmpReal);
          data[((j + 32768) | 0) >> 2] = fround(imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f32_16384_asm = function (stdlib, foreign, buffer) {
  'use asm';

  var sin = stdlib.Math.sin,
    fround = stdlib.Math.fround,
    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.0003834951969714103;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 131072,
      s1 = 163840,
      s2 = 163840,
      s3 = 196608,
      s4 = 196608;

    data[32768] = 0.0;
    data[36864] = 1.0;
    data[40960] = 0.0;
    data[45056] = -1.0;
    data[49152] = 0.0;

    for (i = 1; (i | 0) < 4096; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = fround(tmp);
      data[s1 >> 2] = fround(tmp);
      data[s4 >> 2] = fround(tmp);
      data[s2 >> 2] = fround(-tmp);
      data[s3 >> 2] = fround(-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = fround(0.0),
      sinkNq = fround(0.0),
      realj = fround(0.0),
      imagj = fround(0.0),
      realjh = fround(0.0),
      imagjh = fround(0.0),
      tmpReal = fround(0.0),
      tmpImag = fround(0.0);

    // element permutation
    for (i = 0; (i | 0) < 65536; i = (i + 4) | 0) {
      // bit reversal
      x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 14; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {

        tmpReal = fround(data[i >> 2]);
        data[i >> 2] = fround(data[j >> 2]);
        data[j >> 2] = fround(tmpReal);

        tmpImag = fround(data[((i + 65536) | 0) >> 2]);
        data[((i + 65536) | 0) >> 2] = fround(data[((j + 65536) | 0) >> 2]);
        data[((j + 65536) | 0) >> 2] = fround(tmpImag);
      }
    }

    step = 32768;
    half = 4;
    for (width = 8; (width | 0) <= 65536; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 65536; i = (i + width) | 0) {
        k = 131072;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 4) | 0) {
          jh = (j + half) | 0;

          realj = fround(data[j >> 2]);
          imagj = fround(data[(j + 65536) >> 2]);

          realjh = fround(data[jh >> 2]);
          imagjh = fround(data[(jh + 65536) >> 2]);

          sink = fround(data[k >> 2]);
          sinkNq = fround(data[(k + 16384) >> 2]);

          // complex multiplication
          tmpReal = fround(
            fround(
              fround(imagjh) *
              fround(sink)
            )
            +
            fround(
              fround(realjh) *
              fround(sinkNq)
            )
          );
          tmpImag = fround(
            fround(
              fround(imagjh) *
              fround(sinkNq)
            )
            -
            fround(
              fround(realjh) *
              fround(sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 2] = fround(realj - tmpReal);
          data[((jh + 65536) | 0) >> 2] = fround(imagj - tmpImag);
          data[j >> 2] = fround(realj + tmpReal);
          data[((j + 65536) | 0) >> 2] = fround(imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f32_32768_asm = function (stdlib, foreign, buffer) {
  'use asm';

  var sin = stdlib.Math.sin,
    fround = stdlib.Math.fround,
    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.00019174759848570515;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 262144,
      s1 = 327680,
      s2 = 327680,
      s3 = 393216,
      s4 = 393216;

    data[65536] = 0.0;
    data[73728] = 1.0;
    data[81920] = 0.0;
    data[90112] = -1.0;
    data[98304] = 0.0;

    for (i = 1; (i | 0) < 8192; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = fround(tmp);
      data[s1 >> 2] = fround(tmp);
      data[s4 >> 2] = fround(tmp);
      data[s2 >> 2] = fround(-tmp);
      data[s3 >> 2] = fround(-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = fround(0.0),
      sinkNq = fround(0.0),
      realj = fround(0.0),
      imagj = fround(0.0),
      realjh = fround(0.0),
      imagjh = fround(0.0),
      tmpReal = fround(0.0),
      tmpImag = fround(0.0);

    // element permutation
    for (i = 0; (i | 0) < 131072; i = (i + 4) | 0) {
      // bit reversal
      x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 15; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {

        tmpReal = fround(data[i >> 2]);
        data[i >> 2] = fround(data[j >> 2]);
        data[j >> 2] = fround(tmpReal);

        tmpImag = fround(data[((i + 131072) | 0) >> 2]);
        data[((i + 131072) | 0) >> 2] = fround(data[((j + 131072) | 0) >> 2]);
        data[((j + 131072) | 0) >> 2] = fround(tmpImag);
      }
    }

    step = 65536;
    half = 4;
    for (width = 8; (width | 0) <= 131072; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 131072; i = (i + width) | 0) {
        k = 262144;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 4) | 0) {
          jh = (j + half) | 0;

          realj = fround(data[j >> 2]);
          imagj = fround(data[(j + 131072) >> 2]);

          realjh = fround(data[jh >> 2]);
          imagjh = fround(data[(jh + 131072) >> 2]);

          sink = fround(data[k >> 2]);
          sinkNq = fround(data[(k + 32768) >> 2]);

          // complex multiplication
          tmpReal = fround(
            fround(
              fround(imagjh) *
              fround(sink)
            )
            +
            fround(
              fround(realjh) *
              fround(sinkNq)
            )
          );
          tmpImag = fround(
            fround(
              fround(imagjh) *
              fround(sinkNq)
            )
            -
            fround(
              fround(realjh) *
              fround(sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 2] = fround(realj - tmpReal);
          data[((jh + 131072) | 0) >> 2] = fround(imagj - tmpImag);
          data[j >> 2] = fround(realj + tmpReal);
          data[((j + 131072) | 0) >> 2] = fround(imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f32_65536_asm = function (stdlib, foreign, buffer) {
  'use asm';

  var sin = stdlib.Math.sin,
    fround = stdlib.Math.fround,
    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.00009587379924285257;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 524288,
      s1 = 655360,
      s2 = 655360,
      s3 = 786432,
      s4 = 786432;

    data[131072] = 0.0;
    data[147456] = 1.0;
    data[163840] = 0.0;
    data[180224] = -1.0;
    data[196608] = 0.0;

    for (i = 1; (i | 0) < 16384; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = fround(tmp);
      data[s1 >> 2] = fround(tmp);
      data[s4 >> 2] = fround(tmp);
      data[s2 >> 2] = fround(-tmp);
      data[s3 >> 2] = fround(-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = fround(0.0),
      sinkNq = fround(0.0),
      realj = fround(0.0),
      imagj = fround(0.0),
      realjh = fround(0.0),
      imagjh = fround(0.0),
      tmpReal = fround(0.0),
      tmpImag = fround(0.0);

    // element permutation
    for (i = 0; (i | 0) < 262144; i = (i + 4) | 0) {
      // bit reversal
      x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 16; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {

        tmpReal = fround(data[i >> 2]);
        data[i >> 2] = fround(data[j >> 2]);
        data[j >> 2] = fround(tmpReal);

        tmpImag = fround(data[((i + 262144) | 0) >> 2]);
        data[((i + 262144) | 0) >> 2] = fround(data[((j + 262144) | 0) >> 2]);
        data[((j + 262144) | 0) >> 2] = fround(tmpImag);
      }
    }

    step = 131072;
    half = 4;
    for (width = 8; (width | 0) <= 262144; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 262144; i = (i + width) | 0) {
        k = 524288;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 4) | 0) {
          jh = (j + half) | 0;

          realj = fround(data[j >> 2]);
          imagj = fround(data[(j + 262144) >> 2]);

          realjh = fround(data[jh >> 2]);
          imagjh = fround(data[(jh + 262144) >> 2]);

          sink = fround(data[k >> 2]);
          sinkNq = fround(data[(k + 65536) >> 2]);

          // complex multiplication
          tmpReal = fround(
            fround(
              fround(imagjh) *
              fround(sink)
            )
            +
            fround(
              fround(realjh) *
              fround(sinkNq)
            )
          );
          tmpImag = fround(
            fround(
              fround(imagjh) *
              fround(sinkNq)
            )
            -
            fround(
              fround(realjh) *
              fround(sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 2] = fround(realj - tmpReal);
          data[((jh + 262144) | 0) >> 2] = fround(imagj - tmpImag);
          data[j >> 2] = fround(realj + tmpReal);
          data[((j + 262144) | 0) >> 2] = fround(imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f32_131072_asm = function (stdlib, foreign, buffer) {
  'use asm';

  var sin = stdlib.Math.sin,
    fround = stdlib.Math.fround,
    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.000047936899621426287;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 1048576,
      s1 = 1310720,
      s2 = 1310720,
      s3 = 1572864,
      s4 = 1572864;

    data[262144] = 0.0;
    data[294912] = 1.0;
    data[327680] = 0.0;
    data[360448] = -1.0;
    data[393216] = 0.0;

    for (i = 1; (i | 0) < 32768; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = fround(tmp);
      data[s1 >> 2] = fround(tmp);
      data[s4 >> 2] = fround(tmp);
      data[s2 >> 2] = fround(-tmp);
      data[s3 >> 2] = fround(-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = fround(0.0),
      sinkNq = fround(0.0),
      realj = fround(0.0),
      imagj = fround(0.0),
      realjh = fround(0.0),
      imagjh = fround(0.0),
      tmpReal = fround(0.0),
      tmpImag = fround(0.0);

    // element permutation
    for (i = 0; (i | 0) < 524288; i = (i + 4) | 0) {
      // bit reversal
      x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 17; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {

        tmpReal = fround(data[i >> 2]);
        data[i >> 2] = fround(data[j >> 2]);
        data[j >> 2] = fround(tmpReal);

        tmpImag = fround(data[((i + 524288) | 0) >> 2]);
        data[((i + 524288) | 0) >> 2] = fround(data[((j + 524288) | 0) >> 2]);
        data[((j + 524288) | 0) >> 2] = fround(tmpImag);
      }
    }

    step = 262144;
    half = 4;
    for (width = 8; (width | 0) <= 524288; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 524288; i = (i + width) | 0) {
        k = 1048576;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 4) | 0) {
          jh = (j + half) | 0;

          realj = fround(data[j >> 2]);
          imagj = fround(data[(j + 524288) >> 2]);

          realjh = fround(data[jh >> 2]);
          imagjh = fround(data[(jh + 524288) >> 2]);

          sink = fround(data[k >> 2]);
          sinkNq = fround(data[(k + 131072) >> 2]);

          // complex multiplication
          tmpReal = fround(
            fround(
              fround(imagjh) *
              fround(sink)
            )
            +
            fround(
              fround(realjh) *
              fround(sinkNq)
            )
          );
          tmpImag = fround(
            fround(
              fround(imagjh) *
              fround(sinkNq)
            )
            -
            fround(
              fround(realjh) *
              fround(sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 2] = fround(realj - tmpReal);
          data[((jh + 524288) | 0) >> 2] = fround(imagj - tmpImag);
          data[j >> 2] = fround(realj + tmpReal);
          data[((j + 524288) | 0) >> 2] = fround(imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f32_262144_asm = function (stdlib, foreign, buffer) {
  'use asm';

  var sin = stdlib.Math.sin,
    fround = stdlib.Math.fround,
    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.000023968449810713143;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 2097152,
      s1 = 2621440,
      s2 = 2621440,
      s3 = 3145728,
      s4 = 3145728;

    data[524288] = 0.0;
    data[589824] = 1.0;
    data[655360] = 0.0;
    data[720896] = -1.0;
    data[786432] = 0.0;

    for (i = 1; (i | 0) < 65536; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = fround(tmp);
      data[s1 >> 2] = fround(tmp);
      data[s4 >> 2] = fround(tmp);
      data[s2 >> 2] = fround(-tmp);
      data[s3 >> 2] = fround(-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = fround(0.0),
      sinkNq = fround(0.0),
      realj = fround(0.0),
      imagj = fround(0.0),
      realjh = fround(0.0),
      imagjh = fround(0.0),
      tmpReal = fround(0.0),
      tmpImag = fround(0.0);

    // element permutation
    for (i = 0; (i | 0) < 1048576; i = (i + 4) | 0) {
      // bit reversal
      x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 18; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {

        tmpReal = fround(data[i >> 2]);
        data[i >> 2] = fround(data[j >> 2]);
        data[j >> 2] = fround(tmpReal);

        tmpImag = fround(data[((i + 1048576) | 0) >> 2]);
        data[((i + 1048576) | 0) >> 2] = fround(data[((j + 1048576) | 0) >> 2]);
        data[((j + 1048576) | 0) >> 2] = fround(tmpImag);
      }
    }

    step = 524288;
    half = 4;
    for (width = 8; (width | 0) <= 1048576; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 1048576; i = (i + width) | 0) {
        k = 2097152;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 4) | 0) {
          jh = (j + half) | 0;

          realj = fround(data[j >> 2]);
          imagj = fround(data[(j + 1048576) >> 2]);

          realjh = fround(data[jh >> 2]);
          imagjh = fround(data[(jh + 1048576) >> 2]);

          sink = fround(data[k >> 2]);
          sinkNq = fround(data[(k + 262144) >> 2]);

          // complex multiplication
          tmpReal = fround(
            fround(
              fround(imagjh) *
              fround(sink)
            )
            +
            fround(
              fround(realjh) *
              fround(sinkNq)
            )
          );
          tmpImag = fround(
            fround(
              fround(imagjh) *
              fround(sinkNq)
            )
            -
            fround(
              fround(realjh) *
              fround(sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 2] = fround(realj - tmpReal);
          data[((jh + 1048576) | 0) >> 2] = fround(imagj - tmpImag);
          data[j >> 2] = fround(realj + tmpReal);
          data[((j + 1048576) | 0) >> 2] = fround(imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f32_524288_asm = function (stdlib, foreign, buffer) {
  'use asm';

  var sin = stdlib.Math.sin,
    fround = stdlib.Math.fround,
    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.000011984224905356572;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 4194304,
      s1 = 5242880,
      s2 = 5242880,
      s3 = 6291456,
      s4 = 6291456;

    data[1048576] = 0.0;
    data[1179648] = 1.0;
    data[1310720] = 0.0;
    data[1441792] = -1.0;
    data[1572864] = 0.0;

    for (i = 1; (i | 0) < 131072; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = fround(tmp);
      data[s1 >> 2] = fround(tmp);
      data[s4 >> 2] = fround(tmp);
      data[s2 >> 2] = fround(-tmp);
      data[s3 >> 2] = fround(-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = fround(0.0),
      sinkNq = fround(0.0),
      realj = fround(0.0),
      imagj = fround(0.0),
      realjh = fround(0.0),
      imagjh = fround(0.0),
      tmpReal = fround(0.0),
      tmpImag = fround(0.0);

    // element permutation
    for (i = 0; (i | 0) < 2097152; i = (i + 4) | 0) {
      // bit reversal
      x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 19; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {

        tmpReal = fround(data[i >> 2]);
        data[i >> 2] = fround(data[j >> 2]);
        data[j >> 2] = fround(tmpReal);

        tmpImag = fround(data[((i + 2097152) | 0) >> 2]);
        data[((i + 2097152) | 0) >> 2] = fround(data[((j + 2097152) | 0) >> 2]);
        data[((j + 2097152) | 0) >> 2] = fround(tmpImag);
      }
    }

    step = 1048576;
    half = 4;
    for (width = 8; (width | 0) <= 2097152; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 2097152; i = (i + width) | 0) {
        k = 4194304;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 4) | 0) {
          jh = (j + half) | 0;

          realj = fround(data[j >> 2]);
          imagj = fround(data[(j + 2097152) >> 2]);

          realjh = fround(data[jh >> 2]);
          imagjh = fround(data[(jh + 2097152) >> 2]);

          sink = fround(data[k >> 2]);
          sinkNq = fround(data[(k + 524288) >> 2]);

          // complex multiplication
          tmpReal = fround(
            fround(
              fround(imagjh) *
              fround(sink)
            )
            +
            fround(
              fround(realjh) *
              fround(sinkNq)
            )
          );
          tmpImag = fround(
            fround(
              fround(imagjh) *
              fround(sinkNq)
            )
            -
            fround(
              fround(realjh) *
              fround(sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 2] = fround(realj - tmpReal);
          data[((jh + 2097152) | 0) >> 2] = fround(imagj - tmpImag);
          data[j >> 2] = fround(realj + tmpReal);
          data[((j + 2097152) | 0) >> 2] = fround(imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f32_1048576_asm = function (stdlib, foreign, buffer) {
  'use asm';

  var sin = stdlib.Math.sin,
    fround = stdlib.Math.fround,
    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.000005992112452678286;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 8388608,
      s1 = 10485760,
      s2 = 10485760,
      s3 = 12582912,
      s4 = 12582912;

    data[2097152] = 0.0;
    data[2359296] = 1.0;
    data[2621440] = 0.0;
    data[2883584] = -1.0;
    data[3145728] = 0.0;

    for (i = 1; (i | 0) < 262144; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = fround(tmp);
      data[s1 >> 2] = fround(tmp);
      data[s4 >> 2] = fround(tmp);
      data[s2 >> 2] = fround(-tmp);
      data[s3 >> 2] = fround(-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = fround(0.0),
      sinkNq = fround(0.0),
      realj = fround(0.0),
      imagj = fround(0.0),
      realjh = fround(0.0),
      imagjh = fround(0.0),
      tmpReal = fround(0.0),
      tmpImag = fround(0.0);

    // element permutation
    for (i = 0; (i | 0) < 4194304; i = (i + 4) | 0) {
      // bit reversal
      x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 20; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {

        tmpReal = fround(data[i >> 2]);
        data[i >> 2] = fround(data[j >> 2]);
        data[j >> 2] = fround(tmpReal);

        tmpImag = fround(data[((i + 4194304) | 0) >> 2]);
        data[((i + 4194304) | 0) >> 2] = fround(data[((j + 4194304) | 0) >> 2]);
        data[((j + 4194304) | 0) >> 2] = fround(tmpImag);
      }
    }

    step = 2097152;
    half = 4;
    for (width = 8; (width | 0) <= 4194304; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 4194304; i = (i + width) | 0) {
        k = 8388608;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 4) | 0) {
          jh = (j + half) | 0;

          realj = fround(data[j >> 2]);
          imagj = fround(data[(j + 4194304) >> 2]);

          realjh = fround(data[jh >> 2]);
          imagjh = fround(data[(jh + 4194304) >> 2]);

          sink = fround(data[k >> 2]);
          sinkNq = fround(data[(k + 1048576) >> 2]);

          // complex multiplication
          tmpReal = fround(
            fround(
              fround(imagjh) *
              fround(sink)
            )
            +
            fround(
              fround(realjh) *
              fround(sinkNq)
            )
          );
          tmpImag = fround(
            fround(
              fround(imagjh) *
              fround(sinkNq)
            )
            -
            fround(
              fround(realjh) *
              fround(sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 2] = fround(realj - tmpReal);
          data[((jh + 4194304) | 0) >> 2] = fround(imagj - tmpImag);
          data[j >> 2] = fround(realj + tmpReal);
          data[((j + 4194304) | 0) >> 2] = fround(imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f64_16_asm = function (stdlib, foreign, buffer) {
  'use asm';

  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.39269908169872414;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 256,
      s1 = 320,
      s2 = 320,
      s3 = 384,
      s4 = 384;

    data[32] = 0.0;
    data[36] = 1.0;
    data[40] = 0.0;
    data[44] = -1.0;
    data[48] = 0.0;

    for (i = 1; (i | 0) < 4; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = +(tmp);
      data[s1 >> 3] = +(tmp);
      data[s4 >> 3] = +(tmp);
      data[s2 >> 3] = +(-tmp);
      data[s3 >> 3] = +(-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = 0.0,
      sinkNq = 0.0,
      realj = 0.0,
      imagj = 0.0,
      realjh = 0.0,
      imagjh = 0.0,
      tmpReal = 0.0,
      tmpImag = 0.0;

    // element permutation
    for (i = 0; (i | 0) < 128; i = (i + 8) | 0) {
      // bit reversal
      x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 4; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {

        tmpReal = +(data[i >> 3]);
        data[i >> 3] = +(data[j >> 3]);
        data[j >> 3] = +(tmpReal);

        tmpImag = +(data[((i + 128) | 0) >> 3]);
        data[((i + 128) | 0) >> 3] = +(data[((j + 128) | 0) >> 3]);
        data[((j + 128) | 0) >> 3] = +(tmpImag);
      }
    }

    step = 64;
    half = 8;
    for (width = 16; (width | 0) <= 128; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 128; i = (i + width) | 0) {
        k = 256;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 8) | 0) {
          jh = (j + half) | 0;

          realj = +(data[j >> 3]);
          imagj = +(data[(j + 128) >> 3]);

          realjh = +(data[jh >> 3]);
          imagjh = +(data[(jh + 128) >> 3]);

          sink = +(data[k >> 3]);
          sinkNq = +(data[(k + 32) >> 3]);

          // complex multiplication
          tmpReal = +(
            +(
              +(imagjh) *
              +(sink)
            )
            +
            +(
              +(realjh) *
              +(sinkNq)
            )
          );
          tmpImag = +(
            +(
              +(imagjh) *
              +(sinkNq)
            )
            -
            +(
              +(realjh) *
              +(sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 3] = +(realj - tmpReal);
          data[((jh + 128) | 0) >> 3] = +(imagj - tmpImag);
          data[j >> 3] = +(realj + tmpReal);
          data[((j + 128) | 0) >> 3] = +(imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f64_32_asm = function (stdlib, foreign, buffer) {
  'use asm';

  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.19634954084936207;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 512,
      s1 = 640,
      s2 = 640,
      s3 = 768,
      s4 = 768;

    data[64] = 0.0;
    data[72] = 1.0;
    data[80] = 0.0;
    data[88] = -1.0;
    data[96] = 0.0;

    for (i = 1; (i | 0) < 8; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = +(tmp);
      data[s1 >> 3] = +(tmp);
      data[s4 >> 3] = +(tmp);
      data[s2 >> 3] = +(-tmp);
      data[s3 >> 3] = +(-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = 0.0,
      sinkNq = 0.0,
      realj = 0.0,
      imagj = 0.0,
      realjh = 0.0,
      imagjh = 0.0,
      tmpReal = 0.0,
      tmpImag = 0.0;

    // element permutation
    for (i = 0; (i | 0) < 256; i = (i + 8) | 0) {
      // bit reversal
      x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 5; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {

        tmpReal = +(data[i >> 3]);
        data[i >> 3] = +(data[j >> 3]);
        data[j >> 3] = +(tmpReal);

        tmpImag = +(data[((i + 256) | 0) >> 3]);
        data[((i + 256) | 0) >> 3] = +(data[((j + 256) | 0) >> 3]);
        data[((j + 256) | 0) >> 3] = +(tmpImag);
      }
    }

    step = 128;
    half = 8;
    for (width = 16; (width | 0) <= 256; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 256; i = (i + width) | 0) {
        k = 512;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 8) | 0) {
          jh = (j + half) | 0;

          realj = +(data[j >> 3]);
          imagj = +(data[(j + 256) >> 3]);

          realjh = +(data[jh >> 3]);
          imagjh = +(data[(jh + 256) >> 3]);

          sink = +(data[k >> 3]);
          sinkNq = +(data[(k + 64) >> 3]);

          // complex multiplication
          tmpReal = +(
            +(
              +(imagjh) *
              +(sink)
            )
            +
            +(
              +(realjh) *
              +(sinkNq)
            )
          );
          tmpImag = +(
            +(
              +(imagjh) *
              +(sinkNq)
            )
            -
            +(
              +(realjh) *
              +(sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 3] = +(realj - tmpReal);
          data[((jh + 256) | 0) >> 3] = +(imagj - tmpImag);
          data[j >> 3] = +(realj + tmpReal);
          data[((j + 256) | 0) >> 3] = +(imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f64_64_asm = function (stdlib, foreign, buffer) {
  'use asm';

  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.09817477042468103;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 1024,
      s1 = 1280,
      s2 = 1280,
      s3 = 1536,
      s4 = 1536;

    data[128] = 0.0;
    data[144] = 1.0;
    data[160] = 0.0;
    data[176] = -1.0;
    data[192] = 0.0;

    for (i = 1; (i | 0) < 16; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = +(tmp);
      data[s1 >> 3] = +(tmp);
      data[s4 >> 3] = +(tmp);
      data[s2 >> 3] = +(-tmp);
      data[s3 >> 3] = +(-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = 0.0,
      sinkNq = 0.0,
      realj = 0.0,
      imagj = 0.0,
      realjh = 0.0,
      imagjh = 0.0,
      tmpReal = 0.0,
      tmpImag = 0.0;

    // element permutation
    for (i = 0; (i | 0) < 512; i = (i + 8) | 0) {
      // bit reversal
      x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 6; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {

        tmpReal = +(data[i >> 3]);
        data[i >> 3] = +(data[j >> 3]);
        data[j >> 3] = +(tmpReal);

        tmpImag = +(data[((i + 512) | 0) >> 3]);
        data[((i + 512) | 0) >> 3] = +(data[((j + 512) | 0) >> 3]);
        data[((j + 512) | 0) >> 3] = +(tmpImag);
      }
    }

    step = 256;
    half = 8;
    for (width = 16; (width | 0) <= 512; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 512; i = (i + width) | 0) {
        k = 1024;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 8) | 0) {
          jh = (j + half) | 0;

          realj = +(data[j >> 3]);
          imagj = +(data[(j + 512) >> 3]);

          realjh = +(data[jh >> 3]);
          imagjh = +(data[(jh + 512) >> 3]);

          sink = +(data[k >> 3]);
          sinkNq = +(data[(k + 128) >> 3]);

          // complex multiplication
          tmpReal = +(
            +(
              +(imagjh) *
              +(sink)
            )
            +
            +(
              +(realjh) *
              +(sinkNq)
            )
          );
          tmpImag = +(
            +(
              +(imagjh) *
              +(sinkNq)
            )
            -
            +(
              +(realjh) *
              +(sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 3] = +(realj - tmpReal);
          data[((jh + 512) | 0) >> 3] = +(imagj - tmpImag);
          data[j >> 3] = +(realj + tmpReal);
          data[((j + 512) | 0) >> 3] = +(imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f64_128_asm = function (stdlib, foreign, buffer) {
  'use asm';

  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.04908738521234052;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 2048,
      s1 = 2560,
      s2 = 2560,
      s3 = 3072,
      s4 = 3072;

    data[256] = 0.0;
    data[288] = 1.0;
    data[320] = 0.0;
    data[352] = -1.0;
    data[384] = 0.0;

    for (i = 1; (i | 0) < 32; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = +(tmp);
      data[s1 >> 3] = +(tmp);
      data[s4 >> 3] = +(tmp);
      data[s2 >> 3] = +(-tmp);
      data[s3 >> 3] = +(-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = 0.0,
      sinkNq = 0.0,
      realj = 0.0,
      imagj = 0.0,
      realjh = 0.0,
      imagjh = 0.0,
      tmpReal = 0.0,
      tmpImag = 0.0;

    // element permutation
    for (i = 0; (i | 0) < 1024; i = (i + 8) | 0) {
      // bit reversal
      x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 7; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {

        tmpReal = +(data[i >> 3]);
        data[i >> 3] = +(data[j >> 3]);
        data[j >> 3] = +(tmpReal);

        tmpImag = +(data[((i + 1024) | 0) >> 3]);
        data[((i + 1024) | 0) >> 3] = +(data[((j + 1024) | 0) >> 3]);
        data[((j + 1024) | 0) >> 3] = +(tmpImag);
      }
    }

    step = 512;
    half = 8;
    for (width = 16; (width | 0) <= 1024; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 1024; i = (i + width) | 0) {
        k = 2048;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 8) | 0) {
          jh = (j + half) | 0;

          realj = +(data[j >> 3]);
          imagj = +(data[(j + 1024) >> 3]);

          realjh = +(data[jh >> 3]);
          imagjh = +(data[(jh + 1024) >> 3]);

          sink = +(data[k >> 3]);
          sinkNq = +(data[(k + 256) >> 3]);

          // complex multiplication
          tmpReal = +(
            +(
              +(imagjh) *
              +(sink)
            )
            +
            +(
              +(realjh) *
              +(sinkNq)
            )
          );
          tmpImag = +(
            +(
              +(imagjh) *
              +(sinkNq)
            )
            -
            +(
              +(realjh) *
              +(sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 3] = +(realj - tmpReal);
          data[((jh + 1024) | 0) >> 3] = +(imagj - tmpImag);
          data[j >> 3] = +(realj + tmpReal);
          data[((j + 1024) | 0) >> 3] = +(imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f64_256_asm = function (stdlib, foreign, buffer) {
  'use asm';

  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.02454369260617026;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 4096,
      s1 = 5120,
      s2 = 5120,
      s3 = 6144,
      s4 = 6144;

    data[512] = 0.0;
    data[576] = 1.0;
    data[640] = 0.0;
    data[704] = -1.0;
    data[768] = 0.0;

    for (i = 1; (i | 0) < 64; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = +(tmp);
      data[s1 >> 3] = +(tmp);
      data[s4 >> 3] = +(tmp);
      data[s2 >> 3] = +(-tmp);
      data[s3 >> 3] = +(-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = 0.0,
      sinkNq = 0.0,
      realj = 0.0,
      imagj = 0.0,
      realjh = 0.0,
      imagjh = 0.0,
      tmpReal = 0.0,
      tmpImag = 0.0;

    // element permutation
    for (i = 0; (i | 0) < 2048; i = (i + 8) | 0) {
      // bit reversal
      x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 8; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {

        tmpReal = +(data[i >> 3]);
        data[i >> 3] = +(data[j >> 3]);
        data[j >> 3] = +(tmpReal);

        tmpImag = +(data[((i + 2048) | 0) >> 3]);
        data[((i + 2048) | 0) >> 3] = +(data[((j + 2048) | 0) >> 3]);
        data[((j + 2048) | 0) >> 3] = +(tmpImag);
      }
    }

    step = 1024;
    half = 8;
    for (width = 16; (width | 0) <= 2048; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 2048; i = (i + width) | 0) {
        k = 4096;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 8) | 0) {
          jh = (j + half) | 0;

          realj = +(data[j >> 3]);
          imagj = +(data[(j + 2048) >> 3]);

          realjh = +(data[jh >> 3]);
          imagjh = +(data[(jh + 2048) >> 3]);

          sink = +(data[k >> 3]);
          sinkNq = +(data[(k + 512) >> 3]);

          // complex multiplication
          tmpReal = +(
            +(
              +(imagjh) *
              +(sink)
            )
            +
            +(
              +(realjh) *
              +(sinkNq)
            )
          );
          tmpImag = +(
            +(
              +(imagjh) *
              +(sinkNq)
            )
            -
            +(
              +(realjh) *
              +(sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 3] = +(realj - tmpReal);
          data[((jh + 2048) | 0) >> 3] = +(imagj - tmpImag);
          data[j >> 3] = +(realj + tmpReal);
          data[((j + 2048) | 0) >> 3] = +(imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f64_512_asm = function (stdlib, foreign, buffer) {
  'use asm';

  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.01227184630308513;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 8192,
      s1 = 10240,
      s2 = 10240,
      s3 = 12288,
      s4 = 12288;

    data[1024] = 0.0;
    data[1152] = 1.0;
    data[1280] = 0.0;
    data[1408] = -1.0;
    data[1536] = 0.0;

    for (i = 1; (i | 0) < 128; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = +(tmp);
      data[s1 >> 3] = +(tmp);
      data[s4 >> 3] = +(tmp);
      data[s2 >> 3] = +(-tmp);
      data[s3 >> 3] = +(-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = 0.0,
      sinkNq = 0.0,
      realj = 0.0,
      imagj = 0.0,
      realjh = 0.0,
      imagjh = 0.0,
      tmpReal = 0.0,
      tmpImag = 0.0;

    // element permutation
    for (i = 0; (i | 0) < 4096; i = (i + 8) | 0) {
      // bit reversal
      x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 9; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {

        tmpReal = +(data[i >> 3]);
        data[i >> 3] = +(data[j >> 3]);
        data[j >> 3] = +(tmpReal);

        tmpImag = +(data[((i + 4096) | 0) >> 3]);
        data[((i + 4096) | 0) >> 3] = +(data[((j + 4096) | 0) >> 3]);
        data[((j + 4096) | 0) >> 3] = +(tmpImag);
      }
    }

    step = 2048;
    half = 8;
    for (width = 16; (width | 0) <= 4096; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 4096; i = (i + width) | 0) {
        k = 8192;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 8) | 0) {
          jh = (j + half) | 0;

          realj = +(data[j >> 3]);
          imagj = +(data[(j + 4096) >> 3]);

          realjh = +(data[jh >> 3]);
          imagjh = +(data[(jh + 4096) >> 3]);

          sink = +(data[k >> 3]);
          sinkNq = +(data[(k + 1024) >> 3]);

          // complex multiplication
          tmpReal = +(
            +(
              +(imagjh) *
              +(sink)
            )
            +
            +(
              +(realjh) *
              +(sinkNq)
            )
          );
          tmpImag = +(
            +(
              +(imagjh) *
              +(sinkNq)
            )
            -
            +(
              +(realjh) *
              +(sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 3] = +(realj - tmpReal);
          data[((jh + 4096) | 0) >> 3] = +(imagj - tmpImag);
          data[j >> 3] = +(realj + tmpReal);
          data[((j + 4096) | 0) >> 3] = +(imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f64_1024_asm = function (stdlib, foreign, buffer) {
  'use asm';

  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.006135923151542565;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 16384,
      s1 = 20480,
      s2 = 20480,
      s3 = 24576,
      s4 = 24576;

    data[2048] = 0.0;
    data[2304] = 1.0;
    data[2560] = 0.0;
    data[2816] = -1.0;
    data[3072] = 0.0;

    for (i = 1; (i | 0) < 256; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = +(tmp);
      data[s1 >> 3] = +(tmp);
      data[s4 >> 3] = +(tmp);
      data[s2 >> 3] = +(-tmp);
      data[s3 >> 3] = +(-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = 0.0,
      sinkNq = 0.0,
      realj = 0.0,
      imagj = 0.0,
      realjh = 0.0,
      imagjh = 0.0,
      tmpReal = 0.0,
      tmpImag = 0.0;

    // element permutation
    for (i = 0; (i | 0) < 8192; i = (i + 8) | 0) {
      // bit reversal
      x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 10; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {

        tmpReal = +(data[i >> 3]);
        data[i >> 3] = +(data[j >> 3]);
        data[j >> 3] = +(tmpReal);

        tmpImag = +(data[((i + 8192) | 0) >> 3]);
        data[((i + 8192) | 0) >> 3] = +(data[((j + 8192) | 0) >> 3]);
        data[((j + 8192) | 0) >> 3] = +(tmpImag);
      }
    }

    step = 4096;
    half = 8;
    for (width = 16; (width | 0) <= 8192; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 8192; i = (i + width) | 0) {
        k = 16384;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 8) | 0) {
          jh = (j + half) | 0;

          realj = +(data[j >> 3]);
          imagj = +(data[(j + 8192) >> 3]);

          realjh = +(data[jh >> 3]);
          imagjh = +(data[(jh + 8192) >> 3]);

          sink = +(data[k >> 3]);
          sinkNq = +(data[(k + 2048) >> 3]);

          // complex multiplication
          tmpReal = +(
            +(
              +(imagjh) *
              +(sink)
            )
            +
            +(
              +(realjh) *
              +(sinkNq)
            )
          );
          tmpImag = +(
            +(
              +(imagjh) *
              +(sinkNq)
            )
            -
            +(
              +(realjh) *
              +(sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 3] = +(realj - tmpReal);
          data[((jh + 8192) | 0) >> 3] = +(imagj - tmpImag);
          data[j >> 3] = +(realj + tmpReal);
          data[((j + 8192) | 0) >> 3] = +(imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f64_2048_asm = function (stdlib, foreign, buffer) {
  'use asm';

  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.0030679615757712823;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 32768,
      s1 = 40960,
      s2 = 40960,
      s3 = 49152,
      s4 = 49152;

    data[4096] = 0.0;
    data[4608] = 1.0;
    data[5120] = 0.0;
    data[5632] = -1.0;
    data[6144] = 0.0;

    for (i = 1; (i | 0) < 512; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = +(tmp);
      data[s1 >> 3] = +(tmp);
      data[s4 >> 3] = +(tmp);
      data[s2 >> 3] = +(-tmp);
      data[s3 >> 3] = +(-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = 0.0,
      sinkNq = 0.0,
      realj = 0.0,
      imagj = 0.0,
      realjh = 0.0,
      imagjh = 0.0,
      tmpReal = 0.0,
      tmpImag = 0.0;

    // element permutation
    for (i = 0; (i | 0) < 16384; i = (i + 8) | 0) {
      // bit reversal
      x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 11; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {

        tmpReal = +(data[i >> 3]);
        data[i >> 3] = +(data[j >> 3]);
        data[j >> 3] = +(tmpReal);

        tmpImag = +(data[((i + 16384) | 0) >> 3]);
        data[((i + 16384) | 0) >> 3] = +(data[((j + 16384) | 0) >> 3]);
        data[((j + 16384) | 0) >> 3] = +(tmpImag);
      }
    }

    step = 8192;
    half = 8;
    for (width = 16; (width | 0) <= 16384; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 16384; i = (i + width) | 0) {
        k = 32768;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 8) | 0) {
          jh = (j + half) | 0;

          realj = +(data[j >> 3]);
          imagj = +(data[(j + 16384) >> 3]);

          realjh = +(data[jh >> 3]);
          imagjh = +(data[(jh + 16384) >> 3]);

          sink = +(data[k >> 3]);
          sinkNq = +(data[(k + 4096) >> 3]);

          // complex multiplication
          tmpReal = +(
            +(
              +(imagjh) *
              +(sink)
            )
            +
            +(
              +(realjh) *
              +(sinkNq)
            )
          );
          tmpImag = +(
            +(
              +(imagjh) *
              +(sinkNq)
            )
            -
            +(
              +(realjh) *
              +(sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 3] = +(realj - tmpReal);
          data[((jh + 16384) | 0) >> 3] = +(imagj - tmpImag);
          data[j >> 3] = +(realj + tmpReal);
          data[((j + 16384) | 0) >> 3] = +(imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f64_4096_asm = function (stdlib, foreign, buffer) {
  'use asm';

  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.0015339807878856412;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 65536,
      s1 = 81920,
      s2 = 81920,
      s3 = 98304,
      s4 = 98304;

    data[8192] = 0.0;
    data[9216] = 1.0;
    data[10240] = 0.0;
    data[11264] = -1.0;
    data[12288] = 0.0;

    for (i = 1; (i | 0) < 1024; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = +(tmp);
      data[s1 >> 3] = +(tmp);
      data[s4 >> 3] = +(tmp);
      data[s2 >> 3] = +(-tmp);
      data[s3 >> 3] = +(-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = 0.0,
      sinkNq = 0.0,
      realj = 0.0,
      imagj = 0.0,
      realjh = 0.0,
      imagjh = 0.0,
      tmpReal = 0.0,
      tmpImag = 0.0;

    // element permutation
    for (i = 0; (i | 0) < 32768; i = (i + 8) | 0) {
      // bit reversal
      x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 12; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {

        tmpReal = +(data[i >> 3]);
        data[i >> 3] = +(data[j >> 3]);
        data[j >> 3] = +(tmpReal);

        tmpImag = +(data[((i + 32768) | 0) >> 3]);
        data[((i + 32768) | 0) >> 3] = +(data[((j + 32768) | 0) >> 3]);
        data[((j + 32768) | 0) >> 3] = +(tmpImag);
      }
    }

    step = 16384;
    half = 8;
    for (width = 16; (width | 0) <= 32768; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 32768; i = (i + width) | 0) {
        k = 65536;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 8) | 0) {
          jh = (j + half) | 0;

          realj = +(data[j >> 3]);
          imagj = +(data[(j + 32768) >> 3]);

          realjh = +(data[jh >> 3]);
          imagjh = +(data[(jh + 32768) >> 3]);

          sink = +(data[k >> 3]);
          sinkNq = +(data[(k + 8192) >> 3]);

          // complex multiplication
          tmpReal = +(
            +(
              +(imagjh) *
              +(sink)
            )
            +
            +(
              +(realjh) *
              +(sinkNq)
            )
          );
          tmpImag = +(
            +(
              +(imagjh) *
              +(sinkNq)
            )
            -
            +(
              +(realjh) *
              +(sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 3] = +(realj - tmpReal);
          data[((jh + 32768) | 0) >> 3] = +(imagj - tmpImag);
          data[j >> 3] = +(realj + tmpReal);
          data[((j + 32768) | 0) >> 3] = +(imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f64_8192_asm = function (stdlib, foreign, buffer) {
  'use asm';

  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.0007669903939428206;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 131072,
      s1 = 163840,
      s2 = 163840,
      s3 = 196608,
      s4 = 196608;

    data[16384] = 0.0;
    data[18432] = 1.0;
    data[20480] = 0.0;
    data[22528] = -1.0;
    data[24576] = 0.0;

    for (i = 1; (i | 0) < 2048; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = +(tmp);
      data[s1 >> 3] = +(tmp);
      data[s4 >> 3] = +(tmp);
      data[s2 >> 3] = +(-tmp);
      data[s3 >> 3] = +(-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = 0.0,
      sinkNq = 0.0,
      realj = 0.0,
      imagj = 0.0,
      realjh = 0.0,
      imagjh = 0.0,
      tmpReal = 0.0,
      tmpImag = 0.0;

    // element permutation
    for (i = 0; (i | 0) < 65536; i = (i + 8) | 0) {
      // bit reversal
      x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 13; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {

        tmpReal = +(data[i >> 3]);
        data[i >> 3] = +(data[j >> 3]);
        data[j >> 3] = +(tmpReal);

        tmpImag = +(data[((i + 65536) | 0) >> 3]);
        data[((i + 65536) | 0) >> 3] = +(data[((j + 65536) | 0) >> 3]);
        data[((j + 65536) | 0) >> 3] = +(tmpImag);
      }
    }

    step = 32768;
    half = 8;
    for (width = 16; (width | 0) <= 65536; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 65536; i = (i + width) | 0) {
        k = 131072;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 8) | 0) {
          jh = (j + half) | 0;

          realj = +(data[j >> 3]);
          imagj = +(data[(j + 65536) >> 3]);

          realjh = +(data[jh >> 3]);
          imagjh = +(data[(jh + 65536) >> 3]);

          sink = +(data[k >> 3]);
          sinkNq = +(data[(k + 16384) >> 3]);

          // complex multiplication
          tmpReal = +(
            +(
              +(imagjh) *
              +(sink)
            )
            +
            +(
              +(realjh) *
              +(sinkNq)
            )
          );
          tmpImag = +(
            +(
              +(imagjh) *
              +(sinkNq)
            )
            -
            +(
              +(realjh) *
              +(sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 3] = +(realj - tmpReal);
          data[((jh + 65536) | 0) >> 3] = +(imagj - tmpImag);
          data[j >> 3] = +(realj + tmpReal);
          data[((j + 65536) | 0) >> 3] = +(imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f64_16384_asm = function (stdlib, foreign, buffer) {
  'use asm';

  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.0003834951969714103;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 262144,
      s1 = 327680,
      s2 = 327680,
      s3 = 393216,
      s4 = 393216;

    data[32768] = 0.0;
    data[36864] = 1.0;
    data[40960] = 0.0;
    data[45056] = -1.0;
    data[49152] = 0.0;

    for (i = 1; (i | 0) < 4096; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = +(tmp);
      data[s1 >> 3] = +(tmp);
      data[s4 >> 3] = +(tmp);
      data[s2 >> 3] = +(-tmp);
      data[s3 >> 3] = +(-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = 0.0,
      sinkNq = 0.0,
      realj = 0.0,
      imagj = 0.0,
      realjh = 0.0,
      imagjh = 0.0,
      tmpReal = 0.0,
      tmpImag = 0.0;

    // element permutation
    for (i = 0; (i | 0) < 131072; i = (i + 8) | 0) {
      // bit reversal
      x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 14; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {

        tmpReal = +(data[i >> 3]);
        data[i >> 3] = +(data[j >> 3]);
        data[j >> 3] = +(tmpReal);

        tmpImag = +(data[((i + 131072) | 0) >> 3]);
        data[((i + 131072) | 0) >> 3] = +(data[((j + 131072) | 0) >> 3]);
        data[((j + 131072) | 0) >> 3] = +(tmpImag);
      }
    }

    step = 65536;
    half = 8;
    for (width = 16; (width | 0) <= 131072; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 131072; i = (i + width) | 0) {
        k = 262144;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 8) | 0) {
          jh = (j + half) | 0;

          realj = +(data[j >> 3]);
          imagj = +(data[(j + 131072) >> 3]);

          realjh = +(data[jh >> 3]);
          imagjh = +(data[(jh + 131072) >> 3]);

          sink = +(data[k >> 3]);
          sinkNq = +(data[(k + 32768) >> 3]);

          // complex multiplication
          tmpReal = +(
            +(
              +(imagjh) *
              +(sink)
            )
            +
            +(
              +(realjh) *
              +(sinkNq)
            )
          );
          tmpImag = +(
            +(
              +(imagjh) *
              +(sinkNq)
            )
            -
            +(
              +(realjh) *
              +(sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 3] = +(realj - tmpReal);
          data[((jh + 131072) | 0) >> 3] = +(imagj - tmpImag);
          data[j >> 3] = +(realj + tmpReal);
          data[((j + 131072) | 0) >> 3] = +(imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f64_32768_asm = function (stdlib, foreign, buffer) {
  'use asm';

  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.00019174759848570515;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 524288,
      s1 = 655360,
      s2 = 655360,
      s3 = 786432,
      s4 = 786432;

    data[65536] = 0.0;
    data[73728] = 1.0;
    data[81920] = 0.0;
    data[90112] = -1.0;
    data[98304] = 0.0;

    for (i = 1; (i | 0) < 8192; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = +(tmp);
      data[s1 >> 3] = +(tmp);
      data[s4 >> 3] = +(tmp);
      data[s2 >> 3] = +(-tmp);
      data[s3 >> 3] = +(-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = 0.0,
      sinkNq = 0.0,
      realj = 0.0,
      imagj = 0.0,
      realjh = 0.0,
      imagjh = 0.0,
      tmpReal = 0.0,
      tmpImag = 0.0;

    // element permutation
    for (i = 0; (i | 0) < 262144; i = (i + 8) | 0) {
      // bit reversal
      x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 15; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {

        tmpReal = +(data[i >> 3]);
        data[i >> 3] = +(data[j >> 3]);
        data[j >> 3] = +(tmpReal);

        tmpImag = +(data[((i + 262144) | 0) >> 3]);
        data[((i + 262144) | 0) >> 3] = +(data[((j + 262144) | 0) >> 3]);
        data[((j + 262144) | 0) >> 3] = +(tmpImag);
      }
    }

    step = 131072;
    half = 8;
    for (width = 16; (width | 0) <= 262144; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 262144; i = (i + width) | 0) {
        k = 524288;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 8) | 0) {
          jh = (j + half) | 0;

          realj = +(data[j >> 3]);
          imagj = +(data[(j + 262144) >> 3]);

          realjh = +(data[jh >> 3]);
          imagjh = +(data[(jh + 262144) >> 3]);

          sink = +(data[k >> 3]);
          sinkNq = +(data[(k + 65536) >> 3]);

          // complex multiplication
          tmpReal = +(
            +(
              +(imagjh) *
              +(sink)
            )
            +
            +(
              +(realjh) *
              +(sinkNq)
            )
          );
          tmpImag = +(
            +(
              +(imagjh) *
              +(sinkNq)
            )
            -
            +(
              +(realjh) *
              +(sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 3] = +(realj - tmpReal);
          data[((jh + 262144) | 0) >> 3] = +(imagj - tmpImag);
          data[j >> 3] = +(realj + tmpReal);
          data[((j + 262144) | 0) >> 3] = +(imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f64_65536_asm = function (stdlib, foreign, buffer) {
  'use asm';

  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.00009587379924285257;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 1048576,
      s1 = 1310720,
      s2 = 1310720,
      s3 = 1572864,
      s4 = 1572864;

    data[131072] = 0.0;
    data[147456] = 1.0;
    data[163840] = 0.0;
    data[180224] = -1.0;
    data[196608] = 0.0;

    for (i = 1; (i | 0) < 16384; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = +(tmp);
      data[s1 >> 3] = +(tmp);
      data[s4 >> 3] = +(tmp);
      data[s2 >> 3] = +(-tmp);
      data[s3 >> 3] = +(-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = 0.0,
      sinkNq = 0.0,
      realj = 0.0,
      imagj = 0.0,
      realjh = 0.0,
      imagjh = 0.0,
      tmpReal = 0.0,
      tmpImag = 0.0;

    // element permutation
    for (i = 0; (i | 0) < 524288; i = (i + 8) | 0) {
      // bit reversal
      x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 16; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {

        tmpReal = +(data[i >> 3]);
        data[i >> 3] = +(data[j >> 3]);
        data[j >> 3] = +(tmpReal);

        tmpImag = +(data[((i + 524288) | 0) >> 3]);
        data[((i + 524288) | 0) >> 3] = +(data[((j + 524288) | 0) >> 3]);
        data[((j + 524288) | 0) >> 3] = +(tmpImag);
      }
    }

    step = 262144;
    half = 8;
    for (width = 16; (width | 0) <= 524288; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 524288; i = (i + width) | 0) {
        k = 1048576;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 8) | 0) {
          jh = (j + half) | 0;

          realj = +(data[j >> 3]);
          imagj = +(data[(j + 524288) >> 3]);

          realjh = +(data[jh >> 3]);
          imagjh = +(data[(jh + 524288) >> 3]);

          sink = +(data[k >> 3]);
          sinkNq = +(data[(k + 131072) >> 3]);

          // complex multiplication
          tmpReal = +(
            +(
              +(imagjh) *
              +(sink)
            )
            +
            +(
              +(realjh) *
              +(sinkNq)
            )
          );
          tmpImag = +(
            +(
              +(imagjh) *
              +(sinkNq)
            )
            -
            +(
              +(realjh) *
              +(sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 3] = +(realj - tmpReal);
          data[((jh + 524288) | 0) >> 3] = +(imagj - tmpImag);
          data[j >> 3] = +(realj + tmpReal);
          data[((j + 524288) | 0) >> 3] = +(imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f64_131072_asm = function (stdlib, foreign, buffer) {
  'use asm';

  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.000047936899621426287;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 2097152,
      s1 = 2621440,
      s2 = 2621440,
      s3 = 3145728,
      s4 = 3145728;

    data[262144] = 0.0;
    data[294912] = 1.0;
    data[327680] = 0.0;
    data[360448] = -1.0;
    data[393216] = 0.0;

    for (i = 1; (i | 0) < 32768; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = +(tmp);
      data[s1 >> 3] = +(tmp);
      data[s4 >> 3] = +(tmp);
      data[s2 >> 3] = +(-tmp);
      data[s3 >> 3] = +(-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = 0.0,
      sinkNq = 0.0,
      realj = 0.0,
      imagj = 0.0,
      realjh = 0.0,
      imagjh = 0.0,
      tmpReal = 0.0,
      tmpImag = 0.0;

    // element permutation
    for (i = 0; (i | 0) < 1048576; i = (i + 8) | 0) {
      // bit reversal
      x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 17; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {

        tmpReal = +(data[i >> 3]);
        data[i >> 3] = +(data[j >> 3]);
        data[j >> 3] = +(tmpReal);

        tmpImag = +(data[((i + 1048576) | 0) >> 3]);
        data[((i + 1048576) | 0) >> 3] = +(data[((j + 1048576) | 0) >> 3]);
        data[((j + 1048576) | 0) >> 3] = +(tmpImag);
      }
    }

    step = 524288;
    half = 8;
    for (width = 16; (width | 0) <= 1048576; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 1048576; i = (i + width) | 0) {
        k = 2097152;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 8) | 0) {
          jh = (j + half) | 0;

          realj = +(data[j >> 3]);
          imagj = +(data[(j + 1048576) >> 3]);

          realjh = +(data[jh >> 3]);
          imagjh = +(data[(jh + 1048576) >> 3]);

          sink = +(data[k >> 3]);
          sinkNq = +(data[(k + 262144) >> 3]);

          // complex multiplication
          tmpReal = +(
            +(
              +(imagjh) *
              +(sink)
            )
            +
            +(
              +(realjh) *
              +(sinkNq)
            )
          );
          tmpImag = +(
            +(
              +(imagjh) *
              +(sinkNq)
            )
            -
            +(
              +(realjh) *
              +(sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 3] = +(realj - tmpReal);
          data[((jh + 1048576) | 0) >> 3] = +(imagj - tmpImag);
          data[j >> 3] = +(realj + tmpReal);
          data[((j + 1048576) | 0) >> 3] = +(imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f64_262144_asm = function (stdlib, foreign, buffer) {
  'use asm';

  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.000023968449810713143;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 4194304,
      s1 = 5242880,
      s2 = 5242880,
      s3 = 6291456,
      s4 = 6291456;

    data[524288] = 0.0;
    data[589824] = 1.0;
    data[655360] = 0.0;
    data[720896] = -1.0;
    data[786432] = 0.0;

    for (i = 1; (i | 0) < 65536; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = +(tmp);
      data[s1 >> 3] = +(tmp);
      data[s4 >> 3] = +(tmp);
      data[s2 >> 3] = +(-tmp);
      data[s3 >> 3] = +(-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = 0.0,
      sinkNq = 0.0,
      realj = 0.0,
      imagj = 0.0,
      realjh = 0.0,
      imagjh = 0.0,
      tmpReal = 0.0,
      tmpImag = 0.0;

    // element permutation
    for (i = 0; (i | 0) < 2097152; i = (i + 8) | 0) {
      // bit reversal
      x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 18; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {

        tmpReal = +(data[i >> 3]);
        data[i >> 3] = +(data[j >> 3]);
        data[j >> 3] = +(tmpReal);

        tmpImag = +(data[((i + 2097152) | 0) >> 3]);
        data[((i + 2097152) | 0) >> 3] = +(data[((j + 2097152) | 0) >> 3]);
        data[((j + 2097152) | 0) >> 3] = +(tmpImag);
      }
    }

    step = 1048576;
    half = 8;
    for (width = 16; (width | 0) <= 2097152; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 2097152; i = (i + width) | 0) {
        k = 4194304;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 8) | 0) {
          jh = (j + half) | 0;

          realj = +(data[j >> 3]);
          imagj = +(data[(j + 2097152) >> 3]);

          realjh = +(data[jh >> 3]);
          imagjh = +(data[(jh + 2097152) >> 3]);

          sink = +(data[k >> 3]);
          sinkNq = +(data[(k + 524288) >> 3]);

          // complex multiplication
          tmpReal = +(
            +(
              +(imagjh) *
              +(sink)
            )
            +
            +(
              +(realjh) *
              +(sinkNq)
            )
          );
          tmpImag = +(
            +(
              +(imagjh) *
              +(sinkNq)
            )
            -
            +(
              +(realjh) *
              +(sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 3] = +(realj - tmpReal);
          data[((jh + 2097152) | 0) >> 3] = +(imagj - tmpImag);
          data[j >> 3] = +(realj + tmpReal);
          data[((j + 2097152) | 0) >> 3] = +(imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f64_524288_asm = function (stdlib, foreign, buffer) {
  'use asm';

  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.000011984224905356572;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 8388608,
      s1 = 10485760,
      s2 = 10485760,
      s3 = 12582912,
      s4 = 12582912;

    data[1048576] = 0.0;
    data[1179648] = 1.0;
    data[1310720] = 0.0;
    data[1441792] = -1.0;
    data[1572864] = 0.0;

    for (i = 1; (i | 0) < 131072; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = +(tmp);
      data[s1 >> 3] = +(tmp);
      data[s4 >> 3] = +(tmp);
      data[s2 >> 3] = +(-tmp);
      data[s3 >> 3] = +(-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = 0.0,
      sinkNq = 0.0,
      realj = 0.0,
      imagj = 0.0,
      realjh = 0.0,
      imagjh = 0.0,
      tmpReal = 0.0,
      tmpImag = 0.0;

    // element permutation
    for (i = 0; (i | 0) < 4194304; i = (i + 8) | 0) {
      // bit reversal
      x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 19; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {

        tmpReal = +(data[i >> 3]);
        data[i >> 3] = +(data[j >> 3]);
        data[j >> 3] = +(tmpReal);

        tmpImag = +(data[((i + 4194304) | 0) >> 3]);
        data[((i + 4194304) | 0) >> 3] = +(data[((j + 4194304) | 0) >> 3]);
        data[((j + 4194304) | 0) >> 3] = +(tmpImag);
      }
    }

    step = 2097152;
    half = 8;
    for (width = 16; (width | 0) <= 4194304; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 4194304; i = (i + width) | 0) {
        k = 8388608;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 8) | 0) {
          jh = (j + half) | 0;

          realj = +(data[j >> 3]);
          imagj = +(data[(j + 4194304) >> 3]);

          realjh = +(data[jh >> 3]);
          imagjh = +(data[(jh + 4194304) >> 3]);

          sink = +(data[k >> 3]);
          sinkNq = +(data[(k + 1048576) >> 3]);

          // complex multiplication
          tmpReal = +(
            +(
              +(imagjh) *
              +(sink)
            )
            +
            +(
              +(realjh) *
              +(sinkNq)
            )
          );
          tmpImag = +(
            +(
              +(imagjh) *
              +(sinkNq)
            )
            -
            +(
              +(realjh) *
              +(sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 3] = +(realj - tmpReal);
          data[((jh + 4194304) | 0) >> 3] = +(imagj - tmpImag);
          data[j >> 3] = +(realj + tmpReal);
          data[((j + 4194304) | 0) >> 3] = +(imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f64_1048576_asm = function (stdlib, foreign, buffer) {
  'use asm';

  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.000005992112452678286;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 16777216,
      s1 = 20971520,
      s2 = 20971520,
      s3 = 25165824,
      s4 = 25165824;

    data[2097152] = 0.0;
    data[2359296] = 1.0;
    data[2621440] = 0.0;
    data[2883584] = -1.0;
    data[3145728] = 0.0;

    for (i = 1; (i | 0) < 262144; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = +(tmp);
      data[s1 >> 3] = +(tmp);
      data[s4 >> 3] = +(tmp);
      data[s2 >> 3] = +(-tmp);
      data[s3 >> 3] = +(-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = 0.0,
      sinkNq = 0.0,
      realj = 0.0,
      imagj = 0.0,
      realjh = 0.0,
      imagjh = 0.0,
      tmpReal = 0.0,
      tmpImag = 0.0;

    // element permutation
    for (i = 0; (i | 0) < 8388608; i = (i + 8) | 0) {
      // bit reversal
      x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 20; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {

        tmpReal = +(data[i >> 3]);
        data[i >> 3] = +(data[j >> 3]);
        data[j >> 3] = +(tmpReal);

        tmpImag = +(data[((i + 8388608) | 0) >> 3]);
        data[((i + 8388608) | 0) >> 3] = +(data[((j + 8388608) | 0) >> 3]);
        data[((j + 8388608) | 0) >> 3] = +(tmpImag);
      }
    }

    step = 4194304;
    half = 8;
    for (width = 16; (width | 0) <= 8388608; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 8388608; i = (i + width) | 0) {
        k = 16777216;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 8) | 0) {
          jh = (j + half) | 0;

          realj = +(data[j >> 3]);
          imagj = +(data[(j + 8388608) >> 3]);

          realjh = +(data[jh >> 3]);
          imagjh = +(data[(jh + 8388608) >> 3]);

          sink = +(data[k >> 3]);
          sinkNq = +(data[(k + 2097152) >> 3]);

          // complex multiplication
          tmpReal = +(
            +(
              +(imagjh) *
              +(sink)
            )
            +
            +(
              +(realjh) *
              +(sinkNq)
            )
          );
          tmpImag = +(
            +(
              +(imagjh) *
              +(sinkNq)
            )
            -
            +(
              +(realjh) *
              +(sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 3] = +(realj - tmpReal);
          data[((jh + 8388608) | 0) >> 3] = +(imagj - tmpImag);
          data[j >> 3] = +(realj + tmpReal);
          data[((j + 8388608) | 0) >> 3] = +(imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f32_16_raw = function (stdlib, foreign, buffer) {


  var sin = stdlib.Math.sin,
    fround = stdlib.Math.fround,
    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.39269908169872414;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 128,
      s1 = 160,
      s2 = 160,
      s3 = 192,
      s4 = 192;

    data[32] = 0.0;
    data[36] = 1.0;
    data[40] = 0.0;
    data[44] = -1.0;
    data[48] = 0.0;

    for (i = 1; (i | 0) < 4; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = (tmp);
      data[s1 >> 2] = (tmp);
      data[s4 >> 2] = (tmp);
      data[s2 >> 2] = (-tmp);
      data[s3 >> 2] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = fround(0.0),
      sinkNq = fround(0.0),
      realj = fround(0.0),
      imagj = fround(0.0),
      realjh = fround(0.0),
      imagjh = fround(0.0),
      tmpReal = fround(0.0),
      tmpImag = fround(0.0);

    // element permutation
    for (i = 0; (i | 0) < 64; i = (i + 4) | 0) {
      // bit reversal
      x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 4; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {

        tmpReal = (data[i >> 2]);
        data[i >> 2] = (data[j >> 2]);
        data[j >> 2] = (tmpReal);

        tmpImag = (data[((i + 64) | 0) >> 2]);
        data[((i + 64) | 0) >> 2] = (data[((j + 64) | 0) >> 2]);
        data[((j + 64) | 0) >> 2] = (tmpImag);
      }
    }

    step = 32;
    half = 4;
    for (width = 8; (width | 0) <= 64; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 64; i = (i + width) | 0) {
        k = 128;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 4) | 0) {
          jh = (j + half) | 0;

          realj = (data[j >> 2]);
          imagj = (data[(j + 64) >> 2]);

          realjh = (data[jh >> 2]);
          imagjh = (data[(jh + 64) >> 2]);

          sink = (data[k >> 2]);
          sinkNq = (data[(k + 16) >> 2]);

          // complex multiplication
          tmpReal = (
            (
              (imagjh) *
              (sink)
            )
            +
            (
              (realjh) *
              (sinkNq)
            )
          );
          tmpImag = (
            (
              (imagjh) *
              (sinkNq)
            )
            -
            (
              (realjh) *
              (sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 2] = (realj - tmpReal);
          data[((jh + 64) | 0) >> 2] = (imagj - tmpImag);
          data[j >> 2] = (realj + tmpReal);
          data[((j + 64) | 0) >> 2] = (imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f32_32_raw = function (stdlib, foreign, buffer) {


  var sin = stdlib.Math.sin,
    fround = stdlib.Math.fround,
    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.19634954084936207;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 256,
      s1 = 320,
      s2 = 320,
      s3 = 384,
      s4 = 384;

    data[64] = 0.0;
    data[72] = 1.0;
    data[80] = 0.0;
    data[88] = -1.0;
    data[96] = 0.0;

    for (i = 1; (i | 0) < 8; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = (tmp);
      data[s1 >> 2] = (tmp);
      data[s4 >> 2] = (tmp);
      data[s2 >> 2] = (-tmp);
      data[s3 >> 2] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = fround(0.0),
      sinkNq = fround(0.0),
      realj = fround(0.0),
      imagj = fround(0.0),
      realjh = fround(0.0),
      imagjh = fround(0.0),
      tmpReal = fround(0.0),
      tmpImag = fround(0.0);

    // element permutation
    for (i = 0; (i | 0) < 128; i = (i + 4) | 0) {
      // bit reversal
      x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 5; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {

        tmpReal = (data[i >> 2]);
        data[i >> 2] = (data[j >> 2]);
        data[j >> 2] = (tmpReal);

        tmpImag = (data[((i + 128) | 0) >> 2]);
        data[((i + 128) | 0) >> 2] = (data[((j + 128) | 0) >> 2]);
        data[((j + 128) | 0) >> 2] = (tmpImag);
      }
    }

    step = 64;
    half = 4;
    for (width = 8; (width | 0) <= 128; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 128; i = (i + width) | 0) {
        k = 256;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 4) | 0) {
          jh = (j + half) | 0;

          realj = (data[j >> 2]);
          imagj = (data[(j + 128) >> 2]);

          realjh = (data[jh >> 2]);
          imagjh = (data[(jh + 128) >> 2]);

          sink = (data[k >> 2]);
          sinkNq = (data[(k + 32) >> 2]);

          // complex multiplication
          tmpReal = (
            (
              (imagjh) *
              (sink)
            )
            +
            (
              (realjh) *
              (sinkNq)
            )
          );
          tmpImag = (
            (
              (imagjh) *
              (sinkNq)
            )
            -
            (
              (realjh) *
              (sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 2] = (realj - tmpReal);
          data[((jh + 128) | 0) >> 2] = (imagj - tmpImag);
          data[j >> 2] = (realj + tmpReal);
          data[((j + 128) | 0) >> 2] = (imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f32_64_raw = function (stdlib, foreign, buffer) {


  var sin = stdlib.Math.sin,
    fround = stdlib.Math.fround,
    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.09817477042468103;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 512,
      s1 = 640,
      s2 = 640,
      s3 = 768,
      s4 = 768;

    data[128] = 0.0;
    data[144] = 1.0;
    data[160] = 0.0;
    data[176] = -1.0;
    data[192] = 0.0;

    for (i = 1; (i | 0) < 16; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = (tmp);
      data[s1 >> 2] = (tmp);
      data[s4 >> 2] = (tmp);
      data[s2 >> 2] = (-tmp);
      data[s3 >> 2] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = fround(0.0),
      sinkNq = fround(0.0),
      realj = fround(0.0),
      imagj = fround(0.0),
      realjh = fround(0.0),
      imagjh = fround(0.0),
      tmpReal = fround(0.0),
      tmpImag = fround(0.0);

    // element permutation
    for (i = 0; (i | 0) < 256; i = (i + 4) | 0) {
      // bit reversal
      x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 6; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {

        tmpReal = (data[i >> 2]);
        data[i >> 2] = (data[j >> 2]);
        data[j >> 2] = (tmpReal);

        tmpImag = (data[((i + 256) | 0) >> 2]);
        data[((i + 256) | 0) >> 2] = (data[((j + 256) | 0) >> 2]);
        data[((j + 256) | 0) >> 2] = (tmpImag);
      }
    }

    step = 128;
    half = 4;
    for (width = 8; (width | 0) <= 256; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 256; i = (i + width) | 0) {
        k = 512;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 4) | 0) {
          jh = (j + half) | 0;

          realj = (data[j >> 2]);
          imagj = (data[(j + 256) >> 2]);

          realjh = (data[jh >> 2]);
          imagjh = (data[(jh + 256) >> 2]);

          sink = (data[k >> 2]);
          sinkNq = (data[(k + 64) >> 2]);

          // complex multiplication
          tmpReal = (
            (
              (imagjh) *
              (sink)
            )
            +
            (
              (realjh) *
              (sinkNq)
            )
          );
          tmpImag = (
            (
              (imagjh) *
              (sinkNq)
            )
            -
            (
              (realjh) *
              (sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 2] = (realj - tmpReal);
          data[((jh + 256) | 0) >> 2] = (imagj - tmpImag);
          data[j >> 2] = (realj + tmpReal);
          data[((j + 256) | 0) >> 2] = (imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f32_128_raw = function (stdlib, foreign, buffer) {


  var sin = stdlib.Math.sin,
    fround = stdlib.Math.fround,
    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.04908738521234052;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 1024,
      s1 = 1280,
      s2 = 1280,
      s3 = 1536,
      s4 = 1536;

    data[256] = 0.0;
    data[288] = 1.0;
    data[320] = 0.0;
    data[352] = -1.0;
    data[384] = 0.0;

    for (i = 1; (i | 0) < 32; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = (tmp);
      data[s1 >> 2] = (tmp);
      data[s4 >> 2] = (tmp);
      data[s2 >> 2] = (-tmp);
      data[s3 >> 2] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = fround(0.0),
      sinkNq = fround(0.0),
      realj = fround(0.0),
      imagj = fround(0.0),
      realjh = fround(0.0),
      imagjh = fround(0.0),
      tmpReal = fround(0.0),
      tmpImag = fround(0.0);

    // element permutation
    for (i = 0; (i | 0) < 512; i = (i + 4) | 0) {
      // bit reversal
      x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 7; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {

        tmpReal = (data[i >> 2]);
        data[i >> 2] = (data[j >> 2]);
        data[j >> 2] = (tmpReal);

        tmpImag = (data[((i + 512) | 0) >> 2]);
        data[((i + 512) | 0) >> 2] = (data[((j + 512) | 0) >> 2]);
        data[((j + 512) | 0) >> 2] = (tmpImag);
      }
    }

    step = 256;
    half = 4;
    for (width = 8; (width | 0) <= 512; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 512; i = (i + width) | 0) {
        k = 1024;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 4) | 0) {
          jh = (j + half) | 0;

          realj = (data[j >> 2]);
          imagj = (data[(j + 512) >> 2]);

          realjh = (data[jh >> 2]);
          imagjh = (data[(jh + 512) >> 2]);

          sink = (data[k >> 2]);
          sinkNq = (data[(k + 128) >> 2]);

          // complex multiplication
          tmpReal = (
            (
              (imagjh) *
              (sink)
            )
            +
            (
              (realjh) *
              (sinkNq)
            )
          );
          tmpImag = (
            (
              (imagjh) *
              (sinkNq)
            )
            -
            (
              (realjh) *
              (sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 2] = (realj - tmpReal);
          data[((jh + 512) | 0) >> 2] = (imagj - tmpImag);
          data[j >> 2] = (realj + tmpReal);
          data[((j + 512) | 0) >> 2] = (imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f32_256_raw = function (stdlib, foreign, buffer) {


  var sin = stdlib.Math.sin,
    fround = stdlib.Math.fround,
    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.02454369260617026;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 2048,
      s1 = 2560,
      s2 = 2560,
      s3 = 3072,
      s4 = 3072;

    data[512] = 0.0;
    data[576] = 1.0;
    data[640] = 0.0;
    data[704] = -1.0;
    data[768] = 0.0;

    for (i = 1; (i | 0) < 64; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = (tmp);
      data[s1 >> 2] = (tmp);
      data[s4 >> 2] = (tmp);
      data[s2 >> 2] = (-tmp);
      data[s3 >> 2] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = fround(0.0),
      sinkNq = fround(0.0),
      realj = fround(0.0),
      imagj = fround(0.0),
      realjh = fround(0.0),
      imagjh = fround(0.0),
      tmpReal = fround(0.0),
      tmpImag = fround(0.0);

    // element permutation
    for (i = 0; (i | 0) < 1024; i = (i + 4) | 0) {
      // bit reversal
      x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 8; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {

        tmpReal = (data[i >> 2]);
        data[i >> 2] = (data[j >> 2]);
        data[j >> 2] = (tmpReal);

        tmpImag = (data[((i + 1024) | 0) >> 2]);
        data[((i + 1024) | 0) >> 2] = (data[((j + 1024) | 0) >> 2]);
        data[((j + 1024) | 0) >> 2] = (tmpImag);
      }
    }

    step = 512;
    half = 4;
    for (width = 8; (width | 0) <= 1024; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 1024; i = (i + width) | 0) {
        k = 2048;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 4) | 0) {
          jh = (j + half) | 0;

          realj = (data[j >> 2]);
          imagj = (data[(j + 1024) >> 2]);

          realjh = (data[jh >> 2]);
          imagjh = (data[(jh + 1024) >> 2]);

          sink = (data[k >> 2]);
          sinkNq = (data[(k + 256) >> 2]);

          // complex multiplication
          tmpReal = (
            (
              (imagjh) *
              (sink)
            )
            +
            (
              (realjh) *
              (sinkNq)
            )
          );
          tmpImag = (
            (
              (imagjh) *
              (sinkNq)
            )
            -
            (
              (realjh) *
              (sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 2] = (realj - tmpReal);
          data[((jh + 1024) | 0) >> 2] = (imagj - tmpImag);
          data[j >> 2] = (realj + tmpReal);
          data[((j + 1024) | 0) >> 2] = (imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f32_512_raw = function (stdlib, foreign, buffer) {


  var sin = stdlib.Math.sin,
    fround = stdlib.Math.fround,
    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.01227184630308513;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 4096,
      s1 = 5120,
      s2 = 5120,
      s3 = 6144,
      s4 = 6144;

    data[1024] = 0.0;
    data[1152] = 1.0;
    data[1280] = 0.0;
    data[1408] = -1.0;
    data[1536] = 0.0;

    for (i = 1; (i | 0) < 128; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = (tmp);
      data[s1 >> 2] = (tmp);
      data[s4 >> 2] = (tmp);
      data[s2 >> 2] = (-tmp);
      data[s3 >> 2] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = fround(0.0),
      sinkNq = fround(0.0),
      realj = fround(0.0),
      imagj = fround(0.0),
      realjh = fround(0.0),
      imagjh = fround(0.0),
      tmpReal = fround(0.0),
      tmpImag = fround(0.0);

    // element permutation
    for (i = 0; (i | 0) < 2048; i = (i + 4) | 0) {
      // bit reversal
      x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 9; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {

        tmpReal = (data[i >> 2]);
        data[i >> 2] = (data[j >> 2]);
        data[j >> 2] = (tmpReal);

        tmpImag = (data[((i + 2048) | 0) >> 2]);
        data[((i + 2048) | 0) >> 2] = (data[((j + 2048) | 0) >> 2]);
        data[((j + 2048) | 0) >> 2] = (tmpImag);
      }
    }

    step = 1024;
    half = 4;
    for (width = 8; (width | 0) <= 2048; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 2048; i = (i + width) | 0) {
        k = 4096;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 4) | 0) {
          jh = (j + half) | 0;

          realj = (data[j >> 2]);
          imagj = (data[(j + 2048) >> 2]);

          realjh = (data[jh >> 2]);
          imagjh = (data[(jh + 2048) >> 2]);

          sink = (data[k >> 2]);
          sinkNq = (data[(k + 512) >> 2]);

          // complex multiplication
          tmpReal = (
            (
              (imagjh) *
              (sink)
            )
            +
            (
              (realjh) *
              (sinkNq)
            )
          );
          tmpImag = (
            (
              (imagjh) *
              (sinkNq)
            )
            -
            (
              (realjh) *
              (sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 2] = (realj - tmpReal);
          data[((jh + 2048) | 0) >> 2] = (imagj - tmpImag);
          data[j >> 2] = (realj + tmpReal);
          data[((j + 2048) | 0) >> 2] = (imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f32_1024_raw = function (stdlib, foreign, buffer) {


  var sin = stdlib.Math.sin,
    fround = stdlib.Math.fround,
    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.006135923151542565;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 8192,
      s1 = 10240,
      s2 = 10240,
      s3 = 12288,
      s4 = 12288;

    data[2048] = 0.0;
    data[2304] = 1.0;
    data[2560] = 0.0;
    data[2816] = -1.0;
    data[3072] = 0.0;

    for (i = 1; (i | 0) < 256; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = (tmp);
      data[s1 >> 2] = (tmp);
      data[s4 >> 2] = (tmp);
      data[s2 >> 2] = (-tmp);
      data[s3 >> 2] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = fround(0.0),
      sinkNq = fround(0.0),
      realj = fround(0.0),
      imagj = fround(0.0),
      realjh = fround(0.0),
      imagjh = fround(0.0),
      tmpReal = fround(0.0),
      tmpImag = fround(0.0);

    // element permutation
    for (i = 0; (i | 0) < 4096; i = (i + 4) | 0) {
      // bit reversal
      x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 10; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {

        tmpReal = (data[i >> 2]);
        data[i >> 2] = (data[j >> 2]);
        data[j >> 2] = (tmpReal);

        tmpImag = (data[((i + 4096) | 0) >> 2]);
        data[((i + 4096) | 0) >> 2] = (data[((j + 4096) | 0) >> 2]);
        data[((j + 4096) | 0) >> 2] = (tmpImag);
      }
    }

    step = 2048;
    half = 4;
    for (width = 8; (width | 0) <= 4096; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 4096; i = (i + width) | 0) {
        k = 8192;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 4) | 0) {
          jh = (j + half) | 0;

          realj = (data[j >> 2]);
          imagj = (data[(j + 4096) >> 2]);

          realjh = (data[jh >> 2]);
          imagjh = (data[(jh + 4096) >> 2]);

          sink = (data[k >> 2]);
          sinkNq = (data[(k + 1024) >> 2]);

          // complex multiplication
          tmpReal = (
            (
              (imagjh) *
              (sink)
            )
            +
            (
              (realjh) *
              (sinkNq)
            )
          );
          tmpImag = (
            (
              (imagjh) *
              (sinkNq)
            )
            -
            (
              (realjh) *
              (sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 2] = (realj - tmpReal);
          data[((jh + 4096) | 0) >> 2] = (imagj - tmpImag);
          data[j >> 2] = (realj + tmpReal);
          data[((j + 4096) | 0) >> 2] = (imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f32_2048_raw = function (stdlib, foreign, buffer) {


  var sin = stdlib.Math.sin,
    fround = stdlib.Math.fround,
    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.0030679615757712823;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 16384,
      s1 = 20480,
      s2 = 20480,
      s3 = 24576,
      s4 = 24576;

    data[4096] = 0.0;
    data[4608] = 1.0;
    data[5120] = 0.0;
    data[5632] = -1.0;
    data[6144] = 0.0;

    for (i = 1; (i | 0) < 512; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = (tmp);
      data[s1 >> 2] = (tmp);
      data[s4 >> 2] = (tmp);
      data[s2 >> 2] = (-tmp);
      data[s3 >> 2] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = fround(0.0),
      sinkNq = fround(0.0),
      realj = fround(0.0),
      imagj = fround(0.0),
      realjh = fround(0.0),
      imagjh = fround(0.0),
      tmpReal = fround(0.0),
      tmpImag = fround(0.0);

    // element permutation
    for (i = 0; (i | 0) < 8192; i = (i + 4) | 0) {
      // bit reversal
      x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 11; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {

        tmpReal = (data[i >> 2]);
        data[i >> 2] = (data[j >> 2]);
        data[j >> 2] = (tmpReal);

        tmpImag = (data[((i + 8192) | 0) >> 2]);
        data[((i + 8192) | 0) >> 2] = (data[((j + 8192) | 0) >> 2]);
        data[((j + 8192) | 0) >> 2] = (tmpImag);
      }
    }

    step = 4096;
    half = 4;
    for (width = 8; (width | 0) <= 8192; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 8192; i = (i + width) | 0) {
        k = 16384;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 4) | 0) {
          jh = (j + half) | 0;

          realj = (data[j >> 2]);
          imagj = (data[(j + 8192) >> 2]);

          realjh = (data[jh >> 2]);
          imagjh = (data[(jh + 8192) >> 2]);

          sink = (data[k >> 2]);
          sinkNq = (data[(k + 2048) >> 2]);

          // complex multiplication
          tmpReal = (
            (
              (imagjh) *
              (sink)
            )
            +
            (
              (realjh) *
              (sinkNq)
            )
          );
          tmpImag = (
            (
              (imagjh) *
              (sinkNq)
            )
            -
            (
              (realjh) *
              (sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 2] = (realj - tmpReal);
          data[((jh + 8192) | 0) >> 2] = (imagj - tmpImag);
          data[j >> 2] = (realj + tmpReal);
          data[((j + 8192) | 0) >> 2] = (imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f32_4096_raw = function (stdlib, foreign, buffer) {


  var sin = stdlib.Math.sin,
    fround = stdlib.Math.fround,
    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.0015339807878856412;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 32768,
      s1 = 40960,
      s2 = 40960,
      s3 = 49152,
      s4 = 49152;

    data[8192] = 0.0;
    data[9216] = 1.0;
    data[10240] = 0.0;
    data[11264] = -1.0;
    data[12288] = 0.0;

    for (i = 1; (i | 0) < 1024; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = (tmp);
      data[s1 >> 2] = (tmp);
      data[s4 >> 2] = (tmp);
      data[s2 >> 2] = (-tmp);
      data[s3 >> 2] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = fround(0.0),
      sinkNq = fround(0.0),
      realj = fround(0.0),
      imagj = fround(0.0),
      realjh = fround(0.0),
      imagjh = fround(0.0),
      tmpReal = fround(0.0),
      tmpImag = fround(0.0);

    // element permutation
    for (i = 0; (i | 0) < 16384; i = (i + 4) | 0) {
      // bit reversal
      x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 12; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {

        tmpReal = (data[i >> 2]);
        data[i >> 2] = (data[j >> 2]);
        data[j >> 2] = (tmpReal);

        tmpImag = (data[((i + 16384) | 0) >> 2]);
        data[((i + 16384) | 0) >> 2] = (data[((j + 16384) | 0) >> 2]);
        data[((j + 16384) | 0) >> 2] = (tmpImag);
      }
    }

    step = 8192;
    half = 4;
    for (width = 8; (width | 0) <= 16384; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 16384; i = (i + width) | 0) {
        k = 32768;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 4) | 0) {
          jh = (j + half) | 0;

          realj = (data[j >> 2]);
          imagj = (data[(j + 16384) >> 2]);

          realjh = (data[jh >> 2]);
          imagjh = (data[(jh + 16384) >> 2]);

          sink = (data[k >> 2]);
          sinkNq = (data[(k + 4096) >> 2]);

          // complex multiplication
          tmpReal = (
            (
              (imagjh) *
              (sink)
            )
            +
            (
              (realjh) *
              (sinkNq)
            )
          );
          tmpImag = (
            (
              (imagjh) *
              (sinkNq)
            )
            -
            (
              (realjh) *
              (sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 2] = (realj - tmpReal);
          data[((jh + 16384) | 0) >> 2] = (imagj - tmpImag);
          data[j >> 2] = (realj + tmpReal);
          data[((j + 16384) | 0) >> 2] = (imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f32_8192_raw = function (stdlib, foreign, buffer) {


  var sin = stdlib.Math.sin,
    fround = stdlib.Math.fround,
    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.0007669903939428206;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 65536,
      s1 = 81920,
      s2 = 81920,
      s3 = 98304,
      s4 = 98304;

    data[16384] = 0.0;
    data[18432] = 1.0;
    data[20480] = 0.0;
    data[22528] = -1.0;
    data[24576] = 0.0;

    for (i = 1; (i | 0) < 2048; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = (tmp);
      data[s1 >> 2] = (tmp);
      data[s4 >> 2] = (tmp);
      data[s2 >> 2] = (-tmp);
      data[s3 >> 2] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = fround(0.0),
      sinkNq = fround(0.0),
      realj = fround(0.0),
      imagj = fround(0.0),
      realjh = fround(0.0),
      imagjh = fround(0.0),
      tmpReal = fround(0.0),
      tmpImag = fround(0.0);

    // element permutation
    for (i = 0; (i | 0) < 32768; i = (i + 4) | 0) {
      // bit reversal
      x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 13; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {

        tmpReal = (data[i >> 2]);
        data[i >> 2] = (data[j >> 2]);
        data[j >> 2] = (tmpReal);

        tmpImag = (data[((i + 32768) | 0) >> 2]);
        data[((i + 32768) | 0) >> 2] = (data[((j + 32768) | 0) >> 2]);
        data[((j + 32768) | 0) >> 2] = (tmpImag);
      }
    }

    step = 16384;
    half = 4;
    for (width = 8; (width | 0) <= 32768; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 32768; i = (i + width) | 0) {
        k = 65536;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 4) | 0) {
          jh = (j + half) | 0;

          realj = (data[j >> 2]);
          imagj = (data[(j + 32768) >> 2]);

          realjh = (data[jh >> 2]);
          imagjh = (data[(jh + 32768) >> 2]);

          sink = (data[k >> 2]);
          sinkNq = (data[(k + 8192) >> 2]);

          // complex multiplication
          tmpReal = (
            (
              (imagjh) *
              (sink)
            )
            +
            (
              (realjh) *
              (sinkNq)
            )
          );
          tmpImag = (
            (
              (imagjh) *
              (sinkNq)
            )
            -
            (
              (realjh) *
              (sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 2] = (realj - tmpReal);
          data[((jh + 32768) | 0) >> 2] = (imagj - tmpImag);
          data[j >> 2] = (realj + tmpReal);
          data[((j + 32768) | 0) >> 2] = (imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f32_16384_raw = function (stdlib, foreign, buffer) {


  var sin = stdlib.Math.sin,
    fround = stdlib.Math.fround,
    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.0003834951969714103;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 131072,
      s1 = 163840,
      s2 = 163840,
      s3 = 196608,
      s4 = 196608;

    data[32768] = 0.0;
    data[36864] = 1.0;
    data[40960] = 0.0;
    data[45056] = -1.0;
    data[49152] = 0.0;

    for (i = 1; (i | 0) < 4096; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = (tmp);
      data[s1 >> 2] = (tmp);
      data[s4 >> 2] = (tmp);
      data[s2 >> 2] = (-tmp);
      data[s3 >> 2] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = fround(0.0),
      sinkNq = fround(0.0),
      realj = fround(0.0),
      imagj = fround(0.0),
      realjh = fround(0.0),
      imagjh = fround(0.0),
      tmpReal = fround(0.0),
      tmpImag = fround(0.0);

    // element permutation
    for (i = 0; (i | 0) < 65536; i = (i + 4) | 0) {
      // bit reversal
      x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 14; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {

        tmpReal = (data[i >> 2]);
        data[i >> 2] = (data[j >> 2]);
        data[j >> 2] = (tmpReal);

        tmpImag = (data[((i + 65536) | 0) >> 2]);
        data[((i + 65536) | 0) >> 2] = (data[((j + 65536) | 0) >> 2]);
        data[((j + 65536) | 0) >> 2] = (tmpImag);
      }
    }

    step = 32768;
    half = 4;
    for (width = 8; (width | 0) <= 65536; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 65536; i = (i + width) | 0) {
        k = 131072;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 4) | 0) {
          jh = (j + half) | 0;

          realj = (data[j >> 2]);
          imagj = (data[(j + 65536) >> 2]);

          realjh = (data[jh >> 2]);
          imagjh = (data[(jh + 65536) >> 2]);

          sink = (data[k >> 2]);
          sinkNq = (data[(k + 16384) >> 2]);

          // complex multiplication
          tmpReal = (
            (
              (imagjh) *
              (sink)
            )
            +
            (
              (realjh) *
              (sinkNq)
            )
          );
          tmpImag = (
            (
              (imagjh) *
              (sinkNq)
            )
            -
            (
              (realjh) *
              (sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 2] = (realj - tmpReal);
          data[((jh + 65536) | 0) >> 2] = (imagj - tmpImag);
          data[j >> 2] = (realj + tmpReal);
          data[((j + 65536) | 0) >> 2] = (imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f32_32768_raw = function (stdlib, foreign, buffer) {


  var sin = stdlib.Math.sin,
    fround = stdlib.Math.fround,
    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.00019174759848570515;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 262144,
      s1 = 327680,
      s2 = 327680,
      s3 = 393216,
      s4 = 393216;

    data[65536] = 0.0;
    data[73728] = 1.0;
    data[81920] = 0.0;
    data[90112] = -1.0;
    data[98304] = 0.0;

    for (i = 1; (i | 0) < 8192; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = (tmp);
      data[s1 >> 2] = (tmp);
      data[s4 >> 2] = (tmp);
      data[s2 >> 2] = (-tmp);
      data[s3 >> 2] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = fround(0.0),
      sinkNq = fround(0.0),
      realj = fround(0.0),
      imagj = fround(0.0),
      realjh = fround(0.0),
      imagjh = fround(0.0),
      tmpReal = fround(0.0),
      tmpImag = fround(0.0);

    // element permutation
    for (i = 0; (i | 0) < 131072; i = (i + 4) | 0) {
      // bit reversal
      x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 15; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {

        tmpReal = (data[i >> 2]);
        data[i >> 2] = (data[j >> 2]);
        data[j >> 2] = (tmpReal);

        tmpImag = (data[((i + 131072) | 0) >> 2]);
        data[((i + 131072) | 0) >> 2] = (data[((j + 131072) | 0) >> 2]);
        data[((j + 131072) | 0) >> 2] = (tmpImag);
      }
    }

    step = 65536;
    half = 4;
    for (width = 8; (width | 0) <= 131072; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 131072; i = (i + width) | 0) {
        k = 262144;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 4) | 0) {
          jh = (j + half) | 0;

          realj = (data[j >> 2]);
          imagj = (data[(j + 131072) >> 2]);

          realjh = (data[jh >> 2]);
          imagjh = (data[(jh + 131072) >> 2]);

          sink = (data[k >> 2]);
          sinkNq = (data[(k + 32768) >> 2]);

          // complex multiplication
          tmpReal = (
            (
              (imagjh) *
              (sink)
            )
            +
            (
              (realjh) *
              (sinkNq)
            )
          );
          tmpImag = (
            (
              (imagjh) *
              (sinkNq)
            )
            -
            (
              (realjh) *
              (sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 2] = (realj - tmpReal);
          data[((jh + 131072) | 0) >> 2] = (imagj - tmpImag);
          data[j >> 2] = (realj + tmpReal);
          data[((j + 131072) | 0) >> 2] = (imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f32_65536_raw = function (stdlib, foreign, buffer) {


  var sin = stdlib.Math.sin,
    fround = stdlib.Math.fround,
    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.00009587379924285257;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 524288,
      s1 = 655360,
      s2 = 655360,
      s3 = 786432,
      s4 = 786432;

    data[131072] = 0.0;
    data[147456] = 1.0;
    data[163840] = 0.0;
    data[180224] = -1.0;
    data[196608] = 0.0;

    for (i = 1; (i | 0) < 16384; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = (tmp);
      data[s1 >> 2] = (tmp);
      data[s4 >> 2] = (tmp);
      data[s2 >> 2] = (-tmp);
      data[s3 >> 2] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = fround(0.0),
      sinkNq = fround(0.0),
      realj = fround(0.0),
      imagj = fround(0.0),
      realjh = fround(0.0),
      imagjh = fround(0.0),
      tmpReal = fround(0.0),
      tmpImag = fround(0.0);

    // element permutation
    for (i = 0; (i | 0) < 262144; i = (i + 4) | 0) {
      // bit reversal
      x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 16; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {

        tmpReal = (data[i >> 2]);
        data[i >> 2] = (data[j >> 2]);
        data[j >> 2] = (tmpReal);

        tmpImag = (data[((i + 262144) | 0) >> 2]);
        data[((i + 262144) | 0) >> 2] = (data[((j + 262144) | 0) >> 2]);
        data[((j + 262144) | 0) >> 2] = (tmpImag);
      }
    }

    step = 131072;
    half = 4;
    for (width = 8; (width | 0) <= 262144; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 262144; i = (i + width) | 0) {
        k = 524288;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 4) | 0) {
          jh = (j + half) | 0;

          realj = (data[j >> 2]);
          imagj = (data[(j + 262144) >> 2]);

          realjh = (data[jh >> 2]);
          imagjh = (data[(jh + 262144) >> 2]);

          sink = (data[k >> 2]);
          sinkNq = (data[(k + 65536) >> 2]);

          // complex multiplication
          tmpReal = (
            (
              (imagjh) *
              (sink)
            )
            +
            (
              (realjh) *
              (sinkNq)
            )
          );
          tmpImag = (
            (
              (imagjh) *
              (sinkNq)
            )
            -
            (
              (realjh) *
              (sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 2] = (realj - tmpReal);
          data[((jh + 262144) | 0) >> 2] = (imagj - tmpImag);
          data[j >> 2] = (realj + tmpReal);
          data[((j + 262144) | 0) >> 2] = (imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f32_131072_raw = function (stdlib, foreign, buffer) {


  var sin = stdlib.Math.sin,
    fround = stdlib.Math.fround,
    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.000047936899621426287;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 1048576,
      s1 = 1310720,
      s2 = 1310720,
      s3 = 1572864,
      s4 = 1572864;

    data[262144] = 0.0;
    data[294912] = 1.0;
    data[327680] = 0.0;
    data[360448] = -1.0;
    data[393216] = 0.0;

    for (i = 1; (i | 0) < 32768; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = (tmp);
      data[s1 >> 2] = (tmp);
      data[s4 >> 2] = (tmp);
      data[s2 >> 2] = (-tmp);
      data[s3 >> 2] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = fround(0.0),
      sinkNq = fround(0.0),
      realj = fround(0.0),
      imagj = fround(0.0),
      realjh = fround(0.0),
      imagjh = fround(0.0),
      tmpReal = fround(0.0),
      tmpImag = fround(0.0);

    // element permutation
    for (i = 0; (i | 0) < 524288; i = (i + 4) | 0) {
      // bit reversal
      x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 17; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {

        tmpReal = (data[i >> 2]);
        data[i >> 2] = (data[j >> 2]);
        data[j >> 2] = (tmpReal);

        tmpImag = (data[((i + 524288) | 0) >> 2]);
        data[((i + 524288) | 0) >> 2] = (data[((j + 524288) | 0) >> 2]);
        data[((j + 524288) | 0) >> 2] = (tmpImag);
      }
    }

    step = 262144;
    half = 4;
    for (width = 8; (width | 0) <= 524288; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 524288; i = (i + width) | 0) {
        k = 1048576;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 4) | 0) {
          jh = (j + half) | 0;

          realj = (data[j >> 2]);
          imagj = (data[(j + 524288) >> 2]);

          realjh = (data[jh >> 2]);
          imagjh = (data[(jh + 524288) >> 2]);

          sink = (data[k >> 2]);
          sinkNq = (data[(k + 131072) >> 2]);

          // complex multiplication
          tmpReal = (
            (
              (imagjh) *
              (sink)
            )
            +
            (
              (realjh) *
              (sinkNq)
            )
          );
          tmpImag = (
            (
              (imagjh) *
              (sinkNq)
            )
            -
            (
              (realjh) *
              (sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 2] = (realj - tmpReal);
          data[((jh + 524288) | 0) >> 2] = (imagj - tmpImag);
          data[j >> 2] = (realj + tmpReal);
          data[((j + 524288) | 0) >> 2] = (imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f32_262144_raw = function (stdlib, foreign, buffer) {


  var sin = stdlib.Math.sin,
    fround = stdlib.Math.fround,
    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.000023968449810713143;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 2097152,
      s1 = 2621440,
      s2 = 2621440,
      s3 = 3145728,
      s4 = 3145728;

    data[524288] = 0.0;
    data[589824] = 1.0;
    data[655360] = 0.0;
    data[720896] = -1.0;
    data[786432] = 0.0;

    for (i = 1; (i | 0) < 65536; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = (tmp);
      data[s1 >> 2] = (tmp);
      data[s4 >> 2] = (tmp);
      data[s2 >> 2] = (-tmp);
      data[s3 >> 2] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = fround(0.0),
      sinkNq = fround(0.0),
      realj = fround(0.0),
      imagj = fround(0.0),
      realjh = fround(0.0),
      imagjh = fround(0.0),
      tmpReal = fround(0.0),
      tmpImag = fround(0.0);

    // element permutation
    for (i = 0; (i | 0) < 1048576; i = (i + 4) | 0) {
      // bit reversal
      x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 18; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {

        tmpReal = (data[i >> 2]);
        data[i >> 2] = (data[j >> 2]);
        data[j >> 2] = (tmpReal);

        tmpImag = (data[((i + 1048576) | 0) >> 2]);
        data[((i + 1048576) | 0) >> 2] = (data[((j + 1048576) | 0) >> 2]);
        data[((j + 1048576) | 0) >> 2] = (tmpImag);
      }
    }

    step = 524288;
    half = 4;
    for (width = 8; (width | 0) <= 1048576; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 1048576; i = (i + width) | 0) {
        k = 2097152;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 4) | 0) {
          jh = (j + half) | 0;

          realj = (data[j >> 2]);
          imagj = (data[(j + 1048576) >> 2]);

          realjh = (data[jh >> 2]);
          imagjh = (data[(jh + 1048576) >> 2]);

          sink = (data[k >> 2]);
          sinkNq = (data[(k + 262144) >> 2]);

          // complex multiplication
          tmpReal = (
            (
              (imagjh) *
              (sink)
            )
            +
            (
              (realjh) *
              (sinkNq)
            )
          );
          tmpImag = (
            (
              (imagjh) *
              (sinkNq)
            )
            -
            (
              (realjh) *
              (sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 2] = (realj - tmpReal);
          data[((jh + 1048576) | 0) >> 2] = (imagj - tmpImag);
          data[j >> 2] = (realj + tmpReal);
          data[((j + 1048576) | 0) >> 2] = (imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f32_524288_raw = function (stdlib, foreign, buffer) {


  var sin = stdlib.Math.sin,
    fround = stdlib.Math.fround,
    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.000011984224905356572;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 4194304,
      s1 = 5242880,
      s2 = 5242880,
      s3 = 6291456,
      s4 = 6291456;

    data[1048576] = 0.0;
    data[1179648] = 1.0;
    data[1310720] = 0.0;
    data[1441792] = -1.0;
    data[1572864] = 0.0;

    for (i = 1; (i | 0) < 131072; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = (tmp);
      data[s1 >> 2] = (tmp);
      data[s4 >> 2] = (tmp);
      data[s2 >> 2] = (-tmp);
      data[s3 >> 2] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = fround(0.0),
      sinkNq = fround(0.0),
      realj = fround(0.0),
      imagj = fround(0.0),
      realjh = fround(0.0),
      imagjh = fround(0.0),
      tmpReal = fround(0.0),
      tmpImag = fround(0.0);

    // element permutation
    for (i = 0; (i | 0) < 2097152; i = (i + 4) | 0) {
      // bit reversal
      x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 19; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {

        tmpReal = (data[i >> 2]);
        data[i >> 2] = (data[j >> 2]);
        data[j >> 2] = (tmpReal);

        tmpImag = (data[((i + 2097152) | 0) >> 2]);
        data[((i + 2097152) | 0) >> 2] = (data[((j + 2097152) | 0) >> 2]);
        data[((j + 2097152) | 0) >> 2] = (tmpImag);
      }
    }

    step = 1048576;
    half = 4;
    for (width = 8; (width | 0) <= 2097152; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 2097152; i = (i + width) | 0) {
        k = 4194304;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 4) | 0) {
          jh = (j + half) | 0;

          realj = (data[j >> 2]);
          imagj = (data[(j + 2097152) >> 2]);

          realjh = (data[jh >> 2]);
          imagjh = (data[(jh + 2097152) >> 2]);

          sink = (data[k >> 2]);
          sinkNq = (data[(k + 524288) >> 2]);

          // complex multiplication
          tmpReal = (
            (
              (imagjh) *
              (sink)
            )
            +
            (
              (realjh) *
              (sinkNq)
            )
          );
          tmpImag = (
            (
              (imagjh) *
              (sinkNq)
            )
            -
            (
              (realjh) *
              (sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 2] = (realj - tmpReal);
          data[((jh + 2097152) | 0) >> 2] = (imagj - tmpImag);
          data[j >> 2] = (realj + tmpReal);
          data[((j + 2097152) | 0) >> 2] = (imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f32_1048576_raw = function (stdlib, foreign, buffer) {


  var sin = stdlib.Math.sin,
    fround = stdlib.Math.fround,
    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.000005992112452678286;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 8388608,
      s1 = 10485760,
      s2 = 10485760,
      s3 = 12582912,
      s4 = 12582912;

    data[2097152] = 0.0;
    data[2359296] = 1.0;
    data[2621440] = 0.0;
    data[2883584] = -1.0;
    data[3145728] = 0.0;

    for (i = 1; (i | 0) < 262144; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = (tmp);
      data[s1 >> 2] = (tmp);
      data[s4 >> 2] = (tmp);
      data[s2 >> 2] = (-tmp);
      data[s3 >> 2] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = fround(0.0),
      sinkNq = fround(0.0),
      realj = fround(0.0),
      imagj = fround(0.0),
      realjh = fround(0.0),
      imagjh = fround(0.0),
      tmpReal = fround(0.0),
      tmpImag = fround(0.0);

    // element permutation
    for (i = 0; (i | 0) < 4194304; i = (i + 4) | 0) {
      // bit reversal
      x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 20; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {

        tmpReal = (data[i >> 2]);
        data[i >> 2] = (data[j >> 2]);
        data[j >> 2] = (tmpReal);

        tmpImag = (data[((i + 4194304) | 0) >> 2]);
        data[((i + 4194304) | 0) >> 2] = (data[((j + 4194304) | 0) >> 2]);
        data[((j + 4194304) | 0) >> 2] = (tmpImag);
      }
    }

    step = 2097152;
    half = 4;
    for (width = 8; (width | 0) <= 4194304; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 4194304; i = (i + width) | 0) {
        k = 8388608;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 4) | 0) {
          jh = (j + half) | 0;

          realj = (data[j >> 2]);
          imagj = (data[(j + 4194304) >> 2]);

          realjh = (data[jh >> 2]);
          imagjh = (data[(jh + 4194304) >> 2]);

          sink = (data[k >> 2]);
          sinkNq = (data[(k + 1048576) >> 2]);

          // complex multiplication
          tmpReal = (
            (
              (imagjh) *
              (sink)
            )
            +
            (
              (realjh) *
              (sinkNq)
            )
          );
          tmpImag = (
            (
              (imagjh) *
              (sinkNq)
            )
            -
            (
              (realjh) *
              (sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 2] = (realj - tmpReal);
          data[((jh + 4194304) | 0) >> 2] = (imagj - tmpImag);
          data[j >> 2] = (realj + tmpReal);
          data[((j + 4194304) | 0) >> 2] = (imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f64_16_raw = function (stdlib, foreign, buffer) {


  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.39269908169872414;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 256,
      s1 = 320,
      s2 = 320,
      s3 = 384,
      s4 = 384;

    data[32] = 0.0;
    data[36] = 1.0;
    data[40] = 0.0;
    data[44] = -1.0;
    data[48] = 0.0;

    for (i = 1; (i | 0) < 4; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = (tmp);
      data[s1 >> 3] = (tmp);
      data[s4 >> 3] = (tmp);
      data[s2 >> 3] = (-tmp);
      data[s3 >> 3] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = 0.0,
      sinkNq = 0.0,
      realj = 0.0,
      imagj = 0.0,
      realjh = 0.0,
      imagjh = 0.0,
      tmpReal = 0.0,
      tmpImag = 0.0;

    // element permutation
    for (i = 0; (i | 0) < 128; i = (i + 8) | 0) {
      // bit reversal
      x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 4; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {

        tmpReal = (data[i >> 3]);
        data[i >> 3] = (data[j >> 3]);
        data[j >> 3] = (tmpReal);

        tmpImag = (data[((i + 128) | 0) >> 3]);
        data[((i + 128) | 0) >> 3] = (data[((j + 128) | 0) >> 3]);
        data[((j + 128) | 0) >> 3] = (tmpImag);
      }
    }

    step = 64;
    half = 8;
    for (width = 16; (width | 0) <= 128; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 128; i = (i + width) | 0) {
        k = 256;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 8) | 0) {
          jh = (j + half) | 0;

          realj = (data[j >> 3]);
          imagj = (data[(j + 128) >> 3]);

          realjh = (data[jh >> 3]);
          imagjh = (data[(jh + 128) >> 3]);

          sink = (data[k >> 3]);
          sinkNq = (data[(k + 32) >> 3]);

          // complex multiplication
          tmpReal = (
            (
              (imagjh) *
              (sink)
            )
            +
            (
              (realjh) *
              (sinkNq)
            )
          );
          tmpImag = (
            (
              (imagjh) *
              (sinkNq)
            )
            -
            (
              (realjh) *
              (sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 3] = (realj - tmpReal);
          data[((jh + 128) | 0) >> 3] = (imagj - tmpImag);
          data[j >> 3] = (realj + tmpReal);
          data[((j + 128) | 0) >> 3] = (imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f64_32_raw = function (stdlib, foreign, buffer) {


  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.19634954084936207;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 512,
      s1 = 640,
      s2 = 640,
      s3 = 768,
      s4 = 768;

    data[64] = 0.0;
    data[72] = 1.0;
    data[80] = 0.0;
    data[88] = -1.0;
    data[96] = 0.0;

    for (i = 1; (i | 0) < 8; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = (tmp);
      data[s1 >> 3] = (tmp);
      data[s4 >> 3] = (tmp);
      data[s2 >> 3] = (-tmp);
      data[s3 >> 3] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = 0.0,
      sinkNq = 0.0,
      realj = 0.0,
      imagj = 0.0,
      realjh = 0.0,
      imagjh = 0.0,
      tmpReal = 0.0,
      tmpImag = 0.0;

    // element permutation
    for (i = 0; (i | 0) < 256; i = (i + 8) | 0) {
      // bit reversal
      x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 5; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {

        tmpReal = (data[i >> 3]);
        data[i >> 3] = (data[j >> 3]);
        data[j >> 3] = (tmpReal);

        tmpImag = (data[((i + 256) | 0) >> 3]);
        data[((i + 256) | 0) >> 3] = (data[((j + 256) | 0) >> 3]);
        data[((j + 256) | 0) >> 3] = (tmpImag);
      }
    }

    step = 128;
    half = 8;
    for (width = 16; (width | 0) <= 256; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 256; i = (i + width) | 0) {
        k = 512;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 8) | 0) {
          jh = (j + half) | 0;

          realj = (data[j >> 3]);
          imagj = (data[(j + 256) >> 3]);

          realjh = (data[jh >> 3]);
          imagjh = (data[(jh + 256) >> 3]);

          sink = (data[k >> 3]);
          sinkNq = (data[(k + 64) >> 3]);

          // complex multiplication
          tmpReal = (
            (
              (imagjh) *
              (sink)
            )
            +
            (
              (realjh) *
              (sinkNq)
            )
          );
          tmpImag = (
            (
              (imagjh) *
              (sinkNq)
            )
            -
            (
              (realjh) *
              (sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 3] = (realj - tmpReal);
          data[((jh + 256) | 0) >> 3] = (imagj - tmpImag);
          data[j >> 3] = (realj + tmpReal);
          data[((j + 256) | 0) >> 3] = (imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f64_64_raw = function (stdlib, foreign, buffer) {


  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.09817477042468103;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 1024,
      s1 = 1280,
      s2 = 1280,
      s3 = 1536,
      s4 = 1536;

    data[128] = 0.0;
    data[144] = 1.0;
    data[160] = 0.0;
    data[176] = -1.0;
    data[192] = 0.0;

    for (i = 1; (i | 0) < 16; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = (tmp);
      data[s1 >> 3] = (tmp);
      data[s4 >> 3] = (tmp);
      data[s2 >> 3] = (-tmp);
      data[s3 >> 3] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = 0.0,
      sinkNq = 0.0,
      realj = 0.0,
      imagj = 0.0,
      realjh = 0.0,
      imagjh = 0.0,
      tmpReal = 0.0,
      tmpImag = 0.0;

    // element permutation
    for (i = 0; (i | 0) < 512; i = (i + 8) | 0) {
      // bit reversal
      x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 6; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {

        tmpReal = (data[i >> 3]);
        data[i >> 3] = (data[j >> 3]);
        data[j >> 3] = (tmpReal);

        tmpImag = (data[((i + 512) | 0) >> 3]);
        data[((i + 512) | 0) >> 3] = (data[((j + 512) | 0) >> 3]);
        data[((j + 512) | 0) >> 3] = (tmpImag);
      }
    }

    step = 256;
    half = 8;
    for (width = 16; (width | 0) <= 512; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 512; i = (i + width) | 0) {
        k = 1024;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 8) | 0) {
          jh = (j + half) | 0;

          realj = (data[j >> 3]);
          imagj = (data[(j + 512) >> 3]);

          realjh = (data[jh >> 3]);
          imagjh = (data[(jh + 512) >> 3]);

          sink = (data[k >> 3]);
          sinkNq = (data[(k + 128) >> 3]);

          // complex multiplication
          tmpReal = (
            (
              (imagjh) *
              (sink)
            )
            +
            (
              (realjh) *
              (sinkNq)
            )
          );
          tmpImag = (
            (
              (imagjh) *
              (sinkNq)
            )
            -
            (
              (realjh) *
              (sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 3] = (realj - tmpReal);
          data[((jh + 512) | 0) >> 3] = (imagj - tmpImag);
          data[j >> 3] = (realj + tmpReal);
          data[((j + 512) | 0) >> 3] = (imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f64_128_raw = function (stdlib, foreign, buffer) {


  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.04908738521234052;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 2048,
      s1 = 2560,
      s2 = 2560,
      s3 = 3072,
      s4 = 3072;

    data[256] = 0.0;
    data[288] = 1.0;
    data[320] = 0.0;
    data[352] = -1.0;
    data[384] = 0.0;

    for (i = 1; (i | 0) < 32; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = (tmp);
      data[s1 >> 3] = (tmp);
      data[s4 >> 3] = (tmp);
      data[s2 >> 3] = (-tmp);
      data[s3 >> 3] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = 0.0,
      sinkNq = 0.0,
      realj = 0.0,
      imagj = 0.0,
      realjh = 0.0,
      imagjh = 0.0,
      tmpReal = 0.0,
      tmpImag = 0.0;

    // element permutation
    for (i = 0; (i | 0) < 1024; i = (i + 8) | 0) {
      // bit reversal
      x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 7; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {

        tmpReal = (data[i >> 3]);
        data[i >> 3] = (data[j >> 3]);
        data[j >> 3] = (tmpReal);

        tmpImag = (data[((i + 1024) | 0) >> 3]);
        data[((i + 1024) | 0) >> 3] = (data[((j + 1024) | 0) >> 3]);
        data[((j + 1024) | 0) >> 3] = (tmpImag);
      }
    }

    step = 512;
    half = 8;
    for (width = 16; (width | 0) <= 1024; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 1024; i = (i + width) | 0) {
        k = 2048;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 8) | 0) {
          jh = (j + half) | 0;

          realj = (data[j >> 3]);
          imagj = (data[(j + 1024) >> 3]);

          realjh = (data[jh >> 3]);
          imagjh = (data[(jh + 1024) >> 3]);

          sink = (data[k >> 3]);
          sinkNq = (data[(k + 256) >> 3]);

          // complex multiplication
          tmpReal = (
            (
              (imagjh) *
              (sink)
            )
            +
            (
              (realjh) *
              (sinkNq)
            )
          );
          tmpImag = (
            (
              (imagjh) *
              (sinkNq)
            )
            -
            (
              (realjh) *
              (sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 3] = (realj - tmpReal);
          data[((jh + 1024) | 0) >> 3] = (imagj - tmpImag);
          data[j >> 3] = (realj + tmpReal);
          data[((j + 1024) | 0) >> 3] = (imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f64_256_raw = function (stdlib, foreign, buffer) {


  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.02454369260617026;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 4096,
      s1 = 5120,
      s2 = 5120,
      s3 = 6144,
      s4 = 6144;

    data[512] = 0.0;
    data[576] = 1.0;
    data[640] = 0.0;
    data[704] = -1.0;
    data[768] = 0.0;

    for (i = 1; (i | 0) < 64; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = (tmp);
      data[s1 >> 3] = (tmp);
      data[s4 >> 3] = (tmp);
      data[s2 >> 3] = (-tmp);
      data[s3 >> 3] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = 0.0,
      sinkNq = 0.0,
      realj = 0.0,
      imagj = 0.0,
      realjh = 0.0,
      imagjh = 0.0,
      tmpReal = 0.0,
      tmpImag = 0.0;

    // element permutation
    for (i = 0; (i | 0) < 2048; i = (i + 8) | 0) {
      // bit reversal
      x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 8; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {

        tmpReal = (data[i >> 3]);
        data[i >> 3] = (data[j >> 3]);
        data[j >> 3] = (tmpReal);

        tmpImag = (data[((i + 2048) | 0) >> 3]);
        data[((i + 2048) | 0) >> 3] = (data[((j + 2048) | 0) >> 3]);
        data[((j + 2048) | 0) >> 3] = (tmpImag);
      }
    }

    step = 1024;
    half = 8;
    for (width = 16; (width | 0) <= 2048; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 2048; i = (i + width) | 0) {
        k = 4096;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 8) | 0) {
          jh = (j + half) | 0;

          realj = (data[j >> 3]);
          imagj = (data[(j + 2048) >> 3]);

          realjh = (data[jh >> 3]);
          imagjh = (data[(jh + 2048) >> 3]);

          sink = (data[k >> 3]);
          sinkNq = (data[(k + 512) >> 3]);

          // complex multiplication
          tmpReal = (
            (
              (imagjh) *
              (sink)
            )
            +
            (
              (realjh) *
              (sinkNq)
            )
          );
          tmpImag = (
            (
              (imagjh) *
              (sinkNq)
            )
            -
            (
              (realjh) *
              (sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 3] = (realj - tmpReal);
          data[((jh + 2048) | 0) >> 3] = (imagj - tmpImag);
          data[j >> 3] = (realj + tmpReal);
          data[((j + 2048) | 0) >> 3] = (imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f64_512_raw = function (stdlib, foreign, buffer) {


  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.01227184630308513;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 8192,
      s1 = 10240,
      s2 = 10240,
      s3 = 12288,
      s4 = 12288;

    data[1024] = 0.0;
    data[1152] = 1.0;
    data[1280] = 0.0;
    data[1408] = -1.0;
    data[1536] = 0.0;

    for (i = 1; (i | 0) < 128; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = (tmp);
      data[s1 >> 3] = (tmp);
      data[s4 >> 3] = (tmp);
      data[s2 >> 3] = (-tmp);
      data[s3 >> 3] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = 0.0,
      sinkNq = 0.0,
      realj = 0.0,
      imagj = 0.0,
      realjh = 0.0,
      imagjh = 0.0,
      tmpReal = 0.0,
      tmpImag = 0.0;

    // element permutation
    for (i = 0; (i | 0) < 4096; i = (i + 8) | 0) {
      // bit reversal
      x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 9; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {

        tmpReal = (data[i >> 3]);
        data[i >> 3] = (data[j >> 3]);
        data[j >> 3] = (tmpReal);

        tmpImag = (data[((i + 4096) | 0) >> 3]);
        data[((i + 4096) | 0) >> 3] = (data[((j + 4096) | 0) >> 3]);
        data[((j + 4096) | 0) >> 3] = (tmpImag);
      }
    }

    step = 2048;
    half = 8;
    for (width = 16; (width | 0) <= 4096; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 4096; i = (i + width) | 0) {
        k = 8192;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 8) | 0) {
          jh = (j + half) | 0;

          realj = (data[j >> 3]);
          imagj = (data[(j + 4096) >> 3]);

          realjh = (data[jh >> 3]);
          imagjh = (data[(jh + 4096) >> 3]);

          sink = (data[k >> 3]);
          sinkNq = (data[(k + 1024) >> 3]);

          // complex multiplication
          tmpReal = (
            (
              (imagjh) *
              (sink)
            )
            +
            (
              (realjh) *
              (sinkNq)
            )
          );
          tmpImag = (
            (
              (imagjh) *
              (sinkNq)
            )
            -
            (
              (realjh) *
              (sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 3] = (realj - tmpReal);
          data[((jh + 4096) | 0) >> 3] = (imagj - tmpImag);
          data[j >> 3] = (realj + tmpReal);
          data[((j + 4096) | 0) >> 3] = (imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f64_1024_raw = function (stdlib, foreign, buffer) {


  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.006135923151542565;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 16384,
      s1 = 20480,
      s2 = 20480,
      s3 = 24576,
      s4 = 24576;

    data[2048] = 0.0;
    data[2304] = 1.0;
    data[2560] = 0.0;
    data[2816] = -1.0;
    data[3072] = 0.0;

    for (i = 1; (i | 0) < 256; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = (tmp);
      data[s1 >> 3] = (tmp);
      data[s4 >> 3] = (tmp);
      data[s2 >> 3] = (-tmp);
      data[s3 >> 3] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = 0.0,
      sinkNq = 0.0,
      realj = 0.0,
      imagj = 0.0,
      realjh = 0.0,
      imagjh = 0.0,
      tmpReal = 0.0,
      tmpImag = 0.0;

    // element permutation
    for (i = 0; (i | 0) < 8192; i = (i + 8) | 0) {
      // bit reversal
      x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 10; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {

        tmpReal = (data[i >> 3]);
        data[i >> 3] = (data[j >> 3]);
        data[j >> 3] = (tmpReal);

        tmpImag = (data[((i + 8192) | 0) >> 3]);
        data[((i + 8192) | 0) >> 3] = (data[((j + 8192) | 0) >> 3]);
        data[((j + 8192) | 0) >> 3] = (tmpImag);
      }
    }

    step = 4096;
    half = 8;
    for (width = 16; (width | 0) <= 8192; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 8192; i = (i + width) | 0) {
        k = 16384;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 8) | 0) {
          jh = (j + half) | 0;

          realj = (data[j >> 3]);
          imagj = (data[(j + 8192) >> 3]);

          realjh = (data[jh >> 3]);
          imagjh = (data[(jh + 8192) >> 3]);

          sink = (data[k >> 3]);
          sinkNq = (data[(k + 2048) >> 3]);

          // complex multiplication
          tmpReal = (
            (
              (imagjh) *
              (sink)
            )
            +
            (
              (realjh) *
              (sinkNq)
            )
          );
          tmpImag = (
            (
              (imagjh) *
              (sinkNq)
            )
            -
            (
              (realjh) *
              (sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 3] = (realj - tmpReal);
          data[((jh + 8192) | 0) >> 3] = (imagj - tmpImag);
          data[j >> 3] = (realj + tmpReal);
          data[((j + 8192) | 0) >> 3] = (imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f64_2048_raw = function (stdlib, foreign, buffer) {


  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.0030679615757712823;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 32768,
      s1 = 40960,
      s2 = 40960,
      s3 = 49152,
      s4 = 49152;

    data[4096] = 0.0;
    data[4608] = 1.0;
    data[5120] = 0.0;
    data[5632] = -1.0;
    data[6144] = 0.0;

    for (i = 1; (i | 0) < 512; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = (tmp);
      data[s1 >> 3] = (tmp);
      data[s4 >> 3] = (tmp);
      data[s2 >> 3] = (-tmp);
      data[s3 >> 3] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = 0.0,
      sinkNq = 0.0,
      realj = 0.0,
      imagj = 0.0,
      realjh = 0.0,
      imagjh = 0.0,
      tmpReal = 0.0,
      tmpImag = 0.0;

    // element permutation
    for (i = 0; (i | 0) < 16384; i = (i + 8) | 0) {
      // bit reversal
      x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 11; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {

        tmpReal = (data[i >> 3]);
        data[i >> 3] = (data[j >> 3]);
        data[j >> 3] = (tmpReal);

        tmpImag = (data[((i + 16384) | 0) >> 3]);
        data[((i + 16384) | 0) >> 3] = (data[((j + 16384) | 0) >> 3]);
        data[((j + 16384) | 0) >> 3] = (tmpImag);
      }
    }

    step = 8192;
    half = 8;
    for (width = 16; (width | 0) <= 16384; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 16384; i = (i + width) | 0) {
        k = 32768;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 8) | 0) {
          jh = (j + half) | 0;

          realj = (data[j >> 3]);
          imagj = (data[(j + 16384) >> 3]);

          realjh = (data[jh >> 3]);
          imagjh = (data[(jh + 16384) >> 3]);

          sink = (data[k >> 3]);
          sinkNq = (data[(k + 4096) >> 3]);

          // complex multiplication
          tmpReal = (
            (
              (imagjh) *
              (sink)
            )
            +
            (
              (realjh) *
              (sinkNq)
            )
          );
          tmpImag = (
            (
              (imagjh) *
              (sinkNq)
            )
            -
            (
              (realjh) *
              (sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 3] = (realj - tmpReal);
          data[((jh + 16384) | 0) >> 3] = (imagj - tmpImag);
          data[j >> 3] = (realj + tmpReal);
          data[((j + 16384) | 0) >> 3] = (imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f64_4096_raw = function (stdlib, foreign, buffer) {


  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.0015339807878856412;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 65536,
      s1 = 81920,
      s2 = 81920,
      s3 = 98304,
      s4 = 98304;

    data[8192] = 0.0;
    data[9216] = 1.0;
    data[10240] = 0.0;
    data[11264] = -1.0;
    data[12288] = 0.0;

    for (i = 1; (i | 0) < 1024; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = (tmp);
      data[s1 >> 3] = (tmp);
      data[s4 >> 3] = (tmp);
      data[s2 >> 3] = (-tmp);
      data[s3 >> 3] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = 0.0,
      sinkNq = 0.0,
      realj = 0.0,
      imagj = 0.0,
      realjh = 0.0,
      imagjh = 0.0,
      tmpReal = 0.0,
      tmpImag = 0.0;

    // element permutation
    for (i = 0; (i | 0) < 32768; i = (i + 8) | 0) {
      // bit reversal
      x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 12; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {

        tmpReal = (data[i >> 3]);
        data[i >> 3] = (data[j >> 3]);
        data[j >> 3] = (tmpReal);

        tmpImag = (data[((i + 32768) | 0) >> 3]);
        data[((i + 32768) | 0) >> 3] = (data[((j + 32768) | 0) >> 3]);
        data[((j + 32768) | 0) >> 3] = (tmpImag);
      }
    }

    step = 16384;
    half = 8;
    for (width = 16; (width | 0) <= 32768; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 32768; i = (i + width) | 0) {
        k = 65536;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 8) | 0) {
          jh = (j + half) | 0;

          realj = (data[j >> 3]);
          imagj = (data[(j + 32768) >> 3]);

          realjh = (data[jh >> 3]);
          imagjh = (data[(jh + 32768) >> 3]);

          sink = (data[k >> 3]);
          sinkNq = (data[(k + 8192) >> 3]);

          // complex multiplication
          tmpReal = (
            (
              (imagjh) *
              (sink)
            )
            +
            (
              (realjh) *
              (sinkNq)
            )
          );
          tmpImag = (
            (
              (imagjh) *
              (sinkNq)
            )
            -
            (
              (realjh) *
              (sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 3] = (realj - tmpReal);
          data[((jh + 32768) | 0) >> 3] = (imagj - tmpImag);
          data[j >> 3] = (realj + tmpReal);
          data[((j + 32768) | 0) >> 3] = (imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f64_8192_raw = function (stdlib, foreign, buffer) {


  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.0007669903939428206;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 131072,
      s1 = 163840,
      s2 = 163840,
      s3 = 196608,
      s4 = 196608;

    data[16384] = 0.0;
    data[18432] = 1.0;
    data[20480] = 0.0;
    data[22528] = -1.0;
    data[24576] = 0.0;

    for (i = 1; (i | 0) < 2048; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = (tmp);
      data[s1 >> 3] = (tmp);
      data[s4 >> 3] = (tmp);
      data[s2 >> 3] = (-tmp);
      data[s3 >> 3] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = 0.0,
      sinkNq = 0.0,
      realj = 0.0,
      imagj = 0.0,
      realjh = 0.0,
      imagjh = 0.0,
      tmpReal = 0.0,
      tmpImag = 0.0;

    // element permutation
    for (i = 0; (i | 0) < 65536; i = (i + 8) | 0) {
      // bit reversal
      x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 13; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {

        tmpReal = (data[i >> 3]);
        data[i >> 3] = (data[j >> 3]);
        data[j >> 3] = (tmpReal);

        tmpImag = (data[((i + 65536) | 0) >> 3]);
        data[((i + 65536) | 0) >> 3] = (data[((j + 65536) | 0) >> 3]);
        data[((j + 65536) | 0) >> 3] = (tmpImag);
      }
    }

    step = 32768;
    half = 8;
    for (width = 16; (width | 0) <= 65536; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 65536; i = (i + width) | 0) {
        k = 131072;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 8) | 0) {
          jh = (j + half) | 0;

          realj = (data[j >> 3]);
          imagj = (data[(j + 65536) >> 3]);

          realjh = (data[jh >> 3]);
          imagjh = (data[(jh + 65536) >> 3]);

          sink = (data[k >> 3]);
          sinkNq = (data[(k + 16384) >> 3]);

          // complex multiplication
          tmpReal = (
            (
              (imagjh) *
              (sink)
            )
            +
            (
              (realjh) *
              (sinkNq)
            )
          );
          tmpImag = (
            (
              (imagjh) *
              (sinkNq)
            )
            -
            (
              (realjh) *
              (sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 3] = (realj - tmpReal);
          data[((jh + 65536) | 0) >> 3] = (imagj - tmpImag);
          data[j >> 3] = (realj + tmpReal);
          data[((j + 65536) | 0) >> 3] = (imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f64_16384_raw = function (stdlib, foreign, buffer) {


  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.0003834951969714103;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 262144,
      s1 = 327680,
      s2 = 327680,
      s3 = 393216,
      s4 = 393216;

    data[32768] = 0.0;
    data[36864] = 1.0;
    data[40960] = 0.0;
    data[45056] = -1.0;
    data[49152] = 0.0;

    for (i = 1; (i | 0) < 4096; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = (tmp);
      data[s1 >> 3] = (tmp);
      data[s4 >> 3] = (tmp);
      data[s2 >> 3] = (-tmp);
      data[s3 >> 3] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = 0.0,
      sinkNq = 0.0,
      realj = 0.0,
      imagj = 0.0,
      realjh = 0.0,
      imagjh = 0.0,
      tmpReal = 0.0,
      tmpImag = 0.0;

    // element permutation
    for (i = 0; (i | 0) < 131072; i = (i + 8) | 0) {
      // bit reversal
      x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 14; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {

        tmpReal = (data[i >> 3]);
        data[i >> 3] = (data[j >> 3]);
        data[j >> 3] = (tmpReal);

        tmpImag = (data[((i + 131072) | 0) >> 3]);
        data[((i + 131072) | 0) >> 3] = (data[((j + 131072) | 0) >> 3]);
        data[((j + 131072) | 0) >> 3] = (tmpImag);
      }
    }

    step = 65536;
    half = 8;
    for (width = 16; (width | 0) <= 131072; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 131072; i = (i + width) | 0) {
        k = 262144;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 8) | 0) {
          jh = (j + half) | 0;

          realj = (data[j >> 3]);
          imagj = (data[(j + 131072) >> 3]);

          realjh = (data[jh >> 3]);
          imagjh = (data[(jh + 131072) >> 3]);

          sink = (data[k >> 3]);
          sinkNq = (data[(k + 32768) >> 3]);

          // complex multiplication
          tmpReal = (
            (
              (imagjh) *
              (sink)
            )
            +
            (
              (realjh) *
              (sinkNq)
            )
          );
          tmpImag = (
            (
              (imagjh) *
              (sinkNq)
            )
            -
            (
              (realjh) *
              (sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 3] = (realj - tmpReal);
          data[((jh + 131072) | 0) >> 3] = (imagj - tmpImag);
          data[j >> 3] = (realj + tmpReal);
          data[((j + 131072) | 0) >> 3] = (imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f64_32768_raw = function (stdlib, foreign, buffer) {


  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.00019174759848570515;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 524288,
      s1 = 655360,
      s2 = 655360,
      s3 = 786432,
      s4 = 786432;

    data[65536] = 0.0;
    data[73728] = 1.0;
    data[81920] = 0.0;
    data[90112] = -1.0;
    data[98304] = 0.0;

    for (i = 1; (i | 0) < 8192; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = (tmp);
      data[s1 >> 3] = (tmp);
      data[s4 >> 3] = (tmp);
      data[s2 >> 3] = (-tmp);
      data[s3 >> 3] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = 0.0,
      sinkNq = 0.0,
      realj = 0.0,
      imagj = 0.0,
      realjh = 0.0,
      imagjh = 0.0,
      tmpReal = 0.0,
      tmpImag = 0.0;

    // element permutation
    for (i = 0; (i | 0) < 262144; i = (i + 8) | 0) {
      // bit reversal
      x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 15; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {

        tmpReal = (data[i >> 3]);
        data[i >> 3] = (data[j >> 3]);
        data[j >> 3] = (tmpReal);

        tmpImag = (data[((i + 262144) | 0) >> 3]);
        data[((i + 262144) | 0) >> 3] = (data[((j + 262144) | 0) >> 3]);
        data[((j + 262144) | 0) >> 3] = (tmpImag);
      }
    }

    step = 131072;
    half = 8;
    for (width = 16; (width | 0) <= 262144; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 262144; i = (i + width) | 0) {
        k = 524288;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 8) | 0) {
          jh = (j + half) | 0;

          realj = (data[j >> 3]);
          imagj = (data[(j + 262144) >> 3]);

          realjh = (data[jh >> 3]);
          imagjh = (data[(jh + 262144) >> 3]);

          sink = (data[k >> 3]);
          sinkNq = (data[(k + 65536) >> 3]);

          // complex multiplication
          tmpReal = (
            (
              (imagjh) *
              (sink)
            )
            +
            (
              (realjh) *
              (sinkNq)
            )
          );
          tmpImag = (
            (
              (imagjh) *
              (sinkNq)
            )
            -
            (
              (realjh) *
              (sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 3] = (realj - tmpReal);
          data[((jh + 262144) | 0) >> 3] = (imagj - tmpImag);
          data[j >> 3] = (realj + tmpReal);
          data[((j + 262144) | 0) >> 3] = (imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f64_65536_raw = function (stdlib, foreign, buffer) {


  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.00009587379924285257;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 1048576,
      s1 = 1310720,
      s2 = 1310720,
      s3 = 1572864,
      s4 = 1572864;

    data[131072] = 0.0;
    data[147456] = 1.0;
    data[163840] = 0.0;
    data[180224] = -1.0;
    data[196608] = 0.0;

    for (i = 1; (i | 0) < 16384; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = (tmp);
      data[s1 >> 3] = (tmp);
      data[s4 >> 3] = (tmp);
      data[s2 >> 3] = (-tmp);
      data[s3 >> 3] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = 0.0,
      sinkNq = 0.0,
      realj = 0.0,
      imagj = 0.0,
      realjh = 0.0,
      imagjh = 0.0,
      tmpReal = 0.0,
      tmpImag = 0.0;

    // element permutation
    for (i = 0; (i | 0) < 524288; i = (i + 8) | 0) {
      // bit reversal
      x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 16; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {

        tmpReal = (data[i >> 3]);
        data[i >> 3] = (data[j >> 3]);
        data[j >> 3] = (tmpReal);

        tmpImag = (data[((i + 524288) | 0) >> 3]);
        data[((i + 524288) | 0) >> 3] = (data[((j + 524288) | 0) >> 3]);
        data[((j + 524288) | 0) >> 3] = (tmpImag);
      }
    }

    step = 262144;
    half = 8;
    for (width = 16; (width | 0) <= 524288; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 524288; i = (i + width) | 0) {
        k = 1048576;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 8) | 0) {
          jh = (j + half) | 0;

          realj = (data[j >> 3]);
          imagj = (data[(j + 524288) >> 3]);

          realjh = (data[jh >> 3]);
          imagjh = (data[(jh + 524288) >> 3]);

          sink = (data[k >> 3]);
          sinkNq = (data[(k + 131072) >> 3]);

          // complex multiplication
          tmpReal = (
            (
              (imagjh) *
              (sink)
            )
            +
            (
              (realjh) *
              (sinkNq)
            )
          );
          tmpImag = (
            (
              (imagjh) *
              (sinkNq)
            )
            -
            (
              (realjh) *
              (sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 3] = (realj - tmpReal);
          data[((jh + 524288) | 0) >> 3] = (imagj - tmpImag);
          data[j >> 3] = (realj + tmpReal);
          data[((j + 524288) | 0) >> 3] = (imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f64_131072_raw = function (stdlib, foreign, buffer) {


  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.000047936899621426287;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 2097152,
      s1 = 2621440,
      s2 = 2621440,
      s3 = 3145728,
      s4 = 3145728;

    data[262144] = 0.0;
    data[294912] = 1.0;
    data[327680] = 0.0;
    data[360448] = -1.0;
    data[393216] = 0.0;

    for (i = 1; (i | 0) < 32768; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = (tmp);
      data[s1 >> 3] = (tmp);
      data[s4 >> 3] = (tmp);
      data[s2 >> 3] = (-tmp);
      data[s3 >> 3] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = 0.0,
      sinkNq = 0.0,
      realj = 0.0,
      imagj = 0.0,
      realjh = 0.0,
      imagjh = 0.0,
      tmpReal = 0.0,
      tmpImag = 0.0;

    // element permutation
    for (i = 0; (i | 0) < 1048576; i = (i + 8) | 0) {
      // bit reversal
      x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 17; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {

        tmpReal = (data[i >> 3]);
        data[i >> 3] = (data[j >> 3]);
        data[j >> 3] = (tmpReal);

        tmpImag = (data[((i + 1048576) | 0) >> 3]);
        data[((i + 1048576) | 0) >> 3] = (data[((j + 1048576) | 0) >> 3]);
        data[((j + 1048576) | 0) >> 3] = (tmpImag);
      }
    }

    step = 524288;
    half = 8;
    for (width = 16; (width | 0) <= 1048576; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 1048576; i = (i + width) | 0) {
        k = 2097152;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 8) | 0) {
          jh = (j + half) | 0;

          realj = (data[j >> 3]);
          imagj = (data[(j + 1048576) >> 3]);

          realjh = (data[jh >> 3]);
          imagjh = (data[(jh + 1048576) >> 3]);

          sink = (data[k >> 3]);
          sinkNq = (data[(k + 262144) >> 3]);

          // complex multiplication
          tmpReal = (
            (
              (imagjh) *
              (sink)
            )
            +
            (
              (realjh) *
              (sinkNq)
            )
          );
          tmpImag = (
            (
              (imagjh) *
              (sinkNq)
            )
            -
            (
              (realjh) *
              (sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 3] = (realj - tmpReal);
          data[((jh + 1048576) | 0) >> 3] = (imagj - tmpImag);
          data[j >> 3] = (realj + tmpReal);
          data[((j + 1048576) | 0) >> 3] = (imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f64_262144_raw = function (stdlib, foreign, buffer) {


  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.000023968449810713143;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 4194304,
      s1 = 5242880,
      s2 = 5242880,
      s3 = 6291456,
      s4 = 6291456;

    data[524288] = 0.0;
    data[589824] = 1.0;
    data[655360] = 0.0;
    data[720896] = -1.0;
    data[786432] = 0.0;

    for (i = 1; (i | 0) < 65536; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = (tmp);
      data[s1 >> 3] = (tmp);
      data[s4 >> 3] = (tmp);
      data[s2 >> 3] = (-tmp);
      data[s3 >> 3] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = 0.0,
      sinkNq = 0.0,
      realj = 0.0,
      imagj = 0.0,
      realjh = 0.0,
      imagjh = 0.0,
      tmpReal = 0.0,
      tmpImag = 0.0;

    // element permutation
    for (i = 0; (i | 0) < 2097152; i = (i + 8) | 0) {
      // bit reversal
      x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 18; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {

        tmpReal = (data[i >> 3]);
        data[i >> 3] = (data[j >> 3]);
        data[j >> 3] = (tmpReal);

        tmpImag = (data[((i + 2097152) | 0) >> 3]);
        data[((i + 2097152) | 0) >> 3] = (data[((j + 2097152) | 0) >> 3]);
        data[((j + 2097152) | 0) >> 3] = (tmpImag);
      }
    }

    step = 1048576;
    half = 8;
    for (width = 16; (width | 0) <= 2097152; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 2097152; i = (i + width) | 0) {
        k = 4194304;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 8) | 0) {
          jh = (j + half) | 0;

          realj = (data[j >> 3]);
          imagj = (data[(j + 2097152) >> 3]);

          realjh = (data[jh >> 3]);
          imagjh = (data[(jh + 2097152) >> 3]);

          sink = (data[k >> 3]);
          sinkNq = (data[(k + 524288) >> 3]);

          // complex multiplication
          tmpReal = (
            (
              (imagjh) *
              (sink)
            )
            +
            (
              (realjh) *
              (sinkNq)
            )
          );
          tmpImag = (
            (
              (imagjh) *
              (sinkNq)
            )
            -
            (
              (realjh) *
              (sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 3] = (realj - tmpReal);
          data[((jh + 2097152) | 0) >> 3] = (imagj - tmpImag);
          data[j >> 3] = (realj + tmpReal);
          data[((j + 2097152) | 0) >> 3] = (imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f64_524288_raw = function (stdlib, foreign, buffer) {


  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.000011984224905356572;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 8388608,
      s1 = 10485760,
      s2 = 10485760,
      s3 = 12582912,
      s4 = 12582912;

    data[1048576] = 0.0;
    data[1179648] = 1.0;
    data[1310720] = 0.0;
    data[1441792] = -1.0;
    data[1572864] = 0.0;

    for (i = 1; (i | 0) < 131072; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = (tmp);
      data[s1 >> 3] = (tmp);
      data[s4 >> 3] = (tmp);
      data[s2 >> 3] = (-tmp);
      data[s3 >> 3] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = 0.0,
      sinkNq = 0.0,
      realj = 0.0,
      imagj = 0.0,
      realjh = 0.0,
      imagjh = 0.0,
      tmpReal = 0.0,
      tmpImag = 0.0;

    // element permutation
    for (i = 0; (i | 0) < 4194304; i = (i + 8) | 0) {
      // bit reversal
      x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 19; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {

        tmpReal = (data[i >> 3]);
        data[i >> 3] = (data[j >> 3]);
        data[j >> 3] = (tmpReal);

        tmpImag = (data[((i + 4194304) | 0) >> 3]);
        data[((i + 4194304) | 0) >> 3] = (data[((j + 4194304) | 0) >> 3]);
        data[((j + 4194304) | 0) >> 3] = (tmpImag);
      }
    }

    step = 2097152;
    half = 8;
    for (width = 16; (width | 0) <= 4194304; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 4194304; i = (i + width) | 0) {
        k = 8388608;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 8) | 0) {
          jh = (j + half) | 0;

          realj = (data[j >> 3]);
          imagj = (data[(j + 4194304) >> 3]);

          realjh = (data[jh >> 3]);
          imagjh = (data[(jh + 4194304) >> 3]);

          sink = (data[k >> 3]);
          sinkNq = (data[(k + 1048576) >> 3]);

          // complex multiplication
          tmpReal = (
            (
              (imagjh) *
              (sink)
            )
            +
            (
              (realjh) *
              (sinkNq)
            )
          );
          tmpImag = (
            (
              (imagjh) *
              (sinkNq)
            )
            -
            (
              (realjh) *
              (sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 3] = (realj - tmpReal);
          data[((jh + 4194304) | 0) >> 3] = (imagj - tmpImag);
          data[j >> 3] = (realj + tmpReal);
          data[((j + 4194304) | 0) >> 3] = (imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_f64_1048576_raw = function (stdlib, foreign, buffer) {


  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.000005992112452678286;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 16777216,
      s1 = 20971520,
      s2 = 20971520,
      s3 = 25165824,
      s4 = 25165824;

    data[2097152] = 0.0;
    data[2359296] = 1.0;
    data[2621440] = 0.0;
    data[2883584] = -1.0;
    data[3145728] = 0.0;

    for (i = 1; (i | 0) < 262144; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = (tmp);
      data[s1 >> 3] = (tmp);
      data[s4 >> 3] = (tmp);
      data[s2 >> 3] = (-tmp);
      data[s3 >> 3] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      x = 0,
      half = 0,
      ihalf = 0,
      jh = 0,
      step = 0,
      width = 0,
      sink = 0.0,
      sinkNq = 0.0,
      realj = 0.0,
      imagj = 0.0,
      realjh = 0.0,
      imagjh = 0.0,
      tmpReal = 0.0,
      tmpImag = 0.0;

    // element permutation
    for (i = 0; (i | 0) < 8388608; i = (i + 8) | 0) {
      // bit reversal
      x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 20; k = (k + 1) | 0) {
        j = j << 1;
        j = j | (x & 1);
        x = x >> 1;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {

        tmpReal = (data[i >> 3]);
        data[i >> 3] = (data[j >> 3]);
        data[j >> 3] = (tmpReal);

        tmpImag = (data[((i + 8388608) | 0) >> 3]);
        data[((i + 8388608) | 0) >> 3] = (data[((j + 8388608) | 0) >> 3]);
        data[((j + 8388608) | 0) >> 3] = (tmpImag);
      }
    }

    step = 4194304;
    half = 8;
    for (width = 16; (width | 0) <= 8388608; width = (width * 2) | 0) {
      for (i = 0; (i | 0) < 8388608; i = (i + width) | 0) {
        k = 16777216;
        ihalf = (i + half) | 0;
        for (j = i; (j | 0) < (ihalf | 0); j = (j + 8) | 0) {
          jh = (j + half) | 0;

          realj = (data[j >> 3]);
          imagj = (data[(j + 8388608) >> 3]);

          realjh = (data[jh >> 3]);
          imagjh = (data[(jh + 8388608) >> 3]);

          sink = (data[k >> 3]);
          sinkNq = (data[(k + 2097152) >> 3]);

          // complex multiplication
          tmpReal = (
            (
              (imagjh) *
              (sink)
            )
            +
            (
              (realjh) *
              (sinkNq)
            )
          );
          tmpImag = (
            (
              (imagjh) *
              (sinkNq)
            )
            -
            (
              (realjh) *
              (sink)
            )
          );

          // Radix-2 butterfly
          data[jh >> 3] = (realj - tmpReal);
          data[((jh + 8388608) | 0) >> 3] = (imagj - tmpImag);
          data[j >> 3] = (realj + tmpReal);
          data[((j + 8388608) | 0) >> 3] = (imagj + tmpImag);

          k = (k + step) | 0;
        }
      }
      step = step >> 1;
      half = half << 1;
    }
  }

  return {
    init: init,
    transform: transform
  };
};


/* eslint camelcase:0  */


},{}],4:[function(require,module,exports){
'use strict';

/**
Fast Fourier transform (FFT).
Cooley–Tukey algorithm.
Assumes `real` and `imag` arrays have the same width.
*/

function bitReversal (x, bits) {
  var res = 0;
  while (bits--) {
    res <<= 1;
    res |= x & 1;
    x >>= 1;
  }
  return res;
}

function log2 (N) {
  return Math.log(N) / Math.log(2);
}

module.exports = function fftDitRadix2 (real, imag) {
  var log2N,
    i,
    j,
    N,
    k,
    half,
    step,
    twoPiByN,
    angle,
    sin = [],
    cos = [],
    tmpReal,
    tmpImag,
    width;

  N = real.length;
  log2N = log2(N);
  twoPiByN = Math.PI / N * 2;

  /* initialize Sin / Cos tables */
  for (k = 0; k < N; k++) {
    angle = twoPiByN * k;
    sin.push(Math.sin(angle));
    cos.push(Math.cos(angle));
  }

  // element permutation
  for (i = 0; i < N; i++) {
    j = bitReversal(i, log2N);
    if (j > i) {
      tmpReal = real[i];
      real[i] = real[j];
      real[j] = tmpReal;
      tmpImag = imag[i];
      imag[i] = imag[j];
      imag[j] = tmpImag;
    }
  }

  for (width = 2; width <= N; width *= 2) {
    step = N / width;
    half = width / 2;
    for (i = 0; i < N; i += width) {
      k = 0;
      for (j = i; j < i + half; j++) {

        // complex multiplication
        tmpReal =  real[j + half] * cos[k] + imag[j + half] * sin[k];
        tmpImag = -real[j + half] * sin[k] + imag[j + half] * cos[k];

        // Radix-2 butterfly
        real[j + half] = real[j] - tmpReal;
        imag[j + half] = imag[j] - tmpImag;
        real[j]        = real[j] + tmpReal;
        imag[j]        = imag[j] + tmpImag;

        k += step;
      }
    }
  }
};

},{}],5:[function(require,module,exports){
'use strict';

/**
    Fast Fourier transform (FFT).
    Cooley–Tukey algorithm.
    Assumes `real` and `imag` arrays have the same width.
*/

function fftDitRadix2 () {
  var sin = [];

  function bitReversal (x, log2N) {
    var res = 0;
    while (log2N--) {
      res <<= 1;
      res |= x & 1;
      x >>= 1;
    }
    return res;
  }

  /**
        element permutation
    */
  function permutation (real, imag) {
    var i,
      j,
      tmp,
      N,
      log2N;

    N = real.length;
    log2N = Math.log(N) / Math.log(2);

    for (i = 0; i < N; i++) {
      j = bitReversal(i, log2N);
      if (j > i) {
        tmp = real[i];
        real[i] = real[j];
        real[j] = tmp;
        tmp = imag[i];
        imag[i] = imag[j];
        imag[j] = tmp;
      }
    }
  }

  /**
        initialize Sin / Cos tables
    */
  function initTwiddles (input) {
    var twoPiByN,
      count,
      N,
      NQ,
      tmp,
      s0, s1, s2, s3, s4;

    N = input.length;
    NQ = N + N / 4;
    /** check existing tables */
    if (sin && sin.length && sin.length === NQ) {
      return;
    }
    twoPiByN = Math.PI / N * 2;

    switch (Object.prototype.toString.call(input)) {
    case '[object Float64Array]':
      sin = new Float64Array(NQ);
      break;
    case '[object Float32Array]':
      sin = new Float32Array(NQ);
      break;
    default:
      sin = new Array(NQ);
    }

    sin[0] = sin[N / 2] = sin[N] = 0;
    sin[N / 4] = 1;
    sin[3 * (N / 4)] = -1;

    s0 = 0;
    s1 = N / 2;
    s2 = N / 2;
    s3 = N;
    s4 = N;
    count = N / 4 - 1;

    while (count--) {
      s0++; s2++; s4++;
      s1--; s3--;
      tmp = Math.sin(twoPiByN * s0);
      sin[s0] = sin[s1] = sin[s4] = tmp;
      sin[s2] = sin[s3] = -tmp;
    }
  }

  function transform (real, imag) {
    var N,
      Nq,
      i,
      j,
      k,
      half,
      ihalf,
      jh,
      realj,
      imagj,
      realjh,
      imagjh,
      step,
      tmpReal,
      tmpImag,
      width,
      sink,
      sinkNq;

    initTwiddles(real);
    permutation(real, imag);
    N = real.length;
    Nq = N / 4;
    step = N / 2;
    half = 1;
    for (width = 2; width <= N; width *= 2) {

      for (i = 0; i < N; i += width) {
        k = 0;
        ihalf = i + half;

        for (j = i; j < ihalf; j++) {

          // complex multiplication
          realj = real[j];
          imagj = imag[j];
          jh = j + half;
          realjh = real[jh];
          imagjh = imag[jh];
          sink = sin[k];
          sinkNq = sin[k + Nq];
          tmpReal =  realjh * sinkNq + imagjh * sink;
          tmpImag = -realjh * sink   + imagjh * sinkNq;

          // Radix-2 butterfly
          real[jh] = realj - tmpReal;
          imag[jh] = imagj - tmpImag;
          real[j]  = realj + tmpReal;
          imag[j]  = imagj + tmpImag;

          k += step;
        }

      }
      step >>= 1;
      half <<= 1;
    }
  }

  return transform;
}

module.exports = fftDitRadix2;

},{}],6:[function(require,module,exports){
'use strict';

exports.alloc = function (size, base) {
  // allocate space for Real, Imag and Twiddles
  // Assumes Float data

  let byteSize = (1 << base) * size * 13 / 4;
  let i = 0x8000;
  let last = i;
  for (; i < 0x10000000; i <<= 1) {
    if (byteSize & i) {
      last = i;
    }
  }
  byteSize = last << 1;
  // console.log('0x' + byteSize.toString(16));
  return new ArrayBuffer(byteSize);
};

exports.array2heap = function (input, arr, size, offset) {
  for (let i = 0; i < size; i++) {
    arr[i + offset] = input[i];
  }
};

exports.heap2array = function (arr, output, size, offset) {
  for (let i = 0; i < size; i++) {
    output[i] = arr[i + offset];
  }
};


exports.fft_radix4_f32_16_raw = function (stdlib, foreign, buffer) {

  var sin = stdlib.Math.sin,

    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.39269908169872414;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 128,
      s1 = 160,
      s2 = 160,
      s3 = 192,
      s4 = 192;

    data[32] = 0.0;
    data[36] = 1.0;
    data[40] = 0.0;
    data[44] = -1.0;
    data[48] = 0.0;

    for (i = 1; (i | 0) < 4; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = (tmp);
      data[s1 >> 2] = (tmp);
      data[s4 >> 2] = (tmp);
      data[s2 >> 2] = (-tmp);
      data[s3 >> 2] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      ileg = 0,
      width = 0;

    // element permutation (base-4 digit reversal)
    for (i = 0; (i | 0) < 64; i = (i + 4) | 0) {
      var x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 2; k = (k + 1) | 0) {
        j = j << 2;
        j = j | (x & 3);
        x = x >> 2;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {
        var tmpReal = (data[i >> 2]);
        data[i >> 2] = (data[j >> 2]);
        data[j >> 2] = (tmpReal);

        var tmpImag = (data[((i + 64) | 0) >> 2]);
        data[((i + 64) | 0) >> 2] = (data[((j + 64) | 0) >> 2]);
        data[((j + 64) | 0) >> 2] = (tmpImag);
      }
    }

    var step = 16;
    var leg = 4;

    // decimation-in-time
    // data is in normal order

    for (width = 16; (width | 0) <= 64; width = (width << 2) | 0) {
      // per layer

      var leg0 = 0 * leg;
      var leg1 = 1 * leg;
      var leg2 = 2 * leg;
      var leg3 = 3 * leg;

      for (i = 0; (i | 0) < 64; i = (i + width) | 0) {
        // per butterfly group
        k = 0;
        ileg = (i + leg) | 0;

        for (j = i; (j | 0) < (ileg | 0); j = (j + 4) | 0) {
          // per butterfly

          // Data address

          var daddr_re0 = j + leg0;
          var daddr_im0 = daddr_re0 + 64;
          var daddr_re1 = j + leg1;
          var daddr_im1 = daddr_re1 + 64;
          var daddr_re2 = j + leg2;
          var daddr_im2 = daddr_re2 + 64;
          var daddr_re3 = j + leg3;
          var daddr_im3 = daddr_re3 + 64;
          // Load Data

          var y_re0 = (data[daddr_re0 >> 2]);
          var y_im0 = (data[daddr_im0 >> 2]);
          var y_re1 = (data[daddr_re1 >> 2]);
          var y_im1 = (data[daddr_im1 >> 2]);
          var y_re2 = (data[daddr_re2 >> 2]);
          var y_im2 = (data[daddr_im2 >> 2]);
          var y_re3 = (data[daddr_re3 >> 2]);
          var y_im3 = (data[daddr_im3 >> 2]);
          // Twiddle addresses

          var taddr_re0 = 128 + 0 * k;
          var taddr_im0 = taddr_re0 + 16;
          var taddr_re1 = 128 + 1 * k;
          var taddr_im1 = taddr_re1 + 16;
          var taddr_re2 = 128 + 2 * k;
          var taddr_im2 = taddr_re2 + 16;
          var taddr_re3 = 128 + 3 * k;
          var taddr_im3 = taddr_re3 + 16;
          // Load twiddles

          var sin0 = (data[taddr_re0 >> 2]);
          var cos0 = (data[taddr_im0 >> 2]);
          var sin1 = (data[taddr_re1 >> 2]);
          var cos1 = (data[taddr_im1 >> 2]);
          var sin2 = (data[taddr_re2 >> 2]);
          var cos2 = (data[taddr_im2 >> 2]);
          var sin3 = (data[taddr_re3 >> 2]);
          var cos3 = (data[taddr_im3 >> 2]);
          // complex multiplication

          var x_re0 = (((y_im0) * (sin0)) + ((y_re0) * (cos0)));
          var x_im0 = (((y_im0) * (cos0)) - ((y_re0) * (sin0)));

          var x_re1 = (((y_im1) * (sin1)) + ((y_re1) * (cos1)));
          var x_im1 = (((y_im1) * (cos1)) - ((y_re1) * (sin1)));

          var x_re2 = (((y_im2) * (sin2)) + ((y_re2) * (cos2)));
          var x_im2 = (((y_im2) * (cos2)) - ((y_re2) * (sin2)));

          var x_re3 = (((y_im3) * (sin3)) + ((y_re3) * (cos3)));
          var x_im3 = (((y_im3) * (cos3)) - ((y_re3) * (sin3)));

          // Radix-4 butterfly

          var a1 = x_re0 + x_re2;
          var a2 = x_im0 + x_im2;
          var a3 = x_re1 + x_re3;
          var a4 = x_im1 + x_im3;
          var a5 = x_re0 - x_re2;
          var a6 = x_im0 - x_im2;
          var a7 = x_re1 - x_re3;
          var a8 = x_im1 - x_im3;
          var a9 = a1 + a3;
          var a10 = a2 + a4;
          var a11 = a5 + a8;
          var a12 = a6 - a7;
          var a13 = a1 - a3;
          var a14 = a2 - a4;
          var a15 = a5 - a8;
          var a16 = a7 + a6;
          var z_re0 = a9;
          var z_im0 = a10;
          var z_re1 = a11;
          var z_im1 = a12;
          var z_re2 = a13;
          var z_im2 = a14;
          var z_re3 = a15;
          var z_im3 = a16;

          // Store data

          data[daddr_re0 >> 2] = (z_re0);
          data[daddr_im0 >> 2] = (z_im0);

          data[daddr_re1 >> 2] = (z_re1);
          data[daddr_im1 >> 2] = (z_im1);

          data[daddr_re2 >> 2] = (z_re2);
          data[daddr_im2 >> 2] = (z_im2);

          data[daddr_re3 >> 2] = (z_re3);
          data[daddr_im3 >> 2] = (z_im3);

          k = (k + step) | 0;
        }
      }
      step = step >> 2;
      leg = leg << 2;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_radix4_f32_4_raw = function (stdlib, foreign, buffer) {

  var sin = stdlib.Math.sin,

    data = new stdlib.Float32Array(buffer),
    twoPiByN = 1.5707963267948966;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 32,
      s1 = 40,
      s2 = 40,
      s3 = 48,
      s4 = 48;

    data[8] = 0.0;
    data[9] = 1.0;
    data[10] = 0.0;
    data[11] = -1.0;
    data[12] = 0.0;

    for (i = 1; (i | 0) < 1; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = (tmp);
      data[s1 >> 2] = (tmp);
      data[s4 >> 2] = (tmp);
      data[s2 >> 2] = (-tmp);
      data[s3 >> 2] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      ileg = 0,
      width = 0;

    // element permutation (base-4 digit reversal)
    for (i = 0; (i | 0) < 16; i = (i + 4) | 0) {
      var x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 1; k = (k + 1) | 0) {
        j = j << 2;
        j = j | (x & 3);
        x = x >> 2;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {
        var tmpReal = (data[i >> 2]);
        data[i >> 2] = (data[j >> 2]);
        data[j >> 2] = (tmpReal);

        var tmpImag = (data[((i + 16) | 0) >> 2]);
        data[((i + 16) | 0) >> 2] = (data[((j + 16) | 0) >> 2]);
        data[((j + 16) | 0) >> 2] = (tmpImag);
      }
    }

    var step = 4;
    var leg = 4;

    // decimation-in-time
    // data is in normal order

    for (width = 16; (width | 0) <= 16; width = (width << 2) | 0) {
      // per layer

      var leg0 = 0 * leg;
      var leg1 = 1 * leg;
      var leg2 = 2 * leg;
      var leg3 = 3 * leg;

      for (i = 0; (i | 0) < 16; i = (i + width) | 0) {
        // per butterfly group
        k = 0;
        ileg = (i + leg) | 0;

        for (j = i; (j | 0) < (ileg | 0); j = (j + 4) | 0) {
          // per butterfly

          // Data address

          var daddr_re0 = j + leg0;
          var daddr_im0 = daddr_re0 + 16;
          var daddr_re1 = j + leg1;
          var daddr_im1 = daddr_re1 + 16;
          var daddr_re2 = j + leg2;
          var daddr_im2 = daddr_re2 + 16;
          var daddr_re3 = j + leg3;
          var daddr_im3 = daddr_re3 + 16;
          // Load Data

          var y_re0 = (data[daddr_re0 >> 2]);
          var y_im0 = (data[daddr_im0 >> 2]);
          var y_re1 = (data[daddr_re1 >> 2]);
          var y_im1 = (data[daddr_im1 >> 2]);
          var y_re2 = (data[daddr_re2 >> 2]);
          var y_im2 = (data[daddr_im2 >> 2]);
          var y_re3 = (data[daddr_re3 >> 2]);
          var y_im3 = (data[daddr_im3 >> 2]);
          // Twiddle addresses

          var taddr_re0 = 32 + 0 * k;
          var taddr_im0 = taddr_re0 + 4;
          var taddr_re1 = 32 + 1 * k;
          var taddr_im1 = taddr_re1 + 4;
          var taddr_re2 = 32 + 2 * k;
          var taddr_im2 = taddr_re2 + 4;
          var taddr_re3 = 32 + 3 * k;
          var taddr_im3 = taddr_re3 + 4;
          // Load twiddles

          var sin0 = (data[taddr_re0 >> 2]);
          var cos0 = (data[taddr_im0 >> 2]);
          var sin1 = (data[taddr_re1 >> 2]);
          var cos1 = (data[taddr_im1 >> 2]);
          var sin2 = (data[taddr_re2 >> 2]);
          var cos2 = (data[taddr_im2 >> 2]);
          var sin3 = (data[taddr_re3 >> 2]);
          var cos3 = (data[taddr_im3 >> 2]);
          // complex multiplication

          var x_re0 = (((y_im0) * (sin0)) + ((y_re0) * (cos0)));
          var x_im0 = (((y_im0) * (cos0)) - ((y_re0) * (sin0)));

          var x_re1 = (((y_im1) * (sin1)) + ((y_re1) * (cos1)));
          var x_im1 = (((y_im1) * (cos1)) - ((y_re1) * (sin1)));

          var x_re2 = (((y_im2) * (sin2)) + ((y_re2) * (cos2)));
          var x_im2 = (((y_im2) * (cos2)) - ((y_re2) * (sin2)));

          var x_re3 = (((y_im3) * (sin3)) + ((y_re3) * (cos3)));
          var x_im3 = (((y_im3) * (cos3)) - ((y_re3) * (sin3)));

          // Radix-4 butterfly

          var a1 = x_re0 + x_re2;
          var a2 = x_im0 + x_im2;
          var a3 = x_re1 + x_re3;
          var a4 = x_im1 + x_im3;
          var a5 = x_re0 - x_re2;
          var a6 = x_im0 - x_im2;
          var a7 = x_re1 - x_re3;
          var a8 = x_im1 - x_im3;
          var a9 = a1 + a3;
          var a10 = a2 + a4;
          var a11 = a5 + a8;
          var a12 = a6 - a7;
          var a13 = a1 - a3;
          var a14 = a2 - a4;
          var a15 = a5 - a8;
          var a16 = a7 + a6;
          var z_re0 = a9;
          var z_im0 = a10;
          var z_re1 = a11;
          var z_im1 = a12;
          var z_re2 = a13;
          var z_im2 = a14;
          var z_re3 = a15;
          var z_im3 = a16;

          // Store data

          data[daddr_re0 >> 2] = (z_re0);
          data[daddr_im0 >> 2] = (z_im0);

          data[daddr_re1 >> 2] = (z_re1);
          data[daddr_im1 >> 2] = (z_im1);

          data[daddr_re2 >> 2] = (z_re2);
          data[daddr_im2 >> 2] = (z_im2);

          data[daddr_re3 >> 2] = (z_re3);
          data[daddr_im3 >> 2] = (z_im3);

          k = (k + step) | 0;
        }
      }
      step = step >> 2;
      leg = leg << 2;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_radix4_f32_1024_raw = function (stdlib, foreign, buffer) {

  var sin = stdlib.Math.sin,

    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.006135923151542565;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 8192,
      s1 = 10240,
      s2 = 10240,
      s3 = 12288,
      s4 = 12288;

    data[2048] = 0.0;
    data[2304] = 1.0;
    data[2560] = 0.0;
    data[2816] = -1.0;
    data[3072] = 0.0;

    for (i = 1; (i | 0) < 256; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = (tmp);
      data[s1 >> 2] = (tmp);
      data[s4 >> 2] = (tmp);
      data[s2 >> 2] = (-tmp);
      data[s3 >> 2] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      ileg = 0,
      width = 0;

    // element permutation (base-4 digit reversal)
    for (i = 0; (i | 0) < 4096; i = (i + 4) | 0) {
      var x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 5; k = (k + 1) | 0) {
        j = j << 2;
        j = j | (x & 3);
        x = x >> 2;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {
        var tmpReal = (data[i >> 2]);
        data[i >> 2] = (data[j >> 2]);
        data[j >> 2] = (tmpReal);

        var tmpImag = (data[((i + 4096) | 0) >> 2]);
        data[((i + 4096) | 0) >> 2] = (data[((j + 4096) | 0) >> 2]);
        data[((j + 4096) | 0) >> 2] = (tmpImag);
      }
    }

    var step = 1024;
    var leg = 4;

    // decimation-in-time
    // data is in normal order

    for (width = 16; (width | 0) <= 4096; width = (width << 2) | 0) {
      // per layer

      var leg0 = 0 * leg;
      var leg1 = 1 * leg;
      var leg2 = 2 * leg;
      var leg3 = 3 * leg;

      for (i = 0; (i | 0) < 4096; i = (i + width) | 0) {
        // per butterfly group
        k = 0;
        ileg = (i + leg) | 0;

        for (j = i; (j | 0) < (ileg | 0); j = (j + 4) | 0) {
          // per butterfly

          // Data address

          var daddr_re0 = j + leg0;
          var daddr_im0 = daddr_re0 + 4096;
          var daddr_re1 = j + leg1;
          var daddr_im1 = daddr_re1 + 4096;
          var daddr_re2 = j + leg2;
          var daddr_im2 = daddr_re2 + 4096;
          var daddr_re3 = j + leg3;
          var daddr_im3 = daddr_re3 + 4096;
          // Load Data

          var y_re0 = (data[daddr_re0 >> 2]);
          var y_im0 = (data[daddr_im0 >> 2]);
          var y_re1 = (data[daddr_re1 >> 2]);
          var y_im1 = (data[daddr_im1 >> 2]);
          var y_re2 = (data[daddr_re2 >> 2]);
          var y_im2 = (data[daddr_im2 >> 2]);
          var y_re3 = (data[daddr_re3 >> 2]);
          var y_im3 = (data[daddr_im3 >> 2]);
          // Twiddle addresses

          var taddr_re0 = 8192 + 0 * k;
          var taddr_im0 = taddr_re0 + 1024;
          var taddr_re1 = 8192 + 1 * k;
          var taddr_im1 = taddr_re1 + 1024;
          var taddr_re2 = 8192 + 2 * k;
          var taddr_im2 = taddr_re2 + 1024;
          var taddr_re3 = 8192 + 3 * k;
          var taddr_im3 = taddr_re3 + 1024;
          // Load twiddles

          var sin0 = (data[taddr_re0 >> 2]);
          var cos0 = (data[taddr_im0 >> 2]);
          var sin1 = (data[taddr_re1 >> 2]);
          var cos1 = (data[taddr_im1 >> 2]);
          var sin2 = (data[taddr_re2 >> 2]);
          var cos2 = (data[taddr_im2 >> 2]);
          var sin3 = (data[taddr_re3 >> 2]);
          var cos3 = (data[taddr_im3 >> 2]);
          // complex multiplication

          var x_re0 = (((y_im0) * (sin0)) + ((y_re0) * (cos0)));
          var x_im0 = (((y_im0) * (cos0)) - ((y_re0) * (sin0)));

          var x_re1 = (((y_im1) * (sin1)) + ((y_re1) * (cos1)));
          var x_im1 = (((y_im1) * (cos1)) - ((y_re1) * (sin1)));

          var x_re2 = (((y_im2) * (sin2)) + ((y_re2) * (cos2)));
          var x_im2 = (((y_im2) * (cos2)) - ((y_re2) * (sin2)));

          var x_re3 = (((y_im3) * (sin3)) + ((y_re3) * (cos3)));
          var x_im3 = (((y_im3) * (cos3)) - ((y_re3) * (sin3)));

          // Radix-4 butterfly

          var a1 = x_re0 + x_re2;
          var a2 = x_im0 + x_im2;
          var a3 = x_re1 + x_re3;
          var a4 = x_im1 + x_im3;
          var a5 = x_re0 - x_re2;
          var a6 = x_im0 - x_im2;
          var a7 = x_re1 - x_re3;
          var a8 = x_im1 - x_im3;
          var a9 = a1 + a3;
          var a10 = a2 + a4;
          var a11 = a5 + a8;
          var a12 = a6 - a7;
          var a13 = a1 - a3;
          var a14 = a2 - a4;
          var a15 = a5 - a8;
          var a16 = a7 + a6;
          var z_re0 = a9;
          var z_im0 = a10;
          var z_re1 = a11;
          var z_im1 = a12;
          var z_re2 = a13;
          var z_im2 = a14;
          var z_re3 = a15;
          var z_im3 = a16;

          // Store data

          data[daddr_re0 >> 2] = (z_re0);
          data[daddr_im0 >> 2] = (z_im0);

          data[daddr_re1 >> 2] = (z_re1);
          data[daddr_im1 >> 2] = (z_im1);

          data[daddr_re2 >> 2] = (z_re2);
          data[daddr_im2 >> 2] = (z_im2);

          data[daddr_re3 >> 2] = (z_re3);
          data[daddr_im3 >> 2] = (z_im3);

          k = (k + step) | 0;
        }
      }
      step = step >> 2;
      leg = leg << 2;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_radix4_f32_64_raw = function (stdlib, foreign, buffer) {

  var sin = stdlib.Math.sin,

    data = new stdlib.Float32Array(buffer),
    twoPiByN = 0.09817477042468103;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 512,
      s1 = 640,
      s2 = 640,
      s3 = 768,
      s4 = 768;

    data[128] = 0.0;
    data[144] = 1.0;
    data[160] = 0.0;
    data[176] = -1.0;
    data[192] = 0.0;

    for (i = 1; (i | 0) < 16; i = (i + 1) | 0) {
      s0 = (s0 + 4) | 0;
      s1 = (s1 - 4) | 0;
      s2 = (s2 + 4) | 0;
      s3 = (s3 - 4) | 0;
      s4 = (s4 + 4) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 2] = (tmp);
      data[s1 >> 2] = (tmp);
      data[s4 >> 2] = (tmp);
      data[s2 >> 2] = (-tmp);
      data[s3 >> 2] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      ileg = 0,
      width = 0;

    // element permutation (base-4 digit reversal)
    for (i = 0; (i | 0) < 256; i = (i + 4) | 0) {
      var x = (i | 0) >> 2;
      j = 0;
      for (k = 0; (k | 0) < 3; k = (k + 1) | 0) {
        j = j << 2;
        j = j | (x & 3);
        x = x >> 2;
      }
      j = j << 2;
      if ((j | 0) > (i | 0)) {
        var tmpReal = (data[i >> 2]);
        data[i >> 2] = (data[j >> 2]);
        data[j >> 2] = (tmpReal);

        var tmpImag = (data[((i + 256) | 0) >> 2]);
        data[((i + 256) | 0) >> 2] = (data[((j + 256) | 0) >> 2]);
        data[((j + 256) | 0) >> 2] = (tmpImag);
      }
    }

    var step = 64;
    var leg = 4;

    // decimation-in-time
    // data is in normal order

    for (width = 16; (width | 0) <= 256; width = (width << 2) | 0) {
      // per layer

      var leg0 = 0 * leg;
      var leg1 = 1 * leg;
      var leg2 = 2 * leg;
      var leg3 = 3 * leg;

      for (i = 0; (i | 0) < 256; i = (i + width) | 0) {
        // per butterfly group
        k = 0;
        ileg = (i + leg) | 0;

        for (j = i; (j | 0) < (ileg | 0); j = (j + 4) | 0) {
          // per butterfly

          // Data address

          var daddr_re0 = j + leg0;
          var daddr_im0 = daddr_re0 + 256;
          var daddr_re1 = j + leg1;
          var daddr_im1 = daddr_re1 + 256;
          var daddr_re2 = j + leg2;
          var daddr_im2 = daddr_re2 + 256;
          var daddr_re3 = j + leg3;
          var daddr_im3 = daddr_re3 + 256;
          // Load Data

          var y_re0 = (data[daddr_re0 >> 2]);
          var y_im0 = (data[daddr_im0 >> 2]);
          var y_re1 = (data[daddr_re1 >> 2]);
          var y_im1 = (data[daddr_im1 >> 2]);
          var y_re2 = (data[daddr_re2 >> 2]);
          var y_im2 = (data[daddr_im2 >> 2]);
          var y_re3 = (data[daddr_re3 >> 2]);
          var y_im3 = (data[daddr_im3 >> 2]);
          // Twiddle addresses

          var taddr_re0 = 512 + 0 * k;
          var taddr_im0 = taddr_re0 + 64;
          var taddr_re1 = 512 + 1 * k;
          var taddr_im1 = taddr_re1 + 64;
          var taddr_re2 = 512 + 2 * k;
          var taddr_im2 = taddr_re2 + 64;
          var taddr_re3 = 512 + 3 * k;
          var taddr_im3 = taddr_re3 + 64;
          // Load twiddles

          var sin0 = (data[taddr_re0 >> 2]);
          var cos0 = (data[taddr_im0 >> 2]);
          var sin1 = (data[taddr_re1 >> 2]);
          var cos1 = (data[taddr_im1 >> 2]);
          var sin2 = (data[taddr_re2 >> 2]);
          var cos2 = (data[taddr_im2 >> 2]);
          var sin3 = (data[taddr_re3 >> 2]);
          var cos3 = (data[taddr_im3 >> 2]);
          // complex multiplication

          var x_re0 = (((y_im0) * (sin0)) + ((y_re0) * (cos0)));
          var x_im0 = (((y_im0) * (cos0)) - ((y_re0) * (sin0)));

          var x_re1 = (((y_im1) * (sin1)) + ((y_re1) * (cos1)));
          var x_im1 = (((y_im1) * (cos1)) - ((y_re1) * (sin1)));

          var x_re2 = (((y_im2) * (sin2)) + ((y_re2) * (cos2)));
          var x_im2 = (((y_im2) * (cos2)) - ((y_re2) * (sin2)));

          var x_re3 = (((y_im3) * (sin3)) + ((y_re3) * (cos3)));
          var x_im3 = (((y_im3) * (cos3)) - ((y_re3) * (sin3)));

          // Radix-4 butterfly

          var a1 = x_re0 + x_re2;
          var a2 = x_im0 + x_im2;
          var a3 = x_re1 + x_re3;
          var a4 = x_im1 + x_im3;
          var a5 = x_re0 - x_re2;
          var a6 = x_im0 - x_im2;
          var a7 = x_re1 - x_re3;
          var a8 = x_im1 - x_im3;
          var a9 = a1 + a3;
          var a10 = a2 + a4;
          var a11 = a5 + a8;
          var a12 = a6 - a7;
          var a13 = a1 - a3;
          var a14 = a2 - a4;
          var a15 = a5 - a8;
          var a16 = a7 + a6;
          var z_re0 = a9;
          var z_im0 = a10;
          var z_re1 = a11;
          var z_im1 = a12;
          var z_re2 = a13;
          var z_im2 = a14;
          var z_re3 = a15;
          var z_im3 = a16;

          // Store data

          data[daddr_re0 >> 2] = (z_re0);
          data[daddr_im0 >> 2] = (z_im0);

          data[daddr_re1 >> 2] = (z_re1);
          data[daddr_im1 >> 2] = (z_im1);

          data[daddr_re2 >> 2] = (z_re2);
          data[daddr_im2 >> 2] = (z_im2);

          data[daddr_re3 >> 2] = (z_re3);
          data[daddr_im3 >> 2] = (z_im3);

          k = (k + step) | 0;
        }
      }
      step = step >> 2;
      leg = leg << 2;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_radix4_f64_16_raw = function (stdlib, foreign, buffer) {

  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.39269908169872414;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 256,
      s1 = 320,
      s2 = 320,
      s3 = 384,
      s4 = 384;

    data[32] = 0.0;
    data[36] = 1.0;
    data[40] = 0.0;
    data[44] = -1.0;
    data[48] = 0.0;

    for (i = 1; (i | 0) < 4; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = (tmp);
      data[s1 >> 3] = (tmp);
      data[s4 >> 3] = (tmp);
      data[s2 >> 3] = (-tmp);
      data[s3 >> 3] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      ileg = 0,
      width = 0;

    // element permutation (base-4 digit reversal)
    for (i = 0; (i | 0) < 128; i = (i + 8) | 0) {
      var x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 2; k = (k + 1) | 0) {
        j = j << 2;
        j = j | (x & 3);
        x = x >> 2;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {
        var tmpReal = (data[i >> 3]);
        data[i >> 3] = (data[j >> 3]);
        data[j >> 3] = (tmpReal);

        var tmpImag = (data[((i + 128) | 0) >> 3]);
        data[((i + 128) | 0) >> 3] = (data[((j + 128) | 0) >> 3]);
        data[((j + 128) | 0) >> 3] = (tmpImag);
      }
    }

    var step = 32;
    var leg = 8;

    // decimation-in-time
    // data is in normal order

    for (width = 32; (width | 0) <= 128; width = (width << 2) | 0) {
      // per layer

      var leg0 = 0 * leg;
      var leg1 = 1 * leg;
      var leg2 = 2 * leg;
      var leg3 = 3 * leg;

      for (i = 0; (i | 0) < 128; i = (i + width) | 0) {
        // per butterfly group
        k = 0;
        ileg = (i + leg) | 0;

        for (j = i; (j | 0) < (ileg | 0); j = (j + 8) | 0) {
          // per butterfly

          // Data address

          var daddr_re0 = j + leg0;
          var daddr_im0 = daddr_re0 + 128;
          var daddr_re1 = j + leg1;
          var daddr_im1 = daddr_re1 + 128;
          var daddr_re2 = j + leg2;
          var daddr_im2 = daddr_re2 + 128;
          var daddr_re3 = j + leg3;
          var daddr_im3 = daddr_re3 + 128;
          // Load Data

          var y_re0 = (data[daddr_re0 >> 3]);
          var y_im0 = (data[daddr_im0 >> 3]);
          var y_re1 = (data[daddr_re1 >> 3]);
          var y_im1 = (data[daddr_im1 >> 3]);
          var y_re2 = (data[daddr_re2 >> 3]);
          var y_im2 = (data[daddr_im2 >> 3]);
          var y_re3 = (data[daddr_re3 >> 3]);
          var y_im3 = (data[daddr_im3 >> 3]);
          // Twiddle addresses

          var taddr_re0 = 256 + 0 * k;
          var taddr_im0 = taddr_re0 + 32;
          var taddr_re1 = 256 + 1 * k;
          var taddr_im1 = taddr_re1 + 32;
          var taddr_re2 = 256 + 2 * k;
          var taddr_im2 = taddr_re2 + 32;
          var taddr_re3 = 256 + 3 * k;
          var taddr_im3 = taddr_re3 + 32;
          // Load twiddles

          var sin0 = (data[taddr_re0 >> 3]);
          var cos0 = (data[taddr_im0 >> 3]);
          var sin1 = (data[taddr_re1 >> 3]);
          var cos1 = (data[taddr_im1 >> 3]);
          var sin2 = (data[taddr_re2 >> 3]);
          var cos2 = (data[taddr_im2 >> 3]);
          var sin3 = (data[taddr_re3 >> 3]);
          var cos3 = (data[taddr_im3 >> 3]);
          // complex multiplication

          var x_re0 = (((y_im0) * (sin0)) + ((y_re0) * (cos0)));
          var x_im0 = (((y_im0) * (cos0)) - ((y_re0) * (sin0)));

          var x_re1 = (((y_im1) * (sin1)) + ((y_re1) * (cos1)));
          var x_im1 = (((y_im1) * (cos1)) - ((y_re1) * (sin1)));

          var x_re2 = (((y_im2) * (sin2)) + ((y_re2) * (cos2)));
          var x_im2 = (((y_im2) * (cos2)) - ((y_re2) * (sin2)));

          var x_re3 = (((y_im3) * (sin3)) + ((y_re3) * (cos3)));
          var x_im3 = (((y_im3) * (cos3)) - ((y_re3) * (sin3)));

          // Radix-4 butterfly

          var a1 = x_re0 + x_re2;
          var a2 = x_im0 + x_im2;
          var a3 = x_re1 + x_re3;
          var a4 = x_im1 + x_im3;
          var a5 = x_re0 - x_re2;
          var a6 = x_im0 - x_im2;
          var a7 = x_re1 - x_re3;
          var a8 = x_im1 - x_im3;
          var a9 = a1 + a3;
          var a10 = a2 + a4;
          var a11 = a5 + a8;
          var a12 = a6 - a7;
          var a13 = a1 - a3;
          var a14 = a2 - a4;
          var a15 = a5 - a8;
          var a16 = a7 + a6;
          var z_re0 = a9;
          var z_im0 = a10;
          var z_re1 = a11;
          var z_im1 = a12;
          var z_re2 = a13;
          var z_im2 = a14;
          var z_re3 = a15;
          var z_im3 = a16;

          // Store data

          data[daddr_re0 >> 3] = (z_re0);
          data[daddr_im0 >> 3] = (z_im0);

          data[daddr_re1 >> 3] = (z_re1);
          data[daddr_im1 >> 3] = (z_im1);

          data[daddr_re2 >> 3] = (z_re2);
          data[daddr_im2 >> 3] = (z_im2);

          data[daddr_re3 >> 3] = (z_re3);
          data[daddr_im3 >> 3] = (z_im3);

          k = (k + step) | 0;
        }
      }
      step = step >> 2;
      leg = leg << 2;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_radix4_f64_4_raw = function (stdlib, foreign, buffer) {

  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 1.5707963267948966;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 64,
      s1 = 80,
      s2 = 80,
      s3 = 96,
      s4 = 96;

    data[8] = 0.0;
    data[9] = 1.0;
    data[10] = 0.0;
    data[11] = -1.0;
    data[12] = 0.0;

    for (i = 1; (i | 0) < 1; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = (tmp);
      data[s1 >> 3] = (tmp);
      data[s4 >> 3] = (tmp);
      data[s2 >> 3] = (-tmp);
      data[s3 >> 3] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      ileg = 0,
      width = 0;

    // element permutation (base-4 digit reversal)
    for (i = 0; (i | 0) < 32; i = (i + 8) | 0) {
      var x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 1; k = (k + 1) | 0) {
        j = j << 2;
        j = j | (x & 3);
        x = x >> 2;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {
        var tmpReal = (data[i >> 3]);
        data[i >> 3] = (data[j >> 3]);
        data[j >> 3] = (tmpReal);

        var tmpImag = (data[((i + 32) | 0) >> 3]);
        data[((i + 32) | 0) >> 3] = (data[((j + 32) | 0) >> 3]);
        data[((j + 32) | 0) >> 3] = (tmpImag);
      }
    }

    var step = 8;
    var leg = 8;

    // decimation-in-time
    // data is in normal order

    for (width = 32; (width | 0) <= 32; width = (width << 2) | 0) {
      // per layer

      var leg0 = 0 * leg;
      var leg1 = 1 * leg;
      var leg2 = 2 * leg;
      var leg3 = 3 * leg;

      for (i = 0; (i | 0) < 32; i = (i + width) | 0) {
        // per butterfly group
        k = 0;
        ileg = (i + leg) | 0;

        for (j = i; (j | 0) < (ileg | 0); j = (j + 8) | 0) {
          // per butterfly

          // Data address

          var daddr_re0 = j + leg0;
          var daddr_im0 = daddr_re0 + 32;
          var daddr_re1 = j + leg1;
          var daddr_im1 = daddr_re1 + 32;
          var daddr_re2 = j + leg2;
          var daddr_im2 = daddr_re2 + 32;
          var daddr_re3 = j + leg3;
          var daddr_im3 = daddr_re3 + 32;
          // Load Data

          var y_re0 = (data[daddr_re0 >> 3]);
          var y_im0 = (data[daddr_im0 >> 3]);
          var y_re1 = (data[daddr_re1 >> 3]);
          var y_im1 = (data[daddr_im1 >> 3]);
          var y_re2 = (data[daddr_re2 >> 3]);
          var y_im2 = (data[daddr_im2 >> 3]);
          var y_re3 = (data[daddr_re3 >> 3]);
          var y_im3 = (data[daddr_im3 >> 3]);
          // Twiddle addresses

          var taddr_re0 = 64 + 0 * k;
          var taddr_im0 = taddr_re0 + 8;
          var taddr_re1 = 64 + 1 * k;
          var taddr_im1 = taddr_re1 + 8;
          var taddr_re2 = 64 + 2 * k;
          var taddr_im2 = taddr_re2 + 8;
          var taddr_re3 = 64 + 3 * k;
          var taddr_im3 = taddr_re3 + 8;
          // Load twiddles

          var sin0 = (data[taddr_re0 >> 3]);
          var cos0 = (data[taddr_im0 >> 3]);
          var sin1 = (data[taddr_re1 >> 3]);
          var cos1 = (data[taddr_im1 >> 3]);
          var sin2 = (data[taddr_re2 >> 3]);
          var cos2 = (data[taddr_im2 >> 3]);
          var sin3 = (data[taddr_re3 >> 3]);
          var cos3 = (data[taddr_im3 >> 3]);
          // complex multiplication

          var x_re0 = (((y_im0) * (sin0)) + ((y_re0) * (cos0)));
          var x_im0 = (((y_im0) * (cos0)) - ((y_re0) * (sin0)));

          var x_re1 = (((y_im1) * (sin1)) + ((y_re1) * (cos1)));
          var x_im1 = (((y_im1) * (cos1)) - ((y_re1) * (sin1)));

          var x_re2 = (((y_im2) * (sin2)) + ((y_re2) * (cos2)));
          var x_im2 = (((y_im2) * (cos2)) - ((y_re2) * (sin2)));

          var x_re3 = (((y_im3) * (sin3)) + ((y_re3) * (cos3)));
          var x_im3 = (((y_im3) * (cos3)) - ((y_re3) * (sin3)));

          // Radix-4 butterfly

          var a1 = x_re0 + x_re2;
          var a2 = x_im0 + x_im2;
          var a3 = x_re1 + x_re3;
          var a4 = x_im1 + x_im3;
          var a5 = x_re0 - x_re2;
          var a6 = x_im0 - x_im2;
          var a7 = x_re1 - x_re3;
          var a8 = x_im1 - x_im3;
          var a9 = a1 + a3;
          var a10 = a2 + a4;
          var a11 = a5 + a8;
          var a12 = a6 - a7;
          var a13 = a1 - a3;
          var a14 = a2 - a4;
          var a15 = a5 - a8;
          var a16 = a7 + a6;
          var z_re0 = a9;
          var z_im0 = a10;
          var z_re1 = a11;
          var z_im1 = a12;
          var z_re2 = a13;
          var z_im2 = a14;
          var z_re3 = a15;
          var z_im3 = a16;

          // Store data

          data[daddr_re0 >> 3] = (z_re0);
          data[daddr_im0 >> 3] = (z_im0);

          data[daddr_re1 >> 3] = (z_re1);
          data[daddr_im1 >> 3] = (z_im1);

          data[daddr_re2 >> 3] = (z_re2);
          data[daddr_im2 >> 3] = (z_im2);

          data[daddr_re3 >> 3] = (z_re3);
          data[daddr_im3 >> 3] = (z_im3);

          k = (k + step) | 0;
        }
      }
      step = step >> 2;
      leg = leg << 2;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_radix4_f64_1024_raw = function (stdlib, foreign, buffer) {

  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.006135923151542565;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 16384,
      s1 = 20480,
      s2 = 20480,
      s3 = 24576,
      s4 = 24576;

    data[2048] = 0.0;
    data[2304] = 1.0;
    data[2560] = 0.0;
    data[2816] = -1.0;
    data[3072] = 0.0;

    for (i = 1; (i | 0) < 256; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = (tmp);
      data[s1 >> 3] = (tmp);
      data[s4 >> 3] = (tmp);
      data[s2 >> 3] = (-tmp);
      data[s3 >> 3] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      ileg = 0,
      width = 0;

    // element permutation (base-4 digit reversal)
    for (i = 0; (i | 0) < 8192; i = (i + 8) | 0) {
      var x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 5; k = (k + 1) | 0) {
        j = j << 2;
        j = j | (x & 3);
        x = x >> 2;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {
        var tmpReal = (data[i >> 3]);
        data[i >> 3] = (data[j >> 3]);
        data[j >> 3] = (tmpReal);

        var tmpImag = (data[((i + 8192) | 0) >> 3]);
        data[((i + 8192) | 0) >> 3] = (data[((j + 8192) | 0) >> 3]);
        data[((j + 8192) | 0) >> 3] = (tmpImag);
      }
    }

    var step = 2048;
    var leg = 8;

    // decimation-in-time
    // data is in normal order

    for (width = 32; (width | 0) <= 8192; width = (width << 2) | 0) {
      // per layer

      var leg0 = 0 * leg;
      var leg1 = 1 * leg;
      var leg2 = 2 * leg;
      var leg3 = 3 * leg;

      for (i = 0; (i | 0) < 8192; i = (i + width) | 0) {
        // per butterfly group
        k = 0;
        ileg = (i + leg) | 0;

        for (j = i; (j | 0) < (ileg | 0); j = (j + 8) | 0) {
          // per butterfly

          // Data address

          var daddr_re0 = j + leg0;
          var daddr_im0 = daddr_re0 + 8192;
          var daddr_re1 = j + leg1;
          var daddr_im1 = daddr_re1 + 8192;
          var daddr_re2 = j + leg2;
          var daddr_im2 = daddr_re2 + 8192;
          var daddr_re3 = j + leg3;
          var daddr_im3 = daddr_re3 + 8192;
          // Load Data

          var y_re0 = (data[daddr_re0 >> 3]);
          var y_im0 = (data[daddr_im0 >> 3]);
          var y_re1 = (data[daddr_re1 >> 3]);
          var y_im1 = (data[daddr_im1 >> 3]);
          var y_re2 = (data[daddr_re2 >> 3]);
          var y_im2 = (data[daddr_im2 >> 3]);
          var y_re3 = (data[daddr_re3 >> 3]);
          var y_im3 = (data[daddr_im3 >> 3]);
          // Twiddle addresses

          var taddr_re0 = 16384 + 0 * k;
          var taddr_im0 = taddr_re0 + 2048;
          var taddr_re1 = 16384 + 1 * k;
          var taddr_im1 = taddr_re1 + 2048;
          var taddr_re2 = 16384 + 2 * k;
          var taddr_im2 = taddr_re2 + 2048;
          var taddr_re3 = 16384 + 3 * k;
          var taddr_im3 = taddr_re3 + 2048;
          // Load twiddles

          var sin0 = (data[taddr_re0 >> 3]);
          var cos0 = (data[taddr_im0 >> 3]);
          var sin1 = (data[taddr_re1 >> 3]);
          var cos1 = (data[taddr_im1 >> 3]);
          var sin2 = (data[taddr_re2 >> 3]);
          var cos2 = (data[taddr_im2 >> 3]);
          var sin3 = (data[taddr_re3 >> 3]);
          var cos3 = (data[taddr_im3 >> 3]);
          // complex multiplication

          var x_re0 = (((y_im0) * (sin0)) + ((y_re0) * (cos0)));
          var x_im0 = (((y_im0) * (cos0)) - ((y_re0) * (sin0)));

          var x_re1 = (((y_im1) * (sin1)) + ((y_re1) * (cos1)));
          var x_im1 = (((y_im1) * (cos1)) - ((y_re1) * (sin1)));

          var x_re2 = (((y_im2) * (sin2)) + ((y_re2) * (cos2)));
          var x_im2 = (((y_im2) * (cos2)) - ((y_re2) * (sin2)));

          var x_re3 = (((y_im3) * (sin3)) + ((y_re3) * (cos3)));
          var x_im3 = (((y_im3) * (cos3)) - ((y_re3) * (sin3)));

          // Radix-4 butterfly

          var a1 = x_re0 + x_re2;
          var a2 = x_im0 + x_im2;
          var a3 = x_re1 + x_re3;
          var a4 = x_im1 + x_im3;
          var a5 = x_re0 - x_re2;
          var a6 = x_im0 - x_im2;
          var a7 = x_re1 - x_re3;
          var a8 = x_im1 - x_im3;
          var a9 = a1 + a3;
          var a10 = a2 + a4;
          var a11 = a5 + a8;
          var a12 = a6 - a7;
          var a13 = a1 - a3;
          var a14 = a2 - a4;
          var a15 = a5 - a8;
          var a16 = a7 + a6;
          var z_re0 = a9;
          var z_im0 = a10;
          var z_re1 = a11;
          var z_im1 = a12;
          var z_re2 = a13;
          var z_im2 = a14;
          var z_re3 = a15;
          var z_im3 = a16;

          // Store data

          data[daddr_re0 >> 3] = (z_re0);
          data[daddr_im0 >> 3] = (z_im0);

          data[daddr_re1 >> 3] = (z_re1);
          data[daddr_im1 >> 3] = (z_im1);

          data[daddr_re2 >> 3] = (z_re2);
          data[daddr_im2 >> 3] = (z_im2);

          data[daddr_re3 >> 3] = (z_re3);
          data[daddr_im3 >> 3] = (z_im3);

          k = (k + step) | 0;
        }
      }
      step = step >> 2;
      leg = leg << 2;
    }
  }

  return {
    init: init,
    transform: transform
  };
};

exports.fft_radix4_f64_64_raw = function (stdlib, foreign, buffer) {

  var sin = stdlib.Math.sin,

    data = new stdlib.Float64Array(buffer),
    twoPiByN = 0.09817477042468103;

  function init () {
    var i = 0,
      tmp = 0.0,
      s0 = 1024,
      s1 = 1280,
      s2 = 1280,
      s3 = 1536,
      s4 = 1536;

    data[128] = 0.0;
    data[144] = 1.0;
    data[160] = 0.0;
    data[176] = -1.0;
    data[192] = 0.0;

    for (i = 1; (i | 0) < 16; i = (i + 1) | 0) {
      s0 = (s0 + 8) | 0;
      s1 = (s1 - 8) | 0;
      s2 = (s2 + 8) | 0;
      s3 = (s3 - 8) | 0;
      s4 = (s4 + 8) | 0;
      tmp = sin(
        +(
          +(twoPiByN) *
          +((i + 0) | 0)
        )
      );
      data[s0 >> 3] = (tmp);
      data[s1 >> 3] = (tmp);
      data[s4 >> 3] = (tmp);
      data[s2 >> 3] = (-tmp);
      data[s3 >> 3] = (-tmp);
    }
  }

  function transform () {
    var i = 0,
      j = 0,
      k = 0,
      ileg = 0,
      width = 0;

    // element permutation (base-4 digit reversal)
    for (i = 0; (i | 0) < 512; i = (i + 8) | 0) {
      var x = (i | 0) >> 3;
      j = 0;
      for (k = 0; (k | 0) < 3; k = (k + 1) | 0) {
        j = j << 2;
        j = j | (x & 3);
        x = x >> 2;
      }
      j = j << 3;
      if ((j | 0) > (i | 0)) {
        var tmpReal = (data[i >> 3]);
        data[i >> 3] = (data[j >> 3]);
        data[j >> 3] = (tmpReal);

        var tmpImag = (data[((i + 512) | 0) >> 3]);
        data[((i + 512) | 0) >> 3] = (data[((j + 512) | 0) >> 3]);
        data[((j + 512) | 0) >> 3] = (tmpImag);
      }
    }

    var step = 128;
    var leg = 8;

    // decimation-in-time
    // data is in normal order

    for (width = 32; (width | 0) <= 512; width = (width << 2) | 0) {
      // per layer

      var leg0 = 0 * leg;
      var leg1 = 1 * leg;
      var leg2 = 2 * leg;
      var leg3 = 3 * leg;

      for (i = 0; (i | 0) < 512; i = (i + width) | 0) {
        // per butterfly group
        k = 0;
        ileg = (i + leg) | 0;

        for (j = i; (j | 0) < (ileg | 0); j = (j + 8) | 0) {
          // per butterfly

          // Data address

          var daddr_re0 = j + leg0;
          var daddr_im0 = daddr_re0 + 512;
          var daddr_re1 = j + leg1;
          var daddr_im1 = daddr_re1 + 512;
          var daddr_re2 = j + leg2;
          var daddr_im2 = daddr_re2 + 512;
          var daddr_re3 = j + leg3;
          var daddr_im3 = daddr_re3 + 512;
          // Load Data

          var y_re0 = (data[daddr_re0 >> 3]);
          var y_im0 = (data[daddr_im0 >> 3]);
          var y_re1 = (data[daddr_re1 >> 3]);
          var y_im1 = (data[daddr_im1 >> 3]);
          var y_re2 = (data[daddr_re2 >> 3]);
          var y_im2 = (data[daddr_im2 >> 3]);
          var y_re3 = (data[daddr_re3 >> 3]);
          var y_im3 = (data[daddr_im3 >> 3]);
          // Twiddle addresses

          var taddr_re0 = 1024 + 0 * k;
          var taddr_im0 = taddr_re0 + 128;
          var taddr_re1 = 1024 + 1 * k;
          var taddr_im1 = taddr_re1 + 128;
          var taddr_re2 = 1024 + 2 * k;
          var taddr_im2 = taddr_re2 + 128;
          var taddr_re3 = 1024 + 3 * k;
          var taddr_im3 = taddr_re3 + 128;
          // Load twiddles

          var sin0 = (data[taddr_re0 >> 3]);
          var cos0 = (data[taddr_im0 >> 3]);
          var sin1 = (data[taddr_re1 >> 3]);
          var cos1 = (data[taddr_im1 >> 3]);
          var sin2 = (data[taddr_re2 >> 3]);
          var cos2 = (data[taddr_im2 >> 3]);
          var sin3 = (data[taddr_re3 >> 3]);
          var cos3 = (data[taddr_im3 >> 3]);
          // complex multiplication

          var x_re0 = (((y_im0) * (sin0)) + ((y_re0) * (cos0)));
          var x_im0 = (((y_im0) * (cos0)) - ((y_re0) * (sin0)));

          var x_re1 = (((y_im1) * (sin1)) + ((y_re1) * (cos1)));
          var x_im1 = (((y_im1) * (cos1)) - ((y_re1) * (sin1)));

          var x_re2 = (((y_im2) * (sin2)) + ((y_re2) * (cos2)));
          var x_im2 = (((y_im2) * (cos2)) - ((y_re2) * (sin2)));

          var x_re3 = (((y_im3) * (sin3)) + ((y_re3) * (cos3)));
          var x_im3 = (((y_im3) * (cos3)) - ((y_re3) * (sin3)));

          // Radix-4 butterfly

          var a1 = x_re0 + x_re2;
          var a2 = x_im0 + x_im2;
          var a3 = x_re1 + x_re3;
          var a4 = x_im1 + x_im3;
          var a5 = x_re0 - x_re2;
          var a6 = x_im0 - x_im2;
          var a7 = x_re1 - x_re3;
          var a8 = x_im1 - x_im3;
          var a9 = a1 + a3;
          var a10 = a2 + a4;
          var a11 = a5 + a8;
          var a12 = a6 - a7;
          var a13 = a1 - a3;
          var a14 = a2 - a4;
          var a15 = a5 - a8;
          var a16 = a7 + a6;
          var z_re0 = a9;
          var z_im0 = a10;
          var z_re1 = a11;
          var z_im1 = a12;
          var z_re2 = a13;
          var z_im2 = a14;
          var z_re3 = a15;
          var z_im3 = a16;

          // Store data

          data[daddr_re0 >> 3] = (z_re0);
          data[daddr_im0 >> 3] = (z_im0);

          data[daddr_re1 >> 3] = (z_re1);
          data[daddr_im1 >> 3] = (z_im1);

          data[daddr_re2 >> 3] = (z_re2);
          data[daddr_im2 >> 3] = (z_im2);

          data[daddr_re3 >> 3] = (z_re3);
          data[daddr_im3 >> 3] = (z_im3);

          k = (k + step) | 0;
        }
      }
      step = step >> 2;
      leg = leg << 2;
    }
  }

  return {
    init: init,
    transform: transform
  };
};


/* eslint camelcase:0 no-console:0 */


},{}],7:[function(require,module,exports){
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

},{}],8:[function(require,module,exports){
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

},{}],9:[function(require,module,exports){
'use strict';

/**
Inverse Discrete Fourier transform (IDFT).
(the slowest possible implementation)
Assumes `inpReal` and `inpImag` arrays have the same size.
*/
module.exports = function (inpReal, inpImag) {
  var N,
    k,
    n,
    angle,
    outReal,
    outImag,
    sumReal,
    sumImag,
    kk,
    sin,
    cos,
    twoPiByN;

  N = inpReal.length;
  twoPiByN = Math.PI / N * 2;

  outReal = new Float64Array(N);
  outImag = new Float64Array(N);

  sin = new Float64Array(N);
  cos = new Float64Array(N);

  /* initialize Sin / Cos tables */
  for (n = 0; n < N; n++) {
    angle = twoPiByN * k;
    sin[n] = Math.sin(angle);
    cos[n] = Math.cos(angle);
  }

  for (n = 0; n < N; n++) {
    sumReal = 0;
    sumImag = 0;
    kk = 0;
    for (k = 0; k < N; k++) {
      sumReal +=  inpReal[k] * cos[kk] - inpImag[k] * sin[kk];
      sumImag +=  inpReal[k] * sin[kk] + inpImag[k] * cos[kk];
      kk = (kk + n) % N;
    }
    outReal[n] = sumReal / N;
    outImag[n] = sumImag / N;
  }
  return [outReal, outImag];
};

},{}],10:[function(require,module,exports){
'use strict';

/**
Inverse Discrete Fourier transform (IDFT).
(the slowest possible implementation)
Assumes `inpReal` and `inpImag` arrays have the same size.
*/
module.exports = function (inpReal, inpImag) {
  var N,
    k,
    n,
    angle,
    outReal = [],
    outImag = [],
    sumReal,
    sumImag,
    kk,
    sin = [],
    cos = [],
    twoPiByN;

  N = inpReal.length;
  twoPiByN = Math.PI / N * 2;
  /* initialize Sin / Cos tables */
  for (n = 0; n < N; n++) {
    angle = twoPiByN * n;
    sin.push(Math.sin(angle));
    cos.push(Math.cos(angle));
  }

  for (n = 0; n < N; n++) {
    sumReal = 0;
    sumImag = 0;
    kk = 0;
    for (k = 0; k < N; k++) {
      sumReal +=  inpReal[k] * cos[kk] - inpImag[k] * sin[kk];
      sumImag +=  inpReal[k] * sin[kk] + inpImag[k] * cos[kk];
      kk = (kk + n) % N;
    }
    outReal.push(sumReal / N);
    outImag.push(sumImag / N);
  }
  return [outReal, outImag];
};

},{}],11:[function(require,module,exports){
'use strict';

const dftSimple = require('./dft-simple');
const idftSimple = require('./idft-simple');
const idftSimpleDouble = require('./idft-simple-double');
const fftDitRadix2 = require('./fft-dit-radix2');
const fftDitRadix2Simple = require('./fft-dit-radix2-simple');
const custom = require('./fft-custom');
const radix4Custom = require('./fft-radix4-custom');
const radix4Interleaved = require('./fft-radix4-interleaved');
const radix4Wasm = require('./fft-radix4-wasm');

module.exports = {
  dft: dftSimple,
  idft: idftSimple,
  fft: fftDitRadix2,
  custom: custom,
  radix4Custom: radix4Custom,
  radix4Interleaved: radix4Interleaved,
  radix4Wasm: radix4Wasm,
  dftSimple: dftSimple,
  idftSimple: idftSimple,
  idftSimpleDouble: idftSimpleDouble,
  fftDitRadix2: fftDitRadix2,
  fftDitRadix2Simple: fftDitRadix2Simple
};

},{"./dft-simple":2,"./fft-custom":3,"./fft-dit-radix2":5,"./fft-dit-radix2-simple":4,"./fft-radix4-custom":6,"./fft-radix4-interleaved":7,"./fft-radix4-wasm":8,"./idft-simple":10,"./idft-simple-double":9}]},{},[1]);
