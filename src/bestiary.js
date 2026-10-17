// BESTIARIO — un habitante distinto por partida.
//
// Cada entrada define su aspecto (9 fotogramas), su lore y los parámetros de
// comportamiento/sonido que consumirá el juego. Este archivo NO altera la
// partida por sí solo: solo describe.
(function (SH) {
  'use strict';

  function spr(w, h, fn) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    var g = c.getContext('2d');
    fn(g, w, h);
    var d = g.getImageData(0, 0, w, h);
    return { w: w, h: h, data: new Uint32Array(d.data.buffer), canvas: c };
  }

  var OUT = '#1b1410';

  // ---------------------------------------------------------------- utilidades

  function limb(g, pts, wd, col, outline) {
    function run(c, lw) {
      g.strokeStyle = c; g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
      for (var i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
      g.stroke();
    }
    run(outline || OUT, wd + 2.4);
    run(col, wd);
  }

  function claw(g, x, y, ang, len, wd, col, tip) {
    g.save(); g.translate(x, y); g.rotate(ang);
    g.fillStyle = OUT;
    g.beginPath();
    g.moveTo(0, -wd - 1); g.quadraticCurveTo(len * 0.55, -wd, len + 1, 0);
    g.quadraticCurveTo(len * 0.55, wd, 0, wd + 1);
    g.closePath(); g.fill();
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(0, -wd); g.quadraticCurveTo(len * 0.55, -wd * 0.8, len, 0);
    g.quadraticCurveTo(len * 0.55, wd * 0.8, 0, wd);
    g.closePath(); g.fill();
    g.fillStyle = tip || '#403c38';
    g.beginPath();
    g.moveTo(len * 0.55, -wd * 0.45); g.quadraticCurveTo(len * 0.8, -wd * 0.2, len, 0);
    g.quadraticCurveTo(len * 0.8, wd * 0.2, len * 0.55, wd * 0.45);
    g.closePath(); g.fill();
    g.restore();
  }

  function blob(g, cx, cy, rx, ry, wob) {
    var n = wob.length, pts = [], k;
    for (k = 0; k < n; k++) {
      var a = k / n * Math.PI * 2;
      pts.push([cx + Math.cos(a) * rx * wob[k], cy + Math.sin(a) * ry * wob[k]]);
    }
    g.beginPath();
    g.moveTo((pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2);
    for (k = 0; k < n; k++) {
      g.quadraticCurveTo(pts[k][0], pts[k][1],
        (pts[k][0] + pts[(k + 1) % n][0]) / 2, (pts[k][1] + pts[(k + 1) % n][1]) / 2);
    }
    g.closePath();
  }

  function wobble(rand, n, amt) {
    var a = [];
    for (var i = 0; i < n; i++) a.push(1 - amt / 2 + rand() * amt);
    return a;
  }

  // Hilera de dientes irregulares a lo largo de una recta
  function teeth(g, x0, y0, x1, y1, n, len, col, rand, flip) {
    var dx = x1 - x0, dy = y1 - y0;
    var nx = -dy, ny = dx, l = Math.hypot(nx, ny) || 1;
    nx /= l; ny /= l;
    if (flip) { nx = -nx; ny = -ny; }
    for (var i = 0; i < n; i++) {
      var t = (i + 0.5) / n;
      var bx = x0 + dx * t, by = y0 + dy * t;
      var tl = len * (0.5 + rand() * 0.9);
      var w = (Math.hypot(dx, dy) / n) * 0.42;
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(bx - dx / Math.hypot(dx, dy) * w, by - dy / Math.hypot(dx, dy) * w);
      g.lineTo(bx + dx / Math.hypot(dx, dy) * w, by + dy / Math.hypot(dx, dy) * w);
      g.lineTo(bx + nx * tl + (rand() - 0.5) * 2, by + ny * tl + (rand() - 0.5) * 2);
      g.closePath(); g.fill();
    }
  }

  // Pelo/fibras: mechones finos desde un punto
  function strands(g, x, y, ang, spread, n, len, col, rand, sway) {
    g.lineCap = 'round';
    for (var i = 0; i < n; i++) {
      var a = ang - spread / 2 + (i / (n - 1)) * spread + (rand() - 0.5) * 0.12;
      var L = len * (0.55 + rand() * 0.8);
      g.strokeStyle = col;
      g.lineWidth = 0.7 + rand() * 1.1;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + Math.cos(a) * L * 0.6 + sway, y + Math.sin(a) * L * 0.6,
                         x + Math.cos(a + sway * 0.05) * L, y + Math.sin(a) * L + sway);
      g.stroke();
    }
  }

  function speckle(g, w, h, rand, n, r, gg, b, amax) {
    g.globalCompositeOperation = 'source-atop';
    for (var i = 0; i < n; i++) {
      g.fillStyle = 'rgba(' + (r + rand() * 30 | 0) + ',' + (gg + rand() * 24 | 0) + ',' +
                    (b + rand() * 20 | 0) + ',' + (rand() * amax).toFixed(2) + ')';
      g.fillRect(rand() * w, rand() * h, 1, 1);
    }
    g.globalCompositeOperation = 'source-over';
  }

  function wetness(g, w, h, rand, n, amax) {
    g.globalCompositeOperation = 'source-atop';
    for (var i = 0; i < n; i++) {
      g.fillStyle = 'rgba(255,250,244,' + (0.04 + rand() * amax).toFixed(2) + ')';
      g.beginPath();
      g.ellipse(rand() * w, rand() * h, 1.2 + rand() * 4.5, 0.7 + rand() * 2, rand() * 3, 0, 7);
      g.fill();
    }
    g.globalCompositeOperation = 'source-over';
  }

  // =================================================================
  // 1. EL DESGARRADO — una persona abierta en canal, convertida en boca
  // =================================================================
  function drawDesgarrado(g, w, h, ph, atk, seed) {
    var rand = SH.rng(seed), cx = w / 2;
    var sw = Math.sin(ph), br = Math.sin(ph * 2) * 0.5 + 0.5;
    var open = atk ? 1 : 0.55 + br * 0.3;
    var skin = '#cbbcae', skinLo = '#9e8b7c', meat = '#8e2620', meatLo = '#5c1512', meatHi = '#bd4238';

    // --- brazos larguísimos, cuatro, en ángulos imposibles ---
    var arms = [
      [-1, 0.30, -0.55, 1.0], [1, 0.22, -0.35, 1.0],
      [-1, 0.62, 0.35, 0.85], [1, 0.70, 0.15, 0.9]
    ];
    arms.forEach(function (A, i) {
      var s = A[0], ay = h * A[1], bend = A[2] + sw * 0.16 * (i % 2 ? -1 : 1) + (atk ? -0.3 : 0);
      var L = 30 * A[3];
      var x0 = cx + s * 8, y0 = ay;
      var x1 = x0 + s * L * 0.62, y1 = ay + Math.sin(bend) * L * 0.55;
      var x2 = x1 + s * L * 0.5, y2 = y1 + Math.sin(bend + 0.9) * L * 0.5;
      limb(g, [[x0, y0], [x1, y1], [x2, y2]], 6.2, skin);
      // codo hinchado y antebrazo más fino: se distingue del pelo
      g.fillStyle = skinLo;
      g.beginPath(); g.arc(x1, y1, 4.4, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.14)';
      g.beginPath(); g.arc(x1 - 1, y1 - 1, 2.4, 0, 7); g.fill();
      // mano
      g.fillStyle = OUT;
      g.beginPath(); g.arc(x2, y2, 4.6, 0, 7); g.fill();
      g.fillStyle = skin;
      g.beginPath(); g.arc(x2, y2, 3.6, 0, 7); g.fill();
      for (var k = 0; k < 4; k++) {
        claw(g, x2, y2 + (k - 1.5) * 2.4, Math.atan2(y2 - y1, x2 - x1) + (k - 1.5) * 0.26,
             9, 1.7, skin, '#6a5f56');
      }
    });

    // --- cuerpo: torso con ropa hecha jirones ---
    g.fillStyle = OUT;
    g.beginPath();
    g.moveTo(cx - 17, h * 0.30); g.lineTo(cx + 17, h * 0.30);
    g.lineTo(cx + 14, h * 0.96); g.lineTo(cx - 14, h * 0.96);
    g.closePath(); g.fill();
    g.fillStyle = '#3b3a36';
    g.beginPath();
    g.moveTo(cx - 15, h * 0.31); g.lineTo(cx + 15, h * 0.31);
    g.lineTo(cx + 12.5, h * 0.95); g.lineTo(cx - 12.5, h * 0.95);
    g.closePath(); g.fill();
    for (var i = 0; i < 9; i++) {
      g.fillStyle = 'rgba(20,18,16,' + (0.2 + rand() * 0.4).toFixed(2) + ')';
      g.fillRect(cx - 13 + rand() * 26, h * 0.55 + rand() * h * 0.4, 1.5 + rand() * 3, 4 + rand() * 12);
    }

    // --- la abertura: dos mitades peladas hacia fuera ---
    var half = 15 * open;
    [-1, 1].forEach(function (s) {
      g.save();
      g.translate(cx, h * 0.30);
      g.rotate(s * 0.30 * open);
      g.translate(s * half * 0.35, 0);
      // piel exterior de la mitad
      g.fillStyle = OUT;
      g.beginPath();
      g.moveTo(0, -h * 0.18); g.quadraticCurveTo(s * 20, -h * 0.10, s * 17, h * 0.30);
      g.quadraticCurveTo(s * 8, h * 0.36, 0, h * 0.30);
      g.closePath(); g.fill();
      g.fillStyle = skin;
      g.beginPath();
      g.moveTo(0, -h * 0.17); g.quadraticCurveTo(s * 18, -h * 0.09, s * 15.2, h * 0.29);
      g.quadraticCurveTo(s * 7, h * 0.34, 0, h * 0.29);
      g.closePath(); g.fill();
      g.fillStyle = 'rgba(70,44,36,0.25)';
      g.beginPath();
      g.moveTo(0, -h * 0.16); g.quadraticCurveTo(s * 7, h * 0.05, 0, h * 0.28);
      g.lineTo(s * 5, h * 0.28); g.closePath(); g.fill();
      // pelo blanco largo colgando
      strands(g, s * 12, -h * 0.12, s > 0 ? 0.55 : Math.PI - 0.55, 1.15, 9, 26,
              'rgba(226,220,208,0.62)', rand, sw * 2.2);
      g.restore();
    });

    // --- interior: la garganta ---
    var mw = 9 + open * 9, mh = h * 0.28;
    g.fillStyle = meatLo;
    blob(g, cx, h * 0.30, mw + 4, mh + 5, wobble(rand, 14, 0.28)); g.fill();
    g.fillStyle = meat;
    blob(g, cx, h * 0.30, mw + 1.5, mh + 2, wobble(rand, 14, 0.22)); g.fill();
    g.fillStyle = '#2c0a09';
    blob(g, cx, h * 0.30, mw, mh, wobble(rand, 14, 0.18)); g.fill();
    g.save();
    blob(g, cx, h * 0.30, mw, mh, wobble(rand, 14, 0.18)); g.clip();
    // dientes a ambos lados de la hendidura
    teeth(g, cx - mw, h * 0.30 - mh, cx - mw + 2, h * 0.30 + mh, 9, 7, '#d6cbb6', rand, false);
    teeth(g, cx + mw, h * 0.30 - mh, cx + mw - 2, h * 0.30 + mh, 9, 7, '#d6cbb6', rand, true);
    // lengua/tráquea
    g.fillStyle = meatHi;
    g.beginPath();
    g.moveTo(cx - 3, h * 0.30 - mh);
    g.quadraticCurveTo(cx + 4 + sw * 3, h * 0.32, cx - 1, h * 0.30 + mh);
    g.lineTo(cx + 3, h * 0.30 + mh);
    g.quadraticCurveTo(cx + 8 + sw * 3, h * 0.32, cx + 2, h * 0.30 - mh);
    g.closePath(); g.fill();
    for (i = 0; i < 7; i++) {
      g.strokeStyle = 'rgba(240,200,190,0.30)'; g.lineWidth = 0.6;
      var yy = h * 0.30 - mh + rand() * mh * 2;
      g.beginPath(); g.moveTo(cx - mw, yy); g.lineTo(cx + mw, yy + (rand() - 0.5) * 4); g.stroke();
    }
    g.restore();

    // --- ojo con tallo, asomando por el borde ---
    var esx = cx + 11 + sw * 2, esy = h * 0.13 - br * 2;
    limb(g, [[cx + 6, h * 0.22], [cx + 10, h * 0.17], [esx, esy]], 2.6, meatHi);
    g.fillStyle = OUT; g.beginPath(); g.arc(esx, esy, 5.4, 0, 7); g.fill();
    g.fillStyle = '#efe9de'; g.beginPath(); g.arc(esx, esy, 4.4, 0, 7); g.fill();
    g.fillStyle = '#9c9a8c'; g.beginPath(); g.arc(esx, esy, 2.3, 0, 7); g.fill();
    g.fillStyle = '#07060a'; g.beginPath(); g.arc(esx, esy, atk ? 1.3 : 0.9, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.8)';
    g.beginPath(); g.arc(esx - 1.4, esy - 1.5, 1, 0, 7); g.fill();

    // --- piernas ---
    limb(g, [[cx - 6, h * 0.93], [cx - 7 + sw * 3, h * 0.97], [cx - 8 + sw * 5, h - 2]], 5, skinLo);
    limb(g, [[cx + 6, h * 0.93], [cx + 7 - sw * 3, h * 0.97], [cx + 8 - sw * 5, h - 2]], 5, skinLo);

    speckle(g, w, h, rand, 260, 40, 24, 20, 0.18);
    wetness(g, w, h, rand, 14, 0.12);
  }

  // =================================================================
  // 2. EL CIEGO — mole pálida sin ojos. Solo oye.
  // =================================================================
  function drawCiego(g, w, h, ph, atk, seed) {
    var rand = SH.rng(seed), cx = w / 2;
    var sw = Math.sin(ph), br = Math.sin(ph * 2) * 0.5 + 0.5;
    var skin = '#d9beac', skinMid = '#bd9c88', skinLo = '#956f5c', bone = '#e3d8c6';

    // --- pierna trasera y brazo trasero ---
    limb(g, [[cx + 12, h * 0.60], [cx + 26, h * 0.72], [cx + 22, h * 0.94]], 9, skinLo);
    limb(g, [[cx + 16, h * 0.38], [cx + 34 - sw * 3, h * 0.52], [cx + 30 - sw * 5, h * 0.80]], 7.5, skinLo);

    // --- torso enorme e inclinado ---
    g.fillStyle = OUT;
    blob(g, cx, h * 0.52, w * 0.30, h * 0.30, wobble(rand, 16, 0.16)); g.fill();
    var grd = g.createLinearGradient(0, h * 0.20, 0, h * 0.85);
    grd.addColorStop(0, skin); grd.addColorStop(0.5, skinMid); grd.addColorStop(1, skinLo);
    g.fillStyle = grd;
    blob(g, cx, h * 0.52, w * 0.285, h * 0.285, wobble(rand, 16, 0.14)); g.fill();

    // musculatura
    g.save();
    blob(g, cx, h * 0.52, w * 0.285, h * 0.285, wobble(rand, 16, 0.14)); g.clip();
    for (var i = 0; i < 10; i++) {
      g.strokeStyle = 'rgba(120,70,58,' + (0.10 + rand() * 0.18).toFixed(2) + ')';
      g.lineWidth = 1 + rand() * 2;
      var yy = h * 0.28 + rand() * h * 0.5;
      g.beginPath();
      g.moveTo(cx - w * 0.28, yy);
      g.quadraticCurveTo(cx, yy + 6, cx + w * 0.28, yy - 3);
      g.stroke();
    }
    var sh = g.createLinearGradient(cx - w * 0.28, 0, cx + w * 0.30, 0);
    sh.addColorStop(0, 'rgba(60,36,28,0)');
    sh.addColorStop(0.55, 'rgba(60,36,28,0.10)');
    sh.addColorStop(1, 'rgba(50,28,22,0.42)');
    g.fillStyle = sh;
    g.fillRect(0, 0, w, h);
    g.restore();

    // --- cresta ósea de la espalda ---
    for (i = 0; i < 8; i++) {
      var t = i / 7;
      var bx = cx + 4 + t * (w * 0.26), by = h * 0.33 - Math.sin(t * 3) * 5 + t * h * 0.12;
      var bh = 13 - t * 6;
      g.fillStyle = OUT;
      g.beginPath();
      g.moveTo(bx - 5, by); g.lineTo(bx + 5, by); g.lineTo(bx + 1, by - bh - 1.5); g.closePath(); g.fill();
      g.fillStyle = bone;
      g.beginPath();
      g.moveTo(bx - 3.6, by); g.lineTo(bx + 3.6, by); g.lineTo(bx + 1, by - bh); g.closePath(); g.fill();
      g.fillStyle = 'rgba(120,90,70,0.3)';
      g.beginPath();
      g.moveTo(bx + 0.5, by); g.lineTo(bx + 3.6, by); g.lineTo(bx + 1, by - bh); g.closePath(); g.fill();
    }

    // --- carita humana vestigial en el pecho ---
    var fx = cx - 3, fy = h * 0.56;
    g.fillStyle = skinLo;
    g.beginPath(); g.ellipse(fx, fy, 6, 7.5, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(40,26,20,0.55)';
    g.beginPath(); g.ellipse(fx - 2.2, fy - 1.5, 1.6, 1.2, 0, 0, 7); g.fill();
    g.beginPath(); g.ellipse(fx + 2.2, fy - 1.5, 1.6, 1.2, 0, 0, 7); g.fill();
    g.beginPath(); g.ellipse(fx, fy + 3, 2.2, 1.4 + br, 0, 0, 7); g.fill();

    // --- cabeza hundida, SIN ojos, asomando por delante del torso ---
    var hx = cx - w * 0.345 + sw * 1.5, hy = h * 0.44;
    // cuello grueso que la une al bulto
    limb(g, [[cx - w * 0.16, h * 0.40], [hx + 6, hy - 2]], 11, skinLo);
    g.fillStyle = OUT;
    g.beginPath(); g.ellipse(hx, hy, 16, 12, -0.22, 0, 7); g.fill();
    g.fillStyle = skinMid;
    g.beginPath(); g.ellipse(hx, hy, 14.2, 10.5, -0.22, 0, 7); g.fill();
    // frente lisa: ni cuencas ni ojos, solo piel tirante
    g.fillStyle = 'rgba(150,110,92,0.35)';
    g.beginPath(); g.ellipse(hx - 3, hy - 4, 8.5, 5, -0.22, 0, 7); g.fill();
    g.strokeStyle = 'rgba(120,82,66,0.4)'; g.lineWidth = 1;
    for (var q = 0; q < 3; q++) {
      g.beginPath();
      g.arc(hx - 2, hy - 2, 5 + q * 2.5, -1.1, 0.5);
      g.stroke();
    }
    // mandíbula abierta hacia abajo
    var jaw = atk ? 14 : 5 + br * 4;
    g.fillStyle = OUT;
    g.beginPath();
    g.moveTo(hx - 14, hy + 4); g.quadraticCurveTo(hx - 2, hy + 8 + jaw, hx + 11, hy + 5);
    g.quadraticCurveTo(hx - 1, hy + 13 + jaw * 1.5, hx - 14, hy + 4);
    g.closePath(); g.fill();
    g.fillStyle = '#3a100e';
    g.beginPath();
    g.moveTo(hx - 12, hy + 4.5); g.quadraticCurveTo(hx - 2, hy + 7 + jaw, hx + 9, hy + 5);
    g.quadraticCurveTo(hx - 1, hy + 11.5 + jaw * 1.4, hx - 12, hy + 4.5);
    g.closePath(); g.fill();
    teeth(g, hx - 11.5, hy + 5, hx + 8.5, hy + 5.5, 8, 5, bone, rand, false);
    teeth(g, hx - 10, hy + 10.5 + jaw, hx + 7, hy + 9 + jaw, 7, 4.5, bone, rand, true);

    // --- brazo delantero: apoyado, garras enormes (pasa por debajo de la cabeza) ---
    var reach = atk ? -8 : 0;
    limb(g, [[cx - 10, h * 0.42], [cx - w * 0.30, h * 0.66 + reach],
             [cx - w * 0.40 + sw * 3, h * 0.86]], 8.5, skin);
    g.fillStyle = skinMid;
    g.beginPath(); g.ellipse(cx - w * 0.40 + sw * 3, h * 0.88, 8, 6, 0, 0, 7); g.fill();
    for (i = 0; i < 4; i++) {
      claw(g, cx - w * 0.40 + sw * 3 - 3, h * 0.90 + (i - 1.5) * 3, 1.9 + (i - 1.5) * 0.16,
           16, 2.8, bone, '#54504a');
    }

    // --- pierna delantera ---
    limb(g, [[cx - 2, h * 0.66], [cx - 12, h * 0.76], [cx - 8, h * 0.95]], 10, skinMid);
    g.fillStyle = skinMid;
    g.beginPath(); g.ellipse(cx - 8, h * 0.96, 9, 5, 0, 0, 7); g.fill();
    for (i = 0; i < 3; i++) claw(g, cx - 14, h * 0.96 + (i - 1) * 3, Math.PI + (i - 1) * 0.2, 9, 2.2, bone, '#54504a');

    speckle(g, w, h, rand, 300, 60, 34, 28, 0.16);
    wetness(g, w, h, rand, 12, 0.10);
  }

  // =================================================================
  // 3. EL SABUESO — a cuatro patas, con lo que le queda del uniforme
  // =================================================================
  function drawSabueso(g, w, h, ph, atk, seed) {
    var rand = SH.rng(seed), cx = w / 2;
    var sw = Math.sin(ph), sw2 = Math.sin(ph + 2.1);
    var fur = '#6d5647', furLo = '#4a382d', furHi = '#8a7160', skin = '#b09680';
    var tent = '#6a4a63', tentLo = '#442d42';

    // --- tentáculos de la espalda ---
    [[-14, -0.9], [0, -1.25], [13, -1.6]].forEach(function (T, i) {
      var bx = cx + T[0], by = h * 0.34;
      var a = T[1] + Math.sin(ph + i * 1.7) * 0.25;
      var px = [[bx, by]];
      for (var k = 1; k <= 3; k++) {
        a += 0.55 + Math.sin(ph * 1.3 + i + k) * 0.3;
        px.push([px[k - 1][0] + Math.cos(a) * 11, px[k - 1][1] + Math.sin(a) * 11]);
      }
      limb(g, px, 4.2 - i * 0.3, tent, OUT);
      g.fillStyle = tentLo;
      for (k = 1; k < px.length; k++) {
        g.beginPath(); g.arc(px[k][0], px[k][1], 1.5, 0, 7); g.fill();
      }
    });

    // --- patas traseras (con botas) ---
    limb(g, [[cx + 20, h * 0.55], [cx + 30 + sw2 * 4, h * 0.70], [cx + 24 + sw2 * 7, h * 0.92]], 7, fur);
    g.fillStyle = '#26221f';
    g.fillRect(cx + 19 + sw2 * 7, h * 0.86, 12, 12);
    g.fillStyle = '#15120f';
    g.fillRect(cx + 17 + sw2 * 7, h * 0.95, 16, 4);

    // --- lomo arqueado ---
    g.fillStyle = OUT;
    g.beginPath();
    g.moveTo(cx - 22, h * 0.62);
    g.bezierCurveTo(cx - 20, h * 0.30, cx + 16, h * 0.28, cx + 26, h * 0.60);
    g.bezierCurveTo(cx + 20, h * 0.76, cx - 14, h * 0.78, cx - 22, h * 0.62);
    g.closePath(); g.fill();
    var grd = g.createLinearGradient(0, h * 0.28, 0, h * 0.78);
    grd.addColorStop(0, furHi); grd.addColorStop(1, furLo);
    g.fillStyle = grd;
    g.beginPath();
    g.moveTo(cx - 20.5, h * 0.62);
    g.bezierCurveTo(cx - 18, h * 0.32, cx + 15, h * 0.30, cx + 24, h * 0.60);
    g.bezierCurveTo(cx + 18, h * 0.74, cx - 13, h * 0.76, cx - 20.5, h * 0.62);
    g.closePath(); g.fill();

    // camisa reventada
    g.fillStyle = '#cfcabb';
    g.beginPath();
    g.moveTo(cx - 4, h * 0.33); g.lineTo(cx + 22, h * 0.44);
    g.lineTo(cx + 20, h * 0.70); g.lineTo(cx - 2, h * 0.68);
    g.closePath(); g.fill();
    g.fillStyle = 'rgba(60,50,40,0.35)';
    g.beginPath(); g.moveTo(cx + 8, h * 0.36); g.lineTo(cx + 22, h * 0.44); g.lineTo(cx + 20, h * 0.70);
    g.lineTo(cx + 10, h * 0.69); g.closePath(); g.fill();
    for (var i = 0; i < 6; i++) {
      g.fillStyle = 'rgba(90,20,16,' + (0.2 + rand() * 0.35).toFixed(2) + ')';
      g.beginPath();
      g.ellipse(cx + 2 + rand() * 18, h * 0.40 + rand() * h * 0.25, 1.5 + rand() * 4, 1 + rand() * 3, 0, 0, 7);
      g.fill();
    }

    // --- pelaje ---
    for (i = 0; i < 40; i++) {
      var fx2 = cx - 20 + rand() * 46, fy2 = h * 0.30 + rand() * h * 0.44;
      g.strokeStyle = 'rgba(' + (30 + rand() * 40 | 0) + ',' + (22 + rand() * 26 | 0) + ',18,0.4)';
      g.lineWidth = 0.7;
      g.beginPath(); g.moveTo(fx2, fy2); g.lineTo(fx2 + 2 + rand() * 4, fy2 + 3 + rand() * 4); g.stroke();
    }

    // --- patas delanteras: manos humanas ---
    limb(g, [[cx - 14, h * 0.50], [cx - 26 - sw * 4, h * 0.68], [cx - 24 - sw * 6, h * 0.92]], 5.5, skin);
    limb(g, [[cx - 8, h * 0.54], [cx - 14 + sw * 4, h * 0.72], [cx - 12 + sw * 6, h * 0.93]], 5, skin);
    [[cx - 24 - sw * 6, h * 0.93], [cx - 12 + sw * 6, h * 0.94]].forEach(function (P) {
      g.fillStyle = skin;
      g.beginPath(); g.ellipse(P[0], P[1], 5, 3.4, 0, 0, 7); g.fill();
      for (var k = 0; k < 4; k++) claw(g, P[0] - 3 + k * 2, P[1] + 2, 1.5 + (k - 1.5) * 0.2, 6, 1.3, skin, '#3d3833');
    });

    // --- cabeza alargada: es lo que tiene que leerse ---
    var hx = cx - 33 + sw * 1.5, hy = h * 0.44;
    // cuello
    limb(g, [[cx - 14, h * 0.40], [hx + 10, hy - 2]], 9, furLo);
    g.save(); g.translate(hx, hy); g.rotate(-0.13 + sw * 0.05);
    g.fillStyle = OUT;
    g.beginPath(); g.ellipse(0, 0, 20, 11.5, 0, 0, 7); g.fill();
    g.fillStyle = furHi;
    g.beginPath(); g.ellipse(0, 0, 18.2, 10, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(40,28,20,0.32)';
    g.beginPath(); g.ellipse(3, 2.5, 15, 6.5, 0, 0, 7); g.fill();
    // fauces abiertas de par en par
    var jaw = atk ? 21 : 10 + Math.sin(ph * 2) * 3;
    g.fillStyle = OUT;
    g.beginPath();
    g.moveTo(-19, 1); g.lineTo(8, -2); g.lineTo(6, jaw * 0.6); g.lineTo(-18, jaw * 0.85);
    g.closePath(); g.fill();
    g.fillStyle = '#3d100e';
    g.beginPath();
    g.moveTo(-17.5, 1.5); g.lineTo(7, -1); g.lineTo(5.2, jaw * 0.54); g.lineTo(-16.5, jaw * 0.77);
    g.closePath(); g.fill();
    teeth(g, -17.5, 1.5, 7, -1, 10, 6.5, '#ded2bc', rand, false);
    teeth(g, -16.5, jaw * 0.77, 5.2, jaw * 0.54, 9, 6, '#ded2bc', rand, true);
    // ojos pequeños y lechosos
    g.fillStyle = '#d8d2c4';
    g.beginPath(); g.arc(4, -4.5, 3.2, 0, 7); g.fill();
    g.fillStyle = '#2a2620';
    g.beginPath(); g.arc(4.6, -4.5, 1.4, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.7)';
    g.beginPath(); g.arc(3, -5.6, 1, 0, 7); g.fill();
    // orificios nasales
    g.fillStyle = 'rgba(20,14,10,0.7)';
    g.beginPath(); g.ellipse(-14, -2.5, 1.6, 1.1, 0.2, 0, 7); g.fill();
    g.restore();

    speckle(g, w, h, rand, 260, 30, 22, 16, 0.2);
    wetness(g, w, h, rand, 8, 0.08);
  }

  // =================================================================
  // 4. EL SECO — madera muerta. No hace ningún ruido.
  // =================================================================
  function drawSeco(g, w, h, ph, atk, seed) {
    var rand = SH.rng(seed), cx = w / 2;
    var sw = Math.sin(ph) * (atk ? 0.3 : 1);
    var bark = '#6b6154', barkLo = '#48413a', barkHi = '#8d8272', bone = '#c9c1ac';

    function splinter(x, y, ang, len, wd) {
      g.save(); g.translate(x, y); g.rotate(ang);
      g.fillStyle = OUT;
      g.beginPath(); g.moveTo(0, -wd - 0.8); g.lineTo(len, 0); g.lineTo(0, wd + 0.8); g.closePath(); g.fill();
      g.fillStyle = bark;
      g.beginPath(); g.moveTo(0, -wd); g.lineTo(len - 1, 0); g.lineTo(0, wd); g.closePath(); g.fill();
      g.restore();
    }

    // --- piernas larguísimas de rodilla invertida ---
    [-1, 1].forEach(function (s) {
      var ph2 = s > 0 ? ph : ph + Math.PI;
      var kx = cx + s * 13 + Math.sin(ph2) * 3;
      limb(g, [[cx + s * 7, h * 0.55], [kx, h * 0.72], [cx + s * 6 + Math.sin(ph2) * 5, h * 0.88],
               [cx + s * 8 + Math.sin(ph2) * 7, h - 3]], 3.6, bark);
      // astillas en las canillas
      for (var k = 0; k < 3; k++) {
        splinter(kx - s * 2, h * (0.74 + k * 0.05), s > 0 ? -0.4 - k * 0.3 : Math.PI + 0.4 + k * 0.3, 8, 1.6);
      }
      // pie de garras
      var fxx = cx + s * 8 + Math.sin(ph2) * 7;
      for (k = 0; k < 3; k++) claw(g, fxx, h - 3, 1.1 + (k - 1) * 0.55, 8, 1.5, bark, '#332e28');
    });

    // --- brazos como ramas rotas ---
    [-1, 1].forEach(function (s) {
      var a = (atk ? -0.55 : 0.35) + Math.sin(ph + (s > 0 ? 0 : 2)) * 0.14;
      var x0 = cx + s * 9, y0 = h * 0.30;
      var x1 = x0 + s * 16, y1 = y0 + Math.sin(a) * 20;
      var x2 = x1 + s * 12, y2 = y1 + Math.sin(a + 0.8) * 22;
      limb(g, [[x0, y0], [x1, y1], [x2, y2]], 3.2, bark);
      for (var k = 0; k < 4; k++) {
        claw(g, x2, y2 + (k - 1.5) * 1.8, Math.atan2(y2 - y1, x2 - x1) + (k - 1.5) * 0.3, 9, 1.2, barkHi, '#2e2924');
      }
      for (k = 0; k < 2; k++) splinter(x1, y1, a + s * 1.4 + k, 7, 1.4);
    });

    // --- tronco: haz de fibras secas ---
    g.fillStyle = OUT;
    g.beginPath();
    g.moveTo(cx - 11, h * 0.22); g.quadraticCurveTo(cx - 14, h * 0.45, cx - 8, h * 0.60);
    g.lineTo(cx + 8, h * 0.60); g.quadraticCurveTo(cx + 14, h * 0.45, cx + 11, h * 0.22);
    g.closePath(); g.fill();
    var grd = g.createLinearGradient(0, h * 0.2, 0, h * 0.62);
    grd.addColorStop(0, barkHi); grd.addColorStop(1, barkLo);
    g.fillStyle = grd;
    g.beginPath();
    g.moveTo(cx - 9.5, h * 0.23); g.quadraticCurveTo(cx - 12, h * 0.45, cx - 6.5, h * 0.585);
    g.lineTo(cx + 6.5, h * 0.585); g.quadraticCurveTo(cx + 12, h * 0.45, cx + 9.5, h * 0.23);
    g.closePath(); g.fill();
    for (var i = 0; i < 14; i++) {
      g.strokeStyle = 'rgba(30,26,22,' + (0.25 + rand() * 0.35).toFixed(2) + ')';
      g.lineWidth = 0.6 + rand();
      var lx = cx - 9 + rand() * 18;
      g.beginPath(); g.moveTo(lx, h * 0.24); g.lineTo(lx + (rand() - 0.5) * 4, h * 0.58); g.stroke();
    }
    // costillas asomando
    for (i = 0; i < 4; i++) {
      g.strokeStyle = bone; g.lineWidth = 1.4;
      g.beginPath();
      g.arc(cx, h * (0.32 + i * 0.055), 8 - i * 0.6, -0.5, Math.PI + 0.5);
      g.stroke();
    }

    // --- cabeza: cráneo alargado con astillas hacia atrás ---
    var hx = cx + sw * 1.5, hy = h * 0.16;
    for (i = 0; i < 7; i++) {
      var a2 = -2.6 + i * 0.30;
      splinter(hx + 2, hy - 2, a2, 12 + rand() * 10, 1.8);
    }
    g.save(); g.translate(hx, hy); g.rotate(0.12 + sw * 0.04);
    g.fillStyle = OUT;
    g.beginPath(); g.ellipse(0, 0, 11, 6.5, 0, 0, 7); g.fill();
    g.fillStyle = bone;
    g.beginPath(); g.ellipse(-0.5, 0, 9.6, 5.4, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(70,62,52,0.35)';
    g.beginPath(); g.ellipse(1.5, 1.5, 8, 3.6, 0, 0, 7); g.fill();
    // hocico partido
    var jaw = atk ? 10 : 3;
    g.fillStyle = OUT;
    g.beginPath(); g.moveTo(-9, 1); g.lineTo(-16 - jaw * 0.4, 3 + jaw * 0.3); g.lineTo(-8, 5 + jaw * 0.6);
    g.closePath(); g.fill();
    g.fillStyle = '#241d18';
    g.beginPath(); g.moveTo(-8.5, 1.6); g.lineTo(-14.5 - jaw * 0.4, 3.2 + jaw * 0.3); g.lineTo(-8, 4.4 + jaw * 0.55);
    g.closePath(); g.fill();
    teeth(g, -8.5, 1.6, -14.5 - jaw * 0.4, 3.2 + jaw * 0.3, 5, 3.4, bone, rand, true);
    // cuencas vacías
    g.fillStyle = '#100d0b';
    g.beginPath(); g.ellipse(-3, -1, 2.6, 2, -0.2, 0, 7); g.fill();
    g.beginPath(); g.ellipse(2.5, -1.6, 2.2, 1.7, -0.2, 0, 7); g.fill();
    g.restore();

    speckle(g, w, h, rand, 300, 24, 20, 16, 0.24);
  }

  // =================================================================
  // 5. EL HORNO — arde por dentro. Se le ve venir.
  // =================================================================
  function drawHorno(g, w, h, ph, atk, seed) {
    var rand = SH.rng(seed), cx = w / 2;
    var sw = Math.sin(ph), fire = Math.sin(ph * 3) * 0.5 + 0.5;
    var char = '#332a26', charHi = '#4d4038', charLo = '#1d1815';
    var bone = '#b7a892', ember = '#ff9a2e', emberHi = '#ffe8a8';

    // --- humo ---
    for (var i = 0; i < 7; i++) {
      var t = (i / 7 + ph * 0.05) % 1;
      g.fillStyle = 'rgba(120,110,105,' + (0.16 * (1 - t)).toFixed(2) + ')';
      g.beginPath();
      g.ellipse(cx - 4 + Math.sin(t * 6 + ph) * 7, h * 0.30 - t * h * 0.30,
                3 + t * 9, 2.5 + t * 8, 0, 0, 7);
      g.fill();
    }

    // --- pata trasera ---
    limb(g, [[cx + 9, h * 0.60], [cx + 20 + sw * 4, h * 0.72], [cx + 15 + sw * 6, h * 0.85],
             [cx + 18 + sw * 7, h * 0.97]], 6, charLo);
    g.fillStyle = '#0f0c0a';
    g.beginPath(); g.ellipse(cx + 18 + sw * 7, h * 0.98, 5.5, 3, 0, 0, 7); g.fill();

    // --- brazo trasero ---
    limb(g, [[cx + 10, h * 0.36], [cx + 24, h * 0.48], [cx + 20, h * 0.66]], 4.6, charLo);

    // --- torso ---
    g.fillStyle = OUT;
    blob(g, cx, h * 0.45, 19, h * 0.22, wobble(rand, 14, 0.18)); g.fill();
    var grd = g.createLinearGradient(0, h * 0.24, 0, h * 0.68);
    grd.addColorStop(0, charHi); grd.addColorStop(1, charLo);
    g.fillStyle = grd;
    blob(g, cx, h * 0.45, 17.5, h * 0.205, wobble(rand, 14, 0.16)); g.fill();

    // --- el horno: vientre abierto ---
    var fx = cx - 1, fy = h * 0.52, fw = 12, fh = h * 0.11;
    g.fillStyle = '#120b08';
    g.beginPath(); g.ellipse(fx, fy, fw + 2.5, fh + 3, 0, 0, 7); g.fill();
    var fg = g.createRadialGradient(fx, fy, 0, fx, fy, fw + 2);
    fg.addColorStop(0, '#fff3c8');
    fg.addColorStop(0.3, emberHi);
    fg.addColorStop(0.62, ember);
    fg.addColorStop(1, 'rgba(150,40,10,0.85)');
    g.fillStyle = fg;
    g.beginPath(); g.ellipse(fx, fy, fw * (0.9 + fire * 0.12), fh * (0.9 + fire * 0.12), 0, 0, 7); g.fill();
    // costillas-parrilla
    for (i = 0; i < 5; i++) {
      g.strokeStyle = 'rgba(20,12,8,0.75)'; g.lineWidth = 1.8;
      var rx2 = fx - fw + 2 + i * (fw * 2 - 4) / 4;
      g.beginPath();
      g.moveTo(rx2, fy - fh + 1); g.quadraticCurveTo(rx2 + 1.5, fy, rx2, fy + fh - 1);
      g.stroke();
    }
    // chispas
    for (i = 0; i < 6; i++) {
      g.fillStyle = 'rgba(255,' + (140 + rand() * 90 | 0) + ',60,' + (0.4 + rand() * 0.5).toFixed(2) + ')';
      g.fillRect(fx - fw + rand() * fw * 2, fy - fh - rand() * 10, 1, 1 + rand());
    }

    // grietas incandescentes por el cuerpo
    g.save();
    blob(g, cx, h * 0.45, 17.5, h * 0.205, wobble(rand, 14, 0.16)); g.clip();
    for (i = 0; i < 9; i++) {
      g.strokeStyle = 'rgba(255,' + (110 + rand() * 80 | 0) + ',40,' + (0.25 + rand() * 0.4).toFixed(2) + ')';
      g.lineWidth = 0.6 + rand() * 1.2;
      var gx = cx - 16 + rand() * 32, gy = h * 0.28 + rand() * h * 0.34;
      g.beginPath();
      g.moveTo(gx, gy);
      g.lineTo(gx + (rand() - 0.5) * 10, gy + (rand() - 0.5) * 12);
      g.stroke();
    }
    g.restore();

    // --- pata delantera con pezuña ---
    limb(g, [[cx - 4, h * 0.62], [cx - 14 - sw * 4, h * 0.74], [cx - 9 - sw * 6, h * 0.86],
             [cx - 12 - sw * 7, h * 0.97]], 6.5, char);
    g.fillStyle = '#100d0b';
    g.beginPath(); g.ellipse(cx - 12 - sw * 7, h * 0.98, 6, 3.2, 0, 0, 7); g.fill();

    // --- brazo delantero ---
    var reach = atk ? -10 : 0;
    limb(g, [[cx - 9, h * 0.34], [cx - 24, h * 0.46 + reach], [cx - 22, h * 0.68 + reach]], 5, char);
    for (i = 0; i < 3; i++) claw(g, cx - 22, h * 0.70 + reach + (i - 1) * 2.6, 1.5 + (i - 1) * 0.3, 8, 1.6, bone, '#3a332c');

    // --- cabeza: cráneo bovino con cuernos ---
    var hx = cx - 8 + sw * 1.5, hy = h * 0.22;
    g.save(); g.translate(hx, hy); g.rotate(-0.1);
    // cuernos
    [[-1, -1], [1, -1]].forEach(function (S) {
      g.strokeStyle = OUT; g.lineWidth = 5.4; g.lineCap = 'round';
      g.beginPath(); g.moveTo(S[0] * 6, -3);
      g.quadraticCurveTo(S[0] * 17, -12, S[0] * 12, -20);
      g.stroke();
      g.strokeStyle = bone; g.lineWidth = 3.6;
      g.beginPath(); g.moveTo(S[0] * 6, -3);
      g.quadraticCurveTo(S[0] * 17, -12, S[0] * 12, -20);
      g.stroke();
    });
    g.fillStyle = OUT;
    g.beginPath(); g.ellipse(0, 2, 10, 8, 0, 0, 7); g.fill();
    g.beginPath(); g.ellipse(-2, 11, 5.5, 7, 0.1, 0, 7); g.fill();
    g.fillStyle = char;
    g.beginPath(); g.ellipse(0, 2, 8.8, 6.8, 0, 0, 7); g.fill();
    g.fillStyle = charHi;
    g.beginPath(); g.ellipse(-2, 11, 4.5, 6, 0.1, 0, 7); g.fill();
    // ojos y fauces ardiendo
    var jaw = atk ? 7 : 2 + fire * 2;
    g.fillStyle = '#ffb347';
    g.beginPath(); g.ellipse(-4, 0, 2.2, 1.7, -0.2, 0, 7); g.fill();
    g.beginPath(); g.ellipse(3.5, 0.4, 2.0, 1.6, -0.2, 0, 7); g.fill();
    g.fillStyle = '#fff0c0';
    g.beginPath(); g.ellipse(-4, 0, 1.0, 0.8, 0, 0, 7); g.fill();
    g.beginPath(); g.ellipse(3.5, 0.4, 0.9, 0.7, 0, 0, 7); g.fill();
    var mg = g.createLinearGradient(0, 9, 0, 15 + jaw);
    mg.addColorStop(0, '#ffcf6a'); mg.addColorStop(1, 'rgba(180,50,10,0.9)');
    g.fillStyle = mg;
    g.beginPath(); g.ellipse(-2, 12 + jaw * 0.3, 3.6, 3 + jaw * 0.4, 0, 0, 7); g.fill();
    // vaho de calor saliendo del morro
    g.strokeStyle = 'rgba(255,190,120,0.35)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(-4, 16); g.quadraticCurveTo(-8, 20, -5, 24); g.stroke();
    g.restore();

    speckle(g, w, h, rand, 240, 20, 14, 10, 0.25);
  }

  // =================================================================
  // 6. EL COLOSO — dos golpes y estás muerto. Lo oirás llegar.
  // =================================================================
  function drawColoso(g, w, h, ph, atk, seed) {
    var rand = SH.rng(seed), cx = w / 2;
    var sw = Math.sin(ph), br = Math.sin(ph * 2) * 0.5 + 0.5;
    var fur = '#7a7268', furLo = '#4e4841', furHi = '#9c9388';
    var skin = '#c6ac96', skinLo = '#9a7f6a', bone = '#ded2b8';

    // --- pierna trasera ---
    limb(g, [[cx + 10, h * 0.62], [cx + 18 + sw * 3, h * 0.78], [cx + 16 + sw * 5, h * 0.98]], 11, furLo);

    // --- brazo con el garrote (detrás) ---
    var swing = atk ? -1.0 : Math.sin(ph) * 0.22;
    var sx = cx + 20, sy = h * 0.36;
    var ex = sx + Math.cos(0.9 + swing) * 24, ey = sy + Math.sin(0.9 + swing) * 24;
    limb(g, [[sx, sy], [ex, ey]], 9, skinLo);
    g.save(); g.translate(ex, ey); g.rotate(1.9 + swing * 1.4);
    g.fillStyle = OUT;
    g.beginPath(); g.moveTo(-4, -5); g.lineTo(34, -8); g.lineTo(38, 0); g.lineTo(34, 8); g.lineTo(-4, 5);
    g.closePath(); g.fill();
    g.fillStyle = bone;
    g.beginPath(); g.moveTo(-3, -3.6); g.lineTo(32, -6.4); g.lineTo(35.5, 0); g.lineTo(32, 6.4); g.lineTo(-3, 3.6);
    g.closePath(); g.fill();
    g.fillStyle = 'rgba(90,70,50,0.3)';
    g.beginPath(); g.moveTo(-3, 0.5); g.lineTo(32, 1); g.lineTo(32, 6.4); g.lineTo(-3, 3.6); g.closePath(); g.fill();
    g.fillStyle = 'rgba(96,26,20,0.55)';
    for (var i = 0; i < 5; i++) g.fillRect(20 + rand() * 14, -6 + rand() * 12, 1.5 + rand() * 3, 1.5 + rand() * 3);
    g.restore();

    // --- torso ---
    g.fillStyle = OUT;
    blob(g, cx, h * 0.48, 24, h * 0.24, wobble(rand, 16, 0.14)); g.fill();
    var grd = g.createLinearGradient(0, h * 0.25, 0, h * 0.72);
    grd.addColorStop(0, skin); grd.addColorStop(1, skinLo);
    g.fillStyle = grd;
    blob(g, cx, h * 0.48, 22.5, h * 0.225, wobble(rand, 16, 0.12)); g.fill();
    g.save();
    blob(g, cx, h * 0.48, 22.5, h * 0.225, wobble(rand, 16, 0.12)); g.clip();
    var csh = g.createLinearGradient(cx - 22, 0, cx + 24, 0);
    csh.addColorStop(0, 'rgba(70,45,32,0)');
    csh.addColorStop(0.5, 'rgba(70,45,32,0.08)');
    csh.addColorStop(1, 'rgba(58,36,26,0.40)');
    g.fillStyle = csh;
    g.fillRect(0, 0, w, h);
    // pectorales y cicatriz
    g.strokeStyle = 'rgba(80,52,38,0.45)'; g.lineWidth = 1.6;
    g.beginPath(); g.arc(cx - 8, h * 0.40, 9, 0.2, 2.6); g.stroke();
    g.beginPath(); g.arc(cx + 8, h * 0.40, 9, 0.5, 2.9); g.stroke();
    g.strokeStyle = 'rgba(120,30,24,0.5)'; g.lineWidth = 1.2;
    for (i = 0; i < 3; i++) {
      g.beginPath();
      g.moveTo(cx - 10 + i * 4, h * 0.44);
      g.lineTo(cx - 4 + i * 5, h * 0.60);
      g.stroke();
    }
    g.restore();

    // --- pelaje en hombros y caderas ---
    [[-22, 0.36], [22, 0.36], [-18, 0.66], [18, 0.66]].forEach(function (F) {
      for (var k = 0; k < 16; k++) {
        var a = (F[0] < 0 ? Math.PI : 0) + (rand() - 0.5) * 2.2;
        var L = 5 + rand() * 9;
        g.strokeStyle = k % 3 ? furLo : furHi;
        g.lineWidth = 1 + rand() * 1.6;
        g.lineCap = 'round';
        var bx = cx + F[0] + (rand() - 0.5) * 8, by = h * F[1] + (rand() - 0.5) * 12;
        g.beginPath(); g.moveTo(bx, by);
        g.lineTo(bx + Math.cos(a) * L, by + Math.sin(a) * L + 3);
        g.stroke();
      }
    });

    // --- pierna delantera ---
    limb(g, [[cx - 8, h * 0.66], [cx - 14 - sw * 3, h * 0.80], [cx - 11 - sw * 5, h * 0.98]], 12, fur);
    g.fillStyle = furLo;
    g.beginPath(); g.ellipse(cx - 11 - sw * 5, h * 0.99, 10, 4, 0, 0, 7); g.fill();

    // --- brazo delantero ---
    limb(g, [[cx - 18, h * 0.36], [cx - 28 - (atk ? 6 : 0), h * 0.52], [cx - 24 - (atk ? 10 : 0), h * 0.74]], 8.5, skin);
    g.fillStyle = skinLo;
    g.beginPath(); g.ellipse(cx - 24 - (atk ? 10 : 0), h * 0.77, 6.5, 5, 0, 0, 7); g.fill();

    // --- casco: cráneo con colmillos ---
    var hx = cx - 2 + sw * 1.2, hy = h * 0.20 - br * 1.5;
    g.save(); g.translate(hx, hy);
    // colmillos curvos: la silueta que lo delata
    [[-1], [1]].forEach(function (S) {
      var s = S[0];
      g.strokeStyle = OUT; g.lineWidth = 7.5; g.lineCap = 'round';
      g.beginPath(); g.moveTo(s * 9, 6);
      g.bezierCurveTo(s * 26, 10, s * 30, -6, s * 20, -14);
      g.stroke();
      g.strokeStyle = bone; g.lineWidth = 5;
      g.beginPath(); g.moveTo(s * 9, 6);
      g.bezierCurveTo(s * 26, 10, s * 30, -6, s * 20, -14);
      g.stroke();
      g.strokeStyle = 'rgba(120,100,74,0.35)'; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(s * 10, 8);
      g.bezierCurveTo(s * 25, 12, s * 29, -5, s * 20, -12);
      g.stroke();
    });
    g.fillStyle = OUT;
    g.beginPath(); g.ellipse(0, 0, 13, 11, 0, 0, 7); g.fill();
    g.beginPath(); g.ellipse(0, 10, 7.5, 7, 0, 0, 7); g.fill();
    g.fillStyle = bone;
    g.beginPath(); g.ellipse(0, 0, 11.5, 9.6, 0, 0, 7); g.fill();
    g.beginPath(); g.ellipse(0, 9.5, 6.4, 6, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(110,92,66,0.3)';
    g.beginPath(); g.ellipse(3, 2, 9, 8, 0, 0, 7); g.fill();
    // cuencas: dentro brilla algo
    g.fillStyle = '#0d0b09';
    g.beginPath(); g.ellipse(-4.5, -1, 3.4, 3.8, 0.1, 0, 7); g.fill();
    g.beginPath(); g.ellipse(4.5, -1, 3.4, 3.8, -0.1, 0, 7); g.fill();
    g.fillStyle = 'rgba(210,170,110,0.55)';
    g.beginPath(); g.arc(-4.5, -0.5, 1.1, 0, 7); g.fill();
    g.beginPath(); g.arc(4.5, -0.5, 1.1, 0, 7); g.fill();
    // dientes del cráneo
    teeth(g, -6, 13, 6, 13, 6, 3.2, '#efe6cf', rand, true);
    g.restore();

    speckle(g, w, h, rand, 280, 40, 30, 22, 0.18);
  }

  // =================================================================
  // 7. EL AHOGADO — hinchado y lento. Nunca viene solo.
  // =================================================================
  function drawAhogado(g, w, h, ph, atk, seed) {
    var rand = SH.rng(seed), cx = w / 2;
    var sw = Math.sin(ph), br = Math.sin(ph * 2) * 0.5 + 0.5;
    var skin = '#9fa89a', skinLo = '#6f7a70', skinHi = '#c0c7b4', rot = '#5c4038';

    // --- piernas hinchadas ---
    limb(g, [[cx - 6, h * 0.68], [cx - 8 + sw * 3, h * 0.84], [cx - 9 + sw * 5, h - 3]], 7.5, skinLo);
    limb(g, [[cx + 6, h * 0.68], [cx + 8 - sw * 3, h * 0.84], [cx + 9 - sw * 5, h - 3]], 7.5, skinLo);

    // --- brazos colgando, muy largos ---
    [-1, 1].forEach(function (s) {
      var a = 0.25 + Math.sin(ph + (s > 0 ? 1.4 : 0)) * 0.12 + (atk ? -1.1 : 0);
      var x0 = cx + s * 13, y0 = h * 0.36;
      var x1 = x0 + s * 8, y1 = y0 + Math.cos(a) * 20;
      var x2 = x1 + s * 3, y2 = y1 + Math.cos(a * 0.7) * 20;
      limb(g, [[x0, y0], [x1, y1], [x2, y2]], 5.5, skin);
      g.fillStyle = skinLo;
      g.beginPath(); g.ellipse(x2, y2 + 2, 4.6, 3.6, 0, 0, 7); g.fill();
      for (var k = 0; k < 4; k++) {
        claw(g, x2 - 2 + k * 1.4, y2 + 4, 1.35 + (k - 1.5) * 0.16, 6.5, 1.3, skin, '#3b3630');
      }
      // goteo
      g.fillStyle = 'rgba(70,60,50,0.4)';
      g.fillRect(x2, y2 + 6, 1.2, 4 + rand() * 6);
    });

    // --- torso hinchado ---
    g.fillStyle = OUT;
    blob(g, cx, h * 0.50, 19, h * 0.22, wobble(rand, 16, 0.16)); g.fill();
    var grd = g.createLinearGradient(0, h * 0.28, 0, h * 0.72);
    grd.addColorStop(0, skinHi); grd.addColorStop(0.55, skin); grd.addColorStop(1, skinLo);
    g.fillStyle = grd;
    blob(g, cx, h * 0.50, 17.5, h * 0.205, wobble(rand, 16, 0.14)); g.fill();

    g.save();
    blob(g, cx, h * 0.50, 17.5, h * 0.205, wobble(rand, 16, 0.14)); g.clip();
    // vientre distendido
    g.fillStyle = 'rgba(200,205,185,0.25)';
    g.beginPath(); g.ellipse(cx, h * 0.58 + br, 13, 10, 0, 0, 7); g.fill();
    // piel desprendida y venas oscuras
    for (var i = 0; i < 8; i++) {
      var px = cx - 16 + rand() * 32, py = h * 0.32 + rand() * h * 0.34;
      g.fillStyle = 'rgba(' + (70 + rand() * 40 | 0) + ',' + (48 + rand() * 26 | 0) + ',40,' +
                    (0.25 + rand() * 0.3).toFixed(2) + ')';
      g.beginPath();
      g.ellipse(px, py, 2 + rand() * 6, 1.5 + rand() * 4, rand() * 3, 0, 7);
      g.fill();
      g.fillStyle = 'rgba(190,196,176,0.35)';
      g.beginPath();
      g.ellipse(px - 1, py - 1.5, 1.5 + rand() * 3, 1 + rand() * 2, rand() * 3, 0, 7);
      g.fill();
    }
    g.strokeStyle = 'rgba(50,60,55,0.35)';
    for (i = 0; i < 10; i++) {
      g.lineWidth = 0.6 + rand();
      var vx = cx - 15 + rand() * 30, vy = h * 0.3 + rand() * h * 0.4;
      g.beginPath(); g.moveTo(vx, vy);
      g.quadraticCurveTo(vx + (rand() - 0.5) * 8, vy + 5, vx + (rand() - 0.5) * 12, vy + 12);
      g.stroke();
    }
    // costillas marcadas
    g.strokeStyle = 'rgba(40,48,42,0.28)'; g.lineWidth = 1.2;
    for (i = 0; i < 4; i++) {
      g.beginPath(); g.arc(cx, h * (0.36 + i * 0.045), 12 - i, 0.35, Math.PI - 0.35); g.stroke();
    }
    g.restore();

    // --- cabeza echada hacia atrás, boca imposible ---
    var hx = cx + sw * 1.2, hy = h * 0.22;
    g.save(); g.translate(hx, hy); g.rotate(-0.22 + sw * 0.05);
    g.fillStyle = OUT;
    g.beginPath(); g.ellipse(0, 0, 12, 13, 0, 0, 7); g.fill();
    g.fillStyle = skin;
    g.beginPath(); g.ellipse(0, 0, 10.6, 11.6, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(60,68,58,0.3)';
    g.beginPath(); g.ellipse(2.5, 1, 8, 10, 0, 0, 7); g.fill();
    // pelo ralo
    strands(g, -2, -10, -1.9, 2.0, 10, 9, 'rgba(60,56,48,0.6)', rand, sw);
    // ojos lechosos, uno reventado
    g.fillStyle = '#ded9cb';
    g.beginPath(); g.arc(-4, -3.5, 3, 0, 7); g.fill();
    g.fillStyle = '#b9b3a2';
    g.beginPath(); g.arc(-4, -3.5, 1.5, 0, 7); g.fill();
    g.fillStyle = rot;
    g.beginPath(); g.ellipse(4.2, -3.2, 2.8, 2.4, 0.3, 0, 7); g.fill();
    g.fillStyle = 'rgba(30,22,18,0.8)';
    g.beginPath(); g.ellipse(4.2, -3, 1.6, 1.3, 0.3, 0, 7); g.fill();
    // boca desencajada
    var jaw = atk ? 15 : 8 + br * 3;
    g.fillStyle = OUT;
    g.beginPath(); g.ellipse(-1, 6 + jaw * 0.3, 6.5, 4 + jaw * 0.42, 0, 0, 7); g.fill();
    g.fillStyle = '#241a16';
    g.beginPath(); g.ellipse(-1, 6 + jaw * 0.3, 5.4, 3.2 + jaw * 0.38, 0, 0, 7); g.fill();
    g.save();
    g.beginPath(); g.ellipse(-1, 6 + jaw * 0.3, 5.4, 3.2 + jaw * 0.38, 0, 0, 7); g.clip();
    teeth(g, -6, 3, 4, 2.6, 5, 3.4, '#c4bda8', rand, false);
    teeth(g, -6, 10 + jaw * 0.6, 4, 10 + jaw * 0.6, 5, 3, '#c4bda8', rand, true);
    g.fillStyle = 'rgba(90,50,44,0.6)';
    g.beginPath(); g.ellipse(-1, 9 + jaw * 0.4, 3, 2.4, 0, 0, 7); g.fill();
    g.restore();
    // reguero por la barbilla
    g.fillStyle = 'rgba(70,40,34,0.5)';
    g.fillRect(-2, 10 + jaw * 0.7, 2, 6 + rand() * 5);
    g.restore();

    speckle(g, w, h, rand, 300, 40, 44, 34, 0.2);
    wetness(g, w, h, rand, 18, 0.14);
  }

  // ---------------------------------------------------------------- registro

  function frames(dw, dh, fn) {
    var out = [];
    for (var i = 0; i < 8; i++) {
      (function (i) {
        out.push(spr(dw, dh, function (g, w, h) { fn(g, w, h, i / 8 * Math.PI * 2, false, 1000 + i * 7); }));
      })(i);
    }
    out.push(spr(dw, dh, function (g, w, h) { fn(g, w, h, 0, true, 9999); }));
    return out;
  }

  // Cada bicho: aspecto + lore + cómo se comporta + cómo suena.
  SH.Bestiary = [
    {
      id: 'cosido', name: 'EL COSIDO', tag: 'El de siempre',
      lore: 'Lo cerraron a grapas y lo dejaron en el nivel −2. El ojo se le quedó fuera. ' +
            'Todo lo que sabe hacer es mirar y seguirte.',
      build: function () { return SH.Art.creatureFrames(); },
      worldH: 0.95, srcW: 72, srcH: 96,
      eye: { z: 0.633, size: 0.30, base: 0.16, gain: 2.2 },
      behavior: {
        chase: 2.35, hunt: 1.5, wander: 0.85, sight: 13, hearing: 1.0,
        doorTime: [1.4, 2.4], damage: 26, atkCd: 1.25, count: 1,
        lightStun: true, silent: false, freezeWhenWatched: false
      },
      hooks: ['El haz enfocado lo paraliza', 'Su ojo devuelve la luz'],
      sound: { step: 'wet', pitch: 1.0, growl: 'low' }
    },
    {
      id: 'desgarrado', name: 'EL DESGARRADO', tag: 'Grita con voces que no son suyas',
      lore: 'Turno de noche, sala de máquinas. Se abrió por el esternón como un abrigo. ' +
            'Lo que hay dentro aprendió a imitar a los que se comió: si oyes a alguien pedir ayuda, no es nadie.',
      build: function () { return frames(96, 96, drawDesgarrado); },
      worldH: 0.97, srcW: 96, srcH: 96,
      eye: { z: 0.86, size: 0.20, base: 0.12, gain: 1.4 },
      behavior: {
        chase: 2.9, hunt: 1.9, wander: 1.1, sight: 10, hearing: 1.15,
        doorTime: [1.8, 3.0], damage: 20, atkCd: 0.85, count: 1,
        lightStun: false, silent: false, freezeWhenWatched: false,
        loseTrackFast: true, decoyScream: true
      },
      hooks: ['Lanza gritos señuelo en otro punto del mapa', 'La luz no le afecta',
              'Si le rompes la línea de visión te pierde rápido'],
      sound: { step: 'skitter', pitch: 1.25, growl: 'voice' }
    },
    {
      id: 'ciego', name: 'EL CIEGO', tag: 'No tiene ojos. No los necesita.',
      lore: 'Nació en el nivel −3 y nunca ha visto nada. Le sellaron los párpados antes de que se abrieran. ' +
            'Reconoce a la gente por el ruido que hace al respirar.',
      build: function () { return frames(112, 96, drawCiego); },
      worldH: 0.99, srcW: 112, srcH: 96,
      eye: null,
      behavior: {
        chase: 2.6, hunt: 1.7, wander: 0.7, sight: 0, hearing: 2.3,
        doorTime: [0.35, 0.6], damage: 34, atkCd: 1.5, count: 1,
        lightStun: false, silent: false, freezeWhenWatched: false,
        turnRate: 0.45, charge: true
      },
      hooks: ['Ciego: la linterna le da igual, llévala encendida', 'Oye el doble de lejos',
              'Revienta puertas casi al instante', 'Gira despacio: dobla esquinas para perderlo'],
      sound: { step: 'heavy', pitch: 0.8, growl: 'breath' }
    },
    {
      id: 'sabueso', name: 'EL SABUESO', tag: 'Llevaba tu misma bata',
      lore: 'Ficha 44-B. Le encontraron algo en la sangre y lo bajaron aquí para observarlo. ' +
            'Aún lleva las botas del uniforme. Ya no las necesita para andar.',
      build: function () { return frames(120, 80, drawSabueso); },
      worldH: 0.60, srcW: 120, srcH: 80,
      eye: { z: 0.44, size: 0.16, base: 0.10, gain: 1.2 },
      behavior: {
        chase: 3.6, hunt: 2.2, wander: 1.4, sight: 12, hearing: 1.4,
        doorTime: [4.5, 6.5], damage: 16, atkCd: 0.7, count: 1,
        lightStun: false, silent: false, freezeWhenWatched: false,
        tracker: true
      },
      hooks: ['El más rápido con diferencia: no lo superas corriendo', 'Rastrea por dónde has pasado',
              'Las puertas lo frenan muchísimo: ciérralas'],
      sound: { step: 'claws', pitch: 1.4, growl: 'snarl' }
    },
    {
      id: 'seco', name: 'EL SECO', tag: 'No hace ruido. Ninguno.',
      lore: 'Estaba en el sector antes que la instalación. Al perforar el nivel −3 lo despertaron. ' +
            'No respira, no pisa, no gruñe. Solo deja de estar donde estaba.',
      build: function () { return frames(80, 110, drawSeco); },
      worldH: 0.99, srcW: 80, srcH: 110,
      eye: null,
      behavior: {
        chase: 3.2, hunt: 2.4, wander: 1.0, sight: 16, hearing: 0.5,
        doorTime: [0, 0], damage: 30, atkCd: 1.4, count: 1,
        lightStun: false, silent: true, freezeWhenWatched: true,
        cantOpenDoors: true
      },
      hooks: ['Silencio absoluto: no tendrás ningún aviso', 'Se queda quieto mientras lo mires',
              'Va muy rápido cuando dejas de mirarlo', 'No puede abrir puertas: enciérrate'],
      sound: { step: 'none', pitch: 1.0, growl: 'none' }
    },
    {
      id: 'horno', name: 'EL HORNO', tag: 'Se le ve venir. Da igual.',
      lore: 'Lo que quedó del capataz del turno de incineración cuando el horno siguió encendido con él dentro. ' +
            'Ya no se apaga. Las puertas de acero no lo retienen: las atraviesa al rojo.',
      build: function () { return frames(88, 96, drawHorno); },
      worldH: 0.96, srcW: 88, srcH: 96,
      eye: { z: 0.50, size: 0.62, base: 1.35, gain: 0.5, color: [1.0, 0.52, 0.16] },
      behavior: {
        chase: 2.1, hunt: 1.6, wander: 0.9, sight: 14, hearing: 1.0,
        doorTime: [0.8, 1.2], damage: 24, atkCd: 1.1, count: 1,
        lightStun: false, silent: false, freezeWhenWatched: false,
        alwaysKnows: true, burnsDoors: true, glows: true
      },
      hooks: ['Alumbra: lo verás llegar desde el otro extremo del pasillo',
              'Siempre sabe por dónde andas', 'Funde las puertas'],
      sound: { step: 'ember', pitch: 0.9, growl: 'roar' }
    },
    {
      id: 'coloso', name: 'EL COLOSO', tag: 'Dos golpes',
      lore: 'Trajeron el cráneo del nivel −4 como pieza de museo. Alguien se lo puso. ' +
            'Nadie ha conseguido quitárselo, y ya nadie quiere intentarlo.',
      build: function () { return frames(112, 96, drawColoso); },
      worldH: 0.99, srcW: 112, srcH: 96,
      eye: null,
      behavior: {
        chase: 1.85, hunt: 1.3, wander: 0.6, sight: 11, hearing: 0.9,
        doorTime: [0.5, 0.8], damage: 55, atkCd: 1.9, count: 1,
        lightStun: false, silent: false, freezeWhenWatched: false,
        loud: true
      },
      hooks: ['Dos golpes y se acabó', 'Lento: puedes dejarlo atrás andando',
              'Sus pasos se oyen por toda la planta'],
      sound: { step: 'boom', pitch: 0.6, growl: 'bellow' }
    },
    {
      id: 'ahogado', name: 'LOS AHOGADOS', tag: 'Nunca vienen solos',
      lore: 'Cuando inundaron el nivel −3 para contener aquello, había gente dentro. ' +
            'El agua se fue hace meses. Ellos siguen aquí, hinchados, buscando la salida como tú.',
      build: function () { return frames(72, 96, drawAhogado); },
      worldH: 0.90, srcW: 72, srcH: 96,
      eye: null,
      behavior: {
        chase: 1.55, hunt: 1.1, wander: 0.7, sight: 9, hearing: 1.1,
        doorTime: [3.0, 4.5], damage: 14, atkCd: 1.0, count: 3,
        lightStun: false, silent: false, freezeWhenWatched: false
      },
      hooks: ['Tres a la vez desde el principio', 'Lentísimos, pero te cortan los pasillos',
              'Poco daño por golpe: el peligro es quedarte encajonado'],
      sound: { step: 'sludge', pitch: 1.1, growl: 'gurgle' }
    }
  ];

  // Reparto por dificultad (0 fácil / 1 normal / 2 difícil) y tope de bichos
  // tras las dos subidas de tensión de la partida.
  var TIERS = {
    cosido: [0, 3], ahogado: [0, 5], coloso: [1, 2], ciego: [1, 2],
    horno: [1, 2], desgarrado: [2, 3], sabueso: [2, 2], seco: [2, 2]
  };
  SH.Bestiary.forEach(function (e) {
    e.tier = TIERS[e.id][0];
    e.behavior.maxCount = TIERS[e.id][1];
    // memoria: cuánto tiempo sigue yendo a tu última posición conocida
    e.behavior.memory = e.behavior.tracker ? 9 : (e.behavior.loseTrackFast ? 2 : 4.5);
  });

  SH.Bestiary.tiersName = ['FÁCIL', 'NORMAL', 'DIFÍCIL', 'ALEATORIA'];

  SH.Bestiary.pick = function (tier) {
    var pool = SH.Bestiary;
    if (tier >= 0 && tier <= 2) {
      pool = SH.Bestiary.filter(function (b) { return b.tier === tier; });
    }
    if (!pool.length) pool = SH.Bestiary;
    return pool[(Math.random() * pool.length) | 0];
  };

  SH.Bestiary.byId = function (id) {
    for (var i = 0; i < SH.Bestiary.length; i++) if (SH.Bestiary[i].id === id) return SH.Bestiary[i];
    return SH.Bestiary[0];
  };

})(window.SH);
