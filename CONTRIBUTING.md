# Contributing to Bytecap

Start with a small, fictional input that reproduces the issue. Include the expected output, the actual output and the browser or Node version. Remove personal data before sharing anything in public.

## Local workflow

1. Open `index.html` and reproduce the issue. No development server is needed.
2. Put file-format and processing changes in `core.js`. Keep DOM work in `ui.js`.
3. Add a regression test under `tests/`. Run `node --test` with Node.js 22 or 24.
4. Check keyboard navigation, a narrow viewport, an invalid file and a real export. Keep processing local and avoid runtime dependencies.

## A first contribution

Test the encoder against a synthetic high-contrast document at a small target size.

Keep pull requests focused. Explain what changed and which examples you tried.

## Reproduce the browser checks

From the repository root, run the following in a clean development checkout. Playwright is optional for contributors. The shipped app does not use it.

```sh
npm install --no-save --package-lock=false playwright@1.62.1
npx playwright install chromium
npm run test:browser
```

Set `CHROME_BIN` to an existing compatible Chromium executable if needed. The script opens the local app, exercises imports and exports at widths of 1360, 390 and 320 CSS pixels, and rewrites the sample screenshots under `docs/`. Font rendering varies by platform. Inspect the files before committing.

Only use fictional data in examples. Read [SECURITY.md](SECURITY.md) before reporting anything sensitive.
