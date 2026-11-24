# Third-party code

## Lemo-Opuscar (MIT)

`crt.js` is adapted from `core/post/crt.js`, and the easing, spring, smooth-noise and monotone-interpolation helpers in
`video.js` are adapted from `core/lib.js`, in **Lemo-Opuscar by Lemomo (LemoLab)**, https://github.com/lemomo-ai/lemo-opuscar.
The changes are: wrapped as classic browser scripts and trimmed to what VVISA Studio uses.

Only the code (the MIT-licensed part) was used. That project's docs and style prompts are licensed CC BY-NC 4.0 and are
**not** included here.

```
MIT License

Copyright (c) 2026 Lemomo (LemoLab)

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and
associated documentation files (the "Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the
following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial
portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT
LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO
EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE
USE OR OTHER DEALINGS IN THE SOFTWARE.
```


## Transformers.js (vendor/transformers.min.js)

`@huggingface/transformers` 3.0.2, Apache License 2.0, https://github.com/huggingface/transformers.js. A copy is served from this site so the speech model can use several threads (a browser only starts worker threads from the page's own origin). It runs Whisper models for the auto captions.
