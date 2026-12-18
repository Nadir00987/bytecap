"use strict";
const $ = (id) => document.getElementById(id);
function notice(message = "") {
  $("notice").textContent = message;
  $("notice").hidden = !message;
}
function download(name, data, type = "text/plain;charset=utf-8") {
  const el = document.createElement("a");
  el.href = URL.createObjectURL(new Blob([data], { type }));
  el.download = name;
  document.body.append(el);
  el.click();
  el.remove();
  setTimeout(() => URL.revokeObjectURL(el.href), 30000);
}
function textNode(tag, text, cls = "") {
  const el = document.createElement(tag);
  el.className = cls;
  el.textContent = text;
  return el;
}
$("open").onclick = () => $("file").click();
function busy(active) {
  $("demo").disabled = active;
  $("open").disabled = active;
  document.body.dataset.ready = active ? "no" : "yes";
}
async function task(fn) {
  if ($("open").disabled) return;
  busy(true);
  notice();
  try {
    await fn();
  } catch (e) {
    notice(e.message || "Could not read this file.");
  } finally {
    busy(false);
  }
}
$("file").onchange = () => {
  const files = [...$("file").files];
  $("file").value = "";
  if (files.length) task(() => loadFiles(files));
};
$("demo").onclick = () => task(demo);

async function decode(file) {
  if (
    !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
    file.size > 20 * 1024 * 1024
  )
    throw Error("Choose a JPEG, PNG or WebP image up to 20 MiB.");
  let image;
  try {
    image = await createImageBitmap(file);
  } catch {
    throw Error("Could not decode the image. Try another PNG, JPEG or WebP.");
  }
  if (image.width * image.height > 20000000 || Math.max(image.width, image.height) > 8192) {
    image.close();
    throw Error("Use an image up to 20 megapixels and 8192 pixels per side.");
  }
  return image;
}
function encode(canvas, type = "image/png", quality) {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob && blob.type === type
          ? resolve(blob)
          : reject(Error("This browser cannot encode the chosen format.")),
      type,
      quality,
    ),
  );
}

let originals = [],
  results = [],
  pdf,
  urls = [],
  processing = false,
  isDemo = false;
const kb = (n) => (n >= 1000000 ? (n / 1e6).toFixed(2) + " MB" : (n / 1000).toFixed(1) + " KB");
const combined = () => $("mode").selectedIndex === 1;
function inspect(i) {
  const r = results[i];
  if (!r) return;
  $("photo").src = urls[i];
  $("photo").classList.remove("big");
  $("info").textContent =
    r.w +
    " × " +
    r.h +
    " px · " +
    r.blob.size.toLocaleString() +
    " bytes · Quality " +
    r.quality +
    "%";
  $("viewer").showModal();
}
function action(label, fn, cls = "") {
  const btn = textNode("button", label, cls);
  btn.onclick = fn;
  return btn;
}
function render() {
  urls.forEach((u) => URL.revokeObjectURL(u));
  urls = [];
  $("list").replaceChildren();
  const total = originals.reduce((n, f) => n + f.size, 0);
  const out = pdf?.size ?? results.reduce((n, r) => n + r.blob.size, 0);
  $("input").textContent = kb(total);
  $("output").textContent = out ? kb(out) : "—";
  $("delta").textContent = out > total ? "Larger by" : "Saved";
  $("saved").textContent = out ? Math.abs(Math.round(100 * (1 - out / total))) + "%" : "—";
  $("source").textContent =
    (isDemo ? "Demo · " : "") + originals.length + " file" + (originals.length === 1 ? "" : "s");
  $("pdf").hidden = !pdf;
  $("help").textContent = pdf
    ? "Use Earlier or Later to reorder pages, then fit again. Inspect each page before sharing."
    : "Select a finished thumbnail to check quality. Choose images to replace the list.";
  originals.forEach((file, i) => {
    const r = results[i],
      row = document.createElement("article");
    const thumb = action("", () => inspect(i), "thumb");
    thumb.setAttribute("aria-label", "Inspect image " + (i + 1));
    thumb.disabled = !r;
    const img = new Image();
    img.alt = "";
    if (r) {
      urls.push(URL.createObjectURL(r.blob));
      img.src = urls[i];
      thumb.append(img);
    } else thumb.textContent = "Page " + (i + 1);
    const desc = textNode("div", "", "desc"),
      ops = textNode("div", "", "ops");
    desc.append(
      textNode("strong", file.name),
      textNode(
        "small",
        r ? kb(file.size) + " to " + kb(r.blob.size) + " · " + r.w + " × " + r.h : kb(file.size),
      ),
    );
    if (r) {
      const meter = document.createElement("meter");
      meter.max = r.budget;
      meter.value = r.blob.size;
      meter.setAttribute("aria-label", "Bytes used");
      desc.append(meter);
      desc.append(textNode("small", r.blob.size.toLocaleString() + " bytes", "mono"));
    }
    if (combined() && originals.length > 1) {
      for (const [step, title] of [
        [-1, "Earlier"],
        [1, "Later"],
      ]) {
        if (originals[i + step])
          ops.append(
            action(title, () => {
              [originals[i], originals[i + step]] = [originals[i + step], originals[i]];
              invalidate();
            }),
          );
      }
    }
    if (originals.length > 1)
      ops.append(
        action("Remove", () => {
          originals.splice(i, 1);
          invalidate();
        }),
      );
    if (r && !combined())
      ops.append(
        action(
          "Save " + (r.blob.type === "image/jpeg" ? "JPG" : "WebP"),
          () =>
            download(
              "image-" + (i + 1) + (r.blob.type === "image/jpeg" ? ".jpg" : ".webp"),
              r.blob,
              r.blob.type,
            ),
          "primary",
        ),
      );
    row.append(thumb, desc, ops);
    $("list").append(row);
  });
}
function invalidate() {
  results = [];
  pdf = null;
  render();
  $("status").textContent = "Fit to update";
  $("format").disabled = combined();
  if (combined()) $("format").selectedIndex = 0;
}
async function processImages() {
  if (processing) return;
  processing = true;
  const limit = Number($("target").value),
    edge = Number($("edge").value);
  const mode = combined(),
    format = mode || $("format").selectedIndex === 0 ? "image/jpeg" : "image/webp";
  const controls = document.querySelectorAll("aside button,aside input,aside select");
  controls.forEach((el) => (el.disabled = true));
  $("list").inert = true;
  $("pdf").hidden = true;
  try {
    const budget = allowance(limit, originals.length, mode),
      finished = [];
    for (const file of originals) {
      $("status").textContent = "Encoding " + (finished.length + 1) + " of " + originals.length;
      const img = await decode(file),
        canvas = document.createElement("canvas"),
        ctx = canvas.getContext("2d", { alpha: false });
      canvas.width = 0;
      try {
        const result = await fit(img.width, img.height, edge, budget, (w, h, q) => {
          if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
            ctx.fillStyle = "white";
            ctx.fillRect(0, 0, w, h);
            ctx.imageSmoothingQuality = "high";
            ctx.drawImage(img, 0, 0, w, h);
          }
          return encode(canvas, format, q);
        });
        finished.push({ ...result, budget });
      } finally {
        img.close();
        canvas.width = 0;
      }
    }
    const documentBlob = mode ? await makePDF(finished) : null;
    if (documentBlob && documentBlob.size > limit * 1000) throw Error("Raise the PDF limit.");
    results = finished;
    pdf = documentBlob;
    $("status").textContent = pdf
      ? pdf.size.toLocaleString() + " bytes · within limit"
      : "All within limit";
  } catch (e) {
    $("status").textContent = "Check settings";
    results = [];
    pdf = null;
    throw e;
  } finally {
    controls.forEach((el) => (el.disabled = false));
    $("format").disabled = combined();
    $("list").inert = false;
    processing = false;
    render();
  }
}
async function loadFiles(files, sample = false) {
  if (files.length > 12 || files.reduce((n, f) => n + f.size, 0) > 60 * 1024 * 1024)
    throw Error("Choose up to 12 photos totaling 60 MiB or less.");
  originals = files;
  isDemo = sample;
  invalidate();
  await processImages();
}
async function demo() {
  $("mode").selectedIndex = 0;
  $("format").selectedIndex = 0;
  $("target").value = 100;
  $("edge").value = 1600;
  const files = [];
  for (const [i, name] of ["Orbit", "Summit", "Current"].entries()) {
    const cv = document.createElement("canvas");
    cv.width = 1440;
    cv.height = 1080;
    const c = cv.getContext("2d"),
      [bg, fg, accent] = [
        ["#381744", "#ff946f", "#faeac8"],
        ["#174652", "#c3dbaf", "#fbe27d"],
        ["#3324a1", "#ab9eff", "#fc9cc6"],
      ][i];
    c.fillStyle = bg;
    c.fillRect(0, 0, 1440, 1080);
    c.save();
    c.translate(1030, 490);
    c.rotate(-0.45);
    for (let k = 0; k < 17; k++) {
      c.beginPath();
      c.strokeStyle = k % 3 === 0 ? accent : fg;
      c.lineWidth = 11;
      if (i === 0) c.ellipse(0, k * 14, 460 - k * 13, 385 - k * 16, 0, 0, Math.PI * 2);
      if (i === 1) {
        c.moveTo(-690, 290 + k * 30);
        c.lineTo(-40, -410 + k * 33);
        c.lineTo(530, 270 + k * 30);
      }
      if (i === 2) {
        c.moveTo(-700, -260 + k * 40);
        c.bezierCurveTo(-40, -900 + k * 40, -120, 460 + k * 40, 640, -140 + k * 40);
      }
      c.stroke();
    }
    c.restore();
    c.fillStyle = accent;
    c.font = "bold 150px Arial";
    c.fillText(name, 85, 902);
    c.font = "bold 40px Arial";
    c.fillText("PRINT SERIES   /   0" + (i + 1), 90, 110);
    c.font = "38px Arial";
    c.fillText("NADIR NAWAZ   ·   STUDIO", 90, 995);
    files.push(new File([await encode(cv)], name.toLowerCase() + ".png", { type: "image/png" }));
  }
  await loadFiles(files, true);
}
for (const id of ["target", "mode", "edge", "format"]) $(id).oninput = invalidate;
for (const btn of document.querySelectorAll(".presets button"))
  btn.onclick = () => {
    $("target").value = btn.textContent;
    invalidate();
  };
$("process").onclick = () => task(processImages);
$("pdf").onclick = () => download("pages.pdf", pdf, "application/pdf");
$("close").onclick = () => $("viewer").close();
$("photo").onclick = () => $("photo").classList.toggle("big");
$("demo").click();
