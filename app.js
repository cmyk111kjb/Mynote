/* domynotes.org — handwriting capture + note renderer */
(function () {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ------------------------------------------------------------------ */
  /* Glyph store                                                         */
  /* ------------------------------------------------------------------ */
  const STORAGE_KEY = "domynotes.glyphs.v1";
  const store = { glyphs: {}, useSample: true };

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (saved && saved.glyphs) {
      store.glyphs = saved.glyphs;
      store.useSample = false;
    }
  } catch (e) { /* private mode etc. */ }

  function persistGlyphs() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ glyphs: store.glyphs }));
    } catch (e) { /* ignore */ }
  }

  function glyphFor(ch) {
    if (store.useSample) return null;
    return store.glyphs[ch] || null;
  }

  function glyphBBox(g) {
    if (g._bbox) return g._bbox;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const stroke of g.strokes) {
      for (const p of stroke) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
    }
    if (!isFinite(minX)) { minX = 0; minY = 0; maxX = 0; maxY = 0; }
    g._bbox = { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
    return g._bbox;
  }

  function learnedCount() {
    return Object.keys(store.glyphs).length;
  }

  /* ------------------------------------------------------------------ */
  /* Seeded random                                                       */
  /* ------------------------------------------------------------------ */
  function mulberry32(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ------------------------------------------------------------------ */
  /* Layout engine                                                       */
  /* ------------------------------------------------------------------ */
  const CAP_REF = 200;   // capture units between top guide and baseline
  const CAP_BASELINE = 300;
  const PAGE_W = 794;

  function layoutText(ctx, text, opts) {
    const f = opts.fontSize;
    const width = opts.width || PAGE_W;
    const left = opts.left != null ? opts.left : 88;
    const right = opts.right != null ? opts.right : 58;
    const top = opts.top != null ? opts.top : 86;
    const bottom = opts.bottom != null ? opts.bottom : 76;
    const lineH = f * 1.72;
    const maxW = width - left - right;
    const mess = (opts.messiness != null ? opts.messiness : 35) / 100;
    const rand = mulberry32(opts.seed || 7);
    const glyphScale = f / CAP_REF;
    const spaceW = f * 0.34;

    const handFont = opts.handFont || "Caveat";
    ctx.font = `${f}px "${handFont}", cursive`;

    function charWidth(ch) {
      const g = glyphFor(ch);
      if (g) {
        const b = glyphBBox(g);
        return Math.max(b.w * glyphScale, f * 0.16) + f * 0.07;
      }
      return ctx.measureText(ch).width + f * 0.03;
    }

    const lines = [];
    const paragraphs = String(text).replace(/\r/g, "").split("\n");

    for (const para of paragraphs) {
      if (para.trim() === "") {
        lines.push({ items: [], width: 0, blank: true });
        continue;
      }
      const words = para.split(/\s+/).filter(Boolean);
      let line = { items: [], width: 0 };
      for (const rawWord of words) {
        const bold = rawWord.startsWith("**") && rawWord.endsWith("**");
        const highlighted = rawWord.startsWith("==") && rawWord.endsWith("==");
        const word = (bold || highlighted) ? rawWord.slice(2, -2) : rawWord;
        const chars = Array.from(word);
        let w = 0;
        for (const ch of chars) w += charWidth(ch);

        if (line.items.length) {
          if (line.width + spaceW + w > maxW) {
            lines.push(line);
            line = { items: [], width: 0 };
          } else {
            line.items.push({ ch: " " });
            line.width += spaceW;
          }
        }

        if (w > maxW) {
          for (const ch of chars) {
            const cw = charWidth(ch);
            if (line.width + cw > maxW && line.items.length) {
              lines.push(line);
              line = { items: [], width: 0 };
            }
            line.items.push({ ch, bold, highlighted });
            line.width += cw;
          }
        } else {
          for (const ch of chars) line.items.push({ ch, bold, highlighted });
          line.width += w;
        }
      }
      lines.push(line);
    }

    const ops = [];
    let y = top + lineH;
    for (const line of lines) {
      let x = left;
      for (const item of line.items) {
        if (item.ch === " ") { x += spaceW; continue; }
        const jitter = (rand() * 2 - 1) * mess;
        const rot = jitter * 0.07;
        const scaleVar = 1 + jitter * 0.05;
        const baseY = y + jitter * f * 0.06;
        const g = glyphFor(item.ch);
        if (g) {
          const b = glyphBBox(g);
          const s = glyphScale * scaleVar;
          const pts = g.strokes.reduce((n, st) => n + st.length, 0);
          ops.push({
            kind: "glyph", glyph: g, x, y: baseY, s, rot, bold: item.bold, highlighted: item.highlighted,
            duration: opts.fast ? clamp(pts * 1.5, 20, 110) : clamp(pts * 11, 150, 1050)
          });
          x += Math.max(b.w * glyphScale, f * 0.16) * scaleVar + f * 0.07;
        } else {
          ops.push({
            kind: "font", ch: item.ch, x, y: baseY, rot, bold: item.bold, highlighted: item.highlighted,
            font: `${f * scaleVar}px "${handFont}", cursive`,
            duration: opts.fast ? 15 : 110
          });
          x += charWidth(item.ch);
        }
      }
      y += lineH;
    }

    const height = Math.max(y - lineH + bottom + 24, opts.minHeight || 0);
    return { ops, height, top, lineH, left, right, bottom, width };
  }

  /* ------------------------------------------------------------------ */
  /* Paper                                                               */
  /* ------------------------------------------------------------------ */
  function drawPaper(ctx, w, h, opts, metrics) {
    ctx.save();
    ctx.fillStyle = "#fffdf8";
    ctx.fillRect(0, 0, w, h);

    const sheen = ctx.createLinearGradient(0, 0, w, 0);
    sheen.addColorStop(0, "rgba(23,32,58,0.035)");
    sheen.addColorStop(0.08, "rgba(23,32,58,0)");
    sheen.addColorStop(0.92, "rgba(23,32,58,0)");
    sheen.addColorStop(1, "rgba(23,32,58,0.04)");
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, w, h);

    const style = opts.paper || "lined";
    if (style === "warm") {
      ctx.fillStyle = "#fff4dc"; ctx.fillRect(0, 0, w, h);
      for (let y = 12; y < h; y += 7) { ctx.strokeStyle = "rgba(151,111,63,.025)"; ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(w,y); ctx.stroke(); }
      ctx.strokeStyle = "rgba(194,148,85,.24)"; ctx.lineWidth = 2; ctx.strokeRect(24, 24, w - 48, h - 48);
    }
    if (style === "exam") {
      ctx.fillStyle = "#fffef9"; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "rgba(48,91,150,.07)"; ctx.fillRect(0,0,w,74);
      ctx.strokeStyle = "rgba(48,91,150,.28)"; ctx.lineWidth = 1;
      for (let y = 90; y < h; y += metrics.lineH * 1.15) { ctx.beginPath(); ctx.moveTo(42,y); ctx.lineTo(w-38,y); ctx.stroke(); }
      ctx.fillStyle = "#41658c"; ctx.font = 'bold 13px "DM Sans", sans-serif'; ctx.fillText("STUDY NOTES", 40, 48);
    }
    if (style === "grid") {
      const step = Math.max(24, metrics.lineH / 1.7);
      ctx.strokeStyle = "rgba(110,150,200,0.20)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = step; x < w; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
      for (let yy = step; yy < h; yy += step) { ctx.moveTo(0, yy); ctx.lineTo(w, yy); }
      ctx.stroke();
    } else if (style === "lined") {
      ctx.strokeStyle = "rgba(115,155,205,0.32)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let yy = metrics.top + metrics.lineH; yy < h - 30; yy += metrics.lineH) {
        ctx.moveTo(34, yy + 10.5);
        ctx.lineTo(w - 28, yy + 10.5);
      }
      ctx.stroke();
      ctx.strokeStyle = "rgba(238,120,135,0.45)";
      ctx.beginPath();
      ctx.moveTo(62.5, 30);
      ctx.lineTo(62.5, h - 26);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* ------------------------------------------------------------------ */
  /* Drawing ops                                                         */
  /* ------------------------------------------------------------------ */
  function traceStroke(ctx, points) {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
    ctx.stroke();
  }

  function traceStrokePartial(ctx, points, p) {
    if (points.length < 2) {
      if (points.length === 1) {
        ctx.beginPath();
        ctx.arc(points[0].x, points[0].y, ctx.lineWidth / 2, 0, Math.PI * 2);
        ctx.fillStyle = ctx.strokeStyle;
        ctx.fill();
      }
      return;
    }
    if (p >= 1) { traceStroke(ctx, points); return; }

    const segLens = [];
    let total = 0;
    for (let i = 1; i < points.length; i++) {
      const d = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
      segLens.push(d);
      total += d;
    }
    let target = total * p;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      const len = segLens[i - 1];
      if (target >= len) {
        ctx.lineTo(points[i].x, points[i].y);
        target -= len;
      } else {
        const t = len === 0 ? 0 : target / len;
        ctx.lineTo(
          points[i - 1].x + (points[i].x - points[i - 1].x) * t,
          points[i - 1].y + (points[i].y - points[i - 1].y) * t
        );
        break;
      }
    }
    ctx.stroke();
  }

  function drawOp(ctx, op, p, ink) {
    ctx.save();
    ctx.translate(op.x, op.y);
    ctx.rotate(op.rot || 0);
    if (op.highlighted) {
      ctx.fillStyle = "rgba(255, 221, 73, .52)";
      ctx.beginPath(); ctx.roundRect(-2, -26, Math.max(10, (op.font ? parseFloat(op.font) : 24) * .48), 29, 3); ctx.fill();
    }
    if (op.kind === "glyph") {
      ctx.scale(op.s, op.s);
      ctx.translate(0, -CAP_BASELINE);
      ctx.strokeStyle = ink;
      ctx.lineWidth = op.bold ? 12 : 8.5;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      const strokes = op.glyph.strokes;
      const count = strokes.length;
      const per = 1 / count;
      for (let i = 0; i < count; i++) {
        const local = clamp((p - i * per) / per, 0, 1);
        if (local <= 0) break;
        traceStrokePartial(ctx, strokes[i], local);
      }
    } else {
      ctx.font = `${op.bold ? "600 " : ""}${op.font}`;
      ctx.fillStyle = ink;
      ctx.globalAlpha = clamp(p * 1.6, 0, 1);
      ctx.textBaseline = "alphabetic";
      ctx.fillText(op.ch, 0, 0);
    }
    ctx.restore();
  }

  function renderToCanvas(canvas, text, opts, animate) {
    const ctx = canvas.getContext("2d");
    const layout = layoutText(ctx, text, opts);
    const w = opts.width || PAGE_W;
    const h = opts.fixedHeight || Math.max(layout.height, opts.minHeight || 0);
    canvas.width = w;
    canvas.height = h;

    const paper = document.createElement("canvas");
    paper.width = w;
    paper.height = h;
    const pctx = paper.getContext("2d");
    drawPaper(pctx, w, h, opts, layout);

    const ink = opts.ink || "#22304f";
    const token = (canvas._renderToken || 0) + 1;
    canvas._renderToken = token;

    if (!animate || reducedMotion) {
      ctx.drawImage(paper, 0, 0);
      for (const op of layout.ops) drawOp(ctx, op, 1, ink);
      return Promise.resolve();
    }

    let t = 0;
    for (const op of layout.ops) {
      op._start = t;
      t += op.duration;
      op._end = t;
    }
    const total = t;
    const start = performance.now();

    return new Promise((resolve) => {
      function frame(now) {
        if (canvas._renderToken !== token) { resolve(); return; }
        const elapsed = now - start;
        ctx.drawImage(paper, 0, 0);
        for (const op of layout.ops) {
          if (elapsed < op._start) break;
          const p = clamp((elapsed - op._start) / op.duration, 0, 1);
          drawOp(ctx, op, p, ink);
        }
        if (elapsed < total) requestAnimationFrame(frame);
        else resolve();
      }
      requestAnimationFrame(frame);
    });
  }

  /* ------------------------------------------------------------------ */
  /* Trainer                                                             */
  /* ------------------------------------------------------------------ */
  const pad = $("#padCanvas");
  const pctx = pad.getContext("2d");
  const PAD_W = 600, PAD_H = 400;
  const TRAIN_ORDER = Array.from("abcdefghijklmnopqrstuvwxyz0123456789.,!?'-");

  const trainer = {
    index: 0,
    strokes: [],
    drawing: false,
    current: null,

    char() { return TRAIN_ORDER[this.index]; },

    init() {
      this.bind();
      this.show();
    },

    bind() {
      const pos = (e) => {
        const r = pad.getBoundingClientRect();
        return {
          x: (e.clientX - r.left) * (PAD_W / r.width),
          y: (e.clientY - r.top) * (PAD_H / r.height)
        };
      };

      pad.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        pad.setPointerCapture(e.pointerId);
        this.drawing = true;
        this.current = [pos(e)];
        this.strokes.push(this.current);
        this.redraw();
      });
      pad.addEventListener("pointermove", (e) => {
        if (!this.drawing) return;
        e.preventDefault();
        const p = pos(e);
        const last = this.current[this.current.length - 1];
        if (Math.hypot(p.x - last.x, p.y - last.y) > 1.5) {
          this.current.push(p);
          this.redraw();
        }
      });
      const end = () => { this.drawing = false; this.current = null; };
      pad.addEventListener("pointerup", end);
      pad.addEventListener("pointercancel", end);
    },

    guides() {
      pctx.fillStyle = "#ffffff";
      pctx.fillRect(0, 0, PAD_W, PAD_H);
      pctx.strokeStyle = "rgba(115,155,205,0.45)";
      pctx.lineWidth = 2;
      pctx.beginPath();
      pctx.moveTo(40, CAP_BASELINE + 0.5);
      pctx.lineTo(PAD_W - 40, CAP_BASELINE + 0.5);
      pctx.stroke();
      pctx.setLineDash([10, 10]);
      pctx.strokeStyle = "rgba(115,155,205,0.35)";
      pctx.beginPath();
      pctx.moveTo(40, 100.5);
      pctx.lineTo(PAD_W - 40, 100.5);
      pctx.stroke();
      pctx.setLineDash([]);
      pctx.strokeStyle = "rgba(238,120,135,0.5)";
      pctx.beginPath();
      pctx.moveTo(88.5, 60);
      pctx.lineTo(88.5, PAD_H - 40);
      pctx.stroke();
      pctx.fillStyle = "rgba(23,32,58,0.28)";
      pctx.font = '20px "DM Sans", sans-serif';
      pctx.fillText("baseline", PAD_W - 120, CAP_BASELINE + 28);
    },

    redraw() {
      this.guides();
      pctx.strokeStyle = "#22304f";
      pctx.lineWidth = 7;
      pctx.lineCap = "round";
      pctx.lineJoin = "round";
      for (const stroke of this.strokes) {
        if (stroke.length === 1) {
          pctx.beginPath();
          pctx.arc(stroke[0].x, stroke[0].y, 3.5, 0, Math.PI * 2);
          pctx.fillStyle = "#22304f";
          pctx.fill();
        } else {
          traceStroke(pctx, stroke);
        }
      }
    },

    show() {
      this.strokes = [];
      this.drawing = false;
      $("#targetChar").textContent = this.char() === " " ? "␣" : this.char();
      $("#trainerCount").textContent = `${this.index + 1} / ${TRAIN_ORDER.length}`;
      $("#trainerBar").style.width = `${(this.index / TRAIN_ORDER.length) * 100}%`;
      this.redraw();
    },

    save() {
      const strokes = this.strokes.filter((s) => s.length > 0);
      if (!strokes.length) return false;
      const copy = strokes.map((s) => s.map((p) => ({ x: p.x, y: p.y })));
      store.glyphs[this.char()] = { strokes: copy };
      store.useSample = false;
      persistGlyphs();
      return true;
    },

    next(skip) {
      if (!skip) this.save();
      if (this.index < TRAIN_ORDER.length - 1) {
        this.index++;
        this.show();
      } else {
        this.finish();
      }
      updateHandStatus();
    },

    back() {
      if (this.index > 0) { this.index--; this.show(); }
    },

    finish() {
      $("#trainerBar").style.width = "100%";
      $("#trainerBody").hidden = true;
      $("#trainerDone").hidden = false;
      const n = learnedCount();
      $("#doneTitle").textContent = n ? "Your handwriting is ready" : "Sample handwriting selected";
      $("#doneText").textContent = n
        ? `${n} character${n === 1 ? "" : "s"} learned. Keep drawing more to make every note more you.`
        : "Draw a few letters any time to switch to your own hand.";
      updateHandStatus();
      renderPreview(false);
    },

    reset() {
      this.index = 0;
      $("#trainerBody").hidden = false;
      $("#trainerDone").hidden = true;
      this.show();
      updateHandStatus();
    }
  };

  /* ------------------------------------------------------------------ */
  /* Studio UI                                                           */
  /* ------------------------------------------------------------------ */
  const notesCanvas = $("#notesCanvas");
  const noteInput = $("#noteInput");

  function currentOptions() {
    return {
      fontSize: parseInt($("#fontSize").value, 10),
      messiness: parseInt($("#messiness").value, 10),
      paper: $("#paperStyle").value,
      handFont: $("#handStyle").value,
      ink: $("#inkColor").value,
      width: PAGE_W,
      minHeight: 1000,
      seed: 11
    };
  }

  function renderPreview(animate) {
    const text = noteInput.value;
    return renderToCanvas(notesCanvas, text, currentOptions(), animate);
  }

  function updateHandStatus() {
    const n = learnedCount();
    const custom = n > 0 && !store.useSample;
    const status = $("#handStatus");
    const badge = $("#previewBadge");
    status.textContent = custom ? `your hand · ${n}` : "sample hand";
    badge.textContent = custom ? `your hand · ${n} glyph${n === 1 ? "" : "s"}` : "sample hand";
    status.classList.toggle("trained", custom);
    badge.classList.toggle("trained", custom);
  }

  let toastTimer = null;
  function toast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2800);
  }

  function updateCount() {
    const n = noteInput.value.length;
    $("#charCount").textContent = `${n} character${n === 1 ? "" : "s"}`;
  }

  const SAMPLES = [
    "Grocery list:\n— ripe avocados\n— good coffee\n— flowers for the table\n— that pasta shape again",
    "Ideas for Saturday:\n1. Farmers market early\n2. Fix the wobbly chair\n3. Read in the park\n4. Call mum back",
    "Project notes\nLaunch is close. Keep the copy short, the buttons round, and the loading state honest.\nShip, then celebrate.",
    "Dear future me,\nYou made it through the week. Drink some water, stretch your shoulders, and be proud of the small things.",
    "Book summary — chapter 4\nThe main argument is simple: attention is a habit, not a talent. Practice returning to the page."
  ];

  function bindUI() {
    const authDialog = $("#authDialog");
    const openAuth = () => { if (authDialog && !authDialog.open) authDialog.showModal(); };
    $("#accountButton").addEventListener("click", () => window.domynotesUser ? window.domynotesAuth.signOut(window.domynotesAuth.auth) : openAuth());
    document.addEventListener("domynotes-auth", (event) => {
      const user = event.detail;
      $("#accountButton").innerHTML = user ? `Sign out · ${user.email.split("@")[0]} ↗` : 'Sign in <span aria-hidden="true">↗</span>';
      if (user && authDialog.open) authDialog.close();
      if (!user) $("#authMessage").textContent = "Sign in or create a free account to make and save notes.";
    });
    const requireAccount = (event) => {
      if (!window.domynotesUser) { event.preventDefault(); event.stopImmediatePropagation(); openAuth(); toast("Sign in to start your study session."); return false; }
      return true;
    };
    ["#generateBtn", "#downloadBtn", "#nextChar", "#skipChar", "#finishTraining", "#useSample"].forEach(id => $(id).addEventListener("click", requireAccount, true));
    $("#authForm").addEventListener("submit", async (event) => {
      event.preventDefault();
      try { await window.domynotesAuth.signInWithEmailAndPassword(window.domynotesAuth.auth, $("#authEmail").value, $("#authPassword").value); }
      catch (error) { $("#authMessage").textContent = error.message.replace("Firebase:", ""); }
    });
    $("#signUpBtn").addEventListener("click", async () => {
      try { await window.domynotesAuth.createUserWithEmailAndPassword(window.domynotesAuth.auth, $("#authEmail").value, $("#authPassword").value); }
      catch (error) { $("#authMessage").textContent = error.message.replace("Firebase:", ""); }
    });
    $("#boldText").addEventListener("click", () => wrapSelection("**"));
    $("#highlightText").addEventListener("click", () => wrapSelection("=="));
    $$(".plan-unavailable").forEach(button => button.addEventListener("click", () => toast("Paid checkout is not connected yet — no charge will be made.")));
    function wrapSelection(marker) {
      const el = noteInput, start = el.selectionStart, end = el.selectionEnd;
      if (start === end) { toast("Select a word in your notes first."); return; }
      el.setRangeText(`${marker}${el.value.slice(start, end)}${marker}`, start, end, "select");
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }
    $("#undoStroke").addEventListener("click", () => { trainer.strokes.pop(); trainer.redraw(); });
    $("#clearPad").addEventListener("click", () => { trainer.strokes = []; trainer.redraw(); });
    $("#nextChar").addEventListener("click", () => trainer.next(false));
    $("#skipChar").addEventListener("click", () => trainer.next(true));
    $("#backChar").addEventListener("click", () => trainer.back());
    $("#finishTraining").addEventListener("click", () => { trainer.save(); trainer.finish(); });
    $("#retrain").addEventListener("click", () => trainer.reset());
    $("#useSample").addEventListener("click", () => {
      store.useSample = true;
      persistGlyphs();
      trainer.finish();
      toast("Sample handwriting it is — draw letters any time to use your own.");
    });

    $("#generateBtn").addEventListener("click", () => {
      const user = window.domynotesUser;
      const words = noteInput.value.trim().split(/\s+/).filter(Boolean).length;
      if (words > 2000) { toast("Keep each note set to 2,000 words or fewer."); return; }
      const quotaKey = `domynotes.free.used.${user.uid}`;
      if (localStorage.getItem(quotaKey) === "yes") { toast("Your free note set has been used. Paid plans are coming soon."); return; }
      renderPreview(true);
      localStorage.setItem(quotaKey, "yes");
      toast("Writing your free study set… ✎");
    });

    $("#downloadBtn").addEventListener("click", () => {
      notesCanvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "domynotes-page.png";
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        toast("Page downloaded. Go stick it on the fridge!");
      });
    });

    $("#surpriseMe").addEventListener("click", () => {
      const pick = SAMPLES[Math.floor(Math.random() * SAMPLES.length)];
      noteInput.value = pick;
      updateCount();
      renderPreview(true);
    });

    let debounce = null;
    noteInput.addEventListener("input", () => {
      updateCount();
      clearTimeout(debounce);
      debounce = setTimeout(() => renderPreview(false), 260);
    });

    ["#paperStyle", "#inkColor", "#handStyle"].forEach((id) => {
      $(id).addEventListener("change", () => renderPreview(false));
    });
    ["#fontSize", "#messiness"].forEach((id) => {
      $(id).addEventListener("input", () => {
        $("#sizeOut").textContent = $("#fontSize").value;
        $("#messOut").textContent = $("#messiness").value;
        clearTimeout(debounce);
        debounce = setTimeout(() => renderPreview(false), 120);
      });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Examples                                                            */
  /* ------------------------------------------------------------------ */
  const EXAMPLES = [
    { text: "MITOSIS\nOne parent cell → two identical daughter cells.\nSame DNA in each new cell.\n\nINTERPHASE\nCell grows and copies its DNA.\n\nPMAT — the four stages\nProphase → Metaphase → Anaphase → Telophase\n\nCYTOKINESIS\nCytoplasm divides. Two cells, same DNA.", fontSize: 28, seed: 3, paper: "lined", ink: "#22304f", fast: true },
    { text: "THE ROAD TO WORLD WAR I\nMAIN CAUSES — M.A.I.N.\nMilitarism · Alliances · Imperialism · Nationalism\n\nJune 28, 1914\nArchduke Franz Ferdinand is assassinated in Sarajevo.\nAustria-Hungary declares war on Serbia a month later.\n\nKEY IDEA\nLong-term tensions made one event spread into war.", fontSize: 28, seed: 12, paper: "lined", ink: "#176b52", fast: true },
    { text: "QUADRATIC FORMULA\nFor ax² + bx + c = 0:\n\nx = (−b ± √(b² − 4ac)) / 2a\n\nDISCRIMINANT\nΔ = b² − 4ac\nΔ > 0: two real roots\nΔ = 0: one real root\nΔ < 0: two complex roots", fontSize: 29, seed: 21, paper: "grid", ink: "#7a3ea1", fast: true }
  ];

  function setupExamples() {
    $$(".example-card").forEach((card, i) => {
      const cfg = EXAMPLES[i];
      const canvas = $("canvas", card);
      const status = $(".example-status", card);
      let showing = false;
      let busy = false;

      const render = () => {
        busy = true;
        const sceneW = canvas.parentElement.clientWidth || 560;
        const sceneH = canvas.parentElement.clientHeight || 640;
        renderToCanvas(canvas, cfg.text, {
          fontSize: cfg.fontSize * (sceneW < 420 ? 0.72 : sceneW < 500 ? 0.84 : 1),
          messiness: 38,
          paper: cfg.paper,
          ink: cfg.ink,
          seed: cfg.seed,
          width: sceneW,
          fixedHeight: sceneH,
          top: 62,
          left: 64,
          right: 34,
          bottom: 35,
          fast: true
        }, true).then(() => { busy = false; });
      };

      const flip = () => {
        showing = !showing;
        card.classList.toggle("show-hand", showing);
        status.textContent = showing ? "written by hand" : "transforming…";
        if (showing && !busy) render();
      };

      setTimeout(() => {
        flip();
        setInterval(flip, 4200 + i * 400);
      }, 1200 + i * 900);
    });
  }

  /* ------------------------------------------------------------------ */
  /* Hero                                                                */
  /* ------------------------------------------------------------------ */
  const HERO_TEXT = "buy flowers\ncall mom\nfinish the sketch\nread 20 pages\n\nsmall joys, big week.";

  function writeHero() {
    const canvas = $("#heroCanvas");
    return renderToCanvas(canvas, HERO_TEXT, {
      fontSize: 33,
      messiness: 30,
      paper: "lined",
      ink: "#22304f",
      seed: 5,
      width: 520,
      fixedHeight: 560,
      top: 66,
      left: 78,
      right: 40,
      bottom: 30
    }, true);
  }

  /* ------------------------------------------------------------------ */
  /* Page chrome                                                         */
  /* ------------------------------------------------------------------ */
  function setupChrome() {
    const nav = $("#nav");
    if (nav) {
      const onScroll = () => nav.classList.toggle("scrolled", window.scrollY > 12);
      window.addEventListener("scroll", onScroll, { passive: true });
      onScroll();
    }

    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add("in");
          io.unobserve(entry.target);
        }
      }
    }, { threshold: 0.12 });
    $$(".reveal").forEach((el) => io.observe(el));

    const hideLoader = () => $("#loader").classList.add("is-hidden");
    window.addEventListener("load", () => setTimeout(hideLoader, 300));
    setTimeout(hideLoader, 3000);

    $("#heroDate").textContent = new Date().toLocaleDateString("en-US", {
      weekday: "short", month: "short", day: "numeric"
    });
  }

  /* ------------------------------------------------------------------ */
  /* Boot                                                                */
  /* ------------------------------------------------------------------ */
  document.addEventListener("DOMContentLoaded", () => {
    setupChrome();
    trainer.init();
    bindUI();
    updateCount();
    updateHandStatus();
    setupExamples();

    let started = false;
    const start = () => {
      if (started) return;
      started = true;
      renderPreview(false);
      const loopHero = () => {
        writeHero().then(() => setTimeout(loopHero, 4200));
      };
      loopHero();
    };

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => setTimeout(start, 60));
      setTimeout(start, 1800); // fallback if font loading hangs
    } else {
      start();
    }
  });
})();