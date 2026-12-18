# Bytecap

[**Try the live compressor**](https://bytecap-nadir.nadyi-s-0679.chatgpt.site) · [Mobile screenshot](docs/mobile.png) · [MIT](LICENSE)

When a form says “maximum 100 KB”, a quality slider makes you guess. Bytecap checks the encoded bytes against your target. Choose a limit per photo or for one combined PDF.

![Bytecap showing the encoded size of three demo posters](docs/desktop.png)

## Try both modes

1. Open the demo. Each poster starts with its own 100 KB limit. Inspect a thumbnail and check the exact bytes.
2. Select **Whole PDF**. Choose **50** and click **Fit to limit**.
3. Reorder pages with **Earlier** or **Later**, then fit again. A PDF download appears only when the combined file fits.
4. Open the exported PDF and check that small text is still legible. Increase the limit if needed.

Use your own batch with **Choose images**. The new selection replaces the existing list. For individual files, choose JPEG or WebP. Click **Fit to limit** after changing settings. Save each result separately.

## How the limit works

- A kilobyte is 1,000 bytes. Targets range from 10 KB to 20,000 KB.
- The browser tries the longest permitted edge without upscaling. The encoder searches quality values from 32 to 94. If the smallest candidate is too large, it reduces the dimensions and tries again.
- Only candidates within the requested budget can be returned. Different browser encoders can produce different results. A converted image can grow relative to a small original.
- Whole PDF mode reserves space for PDF objects, divides the rest evenly, embeds JPEGs on portrait or landscape A4 pages and checks the final byte length. A limit can be too low to fit.
- Pages are images with white margins. They do not contain an OCR text layer or fillable fields.

## Files and development

Open `index.html` offline in a modern browser. The demo draws three fictional print designs locally. The browser app has no runtime dependencies. Use still JPEG, PNG or WebP images. Transparent areas are composited onto white.

A batch accepts up to 12 images and 60 MiB total. Each image is limited to 20 MiB, 20 megapixels and 8192 pixels per side. Use smaller batches on phones. Large images can run out of memory while decoding. WebP output requires encoder support in your browser.

Run `node --test` with Node.js 22 or 24. Tests cover byte ceilings, orientation, page counts, cross-reference offsets and impossible targets. [Browser checks](scripts/browser.cjs) exercise the real encoders and local downloads.

[Contributing](CONTRIBUTING.md) · [Privacy](SECURITY.md) · [Release notes](CHANGELOG.md)

MIT © 2026 Nadir Nawaz
