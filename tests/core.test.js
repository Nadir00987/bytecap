const test = require("node:test");
const assert = require("node:assert/strict");
const { allowance, dimensions, fit, makePDF } = require("../core");
const mock = async (w, h, q) => ({ size: Math.ceil(w * h * q) });
test("targets are decimal KB per file", () =>
  assert.equal(allowance(100, 12, false), 100000));
test("PDF budgets reserve object overhead", () =>
  assert.ok(allowance(100, 3, true) * 3 < 100000));
test("input and page limits", () => {
  for (const args of [
    [9, 1],
    [10, 13],
    [100, 0],
    [10, 12, true],
  ])
    assert.throws(() => allowance(...args));
});
test("long-edge scaling preserves aspect ratio", () =>
  assert.deepEqual(dimensions(2000, 1000, 800), [800, 400]));
test("no upscaling or zero edges", () => {
  assert.deepEqual(dimensions(5, 7, 100), [5, 7]);
  assert.deepEqual(dimensions(1, 8000, 800), [1, 800]);
});
test("keep high quality when it fits", async () =>
  assert.equal((await fit(100, 100, 200, 10000, mock)).quality, 94));
test("find best passing quality in a monotonic fixture", async () =>
  assert.equal((await fit(100, 100, 200, 6000, mock)).quality, 60));
test("resize if quality alone cannot fit", async () => {
  const r = await fit(1400, 700, 1600, 9000, mock);
  assert.ok(r.w < 1400 && r.blob.size <= 9000);
});
test("unattainable targets report errors", async () =>
  await assert.rejects(() => fit(80, 80, 80, 20, async () => ({ size: 21 }))));
test("PDF rejects empty or non-JPEG inputs", async () => {
  await assert.rejects(makePDF([]));
  await assert.rejects(makePDF([{ w: 1, h: 2, blob: new Blob(["X"]) }]));
});
test("binary stream offsets and orientation", async () => {
  const blob = new Blob([Uint8Array.of(255, 216, 255, 217)], {
    type: "image/jpeg",
  });
  const pdf = await makePDF([
    { w: 44, h: 26, blob },
    { w: 5, h: 12, blob },
  ]);
  const raw = Buffer.from(await pdf.arrayBuffer()).toString("latin1");
  assert.match(raw, /\/Count 2/);
  assert.match(raw, /842 595/);
  assert.match(raw, /595 842/);
  const x = Number(raw.match(/startxref\n(\d+)/)[1]);
  assert.equal(raw.slice(x, x + 4), "xref");
  raw
    .slice(x)
    .split("\n")
    .slice(3, 11)
    .forEach((row, i) =>
      assert.ok(
        raw.slice(Number(row.slice(0, 10))).startsWith(i + 1 + " 0 obj"),
      ),
    );
});
