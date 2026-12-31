<span><img align="right" src="logo.png"/></span>

# *Fourier*
[![NPM version](https://img.shields.io/npm/v/fourier.svg)](https://www.npmjs.com/package/fourier)
[![Linux](https://github.com/drom/fourier/actions/workflows/linux.yml/badge.svg)](https://github.com/drom/fourier/actions/workflows/linux.yml)
[![MacOS](https://github.com/drom/fourier/actions/workflows/macos.yml/badge.svg)](https://github.com/drom/fourier/actions/workflows/macos.yml)
[![Windows](https://github.com/drom/fourier/actions/workflows/windows.yml/badge.svg)](https://github.com/drom/fourier/actions/workflows/windows.yml)

Zero-dependency JavaScript & WebAssembly library for discrete transforms, including the [Discrete Fourier Transform](http://en.wikipedia.org/wiki/Discrete_Fourier_transform) (DFT), inverse DFT, and fast Cooley–Tukey radix-2 / radix-4 FFTs.

## Install

### Node.js

```sh
npm i fourier
```

```js
const fourier = require('fourier');
```

### Browser

```html
<script src="https://cdn.jsdelivr.net/npm/fourier/fourier.js"></script>
```

## Choosing an API

| API | Engine | Data Layout | Precision | Sizes (`N`) | Notes |
|-----|--------|-------------|-----------|-------------|-------|
| `radix4Wasm(N, opts)` | WebAssembly (`f64x2` / `f32x4` SIMD or scalar) | Interleaved `[re, im, ...]` | `f64` / `f32` | Power of 2 ≥ 4 | **Fastest.** Auto-detects 128-bit SIMD, falls back to scalar WASM. Zero-copy linear memory views. |
| `radix4Interleaved(N)` | Pure JS | Interleaved `[re, im, ...]` | `f64` / `f32` | Power of 2 ≥ 4 | Out-of-place `transform(out, data)`, mixed radix-2/4. |
| `custom.fft_<t>_<N>_<s>` | Pure JS / `asm.js` | Split `[re... \| im...]` | `f32` / `f64` | `16` .. `524288` | In-place radix-2 DIT on shared `ArrayBuffer` heap. |
| `radix4Custom.fft_radix4_<t>_<N>_raw` | Pure JS | Split `[re... \| im...]` | `f32` / `f64` | `4, 16, 64, 1024` | In-place radix-4 DIT on shared `ArrayBuffer` heap. |
| `fft()` | Pure JS | Separate `(real, imag)` | `f64` / `f32` / Array | Power of 2 | Simple in-place radix-2 DIT. |
| `dft` / `idft` | Pure JS | Separate `(real, imag)` | `f64` / Array | Any `N` | Direct O(N²) reference DFT & inverse DFT. |

## API

### WebAssembly Radix-4 FFT (`radix4Wasm`)

Emits a compact (~1 KB) WebAssembly binary at runtime with zero external dependencies. Automatically uses 128-bit SIMD (`f64x2` or 2-wide `f32x4`) when supported by the runtime and falls back to scalar WASM otherwise.

Input and output are interleaved `Float64Array` (default) or `Float32Array` views (`[re0, im0, re1, im1, ...]`, length `2 * N`) backed directly by `WebAssembly.Memory` (no copying across the JS/WASM boundary).

```js
const fourier = require('fourier');

const N = 1024;
const fft = fourier.radix4Wasm(N); // default: { type: 'f64', simd: auto }
// Single precision: fourier.radix4Wasm(N, { type: 'f32' })
// Force scalar:     fourier.radix4Wasm(N, { type: 'f64', simd: false })

// Write interleaved complex input directly into WASM memory
for (let i = 0; i < N; i++) {
  fft.input[2 * i] = Math.cos(2 * Math.PI * i / N); // real
  fft.input[2 * i + 1] = 0;                         // imag
}

fft.transform();

// Read interleaved complex output from fft.output (length 2 * N)
console.log(fft.output[0], fft.output[1]);
```

- `fourier.radix4Wasm.hasSimd()` — returns `true` if 128-bit WebAssembly SIMD is supported.
- Returned instance properties: `{ size, type, simd, memory, wasmBytes, input, output, transform }`.

### Interleaved Radix-4 FFT (`radix4Interleaved`)

Pure JavaScript mixed radix-2/4 DIT FFT operating on interleaved `[re0, im0, re1, im1, ...]` typed arrays (`Float64Array` or `Float32Array`, length `2 * N`). Fuses digit-reversal into stage 1 via out-of-place `transform(out, data)`.

```js
const fourier = require('fourier');

const N = 1024;
const fft = fourier.radix4Interleaved(N);
const input = new Float64Array(2 * N);
const output = new Float64Array(2 * N);

// Populate input[2 * i] = real, input[2 * i + 1] = imag
fft.transform(output, input);
```

### Split-Array Custom FFT (`custom` & `radix4Custom`)

Cooley–Tukey in-place Decimation in Time (DIT) FFTs generated per data type, vector size, and coding style:

```js
fourier.custom.fft_<type>_<size>_<style>
```

- `type`: `f32` or `f64`
- `size`: `16`, `32`, ..., `524288`
- `style`: `raw` or `asm`

```js
const fourier = require('fourier');

const stdlib = {
  Math: Math,
  Float32Array: Float32Array,
  Float64Array: Float64Array
};

// Allocate heap for real, imag, and twiddle factors (base: 3 = f64, 2 = f32)
const N = 65536;
const heap = fourier.custom.alloc(N, 3);

// Create FFT runner and initialize twiddle factors
const runner = fourier.custom.fft_f64_65536_asm(stdlib, null, heap);
runner.init();

// Copy data into heap, transform in-place, copy out
const view = new Float64Array(heap);
fourier.custom.array2heap(real, view, N, 0);
fourier.custom.array2heap(imag, view, N, N);
runner.transform();
fourier.custom.heap2array(view, real, N, 0);
fourier.custom.heap2array(view, imag, N, N);
```

`fourier.radix4Custom` uses the same heap interface with `fft_radix4_f32_<size>_raw` and `fft_radix4_f64_<size>_raw` for sizes `4, 16, 64, 1024`.

### Simple Split-Array FFT (`fft`)

```js
const transform = fourier.fft();
transform(realArray, imagArray); // in-place
```

### Reference DFT & IDFT (`dft`, `idft`)

```js
const [outReal, outImag] = fourier.dft(realArray, imagArray);
```

$$\large X_k=\sum_{n=0}^{N-1}x_n\cdot e^{-i 2 \pi k n/N}$$

```js
const [outReal, outImag] = fourier.idft(realArray, imagArray);
```

$$\large x_n=\frac{1}{N}\sum_{k=0}^{N-1}X_k\cdot e^{i 2 \pi kn/N}$$

## Scripts

- `npm test` — lint (`eslint`), unit tests (`mocha`), and benchmark suite.
- `npm run benchmark` — run Node.js benchmarks (`bin/benchmark.js`).
- `npm run bro` — rebuild browser bundle (`fourier.js`).

## License

MIT [LICENSE](https://github.com/drom/fourier/blob/master/LICENSE).
