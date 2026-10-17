(function (SH) {
  'use strict';

  var TS = 64, TMASK = 63;
  var LATT = 0.20;   // caida de las luces de punto (menor = alcance mayor)

  function Renderer(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.art = SH.Art.build();
    this.setSize(480, 270);
  }

  Renderer.prototype.setSize = function (W, H) {
    this.W = W; this.H = H;
    this.canvas.width = W; this.canvas.height = H;
    this.img = this.ctx.createImageData(W, H);
    this.buf = new Uint32Array(this.img.data.buffer);
    this.zbuf = new Float32Array(W);
    this.angX = new Float32Array(W);
    this.coneX = new Float32Array(W);
    this.coneY = new Float32Array(H);
    this.projScale = H * 1.15;
    this.f = 0.5 * W / this.projScale;

    for (var x = 0; x < W; x++) {
      var cam = 2 * x / W - 1;
      this.angX[x] = Math.atan(cam * this.f);
    }

    // viñeta
    this.vign = new Float32Array(W * H);
    for (var y = 0; y < H; y++) {
      for (x = 0; x < W; x++) {
        var nx = (x / W - 0.5) * 2, ny = (y / H - 0.5) * 2;
        var r = Math.sqrt(nx * nx * 0.85 + ny * ny);
        this.vign[y * W + x] = SH.clamp(1.06 - r * r * 0.62, 0.12, 1);
      }
    }
    // ruido de grano
    this.noise = new Uint8Array(W * H);
    for (var i = 0; i < this.noise.length; i++) this.noise[i] = (Math.random() * 256) | 0;
    this.nOff = 0;

    // salpicaduras de sangre sobre la "lente" (a resolución de pantalla)
    this.blood = [
      SH.Art.screenBlood(W, H, 7331),
      SH.Art.screenBlood(W, H, 4242),
      SH.Art.screenBlood(W, H, 919)
    ];
  };

  Renderer.prototype.render = function (st) {
    var W = this.W, H = this.H, buf = this.buf, art = this.art;
    var lv = st.level, p = st.player;
    var dirX = Math.cos(p.a), dirY = Math.sin(p.a);
    var planeX = -dirY * this.f, planeY = dirX * this.f;
    var ps = this.projScale;
    var horizon = H * 0.5 + p.pitch;
    var eyeZ = p.eyeZ;
    var zbuf = this.zbuf;

    // --- linterna ---
    var fOn = p.flashLevel;                       // 0..1 (parpadeo incluido)
    var focus = p.focus;
    var inner = focus ? 0.13 : 0.30;
    var outer = focus ? 0.26 : 0.58;
    var range = focus ? 17 : 10.5;
    var fPow = focus ? 2.6 : 2.0;

    for (var x = 0; x < W; x++) {
      this.coneX[x] = SH.smoothstep(outer, inner, Math.abs(this.angX[x]));
    }
    for (var y = 0; y < H; y++) {
      var ang = Math.atan((y - horizon) / ps);
      this.coneY[y] = SH.smoothstep(outer * 1.15, inner * 1.15, Math.abs(ang));
    }
    var coneX = this.coneX, coneY = this.coneY;

    // --- luces activas cercanas ---
    var lights = [];
    for (var li = 0; li < lv.lights.length; li++) {
      var L = lv.lights[li];
      if (!L.on) continue;
      var ld = Math.abs(L.x - p.x) + Math.abs(L.y - p.y);
      if (ld > L.rad + 22) continue;
      lights.push(L);
    }
    lights.sort(function (a, b) {
      return (Math.abs(a.x - p.x) + Math.abs(a.y - p.y)) - (Math.abs(b.x - p.x) + Math.abs(b.y - p.y));
    });
    if (lights.length > 5) lights.length = 5;   // hueco para las linternas ajenas
    var nl = lights.length;
    var lx = [], ly = [], lr = [], lg = [], lb = [], lmask = [];
    for (li = 0; li < nl; li++) {
      L = lights[li];
      var fl = 1;
      if (L.flick > 0) {
        var t = st.time * (2.5 + L.k * 3) + L.phase;
        var n = Math.sin(t * 7.3) * Math.sin(t * 3.1 + 1.7) * Math.sin(t * 12.9);
        fl = 1 - L.flick * SH.clamp(0.5 + n * 0.9, 0, 1);
        if (L.flick > 0.5 && Math.sin(t * 21.3) > 0.93) fl *= 0.15;
      }
      var I = L.inten * fl;
      lx.push(L.x); ly.push(L.y);
      lr.push(L.r * I); lg.push(L.g * I); lb.push(L.b * I);
      lmask.push(L.mask);
    }
    var lvw = lv.w, lvh = lv.h;

    // ================= SUELO Y TECHO =================
    var texF = art.floor, texC = art.ceil;
    var l0x = dirX - planeX, l0y = dirY - planeY;
    var l1x = dirX + planeX, l1y = dirY + planeY;
    var ambR = 0.040, ambG = 0.048, ambB = 0.072;

    var decals = lv.decals, decalTex = art.decals;

    for (y = 0; y < H; y++) {
      var dy = y - horizon;
      var d, tex, isFloor;
      if (dy > 0.6) { d = eyeZ * ps / dy; tex = texF; isFloor = true; }
      else if (dy < -0.6) { d = (1 - eyeZ) * ps / (-dy); tex = texC; isFloor = false; }
      else {
        var rowb = y * W;
        for (x = 0; x < W; x++) buf[rowb + x] = 0xff000000;
        continue;
      }
      if (d > 34) d = 34;
      var stepX = (l1x - l0x) * d / W, stepY = (l1y - l0y) * d / W;
      var fx = p.x + l0x * d, fy = p.y + l0y * d;
      var tdata = tex.data;

      var fallRow = 0;
      if (fOn > 0.01 && d < range) {
        var q = 1 - d / range;
        fallRow = Math.pow(q, 1.3) * (fPow / (1 + 0.22 * d)) * coneY[y] * fOn;
      }
      var glow = 0.42 / (1 + d * d * 0.75);
      var rowBase = y * W;
      var doLights = nl > 0 && d < 26;
      var doDecal = isFloor && d < 30;

      for (x = 0; x < W; x++) {
        var tx = (fx * TS) | 0, ty = (fy * TS) | 0;
        var ti = ((ty & TMASK) << 6) | (tx & TMASK);
        var c = tdata[ti];
        var cxi = fx | 0, cyi = fy | 0;
        var ci = (cxi >= 0 && cyi >= 0 && cxi < lvw && cyi < lvh) ? cyi * lvw + cxi : -1;

        // sangre y restos pintados sobre la baldosa
        if (doDecal && ci >= 0) {
          var dId = decals[ci];
          if (dId) {
            var dc = decalTex[dId - 1].data[ti];
            var da = dc >>> 24;
            if (da > 250) c = dc;
            else if (da > 3) {
              var mt = da * 0.003922;
              var mr = (c & 255) + ((dc & 255) - (c & 255)) * mt;
              var mg = ((c >> 8) & 255) + (((dc >> 8) & 255) - ((c >> 8) & 255)) * mt;
              var mb = ((c >> 16) & 255) + (((dc >> 16) & 255) - ((c >> 16) & 255)) * mt;
              c = (mb << 16) | (mg << 8) | mr;
            }
          }
        }

        var fl2 = coneX[x] * fallRow;
        var Lr = ambR + glow + fl2;
        var Lg = ambG + glow + fl2 * 0.97;
        var Lb = ambB + glow + fl2 * 0.86;

        if (doLights && ci >= 0) {
          for (var k = 0; k < nl; k++) {
            if (lmask[k] && !lmask[k][ci]) continue;   // mask null = luz que se mueve
            var ddx = lx[k] - fx, ddy = ly[k] - fy;
            var att = 1 / (1 + (ddx * ddx + ddy * ddy) * LATT);
            Lr += lr[k] * att; Lg += lg[k] * att; Lb += lb[k] * att;
          }
        }

        var r = (c & 255) * Lr, g2 = ((c >> 8) & 255) * Lg, b = ((c >> 16) & 255) * Lb;
        buf[rowBase + x] = 0xff000000 |
          ((b > 255 ? 255 : b) << 16) | ((g2 > 255 ? 255 : g2) << 8) | (r > 255 ? 255 : r);

        fx += stepX; fy += stepY;
      }
    }

    // ================= PAREDES =================
    var doorTex = art.walls[4];
    var breakerTex = art.walls[6][SH.clamp(st.installed, 0, 4)];

    for (x = 0; x < W; x++) {
      var cam = 2 * x / W - 1;
      var rdx = dirX + planeX * cam, rdy = dirY + planeY * cam;
      var mapX = p.x | 0, mapY = p.y | 0;
      var ddx2 = rdx === 0 ? 1e30 : Math.abs(1 / rdx);
      var ddy2 = rdy === 0 ? 1e30 : Math.abs(1 / rdy);
      var stepX2, stepY2, sideX, sideY;
      if (rdx < 0) { stepX2 = -1; sideX = (p.x - mapX) * ddx2; }
      else { stepX2 = 1; sideX = (mapX + 1 - p.x) * ddx2; }
      if (rdy < 0) { stepY2 = -1; sideY = (p.y - mapY) * ddy2; }
      else { stepY2 = 1; sideY = (mapY + 1 - p.y) * ddy2; }

      var side = 0, tile = 0, perp = 0, wallX = 0, guard = 0, doorOpen = 0;
      while (guard++ < 96) {
        if (sideX < sideY) { sideX += ddx2; mapX += stepX2; side = 0; }
        else { sideY += ddy2; mapY += stepY2; side = 1; }
        if (mapX < 0 || mapY < 0 || mapX >= lvw || mapY >= lvh) { tile = 0; perp = 40; break; }
        var t2 = lv.tiles[mapY * lvw + mapX];
        if (t2 === 0) continue;
        perp = side === 0 ? (sideX - ddx2) : (sideY - ddy2);
        if (perp < 0.01) perp = 0.01;
        wallX = side === 0 ? (p.y + perp * rdy) : (p.x + perp * rdx);
        wallX -= Math.floor(wallX);
        if (t2 === 4 || t2 === 5) {
          var dr = lv.doors[mapX + ',' + mapY];
          doorOpen = dr ? dr.open : 0;
          if (wallX < doorOpen) continue;   // el rayo pasa por el hueco
        }
        tile = t2;
        break;
      }

      zbuf[x] = perp;
      if (!tile) continue;

      var texture;
      if (tile === 4) texture = doorTex;
      else if (tile === 5) {
        var dr2 = lv.doors[mapX + ',' + mapY];
        texture = art.walls[5][(dr2 && dr2.locked) ? 0 : 1];
      }
      else if (tile === 6) texture = breakerTex;
      else texture = art.walls[tile];

      var u = wallX;
      if (tile === 4 || tile === 5) u = wallX - doorOpen;
      var texXi = (u * TS) | 0;
      // el plano de cámara es (-dirY, dirX) con Y hacia abajo: hay que voltear
      // en las caras donde el eje de textura crece hacia la izquierda de pantalla
      if (side === 0 && rdx < 0) texXi = TS - texXi - 1;
      if (side === 1 && rdy > 0) texXi = TS - texXi - 1;
      texXi = texXi & TMASK;

      var yTop = horizon + (eyeZ - 1) * ps / perp;
      var yBot = horizon + eyeZ * ps / perp;
      var lineH = yBot - yTop;
      var y0 = yTop | 0, y1 = yBot | 0;
      var cy0 = y0 < 0 ? 0 : y0, cy1 = y1 > H ? H : y1;

      // iluminación por columna
      var fallCol = 0;
      if (fOn > 0.01 && perp < range) {
        var q2 = 1 - perp / range;
        fallCol = Math.pow(q2, 1.3) * (fPow / (1 + 0.22 * perp)) * coneX[x] * fOn;
      }
      var glowC = 0.42 / (1 + perp * perp * 0.75);
      var shade = side === 1 ? 0.72 : 1.0;

      var pr = 0, pg = 0, pb = 0;
      if (nl > 0 && perp < 26) {
        var hx = p.x + rdx * perp - rdx * 0.02, hy = p.y + rdy * perp - rdy * 0.02;
        var hcx = hx | 0, hcy = hy | 0;
        if (hcx >= 0 && hcy >= 0 && hcx < lvw && hcy < lvh) {
          var hci = hcy * lvw + hcx;
          for (k = 0; k < nl; k++) {
            if (lmask[k] && !lmask[k][hci]) continue;
            var ex = lx[k] - hx, ey = ly[k] - hy;
            var att2 = 1 / (1 + (ex * ex + ey * ey) * LATT);
            pr += lr[k] * att2; pg += lg[k] * att2; pb += lb[k] * att2;
          }
        }
      }

      var tdata2 = texture.data;
      var vStep = TS / lineH;
      var vPos = (cy0 - yTop) * vStep;
      for (y = cy0; y < cy1; y++) {
        var tyi = vPos | 0; if (tyi < 0) tyi = 0; else if (tyi > TMASK) tyi = TMASK;
        vPos += vStep;
        var c2 = tdata2[(tyi << 6) | texXi];

        var fl3 = fallCol * coneY[y];
        var LR = (ambR + glowC + fl3 + pr) * shade;
        var LG = (ambG + glowC + fl3 * 0.97 + pg) * shade;
        var LB = (ambB + glowC + fl3 * 0.86 + pb) * shade;

        var rr = (c2 & 255) * LR, gg = ((c2 >> 8) & 255) * LG, bb = ((c2 >> 16) & 255) * LB;
        buf[y * W + x] = 0xff000000 |
          ((bb > 255 ? 255 : bb) << 16) | ((gg > 255 ? 255 : gg) << 8) | (rr > 255 ? 255 : rr);
      }
    }

    // ================= SPRITES =================
    var sprites = st.sprites;
    var invDet = 1.0 / (planeX * dirY - dirX * planeY);

    for (var si = 0; si < sprites.length; si++) {
      var s = sprites[si];
      var spx = s.x - p.x, spy = s.y - p.y;
      s._d = spx * spx + spy * spy;
    }
    sprites.sort(function (a, b) { return b._d - a._d; });

    for (si = 0; si < sprites.length; si++) {
      s = sprites[si];
      spx = s.x - p.x; spy = s.y - p.y;
      var trX = invDet * (dirY * spx - dirX * spy);
      var trY = invDet * (-planeY * spx + planeX * spy);
      if (trY < 0.15) continue;

      var scrX = (W / 2) * (1 + trX / trY);
      var sh = ps * s.h / trY;
      var swid = ps * s.w / trY;
      var sBot = horizon + (eyeZ - s.z) * ps / trY;
      var sTop = sBot - sh;
      var x0 = Math.floor(scrX - swid / 2), x1 = Math.ceil(scrX + swid / 2);
      if (x1 < 0 || x0 >= W) continue;

      var dist = Math.sqrt(s._d);
      var angTo = Math.atan2(spy, spx);
      var off = Math.abs(SH.angDiff(angTo, p.a));
      var cone = SH.smoothstep(outer, inner, off);
      var sf = 0;
      if (fOn > 0.01 && dist < range) {
        sf = Math.pow(1 - dist / range, 1.3) * (fPow / (1 + 0.22 * dist)) * cone * fOn;
      }
      var sglow = 0.42 / (1 + dist * dist * 0.75);
      var SR = ambR + sglow + sf + (s.emis || 0);
      var SG = ambG + sglow + sf * 0.97 + (s.emis || 0) * (s.emisG !== undefined ? s.emisG : 1);
      var SB = ambB + sglow + sf * 0.86 + (s.emis || 0) * (s.emisB !== undefined ? s.emisB : 1);
      if (nl > 0 && dist < 26) {
        var scx = s.x | 0, scy = s.y | 0;
        if (scx >= 0 && scy >= 0 && scx < lvw && scy < lvh) {
          var sci = scy * lvw + scx;
          for (k = 0; k < nl; k++) {
            if (lmask[k] && !lmask[k][sci]) continue;
            var gx = lx[k] - s.x, gy = ly[k] - s.y;
            var a2 = 1 / (1 + (gx * gx + gy * gy) * LATT);
            SR += lr[k] * a2; SG += lg[k] * a2; SB += lb[k] * a2;
          }
        }
      }

      var img = s.tex, idata = img.data, iw = img.w, ih = img.h;
      var sy0 = Math.max(0, Math.floor(sTop)), sy1 = Math.min(H, Math.ceil(sBot));
      var ax0 = Math.max(0, x0), ax1 = Math.min(W, x1);

      for (x = ax0; x < ax1; x++) {
        if (trY >= zbuf[x]) continue;
        var texu = ((x - x0) * iw / swid) | 0;
        if (texu < 0 || texu >= iw) continue;
        for (y = sy0; y < sy1; y++) {
          var texv = ((y - sTop) * ih / sh) | 0;
          if (texv < 0 || texv >= ih) continue;
          var pc = idata[texv * iw + texu];
          var alpha = (pc >>> 24);
          if (alpha < 24) continue;
          var sr = (pc & 255) * SR, sg = ((pc >> 8) & 255) * SG, sb = ((pc >> 16) & 255) * SB;
          if (sr > 255) sr = 255; if (sg > 255) sg = 255; if (sb > 255) sb = 255;
          if (alpha < 235) {
            var dst = buf[y * W + x];
            var t3 = alpha / 255;
            sr = (dst & 255) * (1 - t3) + sr * t3;
            sg = ((dst >> 8) & 255) * (1 - t3) + sg * t3;
            sb = ((dst >> 16) & 255) * (1 - t3) + sb * t3;
          }
          buf[y * W + x] = 0xff000000 | (sb << 16) | (sg << 8) | sr;
        }
      }
    }

    // ================= POSTPROCESO =================
    var vign = this.vign, noise = this.noise, len = W * H;
    this.nOff = (this.nOff + 7919) % len;
    var nOff = this.nOff;
    var grainAmt = 0.09 + st.staticAmt * 0.16 + (1 - SH.clamp(p.hp / 100, 0, 1)) * 0.07;
    var dmg = st.hurtFlash;
    var stat = st.staticAmt;
    var fade = st.fade;

    // capas de sangre en la lente
    var nb = 0, bA = [0, 0, 0], bD = [null, null, null];
    if (st.blood) {
      for (var bi = 0; bi < st.blood.length && nb < 3; bi++) {
        if (st.blood[bi].a > 0.012) {
          bA[nb] = st.blood[bi].a;
          bD[nb] = this.blood[st.blood[bi].tex].data;
          nb++;
        }
      }
    }

    for (var i = 0; i < len; i++) {
      var cc = buf[i];
      var R2 = (cc & 255), G2 = (cc >> 8) & 255, B2 = (cc >> 16) & 255;
      var v = vign[i];
      var nIdx = i + nOff; if (nIdx >= len) nIdx -= len;
      var nv = (noise[nIdx] - 128) * grainAmt;
      R2 = R2 * v + nv; G2 = G2 * v + nv; B2 = B2 * v + nv;
      for (var b = 0; b < nb; b++) {
        var bc = bD[b][i];
        var ba = (bc >>> 24) * 0.003922 * bA[b];
        if (ba > 0.004) {
          var inv = 1 - ba * 0.84;
          R2 = R2 * inv + (bc & 255) * ba;
          G2 = G2 * inv + ((bc >> 8) & 255) * ba;
          B2 = B2 * inv + ((bc >> 16) & 255) * ba;
        }
      }
      if (dmg > 0) { R2 += dmg * 95; G2 -= dmg * 25; B2 -= dmg * 25; }
      if (stat > 0.05 && noise[nIdx] > 253 - stat * 14) { R2 += 85; G2 += 85; B2 += 92; }
      if (fade < 1) { R2 *= fade; G2 *= fade; B2 *= fade; }
      R2 = R2 < 0 ? 0 : (R2 > 255 ? 255 : R2);
      G2 = G2 < 0 ? 0 : (G2 > 255 ? 255 : G2);
      B2 = B2 < 0 ? 0 : (B2 > 255 ? 255 : B2);
      buf[i] = 0xff000000 | (B2 << 16) | (G2 << 8) | R2;
    }

    this.ctx.putImageData(this.img, 0, 0);
  };

  SH.Renderer = Renderer;

})(window.SH);
