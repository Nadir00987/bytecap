"use strict";
function allowance(kb, count, pdf) {
  if (
    !Number.isInteger(kb) ||
    kb < 10 ||
    kb > 20000 ||
    !Number.isInteger(count) ||
    count < 1 ||
    count > 12
  )
    throw Error("Use 10–20,000 KB and 1–12 images.");
  const result = pdf ? Math.floor((kb * 1000 - 1000 - count * 700) / count) : kb * 1000;
  if (result < 3500) throw Error("Raise the limit or use fewer pages.");
  return result;
}
function dimensions(w, h, edge) {
  const scale = Math.min(1, edge / Math.max(w, h));
  return [Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale))];
}
// Keep only candidates whose actual encoded byte length meets the ceiling.
async function fit(width, height, edge, budget, encode) {
  let size = Math.min(edge, Math.max(width, height));
  for (let attempt = 0; attempt < 12; attempt++) {
    const [w, h] = dimensions(width, height, size);
    let low = 32,
      high = 94,
      best = null;
    const large = await encode(w, h, high / 100);
    if (large.size <= budget) return { w, h, blob: large, quality: high };
    const small = await encode(w, h, low / 100);
    if (small.size <= budget) {
      best = { w, h, blob: small, quality: low };
      while (high - low > 1) {
        const q = Math.floor((low + high) / 2),
          blob = await encode(w, h, q / 100);
        if (blob.size <= budget) {
          low = q;
          best = { w, h, blob, quality: q };
        } else high = q;
      }
      return best;
    }
    if (size <= 64) break;
    size = Math.max(64, Math.floor(size * Math.min(0.8, Math.sqrt(budget / small.size) * 0.93)));
  }
  throw Error("This image cannot fit the limit. Raise the target size.");
}
// Emit binary JPEG streams with byte-counted PDF offsets. One image per A4 page.
async function makePDF(pages) {
  if (!pages.length || pages.length > 12) throw Error("Choose 1–12 pages.");
  let bytes = 0;
  const parts = [],
    offsets = [0];
  function put(s) {
    const data = typeof s === "string" ? new TextEncoder().encode(s) : s;
    parts.push(data);
    bytes += data.byteLength;
  }
  function obj(id) {
    offsets[id] = bytes;
    put(id + " 0 obj\n");
  }
  const end = () => put("\nendobj\n");
  put("%PDF-1.4\n%");
  put(Uint8Array.of(226, 227, 207, 211, 10));
  obj(1);
  put("<< /Type /Catalog /Pages 2 0 R >>");
  end();
  obj(2);
  put(
    "<< /Type /Pages /Count " +
      pages.length +
      " /Kids [" +
      pages.map((_, i) => 3 + i * 3 + " 0 R").join(" ") +
      "] >>",
  );
  end();
  for (let i = 0; i < pages.length; i++) {
    const { w, h, blob } = pages[i],
      id = 3 + 3 * i;
    if (
      blob.type !== "image/jpeg" ||
      !Number.isInteger(w) ||
      !Number.isInteger(h) ||
      w < 1 ||
      h < 1
    )
      throw Error("PDF pages need JPEG images.");
    const [pw, ph] = w > h ? [842, 595] : [595, 842],
      ratio = Math.min((pw - 32) / w, (ph - 32) / h);
    const values = [ratio * w, 0, 0, ratio * h, (pw - ratio * w) / 2, (ph - ratio * h) / 2]
      .map((x) => x.toFixed(3))
      .join(" ");
    const ops = "q\n" + values + " cm\n/I Do\nQ\n";
    obj(id);
    put(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /I ${id + 1} 0 R >> >> /Contents ${id + 2} 0 R >>`,
    );
    end();
    obj(id + 1);
    put(
      `<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${blob.size} >>\nstream\n`,
    );
    put(new Uint8Array(await blob.arrayBuffer()));
    put("\nendstream");
    end();
    obj(id + 2);
    put("<< /Length " + ops.length + " >>\nstream\n" + ops + "endstream");
    end();
  }
  const start = bytes;
  put("xref\n0 " + offsets.length + "\n0000000000 65535 f \n");
  for (const offset of offsets.slice(1)) put(String(offset).padStart(10, "0") + " 00000 n \n");
  put(
    "trailer\n<< /Size " + offsets.length + " /Root 1 0 R >>\nstartxref\n" + start + "\n%%EOF\n",
  );
  return new Blob(parts, { type: "application/pdf" });
}
if (typeof module !== "undefined") module.exports = { allowance, dimensions, fit, makePDF };
