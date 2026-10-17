(function (SH) {
  'use strict';

  var TS = 64;

  function mk(w, h, fn) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    var g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    fn(g, w, h);
    var d = g.getImageData(0, 0, w, h);
    return { w: w, h: h, data: new Uint32Array(d.data.buffer), canvas: c };
  }

  function grain(g, w, h, amt, rand) {
    var img = g.getImageData(0, 0, w, h), d = img.data;
    for (var i = 0; i < d.length; i += 4) {
      var n = (rand() * 2 - 1) * amt;
      d[i] = SH.clamp(d[i] + n, 0, 255);
      d[i + 1] = SH.clamp(d[i + 1] + n, 0, 255);
      d[i + 2] = SH.clamp(d[i + 2] + n, 0, 255);
    }
    g.putImageData(img, 0, 0);
  }

  function stains(g, w, h, rand, n, col, rmax) {
    for (var i = 0; i < n; i++) {
      var x = rand() * w, y = rand() * h, r = 3 + rand() * rmax;
      var grd = g.createRadialGradient(x, y, 0, x, y, r);
      grd.addColorStop(0, col.replace('%A%', (0.28 + rand() * 0.25).toFixed(2)));
      grd.addColorStop(1, col.replace('%A%', '0'));
      g.fillStyle = grd;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }

  function cracks(g, w, h, rand, n, col) {
    g.strokeStyle = col;
    g.lineWidth = 1;
    for (var i = 0; i < n; i++) {
      var x = rand() * w, y = rand() * h;
      g.beginPath(); g.moveTo(x, y);
      var segs = 3 + (rand() * 5 | 0);
      for (var s = 0; s < segs; s++) {
        x += (rand() * 2 - 1) * 9; y += (rand() * 2 - 1) * 9;
        g.lineTo(x, y);
      }
      g.stroke();
    }
  }

  // ---------------- paredes ----------------

  function texConcrete() {
    return mk(TS, TS, function (g, w, h) {
      var rand = SH.rng(1337);
      g.fillStyle = '#5d5c58'; g.fillRect(0, 0, w, h);
      // bloques
      for (var by = 0; by < h; by += 16) {
        var off = ((by / 16) & 1) ? 8 : 0;
        for (var bx = -16; bx < w; bx += 32) {
          var v = 0.85 + rand() * 0.3;
          g.fillStyle = 'rgba(255,255,255,' + ((v - 1) * 0.35 + 0.1).toFixed(3) + ')';
          g.fillRect(bx + off + 1, by + 1, 30, 14);
        }
      }
      g.strokeStyle = 'rgba(20,19,17,0.85)'; g.lineWidth = 1;
      for (var y = 0; y < h; y += 16) {
        g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(w, y + 0.5); g.stroke();
      }
      for (by = 0; by < h; by += 16) {
        var off2 = ((by / 16) & 1) ? 8 : 0;
        for (bx = -16; bx < w; bx += 32) {
          g.beginPath(); g.moveTo(bx + off2 + 0.5, by); g.lineTo(bx + off2 + 0.5, by + 16); g.stroke();
        }
      }
      stains(g, w, h, rand, 9, 'rgba(28,24,18,%A%)', 16);
      stains(g, w, h, rand, 3, 'rgba(70,30,20,%A%)', 12);
      cracks(g, w, h, rand, 5, 'rgba(25,23,20,0.5)');
      grain(g, w, h, 16, rand);
    });
  }

  function texTile() {
    return mk(TS, TS, function (g, w, h) {
      var rand = SH.rng(90210);
      g.fillStyle = '#7d8478'; g.fillRect(0, 0, w, h);
      for (var y = 0; y < h; y += 16) {
        for (var x = 0; x < w; x += 16) {
          var broken = rand() < 0.09;
          if (broken) {
            g.fillStyle = '#2a2b28';
            g.fillRect(x + 1, y + 1, 14, 14);
          } else {
            var t = 0.82 + rand() * 0.36;
            g.fillStyle = 'rgb(' + (135 * t | 0) + ',' + (142 * t | 0) + ',' + (128 * t | 0) + ')';
            g.fillRect(x + 1, y + 1, 14, 14);
            g.fillStyle = 'rgba(255,255,255,0.07)';
            g.fillRect(x + 1, y + 1, 14, 3);
          }
        }
      }
      g.strokeStyle = 'rgba(30,32,28,0.8)'; g.lineWidth = 1;
      for (y = 0; y <= h; y += 16) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(w, y + 0.5); g.stroke(); }
      for (x = 0; x <= w; x += 16) { g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, h); g.stroke(); }
      // suciedad hacia abajo
      var grd = g.createLinearGradient(0, h * 0.45, 0, h);
      grd.addColorStop(0, 'rgba(20,22,16,0)');
      grd.addColorStop(1, 'rgba(20,22,16,0.55)');
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
      // salpicaduras
      stains(g, w, h, rand, 4, 'rgba(78,16,12,%A%)', 10);
      for (var i = 0; i < 3; i++) {
        var sx = rand() * w, sy = rand() * h * 0.6;
        g.strokeStyle = 'rgba(60,12,10,0.45)';
        g.lineWidth = 1 + rand() * 2;
        g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + (rand() * 4 - 2), sy + 8 + rand() * 22); g.stroke();
      }
      grain(g, w, h, 12, rand);
    });
  }

  function texMetal() {
    return mk(TS, TS, function (g, w, h) {
      var rand = SH.rng(555);
      g.fillStyle = '#4b463f'; g.fillRect(0, 0, w, h);
      for (var y = 0; y < h; y += 32) {
        for (var x = 0; x < w; x += 32) {
          var t = 0.85 + rand() * 0.3;
          g.fillStyle = 'rgb(' + (82 * t | 0) + ',' + (76 * t | 0) + ',' + (66 * t | 0) + ')';
          g.fillRect(x + 1, y + 1, 30, 30);
          g.fillStyle = 'rgba(0,0,0,0.35)';
          g.fillRect(x + 1, y + 29, 30, 2);
          g.fillStyle = 'rgba(255,255,255,0.06)';
          g.fillRect(x + 1, y + 1, 30, 2);
          // remaches
          for (var i = 0; i < 4; i++) {
            var rx = x + 4 + (i % 2) * 24, ry = y + 4 + ((i / 2) | 0) * 24;
            g.fillStyle = 'rgba(220,215,200,0.25)';
            g.fillRect(rx, ry, 2, 2);
            g.fillStyle = 'rgba(0,0,0,0.4)';
            g.fillRect(rx + 1, ry + 1, 2, 2);
          }
        }
      }
      stains(g, w, h, rand, 12, 'rgba(120,58,20,%A%)', 14);
      stains(g, w, h, rand, 5, 'rgba(15,13,10,%A%)', 18);
      cracks(g, w, h, rand, 8, 'rgba(200,190,170,0.10)');
      grain(g, w, h, 14, rand);
    });
  }

  function texDoor() {
    return mk(TS, TS, function (g, w, h) {
      var rand = SH.rng(4242);
      g.fillStyle = '#565b57'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#666c66'; g.fillRect(3, 2, w - 6, h - 4);
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(3, h - 6, w - 6, 4);
      // ventanilla
      g.fillStyle = '#14181a'; g.fillRect(18, 10, 28, 16);
      g.fillStyle = 'rgba(120,170,180,0.10)'; g.fillRect(18, 10, 28, 6);
      g.strokeStyle = '#3c403c'; g.lineWidth = 2; g.strokeRect(18, 10, 28, 16);
      for (var i = 0; i < 5; i++) {
        g.strokeStyle = 'rgba(90,95,90,0.7)'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(18 + i * 7, 10); g.lineTo(18 + i * 7, 26); g.stroke();
      }
      // franjas de advertencia
      for (i = -8; i < w; i += 8) {
        g.fillStyle = (i / 8) % 2 ? 'rgba(190,160,40,0.55)' : 'rgba(40,38,34,0.55)';
        g.beginPath();
        g.moveTo(i, 46); g.lineTo(i + 5, 46); g.lineTo(i + 10, 56); g.lineTo(i + 5, 56);
        g.closePath(); g.fill();
      }
      // manilla
      g.fillStyle = '#8b8b82'; g.fillRect(50, 32, 8, 3);
      g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(50, 35, 8, 1);
      stains(g, w, h, rand, 5, 'rgba(90,45,15,%A%)', 12);
      grain(g, w, h, 11, rand);
    });
  }

  function texExitDoor(locked) {
    return mk(TS, TS, function (g, w, h) {
      var rand = SH.rng(7777);
      g.fillStyle = '#3d4147'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#4a4f56'; g.fillRect(2, 2, w - 4, h - 4);
      for (var y = 6; y < h - 6; y += 12) {
        g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(4, y, w - 8, 2);
        g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(4, y + 2, w - 8, 1);
      }
      g.fillStyle = 'rgba(150,20,18,0.75)'; g.fillRect(0, 20, w, 5);
      g.fillStyle = 'rgba(150,20,18,0.75)'; g.fillRect(0, 40, w, 5);
      g.fillStyle = '#d8d4c8';
      g.font = 'bold 9px monospace'; g.textAlign = 'center';
      g.fillText('SALIDA', 32, 36);
      // panel de estado
      g.fillStyle = '#1b1e20'; g.fillRect(44, 8, 14, 9);
      g.fillStyle = locked ? '#c8241c' : '#2fd06a';
      g.fillRect(46, 10, 4, 5);
      g.fillStyle = locked ? '#3a1210' : '#12401f';
      g.fillRect(52, 10, 4, 5);
      stains(g, w, h, rand, 4, 'rgba(80,40,15,%A%)', 12);
      grain(g, w, h, 10, rand);
    });
  }

  function texBreaker(n) {
    return mk(TS, TS, function (g, w, h) {
      var rand = SH.rng(313);
      g.fillStyle = '#4b4a45'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#3a4a52'; g.fillRect(6, 8, 52, 48);
      g.strokeStyle = '#20262a'; g.lineWidth = 2; g.strokeRect(6, 8, 52, 48);
      g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(6, 8, 52, 3);
      // ranuras de fusibles
      for (var i = 0; i < 4; i++) {
        var x = 11 + i * 12, y = 16;
        g.fillStyle = '#14171a'; g.fillRect(x, y, 9, 20);
        if (i < n) {
          g.fillStyle = '#c9a24a'; g.fillRect(x + 1, y + 2, 7, 16);
          g.fillStyle = '#ffe9a8'; g.fillRect(x + 3, y + 7, 3, 6);
          g.fillStyle = 'rgba(255,220,140,0.35)'; g.fillRect(x, y, 9, 20);
        } else {
          g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(x + 1, y + 1, 7, 3);
        }
      }
      // interruptores
      for (i = 0; i < 5; i++) {
        var sx = 10 + i * 9;
        g.fillStyle = '#2a2e30'; g.fillRect(sx, 42, 7, 10);
        g.fillStyle = n >= 4 ? '#7fd08a' : '#8a8a80';
        g.fillRect(sx + 1, n >= 4 ? 43 : 47, 5, 4);
      }
      g.fillStyle = n >= 4 ? '#2fd06a' : '#8c1a14';
      g.fillRect(50, 44, 6, 6);
      g.fillStyle = '#cfc9b8'; g.font = '6px monospace'; g.textAlign = 'left';
      g.fillText('C-7', 8, 14);
      grain(g, w, h, 9, rand);
    });
  }

  // ---------------- paredes ensangrentadas ----------------

  // Salpicadura de sangre reutilizable sobre el contexto actual
  function splatter(g, rand, cx, cy, n, scale, alpha) {
    for (var i = 0; i < n; i++) {
      var a = rand() * Math.PI * 2;
      var r = Math.pow(rand(), 1.7) * scale;
      var x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.8;
      var s = (1 - r / scale) * 3.2 + rand() * 1.6;
      // Ojo con saturar el rojo: la linterna multiplica la luz por encima de 1
      // y un (115,25,21) se convierte en rojo de bombero. Sangre = granate.
      var dark = 30 + rand() * 45;
      g.fillStyle = 'rgba(' + (dark * 0.85 + 22 | 0) + ',' + (dark * 0.45 | 0) + ',' + (dark * 0.36 | 0) + ',' +
                    (alpha * (0.45 + rand() * 0.55)).toFixed(2) + ')';
      g.beginPath(); g.ellipse(x, y, s, s * (0.7 + rand() * 0.6), rand() * 3, 0, 7); g.fill();
      // reguero descendente
      if (rand() < 0.16 && s > 1.6) {
        g.fillRect(x - s * 0.25, y, s * 0.5, 3 + rand() * 14);
      }
    }
  }

  function texTileBlood() {
    var t = texTile();
    return mk(TS, TS, function (g, w, h) {
      g.putImageData(new ImageData(new Uint8ClampedArray(t.data.buffer.slice(0)), w, h), 0, 0);
      var rand = SH.rng(31415);
      splatter(g, rand, 20, 18, 55, 30, 0.85);
      splatter(g, rand, 46, 34, 35, 22, 0.7);
      // manotazo arrastrado
      g.fillStyle = 'rgba(72,24,20,0.55)';
      for (var i = 0; i < 4; i++) {
        g.fillRect(12 + i * 4, 26, 2.6, 22 + i * 3);
      }
      g.fillStyle = 'rgba(60,8,7,0.6)';
      g.beginPath(); g.ellipse(17, 26, 9, 6, 0, 0, 7); g.fill();
      grain(g, w, h, 8, rand);
    });
  }

  function texConcreteBlood() {
    var t = texConcrete();
    return mk(TS, TS, function (g, w, h) {
      g.putImageData(new ImageData(new Uint8ClampedArray(t.data.buffer.slice(0)), w, h), 0, 0);
      var rand = SH.rng(2718);
      // marcas de dedos arrastrados hacia abajo
      g.fillStyle = 'rgba(66,23,19,0.62)';
      for (var i = 0; i < 5; i++) {
        var x = 14 + i * 7 + rand() * 2;
        g.fillRect(x, 8 + rand() * 6, 2.4, 34 + rand() * 20);
      }
      splatter(g, rand, 34, 12, 40, 26, 0.7);
      splatter(g, rand, 8, 48, 22, 16, 0.55);
      grain(g, w, h, 9, rand);
    });
  }

  // ---------------- calcomanías de suelo (gore) ----------------

  function pool(g, rand, cx, cy, rx, ry, a) {
    var grd = g.createRadialGradient(cx, cy, 0, cx, cy, Math.max(rx, ry));
    grd.addColorStop(0, 'rgba(42,13,11,' + a + ')');
    grd.addColorStop(0.55, 'rgba(64,21,18,' + (a * 0.95) + ')');
    grd.addColorStop(0.85, 'rgba(76,28,23,' + (a * 0.6) + ')');
    grd.addColorStop(1, 'rgba(78,14,11,0)');
    g.fillStyle = grd;
    // borde irregular
    g.beginPath();
    for (var i = 0; i <= 22; i++) {
      var an = i / 22 * Math.PI * 2;
      var wob = 0.72 + rand() * 0.42;
      var x = cx + Math.cos(an) * rx * wob, y = cy + Math.sin(an) * ry * wob;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath(); g.fill();
  }

  function decalPool(seed) {
    return mk(TS, TS, function (g, w, h) {
      var rand = SH.rng(seed);
      pool(g, rand, 32, 32, 26, 22, 0.92);
      splatter(g, rand, 32, 32, 45, 30, 0.5);
      // reflejo húmedo
      g.fillStyle = 'rgba(150,60,50,0.16)';
      g.beginPath(); g.ellipse(26, 26, 8, 5, -0.5, 0, 7); g.fill();
    });
  }

  function decalSplat(seed) {
    return mk(TS, TS, function (g, w, h) {
      var rand = SH.rng(seed);
      splatter(g, rand, 30, 30, 90, 32, 0.8);
      pool(g, rand, 30, 32, 9, 7, 0.75);
    });
  }

  function decalTrail(vertical) {
    return mk(TS, TS, function (g, w, h) {
      var rand = SH.rng(vertical ? 771 : 772);
      g.save();
      if (vertical) { g.translate(32, 32); g.rotate(Math.PI / 2); g.translate(-32, -32); }
      // franja arrastrada
      var grd = g.createLinearGradient(0, 24, 0, 42);
      grd.addColorStop(0, 'rgba(60,22,19,0)');
      grd.addColorStop(0.35, 'rgba(58,21,18,0.72)');
      grd.addColorStop(0.65, 'rgba(50,24,19,0.72)');
      grd.addColorStop(1, 'rgba(60,22,19,0)');
      g.fillStyle = grd; g.fillRect(0, 22, 64, 22);
      for (var i = 0; i < 7; i++) {
        g.fillStyle = 'rgba(44,15,13,' + (0.25 + rand() * 0.4).toFixed(2) + ')';
        g.fillRect(0, 25 + rand() * 14, 64, 1 + rand() * 2);
      }
      splatter(g, rand, 32, 33, 30, 26, 0.4);
      g.restore();
    });
  }

  // Cuerpo encogido visto desde arriba
  function decalBody(seed, variant) {
    return mk(TS, TS, function (g, w, h) {
      var rand = SH.rng(seed);
      pool(g, rand, 32, 36, 26, 22, 0.8);
      g.save();
      g.translate(32, 32); g.rotate(variant * 1.9); g.translate(-32, -32);

      var cloth = variant % 2 ? '#3a3f3a' : '#4a4038';
      var skin = '#a89e8d';
      // torso
      g.fillStyle = cloth;
      g.beginPath(); g.ellipse(32, 34, 11, 15, 0.15, 0, 7); g.fill();
      g.fillStyle = 'rgba(0,0,0,0.32)';
      g.beginPath(); g.ellipse(35, 36, 7, 12, 0.15, 0, 7); g.fill();
      // piernas dobladas
      g.strokeStyle = cloth; g.lineWidth = 7; g.lineCap = 'round';
      g.beginPath(); g.moveTo(30, 46); g.quadraticCurveTo(24, 54, 32, 57); g.stroke();
      g.beginPath(); g.moveTo(36, 46); g.quadraticCurveTo(44, 52, 40, 58); g.stroke();
      // brazos
      g.strokeStyle = skin; g.lineWidth = 5;
      g.beginPath(); g.moveTo(24, 28); g.quadraticCurveTo(16, 32, 14, 40); g.stroke();
      g.beginPath(); g.moveTo(40, 28); g.quadraticCurveTo(48, 26, 52, 32); g.stroke();
      // cabeza
      g.fillStyle = skin;
      g.beginPath(); g.ellipse(32, 18, 7.5, 8.5, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(30,26,22,0.45)';
      g.beginPath(); g.ellipse(30, 15, 6.5, 6, 0.3, 0, 7); g.fill();
      g.fillStyle = 'rgba(70,10,8,0.75)';
      g.beginPath(); g.ellipse(33, 22, 4, 3, 0, 0, 7); g.fill();
      g.restore();

      splatter(g, rand, 32, 34, 40, 30, 0.55);
      grain(g, w, h, 7, rand);
    });
  }

  function decalGuts() {
    return mk(TS, TS, function (g, w, h) {
      var rand = SH.rng(9001);
      pool(g, rand, 32, 34, 24, 20, 0.85);
      for (var i = 0; i < 6; i++) {
        var x = 22 + rand() * 20, y = 26 + rand() * 16;
        g.strokeStyle = 'rgba(' + (110 + rand() * 40 | 0) + ',' + (30 + rand() * 20 | 0) + ',26,0.75)';
        g.lineWidth = 3 + rand() * 3; g.lineCap = 'round';
        g.beginPath();
        g.moveTo(x, y);
        g.bezierCurveTo(x + 10 - rand() * 20, y + 8, x - 12 + rand() * 24, y + 14, x + 6 - rand() * 12, y + 18);
        g.stroke();
      }
      g.fillStyle = 'rgba(190,170,150,0.5)';
      for (i = 0; i < 4; i++) g.fillRect(24 + rand() * 18, 30 + rand() * 12, 2, 5 + rand() * 4);
      splatter(g, rand, 32, 34, 55, 30, 0.6);
    });
  }

  function decalPrints() {
    return mk(TS, TS, function (g, w, h) {
      var rand = SH.rng(4711);
      for (var i = 0; i < 3; i++) {
        var x = 16 + i * 16 + rand() * 6, y = 14 + i * 18;
        g.save(); g.translate(x, y); g.rotate(-0.2 + rand() * 0.4);
        g.fillStyle = 'rgba(58,21,18,' + (0.62 - i * 0.14).toFixed(2) + ')';
        g.beginPath(); g.ellipse(0, 0, 3.2, 6.5, 0, 0, 7); g.fill();
        g.beginPath(); g.ellipse(0, -7, 2.6, 2.2, 0, 0, 7); g.fill();
        g.restore();
      }
    });
  }

  // ---------------- restos verticales ----------------

  function propHanging() {
    return sprite(48, 96, function (g, w, h) {
      var rand = SH.rng(1212);
      // cuerda
      g.strokeStyle = '#6b6250'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(24, 0); g.lineTo(24, 22); g.stroke();
      g.strokeStyle = '#7d7360'; g.lineWidth = 3;
      g.beginPath(); g.arc(24, 25, 4, 0, 7); g.stroke();

      var skin = '#a49a89', dark = '#1a1714';
      function limb(x1, y1, x2, y2, x3, y3, wd, col) {
        g.strokeStyle = dark; g.lineWidth = wd + 2.5; g.lineCap = 'round';
        g.beginPath(); g.moveTo(x1, y1); g.quadraticCurveTo(x2, y2, x3, y3); g.stroke();
        g.strokeStyle = col; g.lineWidth = wd;
        g.beginPath(); g.moveTo(x1, y1); g.quadraticCurveTo(x2, y2, x3, y3); g.stroke();
      }
      // torso con bata
      g.fillStyle = dark;
      g.beginPath(); g.moveTo(15, 36); g.lineTo(33, 36); g.lineTo(35, 66); g.lineTo(13, 66); g.closePath(); g.fill();
      g.fillStyle = '#8e8b7e';
      g.beginPath(); g.moveTo(16, 37); g.lineTo(32, 37); g.lineTo(34, 65); g.lineTo(14, 65); g.closePath(); g.fill();
      g.fillStyle = 'rgba(64,9,8,0.7)';
      g.beginPath(); g.ellipse(24, 52, 7, 11, 0, 0, 7); g.fill();
      for (var i = 0; i < 5; i++) g.fillRect(18 + i * 3, 56, 2, 10 + rand() * 8);
      // brazos y piernas colgando
      limb(16, 40, 11, 52, 12, 64, 4, skin);
      limb(32, 40, 37, 52, 36, 64, 4, skin);
      limb(19, 66, 18, 78, 20, 90, 5, skin);
      limb(29, 66, 30, 78, 28, 90, 5, skin);
      // cabeza ladeada
      g.save(); g.translate(24, 31); g.rotate(0.45);
      g.fillStyle = dark; g.beginPath(); g.ellipse(0, 0, 8.5, 9.5, 0, 0, 7); g.fill();
      g.fillStyle = skin; g.beginPath(); g.ellipse(0, 0, 7, 8, 0, 0, 7); g.fill();
      g.fillStyle = '#0b0a09';
      g.beginPath(); g.ellipse(-2.8, -1, 2.2, 2.6, 0, 0, 7); g.fill();
      g.beginPath(); g.ellipse(2.8, -1, 2.2, 2.6, 0, 0, 7); g.fill();
      g.beginPath(); g.ellipse(0, 4.5, 2.2, 3, 0, 0, 7); g.fill();
      g.restore();
      // goteo
      g.fillStyle = 'rgba(58,21,18,0.55)';
      g.fillRect(23, 90, 2, 6);
    });
  }

  function propSlumped() {
    return sprite(64, 64, function (g, w, h) {
      var rand = SH.rng(3131);
      var skin = '#a89e8d', dark = '#191613';
      // charco bajo el cuerpo
      g.fillStyle = 'rgba(54,19,16,0.6)';
      g.beginPath(); g.ellipse(32, 60, 24, 6, 0, 0, 7); g.fill();
      // piernas extendidas
      g.strokeStyle = dark; g.lineWidth = 10; g.lineCap = 'round';
      g.beginPath(); g.moveTo(30, 46); g.lineTo(52, 56); g.stroke();
      g.beginPath(); g.moveTo(30, 48); g.lineTo(48, 60); g.stroke();
      g.strokeStyle = '#40453e'; g.lineWidth = 7;
      g.beginPath(); g.moveTo(30, 46); g.lineTo(52, 56); g.stroke();
      g.beginPath(); g.moveTo(30, 48); g.lineTo(48, 60); g.stroke();
      // torso apoyado
      g.fillStyle = dark;
      g.beginPath(); g.moveTo(18, 20); g.lineTo(34, 22); g.lineTo(36, 50); g.lineTo(20, 50); g.closePath(); g.fill();
      g.fillStyle = '#575c52';
      g.beginPath(); g.moveTo(19, 21); g.lineTo(33, 23); g.lineTo(35, 49); g.lineTo(21, 49); g.closePath(); g.fill();
      g.fillStyle = 'rgba(62,22,19,0.72)';
      g.beginPath(); g.ellipse(27, 36, 8, 10, 0, 0, 7); g.fill();
      for (var i = 0; i < 4; i++) g.fillRect(22 + i * 4, 40, 2, 8 + rand() * 8);
      // brazo caído
      g.strokeStyle = dark; g.lineWidth = 6;
      g.beginPath(); g.moveTo(33, 26); g.quadraticCurveTo(44, 36, 44, 50); g.stroke();
      g.strokeStyle = skin; g.lineWidth = 4;
      g.beginPath(); g.moveTo(33, 26); g.quadraticCurveTo(44, 36, 44, 50); g.stroke();
      // cabeza caída sobre el pecho
      g.fillStyle = dark; g.beginPath(); g.ellipse(25, 16, 9, 9.5, -0.3, 0, 7); g.fill();
      g.fillStyle = skin; g.beginPath(); g.ellipse(25, 16, 7.5, 8, -0.3, 0, 7); g.fill();
      g.fillStyle = '#0b0a09';
      g.beginPath(); g.ellipse(22, 17, 2.2, 2.6, 0, 0, 7); g.fill();
      g.beginPath(); g.ellipse(28, 18, 2.2, 2.6, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(60,8,7,0.7)';
      g.fillRect(24, 22, 3, 12);
    });
  }

  function propGurney() {
    return sprite(64, 48, function (g, w, h) {
      var rand = SH.rng(5150);
      // patas y ruedas
      g.strokeStyle = '#6a6d68'; g.lineWidth = 3;
      [12, 30, 50].forEach(function (x) {
        g.beginPath(); g.moveTo(x, 26); g.lineTo(x, 44); g.stroke();
        g.fillStyle = '#2a2c29'; g.beginPath(); g.arc(x, 45, 2.5, 0, 7); g.fill();
      });
      // bandeja
      g.fillStyle = '#7d817a'; g.fillRect(6, 22, 52, 5);
      g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(6, 26, 52, 2);
      // sábana con bulto
      g.fillStyle = '#b9b4a4';
      g.beginPath();
      g.moveTo(8, 23);
      g.bezierCurveTo(14, 8, 26, 6, 34, 12);
      g.bezierCurveTo(44, 8, 54, 14, 56, 23);
      g.closePath(); g.fill();
      g.fillStyle = 'rgba(0,0,0,0.18)';
      g.beginPath(); g.moveTo(34, 12); g.bezierCurveTo(44, 8, 54, 14, 56, 23); g.lineTo(34, 23); g.closePath(); g.fill();
      // sangre empapando la sábana
      g.fillStyle = 'rgba(76,25,21,0.7)';
      g.beginPath(); g.ellipse(24, 16, 9, 6, 0.2, 0, 7); g.fill();
      g.fillStyle = 'rgba(54,19,16,0.85)';
      g.beginPath(); g.ellipse(22, 15, 5, 3.5, 0.2, 0, 7); g.fill();
      for (var i = 0; i < 5; i++) g.fillRect(18 + i * 3, 20, 1.6, 3 + rand() * 8);
      // mano asomando
      g.fillStyle = '#a89e8d';
      g.beginPath(); g.ellipse(57, 24, 3.5, 2.5, 0.4, 0, 7); g.fill();
      g.fillStyle = 'rgba(58,21,18,0.6)'; g.fillRect(56, 26, 2, 9);
    });
  }

  // ---------------- sangre en pantalla ----------------

  // Salpicadura sobre la "lente". El centro se deja casi limpio a propósito:
  // tiene que dar asco, no impedirte ver a lo que te está matando.
  function screenBlood(W, H, seed) {
    return mk(W, H, function (g, w, h) {
      var rand = SH.rng(seed);
      // el origen cae cerca de un borde, no en el centro de la vista
      var edge = (rand() * 4) | 0, ox, oy;
      if (edge === 0) { ox = rand() * w; oy = h * (-0.08 + rand() * 0.28); }
      else if (edge === 1) { ox = w * (0.80 + rand() * 0.26); oy = rand() * h; }
      else if (edge === 2) { ox = rand() * w; oy = h * (0.78 + rand() * 0.28); }
      else { ox = w * (-0.06 + rand() * 0.24); oy = rand() * h; }
      var scale = Math.min(w, h);

      function drop(x, y, r, a) {
        var c1 = 16 + rand() * 22;
        g.fillStyle = 'rgba(' + (c1 + 38 | 0) + ',' + (c1 * 0.26 | 0) + ',' + (c1 * 0.21 | 0) + ',' + a.toFixed(2) + ')';
        g.beginPath();
        g.ellipse(x, y, r, r * (0.75 + rand() * 0.5), rand() * 3, 0, 7);
        g.fill();
        if (r > scale * 0.010 && rand() < 0.45) {
          g.fillRect(x - r * 0.28, y, r * 0.56, r * (1.4 + rand() * 4));
        }
      }
      // núcleo denso junto al borde
      for (var i = 0; i < 16; i++) {
        var a = rand() * 6.28, d = Math.pow(rand(), 1.6) * scale * 0.22;
        drop(ox + Math.cos(a) * d, oy + Math.sin(a) * d * 0.85,
             scale * (0.008 + rand() * 0.030), 0.5 + rand() * 0.4);
      }
      // dispersión media
      for (i = 0; i < 38; i++) {
        a = rand() * 6.28; d = Math.pow(rand(), 1.15) * scale * 0.55;
        drop(ox + Math.cos(a) * d, oy + Math.sin(a) * d * 0.8,
             scale * (0.003 + rand() * 0.012), 0.3 + rand() * 0.4);
      }
      // niebla fina
      for (i = 0; i < 220; i++) {
        a = rand() * 6.28; d = Math.pow(rand(), 0.85) * scale * 0.95;
        var x = ox + Math.cos(a) * d, y = oy + Math.sin(a) * d * 0.85;
        g.fillStyle = 'rgba(' + (48 + rand() * 30 | 0) + ',8,7,' + (0.14 + rand() * 0.32).toFixed(2) + ')';
        g.fillRect(x, y, 1 + rand() * 1.4, 1 + rand() * 1.4);
      }
      // regueros desde el borde superior
      for (i = 0; i < 4; i++) {
        var rx = rand() * w;
        g.fillStyle = 'rgba(48,16,14,' + (0.25 + rand() * 0.3).toFixed(2) + ')';
        g.fillRect(rx, 0, 1.5 + rand() * 2.5, h * (0.06 + rand() * 0.24));
      }

      // máscara: transparente en el centro, densa en los bordes
      g.globalCompositeOperation = 'destination-in';
      var grd = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.60);
      grd.addColorStop(0, 'rgba(0,0,0,0.06)');
      grd.addColorStop(0.45, 'rgba(0,0,0,0.42)');
      grd.addColorStop(0.8, 'rgba(0,0,0,0.85)');
      grd.addColorStop(1, 'rgba(0,0,0,1)');
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'source-over';
    });
  }

  // ---------------- suelo / techo ----------------

  function texFloor() {
    return mk(TS, TS, function (g, w, h) {
      var rand = SH.rng(2024);
      g.fillStyle = '#3f3e3a'; g.fillRect(0, 0, w, h);
      for (var y = 0; y < h; y += 32) {
        for (var x = 0; x < w; x += 32) {
          var t = 0.86 + rand() * 0.28;
          g.fillStyle = 'rgb(' + (72 * t | 0) + ',' + (70 * t | 0) + ',' + (64 * t | 0) + ')';
          g.fillRect(x + 1, y + 1, 30, 30);
        }
      }
      g.strokeStyle = 'rgba(18,17,15,0.8)'; g.lineWidth = 1;
      for (y = 0; y <= h; y += 32) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(w, y + 0.5); g.stroke(); }
      for (x = 0; x <= w; x += 32) { g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, h); g.stroke(); }
      stains(g, w, h, rand, 14, 'rgba(20,18,14,%A%)', 16);
      stains(g, w, h, rand, 4, 'rgba(60,14,12,%A%)', 10);
      // escombros
      for (var i = 0; i < 40; i++) {
        g.fillStyle = 'rgba(' + (140 + rand() * 60 | 0) + ',' + (135 + rand() * 55 | 0) + ',120,0.28)';
        g.fillRect(rand() * w | 0, rand() * h | 0, 1 + (rand() * 2 | 0), 1 + (rand() * 2 | 0));
      }
      grain(g, w, h, 15, rand);
    });
  }

  function texCeil() {
    return mk(TS, TS, function (g, w, h) {
      var rand = SH.rng(616);
      g.fillStyle = '#2b2c2c'; g.fillRect(0, 0, w, h);
      for (var y = 0; y < h; y += 16) {
        for (var x = 0; x < w; x += 32) {
          var t = 0.85 + rand() * 0.3;
          g.fillStyle = 'rgb(' + (56 * t | 0) + ',' + (57 * t | 0) + ',' + (55 * t | 0) + ')';
          g.fillRect(x + 1, y + 1, 30, 14);
          if (rand() < 0.12) { g.fillStyle = '#151616'; g.fillRect(x + 1, y + 1, 30, 14); }
        }
      }
      g.strokeStyle = 'rgba(14,14,14,0.9)'; g.lineWidth = 1;
      for (y = 0; y <= h; y += 16) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(w, y + 0.5); g.stroke(); }
      for (x = 0; x <= w; x += 32) { g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, h); g.stroke(); }
      stains(g, w, h, rand, 10, 'rgba(30,24,14,%A%)', 18);
      grain(g, w, h, 10, rand);
    });
  }

  // ---------------- sprites ----------------

  function sprite(w, h, fn) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    var g = c.getContext('2d');
    fn(g, w, h);
    var d = g.getImageData(0, 0, w, h);
    return { w: w, h: h, data: new Uint32Array(d.data.buffer), canvas: c };
  }

  // La criatura: una losa de carne grapada. Un solo ojo enorme y, debajo,
  // una boca que es más una herida abierta que una boca. Patas cortas con
  // garras. Todo húmedo.
  var C = {
    outline: '#241a16',
    fleshHi: '#e6cab8',
    fleshMid: '#cea993',
    fleshLo: '#a87e6b',
    raw: '#a03429',
    rawDark: '#75201a',
    rawHi: '#c4594a',
    lump: '#eadfd2',
    lumpLo: '#c6a894',
    tooth: '#ded3c1',
    mouth: '#47130f',
    metal: '#8d9296',
    metalHi: '#bcc3c8',
    claw: '#cbb9a5',
    clawTip: '#4c4a46'
  };

  // Contorno orgánico: polígono irregular suavizado. `wob` fija la forma para
  // poder repetirla en varias capas (borde crudo, labio, interior).
  function blobPath(g, cx, cy, rx, ry, wob) {
    var n = wob.length, pts = [], k;
    for (k = 0; k < n; k++) {
      var a = k / n * Math.PI * 2;
      pts.push([cx + Math.cos(a) * rx * wob[k], cy + Math.sin(a) * ry * wob[k]]);
    }
    g.beginPath();
    g.moveTo((pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2);
    for (k = 0; k < n; k++) {
      var nx = (pts[k][0] + pts[(k + 1) % n][0]) / 2;
      var ny = (pts[k][1] + pts[(k + 1) % n][1]) / 2;
      g.quadraticCurveTo(pts[k][0], pts[k][1], nx, ny);
    }
    g.closePath();
  }

  // Corte irregular entre dos puntos
  function seam(g, x0, y0, x1, y1, rand, wide, colOut, colIn) {
    var segs = 7, pts = [];
    for (var i = 0; i <= segs; i++) {
      var t = i / segs;
      pts.push([x0 + (x1 - x0) * t + (i && i < segs ? (rand() - 0.5) * 3.2 : 0),
                y0 + (y1 - y0) * t + (i && i < segs ? (rand() - 0.5) * 3.2 : 0)]);
    }
    function stroke(col, lw) {
      g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
      for (var j = 1; j <= segs; j++) g.lineTo(pts[j][0], pts[j][1]);
      g.stroke();
    }
    stroke(colOut, wide);
    stroke(colIn, wide * 0.45);
  }

  // Protuberancias fijas del contorno: rompen el óvalo limpio y no "hierven"
  // entre fotogramas porque las constantes no cambian.
  var BUMPS = [
    [-0.98, 0.06, 4.2], [0.95, 0.16, 3.6], [-1.00, 0.34, 5.0], [0.99, 0.46, 4.2],
    [-0.96, 0.60, 3.4], [1.00, 0.70, 5.2], [-0.99, 0.82, 4.4], [0.50, 0.99, 4.6],
    [-0.45, 0.99, 4.0], [0.30, 0.01, 4.4]
  ];
  function halfAt(t, hTop, hMid, hBot) {
    if (t < 0.30) return hTop + (hMid - hTop) * (t / 0.30);
    if (t < 0.78) return hMid;
    return hMid + (hBot - hMid) * ((t - 0.78) / 0.22);
  }
  function bodyBumps(g, cx, topY, botY, hTop, hMid, hBot, grow) {
    for (var i = 0; i < BUMPS.length; i++) {
      var b = BUMPS[i];
      var hw = halfAt(b[1], hTop, hMid, hBot);
      g.beginPath();
      g.arc(cx + b[0] * hw * 0.94, topY + b[1] * (botY - topY), b[2] + grow, 0, 7);
      g.fill();
    }
  }

  // Losa vertical de bordes redondeados, algo más estrecha arriba
  function bodyPath(g, cx, topY, botY, hTop, hMid, hBot) {
    g.beginPath();
    g.moveTo(cx - hTop, topY + 10);
    g.bezierCurveTo(cx - hTop, topY - 3, cx - hTop * 0.45, topY - 6, cx, topY - 6);
    g.bezierCurveTo(cx + hTop * 0.45, topY - 6, cx + hTop, topY - 3, cx + hTop, topY + 10);
    g.bezierCurveTo(cx + hMid, topY + 28, cx + hMid, botY - 20, cx + hBot, botY);
    g.bezierCurveTo(cx + hBot * 0.55, botY + 8, cx - hBot * 0.55, botY + 8, cx - hBot, botY);
    g.bezierCurveTo(cx - hMid, botY - 20, cx - hMid, topY + 28, cx - hTop, topY + 10);
    g.closePath();
  }

  // Grapa quirúrgica: a baja resolución basta un arco metálico con brillo
  function staple(g, x, y, ang, r) {
    g.save(); g.translate(x, y); g.rotate(ang);
    g.strokeStyle = C.outline; g.lineWidth = 1.9; g.lineCap = 'round';
    g.beginPath(); g.arc(0, 0, r, -0.3, Math.PI + 0.3); g.stroke();
    g.strokeStyle = C.metal; g.lineWidth = 1.15;
    g.beginPath(); g.arc(0, 0, r, -0.3, Math.PI + 0.3); g.stroke();
    g.strokeStyle = C.metalHi; g.lineWidth = 0.6;
    g.beginPath(); g.arc(-0.25, -0.25, r, Math.PI * 0.2, Math.PI * 0.7); g.stroke();
    g.restore();
  }

  function lump(g, x, y, r) {
    g.fillStyle = C.lumpLo;
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    g.fillStyle = C.lump;
    g.beginPath(); g.arc(x - r * 0.12, y - r * 0.18, r * 0.86, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.beginPath(); g.arc(x - r * 0.34, y - r * 0.4, r * 0.28, 0, 7); g.fill();
  }

  function clawShape(g, x, y, ang, len, wd) {
    g.save(); g.translate(x, y); g.rotate(ang);
    g.fillStyle = C.outline;
    g.beginPath();
    g.moveTo(0, -wd - 1); g.quadraticCurveTo(len * 0.6, -wd, len + 1, 0);
    g.quadraticCurveTo(len * 0.6, wd, 0, wd + 1);
    g.closePath(); g.fill();
    g.fillStyle = C.claw;
    g.beginPath();
    g.moveTo(0, -wd); g.quadraticCurveTo(len * 0.6, -wd * 0.85, len, 0);
    g.quadraticCurveTo(len * 0.6, wd * 0.85, 0, wd);
    g.closePath(); g.fill();
    g.fillStyle = C.clawTip;
    g.beginPath();
    g.moveTo(len * 0.58, -wd * 0.5); g.quadraticCurveTo(len * 0.85, -wd * 0.25, len, 0);
    g.quadraticCurveTo(len * 0.85, wd * 0.25, len * 0.58, wd * 0.5);
    g.closePath(); g.fill();
    g.restore();
  }

  // Pata rechoncha con tres garras
  function foot(g, x, y, dir, spread, scale) {
    g.save(); g.translate(x, y); g.scale(scale, scale);
    g.fillStyle = C.outline;
    g.beginPath(); g.ellipse(0, 0, 11, 7.5, 0, 0, 7); g.fill();
    g.fillStyle = C.fleshMid;
    g.beginPath(); g.ellipse(0, -0.6, 9.6, 6.4, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.14)';
    g.beginPath(); g.ellipse(-2, -2.4, 5, 2.4, 0, 0, 7); g.fill();
    for (var i = 0; i < 3; i++) {
      var a = (i - 1) * spread + (dir > 0 ? 0.15 : Math.PI - 0.15) * (dir > 0 ? 1 : 1);
      clawShape(g, dir * 5, 1 + (i - 1) * 3.4, dir > 0 ? (i - 1) * spread : Math.PI - (i - 1) * spread,
                8.5, 2.6);
    }
    g.restore();
  }

  function drawCreatureNew(g, w, h, phase, attack, seed) {
    var rand = SH.rng(seed || 8);
    var cx = w / 2;
    var sw = Math.sin(phase);
    var breath = Math.sin(phase * 2) * 0.5 + 0.5;
    var bob = attack ? -3 : Math.sin(phase * 2) * 1.7;

    var topY = 10, botY = 82;
    var hTop = 19, hMid = 26.5 + breath * 1.3, hBot = 24;

    g.save();
    g.translate(0, bob);
    g.translate(cx, 86); g.rotate(sw * 0.05); g.translate(-cx, -86);

    // ---- patas (detrás del cuerpo, alternando la zancada) ----
    var stride = attack ? 0.35 : 1;
    foot(g, cx - 15 + sw * 4 * stride, 86 + Math.max(0, sw) * 2 * stride, -1, 0.55, 1.05);
    foot(g, cx + 15 - sw * 4 * stride, 86 + Math.max(0, -sw) * 2 * stride, 1, 0.55, 1.05);

    // ---- bracitos superiores (detrás) ----
    var armSp = attack ? 0.55 : 0.25 + breath * 0.12;
    [-1, 1].forEach(function (s) {
      g.save();
      g.translate(cx + s * (hTop + 1), topY + 12);
      g.scale(s, 1);
      g.rotate(1.05 + armSp);
      g.fillStyle = C.outline;
      g.beginPath(); g.ellipse(6, 0, 9, 6, 0, 0, 7); g.fill();
      g.fillStyle = C.fleshMid;
      g.beginPath(); g.ellipse(6, -0.5, 7.8, 4.8, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.16)';
      g.beginPath(); g.ellipse(4, -2, 4, 1.8, 0, 0, 7); g.fill();
      for (var i = 0; i < 3; i++) clawShape(g, 11, (i - 1) * 2.9, (i - 1) * 0.42, 7, 2.1);
      g.restore();
    });

    // ---- masa del cuerpo ----
    g.fillStyle = C.outline;
    bodyPath(g, cx, topY - 2, botY + 2, hTop + 2.5, hMid + 2.5, hBot + 2.5); g.fill();
    bodyBumps(g, cx, topY, botY, hTop, hMid, hBot, 2.5);

    var grd = g.createLinearGradient(0, topY, 0, botY + 4);
    grd.addColorStop(0, C.fleshHi);
    grd.addColorStop(0.45, C.fleshMid);
    grd.addColorStop(1, C.fleshLo);
    g.fillStyle = grd;
    bodyPath(g, cx, topY, botY, hTop, hMid, hBot); g.fill();
    bodyBumps(g, cx, topY, botY, hTop, hMid, hBot, 0);

    // todo lo siguiente recortado a la silueta
    g.save();
    bodyPath(g, cx, topY, botY, hTop, hMid, hBot); g.clip();

    // sombra lateral y volumen
    var sgrd = g.createLinearGradient(cx - hMid, 0, cx + hMid, 0);
    sgrd.addColorStop(0, 'rgba(60,38,30,0.32)');
    sgrd.addColorStop(0.35, 'rgba(60,38,30,0)');
    sgrd.addColorStop(0.72, 'rgba(60,38,30,0)');
    sgrd.addColorStop(1, 'rgba(60,38,30,0.42)');
    g.fillStyle = sgrd; g.fillRect(0, 0, w, h);

    // manchas y moratones: la piel no es de un solo color
    for (var i = 0; i < 14; i++) {
      var bx2 = cx - hMid + rand() * hMid * 2, by2 = topY + rand() * (botY - topY);
      var br = 3 + rand() * 8;
      var bg2 = g.createRadialGradient(bx2, by2, 0, bx2, by2, br);
      var tone = rand();
      var col = tone < 0.45 ? '120,70,58' : (tone < 0.78 ? '150,110,95' : '96,58,66');
      bg2.addColorStop(0, 'rgba(' + col + ',' + (0.16 + rand() * 0.22).toFixed(2) + ')');
      bg2.addColorStop(1, 'rgba(' + col + ',0)');
      g.fillStyle = bg2;
      g.fillRect(bx2 - br, by2 - br, br * 2, br * 2);
    }

    // vetas y capilares
    for (i = 0; i < 26; i++) {
      g.strokeStyle = 'rgba(150,50,42,' + (0.10 + rand() * 0.22).toFixed(2) + ')';
      g.lineWidth = 0.6 + rand() * 1.1;
      var vx = cx - hMid + rand() * hMid * 2, vy = topY + rand() * (botY - topY);
      g.beginPath(); g.moveTo(vx, vy);
      g.quadraticCurveTo(vx + rand() * 10 - 5, vy + 6, vx + rand() * 14 - 7, vy + 14);
      g.stroke();
    }

    // corte vertical, del labio inferior hacia abajo
    seam(g, cx + 1, topY + 64, cx - 2, botY - 1, rand, 3.0, C.rawDark, C.raw);
    seam(g, cx - 3, topY + 3, cx + 2, topY + 12, rand, 2.4, C.rawDark, C.raw);

    // bultos tumorosos: la piel está llena de ellos
    lump(g, cx - 13, topY + 3, 4.8);
    lump(g, cx + 13, topY + 5, 4.0);
    lump(g, cx - hMid + 5, botY - 26, 3.6);
    lump(g, cx + hMid - 6, botY - 18, 4.4);
    lump(g, cx + 9, botY - 5, 3.2);
    lump(g, cx - 10, botY - 9, 2.6);
    lump(g, cx - hMid + 4, topY + 24, 2.8);
    lump(g, cx + hMid - 5, topY + 27, 2.4);
    for (i = 0; i < 12; i++) {
      lump(g, cx - hMid + 3 + rand() * (hMid * 2 - 6), topY + 8 + rand() * (botY - topY - 12),
           1.3 + rand() * 1.7);
    }

    g.restore();  // fin del recorte

    // ---- ojo ----
    var ex = cx + (attack ? 0 : sw * 1.2), ey = topY + 14;
    var er = 10.5;
    // párpado en carne viva: un anillo FINO, la piel manda
    g.fillStyle = C.rawDark;
    g.beginPath(); g.ellipse(ex, ey, er + 3.4, er + 4, 0, 0, 7); g.fill();
    g.fillStyle = C.raw;
    g.beginPath(); g.ellipse(ex, ey, er + 1.9, er + 2.3, 0, 0, 7); g.fill();
    g.fillStyle = C.rawHi;
    g.beginPath(); g.ellipse(ex, ey - 0.8, er + 0.9, er + 1.1, 0, 0, 7); g.fill();
    // globo
    g.fillStyle = '#efe9df';
    g.beginPath(); g.arc(ex, ey, er, 0, 7); g.fill();
    g.fillStyle = 'rgba(120,92,80,0.22)';
    g.beginPath(); g.ellipse(ex, ey - 3, er, er * 0.75, 0, 0, 7); g.fill();
    // iris
    var ir = er * 0.55 * (attack ? 1.12 : 1);
    g.fillStyle = '#a9a698';
    g.beginPath(); g.arc(ex, ey, ir, 0, 7); g.fill();
    g.strokeStyle = 'rgba(70,66,58,0.55)'; g.lineWidth = 0.7;
    for (i = 0; i < 28; i++) {
      var a2 = i / 28 * Math.PI * 2;
      g.beginPath();
      g.moveTo(ex + Math.cos(a2) * ir * 0.32, ey + Math.sin(a2) * ir * 0.32);
      g.lineTo(ex + Math.cos(a2) * ir * (0.85 + rand() * 0.15), ey + Math.sin(a2) * ir * (0.85 + rand() * 0.15));
      g.stroke();
    }
    g.strokeStyle = 'rgba(50,46,40,0.7)'; g.lineWidth = 1;
    g.beginPath(); g.arc(ex, ey, ir, 0, 7); g.stroke();
    // pupila
    g.fillStyle = '#07060a';
    g.beginPath(); g.arc(ex, ey, ir * (attack ? 0.46 : 0.30), 0, 7); g.fill();
    // reflejos húmedos
    g.fillStyle = 'rgba(255,255,255,0.8)';
    g.beginPath(); g.arc(ex - ir * 0.55, ey - ir * 0.7, 2.4, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.beginPath(); g.arc(ex + ir * 0.5, ey + ir * 0.55, 1.3, 0, 7); g.fill();
    // grapas alrededor del ojo, clavadas en la piel de fuera
    for (i = 0; i < 4; i++) {
      var sa = -2.2 + i * 1.25;
      staple(g, ex + Math.cos(sa) * (er + 4.4), ey + Math.sin(sa) * (er + 4.8),
             sa + Math.PI / 2, 1.45);
    }

    // corte horizontal entre el ojo y la boca
    seam(g, cx - 15, topY + 29, cx + 15, topY + 28, rand, 2.4, C.rawDark, C.raw);

    // ---- boca: una herida abierta, no una dentadura ----
    var mo = attack ? 1 : 0.40 + breath * 0.20;
    var my = topY + 47, mw = 17 + breath, mh = 8 + mo * 5;
    var wob = [];
    for (i = 0; i < 16; i++) wob.push(0.84 + rand() * 0.32);
    g.fillStyle = C.rawDark; blobPath(g, cx, my, mw + 3.2, mh + 3.6, wob); g.fill();
    g.fillStyle = C.raw; blobPath(g, cx, my, mw + 1.6, mh + 1.9, wob); g.fill();
    g.fillStyle = C.mouth; blobPath(g, cx, my, mw, mh, wob); g.fill();

    // dentro: racimo de nódulos pálidos y tejido húmedo
    g.save();
    blobPath(g, cx, my, mw, mh, wob); g.clip();
    g.fillStyle = 'rgba(12,4,4,0.5)';
    g.beginPath(); g.ellipse(cx, my + mh * 0.35, mw * 0.75, mh * 0.6, 0, 0, 7); g.fill();
    for (i = 0; i < 30; i++) {
      var nx = cx + (rand() - 0.5) * mw * 2, ny = my + (rand() - 0.5) * mh * 2;
      var nr = 0.9 + rand() * 2.0;
      g.fillStyle = 'rgba(150,120,105,0.6)';
      g.beginPath(); g.ellipse(nx, ny + 0.5, nr, nr * 0.9, 0, 0, 7); g.fill();
      g.fillStyle = C.tooth;
      g.beginPath(); g.ellipse(nx, ny, nr * 0.92, nr * 0.82, rand() * 3, 0, 7); g.fill();
      if (nr > 1.6) {
        g.fillStyle = 'rgba(255,255,255,0.45)';
        g.beginPath(); g.arc(nx - nr * 0.3, ny - nr * 0.3, nr * 0.28, 0, 7); g.fill();
      }
    }
    // unos pocos dientecillos torcidos asomando del borde superior
    for (i = 0; i < 6; i++) {
      var tx = cx - mw * 0.8 + rand() * mw * 1.6;
      var tl = 2 + rand() * 3;
      g.fillStyle = C.tooth;
      g.beginPath();
      g.moveTo(tx - 1.4, my - mh);
      g.lineTo(tx + 1.4, my - mh);
      g.lineTo(tx + (rand() - 0.5) * 1.6, my - mh + tl);
      g.closePath(); g.fill();
    }
    // baba: hilos finos y translúcidos
    for (i = 0; i < 5; i++) {
      g.strokeStyle = 'rgba(238,230,220,' + (0.16 + rand() * 0.18).toFixed(2) + ')';
      g.lineWidth = 0.5 + rand() * 0.6;
      var bx = cx - mw * 0.7 + rand() * mw * 1.4;
      g.beginPath();
      g.moveTo(bx, my - mh * 0.8);
      g.quadraticCurveTo(bx + (rand() - 0.5) * 3, my, bx + (rand() - 0.5) * 5, my + mh);
      g.stroke();
    }
    g.restore();

    // grapas del labio, por fuera de la herida y sin formar collar
    for (i = 0; i < 2; i++) {
      var la = 2.45 + i * 0.8;
      staple(g, cx + Math.cos(la) * (mw + 3.8), my + Math.sin(la) * (mh + 4.4), la + Math.PI / 2, 1.4);
      staple(g, cx - Math.cos(la) * (mw + 3.8), my + Math.sin(la) * (mh + 4.4), -la - Math.PI / 2, 1.4);
    }

    // grapas sueltas por la piel
    staple(g, cx - hMid + 6, botY - 26, 0.4, 1.5);
    staple(g, cx + hMid - 7, botY - 30, -0.6, 1.5);
    staple(g, cx - 7, botY - 6, 1.4, 1.35);
    staple(g, cx + 10, topY + 2, 0.2, 1.35);

    g.restore();

    // ---- brillo húmedo y suciedad, solo sobre la criatura ----
    g.globalCompositeOperation = 'source-atop';
    for (i = 0; i < 14; i++) {
      g.fillStyle = 'rgba(255,250,245,' + (0.05 + rand() * 0.10).toFixed(2) + ')';
      var gx = rand() * w, gy = rand() * h;
      g.beginPath();
      g.ellipse(gx, gy, 1.5 + rand() * 5, 0.8 + rand() * 2.2, rand() * 3, 0, 7);
      g.fill();
    }
    for (i = 0; i < 260; i++) {
      g.fillStyle = 'rgba(' + (40 + rand() * 60 | 0) + ',' + (24 + rand() * 34 | 0) + ',20,' +
                    (rand() * 0.16).toFixed(2) + ')';
      g.fillRect(rand() * w, rand() * h, 1, 1);
    }
    g.globalCompositeOperation = 'source-over';
  }

  // Resplandor del ojo cuando le da la linterna
  function eyeGlow() {
    return sprite(32, 32, function (g, w, h) {
      var grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      grd.addColorStop(0, 'rgba(255,255,250,0.95)');
      grd.addColorStop(0.22, 'rgba(230,245,255,0.55)');
      grd.addColorStop(0.55, 'rgba(180,220,240,0.20)');
      grd.addColorStop(1, 'rgba(150,200,230,0)');
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
    });
  }

  // (versión anterior, humanoide — conservada por si se quiere alternar)
  function drawCreatureOld(g, w, h, phase, attack, seed) {
    var rand = SH.rng(seed || 8);
    var cx = w / 2;
    var sw = Math.sin(phase), sw2 = Math.sin(phase + Math.PI);
    var lean = attack ? 0.22 : Math.sin(phase * 0.5) * 0.05;

    var skin = '#b9b2a3';
    var shade = '#7d776b';
    var dark = '#1a1714';

    g.save();
    g.translate(cx, 0);
    g.rotate(lean * 0.12);
    g.translate(-cx, 0);

    // Silueta oscura (contorno para legibilidad)
    g.strokeStyle = dark;
    g.lineCap = 'round';
    g.lineJoin = 'round';

    var hipY = h * 0.56, shY = h * 0.24, headY = h * 0.13;

    function limb(x1, y1, x2, y2, x3, y3, wide, col) {
      g.strokeStyle = dark; g.lineWidth = wide + 2.5;
      g.beginPath(); g.moveTo(x1, y1); g.quadraticCurveTo(x2, y2, x3, y3); g.stroke();
      g.strokeStyle = col; g.lineWidth = wide;
      g.beginPath(); g.moveTo(x1, y1); g.quadraticCurveTo(x2, y2, x3, y3); g.stroke();
    }

    // piernas
    var stride = attack ? 0.4 : 1;
    limb(cx - 4, hipY, cx - 6 + sw * 5 * stride, hipY + (h - hipY) * 0.5,
         cx - 7 + sw * 9 * stride, h - 3, 5, shade);
    limb(cx + 4, hipY, cx + 6 + sw2 * 5 * stride, hipY + (h - hipY) * 0.5,
         cx + 7 + sw2 * 9 * stride, h - 3, 5, shade);

    // torso
    g.fillStyle = dark;
    g.beginPath();
    g.moveTo(cx - 9, shY);
    g.quadraticCurveTo(cx - 12, h * 0.42, cx - 6, hipY + 2);
    g.lineTo(cx + 6, hipY + 2);
    g.quadraticCurveTo(cx + 12, h * 0.42, cx + 9, shY);
    g.closePath(); g.fill();
    g.fillStyle = skin;
    g.beginPath();
    g.moveTo(cx - 7.5, shY + 1);
    g.quadraticCurveTo(cx - 10, h * 0.42, cx - 5, hipY);
    g.lineTo(cx + 5, hipY);
    g.quadraticCurveTo(cx + 10, h * 0.42, cx + 7.5, shY + 1);
    g.closePath(); g.fill();

    // costillas
    g.strokeStyle = 'rgba(60,54,46,0.55)'; g.lineWidth = 1;
    for (var i = 0; i < 5; i++) {
      var ry = shY + 6 + i * 5;
      g.beginPath();
      g.moveTo(cx - 6, ry);
      g.quadraticCurveTo(cx, ry + 2.5, cx + 6, ry);
      g.stroke();
    }
    // sombra lateral
    g.fillStyle = 'rgba(30,26,22,0.30)';
    g.fillRect(cx + 2, shY, 7, hipY - shY);

    // brazos (muy largos)
    if (attack) {
      limb(cx - 9, shY + 3, cx - 16, shY + 10, cx - 13, shY - 6, 5, skin);
      limb(cx + 9, shY + 3, cx + 16, shY + 10, cx + 13, shY - 6, 5, skin);
      // manos abiertas
      g.fillStyle = skin;
      g.beginPath(); g.arc(cx - 13, shY - 7, 4, 0, 7); g.fill();
      g.beginPath(); g.arc(cx + 13, shY - 7, 4, 0, 7); g.fill();
      g.strokeStyle = dark; g.lineWidth = 1.6;
      for (i = 0; i < 4; i++) {
        var a = -1.9 + i * 0.42;
        g.beginPath(); g.moveTo(cx - 13, shY - 7);
        g.lineTo(cx - 13 + Math.cos(a) * 8, shY - 7 + Math.sin(a) * 8); g.stroke();
        g.beginPath(); g.moveTo(cx + 13, shY - 7);
        g.lineTo(cx + 13 - Math.cos(a) * 8, shY - 7 + Math.sin(a) * 8); g.stroke();
      }
    } else {
      limb(cx - 9, shY + 3, cx - 15 + sw2 * 3, h * 0.45, cx - 12 + sw2 * 7, h * 0.68, 4.5, skin);
      limb(cx + 9, shY + 3, cx + 15 + sw * 3, h * 0.45, cx + 12 + sw * 7, h * 0.68, 4.5, skin);
    }

    // cuello + cabeza
    g.strokeStyle = dark; g.lineWidth = 6;
    g.beginPath(); g.moveTo(cx, shY + 2); g.lineTo(cx + (attack ? 0 : sw * 1.5), headY + 6); g.stroke();
    g.strokeStyle = skin; g.lineWidth = 4;
    g.beginPath(); g.moveTo(cx, shY + 2); g.lineTo(cx + (attack ? 0 : sw * 1.5), headY + 6); g.stroke();

    var hx = cx + (attack ? 0 : sw * 1.5), hy = headY;
    g.fillStyle = dark;
    g.beginPath(); g.ellipse(hx, hy, 9.5, 11.5, 0, 0, 7); g.fill();
    g.fillStyle = skin;
    g.beginPath(); g.ellipse(hx, hy, 8, 10, 0, 0, 7); g.fill();
    // sombra del cráneo
    g.fillStyle = 'rgba(40,34,28,0.35)';
    g.beginPath(); g.ellipse(hx + 3, hy, 5, 9, 0, 0, 7); g.fill();
    // cuencas
    g.fillStyle = '#0b0a09';
    g.beginPath(); g.ellipse(hx - 3.4, hy - 1.5, 2.6, 3.4, 0.2, 0, 7); g.fill();
    g.beginPath(); g.ellipse(hx + 3.4, hy - 1.5, 2.6, 3.4, -0.2, 0, 7); g.fill();
    // boca
    g.fillStyle = '#120c0a';
    if (attack) {
      g.beginPath(); g.ellipse(hx, hy + 6, 4.2, 5.2, 0, 0, 7); g.fill();
      g.fillStyle = '#d9d2c0';
      for (i = 0; i < 5; i++) {
        g.fillRect(hx - 4 + i * 2, hy + 2, 1.2, 2.4);
        g.fillRect(hx - 4 + i * 2, hy + 8.6, 1.2, 2.2);
      }
    } else {
      g.beginPath(); g.ellipse(hx, hy + 5.5, 2.6, 3.4, 0, 0, 7); g.fill();
      g.fillStyle = '#c8c0ae';
      g.fillRect(hx - 2, hy + 3.2, 4, 1.2);
    }

    g.restore();

    // suciedad / venas sobre el cuerpo
    g.globalCompositeOperation = 'source-atop';
    for (i = 0; i < 200; i++) {
      var px = rand() * w, py = rand() * h;
      g.fillStyle = 'rgba(' + (30 + rand() * 40 | 0) + ',' + (26 + rand() * 30 | 0) + ',22,' + (rand() * 0.25).toFixed(2) + ')';
      g.fillRect(px, py, 1, 1);
    }
    for (i = 0; i < 5; i++) {
      g.strokeStyle = 'rgba(90,20,18,0.22)'; g.lineWidth = 1;
      g.beginPath();
      var vx = w * 0.3 + rand() * w * 0.4, vy = h * 0.2 + rand() * h * 0.4;
      g.moveTo(vx, vy);
      g.lineTo(vx + (rand() * 10 - 5), vy + rand() * 14);
      g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
  }

  function creatureFrames() {
    var frames = [];
    for (var i = 0; i < 8; i++) {
      (function (i) {
        frames.push(sprite(72, 96, function (g, w, h) {
          drawCreatureNew(g, w, h, i / 8 * Math.PI * 2, false, 8 + i);
        }));
      })(i);
    }
    frames.push(sprite(72, 96, function (g, w, h) { drawCreatureNew(g, w, h, 0, true, 99); })); // idx 8 = ataque
    return frames;
  }

  function itemFuse() {
    return sprite(32, 32, function (g, w, h) {
      g.fillStyle = '#1a1613';
      g.fillRect(9, 6, 14, 22);
      g.fillStyle = '#b4913f'; g.fillRect(10, 7, 12, 20);
      g.fillStyle = '#d8d2c0'; g.fillRect(10, 7, 12, 4); g.fillRect(10, 23, 12, 4);
      g.fillStyle = '#3a2f1c'; g.fillRect(13, 12, 6, 9);
      g.fillStyle = '#ffe08a'; g.fillRect(15, 12, 2, 9);
      g.fillStyle = 'rgba(255,230,150,0.35)'; g.fillRect(10, 11, 12, 12);
      g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(11, 8, 2, 18);
    });
  }

  function itemBattery() {
    return sprite(32, 32, function (g, w, h) {
      g.fillStyle = '#14170f'; g.fillRect(10, 5, 12, 23);
      g.fillStyle = '#2f6b32'; g.fillRect(11, 6, 10, 21);
      g.fillStyle = '#4f9a4a'; g.fillRect(11, 6, 10, 6);
      g.fillStyle = '#c9c3a8'; g.fillRect(13, 3, 6, 3);
      g.fillStyle = '#dfe6c8'; g.font = 'bold 8px monospace'; g.textAlign = 'center';
      g.fillText('+', 16, 22);
      g.fillStyle = 'rgba(255,255,255,0.20)'; g.fillRect(12, 7, 2, 19);
    });
  }

  function itemMed() {
    return sprite(32, 32, function (g, w, h) {
      g.fillStyle = '#151515'; g.fillRect(6, 9, 20, 16);
      g.fillStyle = '#cfcabb'; g.fillRect(7, 10, 18, 14);
      g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(7, 10, 18, 4);
      g.fillStyle = '#a5231d';
      g.fillRect(15, 13, 3, 9); g.fillRect(12, 16, 9, 3);
      g.fillStyle = '#6b6659'; g.fillRect(13, 7, 6, 3);
    });
  }

  // Nido: un saco de carne pegado al suelo, latiendo. Hay que quemarlo.
  function itemNido() {
    return sprite(40, 40, function (g, w, h) {
      var rand = SH.rng(6060);
      g.fillStyle = 'rgba(48,16,14,0.55)';
      g.beginPath(); g.ellipse(20, 32, 16, 6, 0, 0, 7); g.fill();
      g.fillStyle = '#2a1a16';
      g.beginPath(); g.ellipse(20, 22, 13, 14, 0, 0, 7); g.fill();
      var grd = g.createRadialGradient(15, 16, 2, 20, 22, 14);
      grd.addColorStop(0, '#d8c0ac');
      grd.addColorStop(0.6, '#a87a68');
      grd.addColorStop(1, '#6d4038');
      g.fillStyle = grd;
      g.beginPath(); g.ellipse(20, 22, 11.5, 12.5, 0, 0, 7); g.fill();
      // venas
      g.strokeStyle = 'rgba(120,26,22,0.6)';
      for (var i = 0; i < 9; i++) {
        g.lineWidth = 0.7 + rand();
        var a = rand() * 6.28;
        g.beginPath();
        g.moveTo(20 + Math.cos(a) * 3, 22 + Math.sin(a) * 3);
        g.quadraticCurveTo(20 + Math.cos(a) * 8, 22 + Math.sin(a) * 8,
                           20 + Math.cos(a + 0.4) * 11, 22 + Math.sin(a + 0.4) * 11);
        g.stroke();
      }
      // bultos internos
      for (i = 0; i < 5; i++) {
        var bx = 14 + rand() * 12, by = 16 + rand() * 12;
        g.fillStyle = 'rgba(232,220,200,0.55)';
        g.beginPath(); g.ellipse(bx, by, 1.5 + rand() * 2, 1.2 + rand() * 2, 0, 0, 7); g.fill();
      }
      g.fillStyle = 'rgba(255,250,245,0.22)';
      g.beginPath(); g.ellipse(15, 16, 4, 3, -0.5, 0, 7); g.fill();
    });
  }

  // Herido: alguien del turno que sigue vivo. Levanta la mano si te acercas.
  function itemHerido() {
    return sprite(44, 52, function (g, w, h) {
      var skin = '#bfa791', coat = '#8e8b7e';
      g.fillStyle = 'rgba(52,18,15,0.5)';
      g.beginPath(); g.ellipse(22, 47, 17, 5, 0, 0, 7); g.fill();
      // piernas estiradas
      g.strokeStyle = '#15181a'; g.lineWidth = 9; g.lineCap = 'round';
      g.beginPath(); g.moveTo(20, 36); g.lineTo(37, 44); g.stroke();
      g.strokeStyle = '#3f4640'; g.lineWidth = 6.5;
      g.beginPath(); g.moveTo(20, 36); g.lineTo(37, 44); g.stroke();
      // torso apoyado
      g.fillStyle = '#15181a';
      g.beginPath(); g.moveTo(9, 16); g.lineTo(24, 17); g.lineTo(26, 42); g.lineTo(11, 42);
      g.closePath(); g.fill();
      g.fillStyle = coat;
      g.beginPath(); g.moveTo(10, 17); g.lineTo(23, 18); g.lineTo(24.5, 41); g.lineTo(12, 41);
      g.closePath(); g.fill();
      g.fillStyle = 'rgba(96,20,16,0.7)';
      g.beginPath(); g.ellipse(18, 30, 6, 8, 0, 0, 7); g.fill();
      for (var i = 0; i < 4; i++) g.fillRect(14 + i * 3, 34, 1.8, 6 + i);
      // brazo levantado pidiendo ayuda
      g.strokeStyle = '#15181a'; g.lineWidth = 7;
      g.beginPath(); g.moveTo(22, 21); g.quadraticCurveTo(33, 15, 31, 4); g.stroke();
      g.strokeStyle = skin; g.lineWidth = 4.5;
      g.beginPath(); g.moveTo(22, 21); g.quadraticCurveTo(33, 15, 31, 4); g.stroke();
      g.fillStyle = skin;
      g.beginPath(); g.arc(31, 3, 3.4, 0, 7); g.fill();
      // cabeza
      g.fillStyle = '#15181a';
      g.beginPath(); g.ellipse(15, 11, 8, 8.5, 0, 0, 7); g.fill();
      g.fillStyle = skin;
      g.beginPath(); g.ellipse(15, 11, 6.6, 7.2, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(40,30,24,0.3)';
      g.beginPath(); g.ellipse(17, 12, 4.5, 6, 0, 0, 7); g.fill();
      g.fillStyle = '#2b2620';
      g.beginPath(); g.ellipse(12.5, 10, 1.5, 1.7, 0, 0, 7); g.fill();
      g.beginPath(); g.ellipse(17.5, 10, 1.5, 1.7, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(90,20,16,0.6)';
      g.fillRect(13, 15, 4, 5);
    });
  }

  function itemNote() {
    return sprite(32, 32, function (g, w, h) {
      g.save();
      g.translate(16, 16); g.rotate(-0.12); g.translate(-16, -16);
      g.fillStyle = '#151513'; g.fillRect(9, 7, 15, 19);
      g.fillStyle = '#c6bfa4'; g.fillRect(10, 8, 13, 17);
      g.fillStyle = 'rgba(70,60,45,0.7)';
      for (var i = 0; i < 6; i++) g.fillRect(12, 11 + i * 2.4, 9 - (i % 3) * 2, 1);
      g.fillStyle = 'rgba(120,80,40,0.25)'; g.fillRect(10, 20, 13, 5);
      g.restore();
    });
  }

  SH.Art = {
    TS: TS,
    // Índices de calcomanía de suelo (deben coincidir con SH.DECAL en level.js)
    build: function () {
      return {
        walls: {
          1: texConcrete(),
          2: texTile(),
          3: texMetal(),
          4: texDoor(),
          5: [texExitDoor(true), texExitDoor(false)],
          6: [texBreaker(0), texBreaker(1), texBreaker(2), texBreaker(3), texBreaker(4)],
          7: texTileBlood(),
          8: texConcreteBlood()
        },
        floor: texFloor(),
        ceil: texCeil(),
        decals: [
          decalPool(101),      // 1
          decalPool(202),      // 2
          decalSplat(303),     // 3
          decalTrail(false),   // 4  arrastre E-O
          decalTrail(true),    // 5  arrastre N-S
          decalBody(404, 0),   // 6
          decalBody(505, 1),   // 7
          decalBody(606, 2),   // 8
          decalGuts(),         // 9
          decalPrints()        // 10
        ],
        props: {
          hanging: propHanging(),
          slumped: propSlumped(),
          gurney: propGurney()
        },
        creature: creatureFrames(),
        eyeGlow: eyeGlow(),
        fuse: itemFuse(),
        battery: itemBattery(),
        med: itemMed(),
        note: itemNote(),
        nido: itemNido(),
        herido: itemHerido()
      };
    },
    screenBlood: screenBlood,
    creatureFrames: creatureFrames   // lo usa el bestiario para "el cosido"
  };

})(window.SH);
