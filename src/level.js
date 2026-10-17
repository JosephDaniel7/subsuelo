(function (SH) {
  'use strict';

  // Códigos de casilla: 0 suelo, 1 hormigón, 2 azulejo, 3 metal,
  // 4 puerta, 5 puerta de salida, 6 cuadro eléctrico,
  // 7 azulejo ensangrentado, 8 hormigón con marcas
  //
  // Los mapas se construyen desde un PLANO (rectángulos de sala y de pasillo).
  // El generador hace el resto: reviste materiales, abre puertas donde una sala
  // toca un espacio abierto, reparte objetos, luces y apariciones, y comprueba
  // que todo quede conectado. Así cada misión tiene un mapa distinto sin
  // escribirlo a mano.
  //
  // Todo sale de la semilla: los cuatro jugadores generan el mismo mapa.

  var D = SH.DECAL = {
    POOL: 1, POOL2: 2, SPLAT: 3, TRAIL_H: 4, TRAIL_V: 5,
    BODY1: 6, BODY2: 7, BODY3: 8, GUTS: 9, PRINTS: 10
  };

  // rooms: [x, y, w, h, material]   halls: [x, y, w, h]
  var PLANOS = [
    {
      id: 'bandas', nombre: 'INSTALACIÓN 7', w: 43, h: 34,
      halls: [[2, 11, 40, 2], [2, 11, 2, 15], [40, 11, 2, 15], [20, 11, 2, 15], [2, 24, 40, 2]],
      rooms: [
        [2, 2, 9, 8, 2], [13, 2, 7, 8, 2], [24, 2, 7, 8, 3], [33, 2, 8, 8, 2],
        [5, 14, 14, 9, 3], [23, 14, 16, 9, 3],
        [2, 27, 10, 6, 2], [14, 27, 10, 6, 2], [26, 27, 15, 6, 3]
      ]
    },
    {
      id: 'anillo', nombre: 'ANILLO DE CONTENCIÓN', w: 43, h: 34,
      halls: [[3, 3, 37, 2], [3, 29, 37, 2], [3, 3, 2, 28], [38, 3, 2, 28]],
      rooms: [
        [7, 7, 12, 8, 2], [23, 7, 13, 8, 3],
        [7, 18, 12, 9, 3], [23, 18, 13, 9, 2]
      ]
    },
    {
      id: 'espina', nombre: 'GALERÍA DE SERVICIO', w: 47, h: 30,
      halls: [[3, 13, 41, 3]],
      rooms: [
        [4, 3, 9, 8, 2], [15, 3, 9, 8, 3], [26, 3, 9, 8, 2], [36, 3, 8, 8, 3],
        [4, 18, 9, 9, 3], [15, 18, 9, 9, 2], [26, 18, 9, 9, 3], [36, 18, 8, 9, 2]
      ]
    },
    {
      id: 'cruz', nombre: 'SUBNIVEL EN CRUZ', w: 41, h: 37,
      halls: [[19, 3, 3, 31], [3, 17, 35, 3], [3, 3, 2, 31], [36, 3, 2, 31]],
      rooms: [
        [6, 5, 12, 10, 2], [24, 5, 11, 10, 3],
        [6, 22, 12, 10, 3], [24, 22, 11, 10, 2]
      ]
    }
  ];

  function Level(w, h) {
    this.w = w; this.h = h;
    this.tiles = new Uint8Array(w * h);
    this.decals = new Uint8Array(w * h);
    this.doors = {};
    this.lights = [];
    this.items = [];
    this.props = [];
    this.salas = [];
    this.hall = new Uint8Array(w * h);   // qué casillas son pasillo
  }

  Level.prototype.at = function (x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 1;
    return this.tiles[y * this.w + x];
  };
  Level.prototype.door = function (x, y) { return this.doors[x + ',' + y]; };

  Level.prototype.solid = function (fx, fy) {
    var x = fx | 0, y = fy | 0;
    var t = this.at(x, y);
    if (t === 0) return false;
    if (t === 4 || t === 5) {
      var d = this.door(x, y);
      return !d || d.open < 0.82;
    }
    return true;
  };

  Level.prototype.opaque = function (x, y) {
    var t = this.at(x, y);
    if (t === 0) return false;
    if (t === 4 || t === 5) {
      var d = this.door(x, y);
      return !d || d.open < 0.5;
    }
    return true;
  };

  Level.prototype.los = function (ax, ay, bx, by) {
    var dx = bx - ax, dy = by - ay;
    var dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < 0.001) return true;
    var steps = Math.ceil(dist * 4);
    var sx = dx / steps, sy = dy / steps, x = ax, y = ay;
    for (var i = 0; i < steps; i++) {
      x += sx; y += sy;
      if (this.opaque(x | 0, y | 0)) return false;
    }
    return true;
  };

  // ------------------------------------------------------------ utilidades

  function carve(lv, x, y, w, h) {
    for (var j = y; j < y + h; j++)
      for (var i = x; i < x + w; i++)
        if (i > 0 && j > 0 && i < lv.w - 1 && j < lv.h - 1) lv.tiles[j * lv.w + i] = 0;
  }

  function skin(lv, x, y, w, h, mat) {
    if (!mat) return;
    for (var j = y - 1; j <= y + h; j++) {
      for (var i = x - 1; i <= x + w; i++) {
        if (i < 0 || j < 0 || i >= lv.w || j >= lv.h) continue;
        if (i >= x && i < x + w && j >= y && j < y + h) continue;
        var t = lv.tiles[j * lv.w + i];
        if (t !== 0 && t < 4) lv.tiles[j * lv.w + i] = mat;
      }
    }
  }

  function putDoor(lv, x, y, exit) {
    var k = x + ',' + y;
    if (lv.doors[k] && !exit) return;
    lv.tiles[y * lv.w + x] = exit ? 5 : 4;
    lv.doors[k] = {
      x: x, y: y, open: 0, target: 0, locked: !!exit, broken: false,
      speed: exit ? 0.9 : 1.9, exit: !!exit
    };
  }

  // Casillas alcanzables desde un punto (las puertas cerradas no estorban)
  function alcanzable(lv, sx, sy) {
    var n = lv.w * lv.h, vis = new Uint8Array(n);
    var si = sy * lv.w + sx;
    if (si < 0 || si >= n) return vis;
    var q = [si];
    vis[si] = 1;
    for (var h = 0; h < q.length; h++) {
      var ci = q[h], cx = ci % lv.w, cy = (ci / lv.w) | 0;
      for (var k = 0; k < 4; k++) {
        var nx = cx + (k === 0 ? 1 : k === 1 ? -1 : 0);
        var ny = cy + (k === 2 ? 1 : k === 3 ? -1 : 0);
        if (nx < 0 || ny < 0 || nx >= lv.w || ny >= lv.h) continue;
        var ni = ny * lv.w + nx;
        if (vis[ni]) continue;
        var t = lv.tiles[ni];
        if (t !== 0 && t !== 4 && t !== 5) continue;
        vis[ni] = 1; q.push(ni);
      }
    }
    return vis;
  }

  // Busca por dónde puede salir una sala. Mira hacia fuera hasta 3 casillas:
  // si el plano deja un muro de dos o tres de grosor, se perfora un pasillito
  // corto en vez de descartar la salida (era el motivo de que planos enteros
  // se quedaran sin ninguna puerta).
  function candidatosPuerta(lv, r) {
    var out = [], x, y;
    function sondear(px, py, dx, dy) {
      for (var d = 1; d <= 4; d++) {
        var cx = px + dx * d, cy = py + dy * d;
        if (cx < 1 || cy < 1 || cx >= lv.w - 1 || cy >= lv.h - 1) return;
        var t = lv.at(cx, cy);
        if (t === 4 || t === 5) return;          // ya hay puerta por ahí
        if (t === 0) {                            // hueco al otro lado
          out.push({ x: px + dx, y: py + dy, dx: dx, dy: dy, grosor: d - 1,
                     hall: !!lv.hall[cy * lv.w + cx] });
          return;
        }
      }
    }
    for (x = r[0]; x < r[0] + r[2]; x++) {
      sondear(x, r[1], 0, -1);
      sondear(x, r[1] + r[3] - 1, 0, 1);
    }
    for (y = r[1]; y < r[1] + r[3]; y++) {
      sondear(r[0], y, -1, 0);
      sondear(r[0] + r[2] - 1, y, 1, 0);
    }
    return out;
  }

  // Coloca la puerta y, si el muro era grueso, perfora el resto del tramo.
  function abrirPaso(lv, c, exit) {
    for (var d = 1; d <= c.grosor; d++) {
      var cx = c.x + c.dx * d, cy = c.y + c.dy * d;
      if (lv.at(cx, cy) !== 0) lv.tiles[cy * lv.w + cx] = 0;
    }
    putDoor(lv, c.x, c.y, exit);
  }

  // ------------------------------------------------------------ construcción

  function construir(plano, rand) {
    var lv = new Level(plano.w, plano.h);
    lv.tiles.fill(1);
    lv.plano = plano.id;
    lv.nombre = plano.nombre;

    var i, r, hx, hy;
    for (i = 0; i < plano.halls.length; i++) {
      r = plano.halls[i];
      carve(lv, r[0], r[1], r[2], r[3]);
      for (hy = r[1]; hy < r[1] + r[3]; hy++)
        for (hx = r[0]; hx < r[0] + r[2]; hx++)
          if (hx > 0 && hy > 0 && hx < lv.w - 1 && hy < lv.h - 1) lv.hall[hy * lv.w + hx] = 1;
    }
    for (i = 0; i < plano.rooms.length; i++) {
      r = plano.rooms[i];
      carve(lv, r[0], r[1], r[2], r[3]);
    }

    for (i = 0; i < plano.rooms.length; i++) {
      r = plano.rooms[i];
      skin(lv, r[0], r[1], r[2], r[3], r[4]);
      lv.salas.push({
        x: r[0], y: r[1], w: r[2], h: r[3],
        cx: r[0] + r[2] / 2, cy: r[1] + r[3] / 2, mat: r[4], rect: r
      });
    }

    // Pilares: rompen la línea de visión en las salas grandes. Nunca pegados a
    // la pared, para no cegar una puerta.
    for (i = 0; i < lv.salas.length; i++) {
      var s = lv.salas[i];
      if (s.w < 9 || s.h < 7) continue;
      var np = 2 + ((rand() * 3) | 0);
      for (var k = 0; k < np; k++) {
        var px = s.x + 2 + ((rand() * (s.w - 4)) | 0);
        var py = s.y + 2 + ((rand() * (s.h - 4)) | 0);
        // el centro se reserva: ahí van apariciones, luces y la salida
        if (Math.abs(px + 0.5 - s.cx) < 1.5 && Math.abs(py + 0.5 - s.cy) < 1.5) continue;
        lv.tiles[py * lv.w + px] = s.mat || 3;
      }
    }

    // Puertas: al menos una por sala, a veces dos.
    for (i = 0; i < lv.salas.length; i++) {
      var cand = candidatosPuerta(lv, lv.salas[i].rect);
      if (!cand.length) continue;
      // Cada sala se engancha AL PASILLO, no a la sala de al lado: así el mapa
      // queda en estrella y cerrar una sala nunca incomunica a otra.
      var aPasillo = cand.filter(function (c) { return c.hall; });
      var lista = aPasillo.length ? aPasillo : cand;
      var cuantas = 1 + (lista.length > 8 && rand() < 0.6 ? 1 : 0);
      for (var c = 0; c < cuantas; c++) {
        abrirPaso(lv, lista[(rand() * lista.length) | 0]);
      }
    }

    return lv;
  }

  // Si alguna sala quedó aislada, se abren puertas hasta que todo comunique.
  function garantizarConexion(lv) {
    var s0 = lv.salas[0];
    for (var intento = 0; intento < 40; intento++) {
      var vis = alcanzable(lv, s0.cx | 0, s0.cy | 0);
      var aislada = null;
      for (var i = 1; i < lv.salas.length; i++) {
        var s = lv.salas[i];
        if (!vis[(s.cy | 0) * lv.w + (s.cx | 0)]) { aislada = s; break; }
      }
      if (!aislada) return true;
      var cand = candidatosPuerta(lv, aislada.rect);
      cand.sort(function (a, b) { return (b.hall ? 1 : 0) - (a.hall ? 1 : 0); });
      var abierta = false;
      for (var c = 0; c < cand.length; c++) {
        var t = lv.at(cand[c].x, cand[c].y);
        if (t === 4 || t === 5) continue;
        abrirPaso(lv, cand[c]);
        abierta = true;
        break;
      }
      if (!abierta) return false;
    }
    return false;
  }

  // ------------------------------------------------------------ poblar

  function poblar(lv, rand, opts) {
    var i, s;
    // Un pilar puede haber caído justo en el centro: se busca suelo cerca.
    function suelo(cx, cy) {
      if (lv.at(cx | 0, cy | 0) === 0) return { x: cx, y: cy };
      for (var r = 1; r <= 4; r++) {
        for (var k = 0; k < 8; k++) {
          var a = k / 8 * Math.PI * 2;
          var nx = cx + Math.cos(a) * r, ny = cy + Math.sin(a) * r;
          if (lv.at(nx | 0, ny | 0) === 0) return { x: (nx | 0) + 0.5, y: (ny | 0) + 0.5 };
        }
      }
      return { x: cx, y: cy };
    }
    lv.suelo = suelo;

    var inicio = lv.salas[0];
    var pIni = suelo(inicio.cx, inicio.cy);
    lv.start = { x: pIni.x, y: pIni.y, a: rand() * Math.PI * 2 };

    // salas ordenadas de más lejana a más cercana al inicio
    var lejos = lv.salas.slice(1).sort(function (a, b) {
      return Math.hypot(b.cx - inicio.cx, b.cy - inicio.cy) -
             Math.hypot(a.cx - inicio.cx, a.cy - inicio.cy);
    });
    if (!lejos.length) lejos = [inicio];

    // --- salida: la sala más lejana que quede REALMENTE aislada tras sus
    // puertas. Se inunda sin cruzar puertas: si la zona se desborda es que esa
    // sala da a un pasillo abierto y sellarla dejaría medio mapa incomunicado,
    // así que se prueba con la siguiente.
    var suelos = 0;
    for (i = 0; i < lv.tiles.length; i++) if (lv.tiles[i] === 0) suelos++;

    function zonaDe(sala) {
      var zona = new Uint8Array(lv.w * lv.h), n = 0;
      var s0 = suelo(sala.cx, sala.cy);
      var q = [(s0.y | 0) * lv.w + (s0.x | 0)];
      zona[q[0]] = 1; n = 1;
      for (var h = 0; h < q.length; h++) {
        var ci = q[h], cx = ci % lv.w, cy = (ci / lv.w) | 0;
        for (var k = 0; k < 4; k++) {
          var nx = cx + (k === 0 ? 1 : k === 1 ? -1 : 0);
          var ny = cy + (k === 2 ? 1 : k === 3 ? -1 : 0);
          if (nx < 1 || ny < 1 || nx >= lv.w - 1 || ny >= lv.h - 1) continue;
          var ni = ny * lv.w + nx;
          if (zona[ni] || lv.tiles[ni] !== 0) continue;   // las puertas cortan
          zona[ni] = 1; n++; q.push(ni);
        }
      }
      return { zona: zona, n: n };
    }

    function puertasDe(zona) {
      var out = [];
      for (var k2 in lv.doors) {
        var dd = lv.doors[k2];
        var toca = false;
        for (var o = 0; o < 4; o++) {
          var ax = dd.x + (o === 0 ? 1 : o === 1 ? -1 : 0);
          var ay = dd.y + (o === 2 ? 1 : o === 3 ? -1 : 0);
          if (ax >= 0 && ay >= 0 && ax < lv.w && ay < lv.h && zona[ay * lv.w + ax]) toca = true;
        }
        if (toca) out.push(k2);
      }
      return out;
    }

    // Un candidato solo vale si al cerrarlo el resto del mapa SIGUE accesible:
    // si la sala de salida comparte sus únicas puertas con la de inicio,
    // sellarla dejaría a todo el mundo encerrado en el vestíbulo.
    function cierreValido(sala, puertas) {
      var i2, restaurar = [];
      for (i2 = 0; i2 < puertas.length; i2++) {
        restaurar.push(lv.doors[puertas[i2]].locked);
        lv.doors[puertas[i2]].locked = true;
      }
      var ini2 = suelo(lv.salas[0].cx, lv.salas[0].cy);
      var ff = SH.flowField(lv, ini2.x, ini2.y);
      var ok = true;
      for (i2 = 0; i2 < lv.salas.length && ok; i2++) {
        var otra = lv.salas[i2];
        if (otra === sala) continue;
        var c = suelo(otra.cx, otra.cy);
        if (ff[(c.y | 0) * lv.w + (c.x | 0)] === -1) ok = false;
      }
      for (i2 = 0; i2 < puertas.length; i2++) lv.doors[puertas[i2]].locked = restaurar[i2];
      return ok;
    }

    var salaSalida = null, puertasSalida = null;
    for (i = 0; i < lejos.length; i++) {
      var z = zonaDe(lejos[i]);
      if (z.n > suelos * 0.30) continue;      // no está aislada de verdad
      var pd = puertasDe(z.zona);
      if (!pd.length) continue;               // sin puertas no se puede cerrar
      if (!cierreValido(lejos[i], pd)) continue;
      salaSalida = lejos[i]; puertasSalida = pd;
      break;
    }
    if (!salaSalida) {
      // Ninguna sala se puede sellar sin romper el mapa: se deja la más lejana
      // sin cerradura y el objetivo pasa a ser simplemente llegar hasta ella.
      salaSalida = lejos[0];
      puertasSalida = [];
    }

    lv.exit = suelo(salaSalida.cx, salaSalida.cy);
    lv.exitDoor = null;
    lv.exitDoors = [];
    for (i = 0; i < puertasSalida.length; i++) {
      var dd2 = lv.doors[puertasSalida[i]];
      dd2.locked = true; dd2.exit = true; dd2.speed = 0.9;
      lv.tiles[dd2.y * lv.w + dd2.x] = 5;
      lv.exitDoors.push(puertasSalida[i]);
      if (!lv.exitDoor) lv.exitDoor = puertasSalida[i];
    }
    if (!lv.exitDoor) {
      var candS = candidatosPuerta(lv, salaSalida.rect);
      if (candS.length) {
        abrirPaso(lv, candS[0], true);
        lv.exitDoor = candS[0].x + ',' + candS[0].y;
        lv.exitDoors = [lv.exitDoor];
      }
    }

    // --- cuadro eléctrico en un muro de una sala intermedia
    var salaCuadro = null;
    for (i = 0; i < lejos.length; i++) {
      if (lejos[i] !== salaSalida) { salaCuadro = lejos[i]; break; }
    }
    if (!salaCuadro) salaCuadro = lejos[0];
    lv.breaker = null;
    // el cuadro va en un muro de esa sala que dé al interior
    for (i = salaCuadro.y; i < salaCuadro.y + salaCuadro.h && !lv.breaker; i++) {
      var opciones = [[salaCuadro.x - 1, i], [salaCuadro.x + salaCuadro.w, i]];
      for (var oi = 0; oi < 2; oi++) {
        var bx = opciones[oi][0], by = opciones[oi][1], bt = lv.at(bx, by);
        var interior = (oi === 0) ? lv.at(bx + 1, by) : lv.at(bx - 1, by);
        if (bt >= 1 && bt <= 3 && interior === 0) {
          lv.tiles[by * lv.w + bx] = 6;
          lv.breaker = { x: bx, y: by };
          break;
        }
      }
    }
    if (!lv.breaker) {
      // como último recurso, un muro cualquiera del contorno de esa sala
      lv.breaker = { x: salaCuadro.x - 1, y: (salaCuadro.cy | 0) };
      lv.tiles[lv.breaker.y * lv.w + lv.breaker.x] = 6;
    }

    // Sitio libre dentro de una sala, separado de lo ya repartido.
    function hueco(sala, sep, evitar) {
      for (var t = 0; t < 25; t++) {
        var x = sala.x + 1 + ((rand() * (sala.w - 2)) | 0) + 0.5;
        var y = sala.y + 1 + ((rand() * (sala.h - 2)) | 0) + 0.5;
        if (lv.at(x | 0, y | 0) !== 0) continue;
        var choca = false;
        for (var q = 0; q < evitar.length; q++) {
          if (Math.hypot(evitar[q][0] - x, evitar[q][1] - y) < sep) { choca = true; break; }
        }
        if (!choca) return [x, y];
      }
      return null;
    }

    // --- puntos de interés: uno por sala lejana y, si hacen falta más
    // (planos de pocas salas), varios por sala bien separados.
    // La sala de salida NO entra: está cerrada con llave, y un fusible ahí
    // dentro haría la misión imposible.
    var repartibles = lejos.filter(function (r) { return r !== salaSalida; });
    if (!repartibles.length) repartibles = lejos;
    lv.salasReparto = repartibles;

    var puntos = [];
    var quiero = Math.max(opts.fuses || 4, 4);
    for (var vuelta = 0; vuelta < 5 && puntos.length < quiero; vuelta++) {
      for (i = 0; i < repartibles.length && puntos.length < quiero; i++) {
        var pt = hueco(repartibles[i], 5.5 - vuelta * 1.1, puntos);
        if (pt) puntos.push(pt);
      }
    }
    lv.puntos = puntos;

    function I(type, x, y, extra) {
      lv.items.push({ type: type, x: x, y: y, taken: false,
                      bob: rand() * 6.28, text: extra, prog: 0 });
      return lv.items[lv.items.length - 1];
    }
    lv.addItem = I;

    // --- objetivo de la misión: cambia QUÉ se reparte por el mapa
    var obj = opts.objective || 'fusibles';
    var n = Math.min(opts.fuses || 4, puntos.length);
    lv.objective = obj;
    lv.goalCount = n;
    lv.fuseCount = (obj === 'fusibles') ? n : 0;

    if (obj === 'fusibles') {
      for (i = 0; i < n; i++) I('fuse', puntos[i][0], puntos[i][1]);
    } else if (obj === 'purga') {
      for (i = 0; i < n; i++) I('nido', puntos[i][0], puntos[i][1]);
    } else if (obj === 'rescate') {
      for (i = 0; i < n; i++) I('herido', puntos[i][0], puntos[i][1]);
    } else {
      lv.goalCount = 0;                 // 'aguantar': no hay nada que recoger
    }

    // --- consumibles: dispersos por las salas, sin pisar los fusibles
    function puntoLibre(sala) {
      var ocupados = lv.items.map(function (it) { return [it.x, it.y]; });
      return hueco(sala, 1.6, ocupados);
    }

    var todas = lv.salas.filter(function (r) { return r !== salaSalida; });
    if (!todas.length) todas = lv.salas.slice();
    for (i = 0; i < todas.length; i++) {
      var pb = puntoLibre(todas[i]);
      if (pb) I('battery', pb[0], pb[1]);
      if (i % 2 === 0) {
        var pb2 = puntoLibre(todas[i]);
        if (pb2) I('battery', pb2[0], pb2[1]);
      }
    }
    if (!opts.noMedkits) {
      for (i = 0; i < Math.min(3, todas.length); i++) {
        var pm = puntoLibre(todas[todas.length - 1 - i]);
        if (pm) I('med', pm[0], pm[1]);
      }
    }

    var NOTAS = [
      'DÍA 41 — Han sellado el nivel. Nadie que baja por el hueco de mantenimiento vuelve a subir.',
      'AVISO INTERNO — El corte de energía es intencionado. No reúnas los fusibles si sigue habiendo movimiento en los pasillos.',
      'REGISTRO 07 — El sujeto no reacciona al dolor pero se detiene ante el haz directo. Segundos, no más. Suficiente para llegar a una puerta. Ciérrala. Siempre.',
      'ÚLTIMA ENTRADA — Si estás leyendo esto ya no queda nadie en el turno. No corras en los pasillos largos: te oye.'
    ];
    for (i = 0; i < NOTAS.length && i < todas.length; i++) {
      var pn = puntoLibre(todas[i]);
      if (pn) I('note', pn[0], pn[1], NOTAS[i]);
    }

    // --- luces
    function L(x, y, r, g, b, rad, inten, on, flick) {
      lv.lights.push({ x: x, y: y, r: r, g: g, b: b, rad: rad, inten: inten,
                       on: on, flick: flick, phase: rand() * 10, mask: null, k: 0 });
    }
    L(inicio.cx, inicio.cy, 0.95, 0.92, 0.80, 7, 0.85, true, 0.55);
    for (i = 0; i < lv.salas.length; i++) {
      s = lv.salas[i];
      if (s === inicio) continue;
      if (s === salaSalida) L(s.cx, s.cy, 0.30, 1.0, 0.45, 7, 0.95, true, 0.05);
      else L(s.cx, s.cy, 0.92, 0.95, 1.0, 8, 0.85, false, 0.25);
    }
    L(salaCuadro.cx, salaCuadro.cy, 1.0, 0.32, 0.20, 13, 1.9, true, 0.35);

    // --- apariciones: las salas más lejanas al inicio
    lv.spawns = [];
    for (i = 0; i < repartibles.length && lv.spawns.length < 4; i++) {
      lv.spawns.push(suelo(repartibles[i].cx, repartibles[i].cy));
    }
    if (!lv.spawns.length) lv.spawns.push({ x: lv.start.x, y: lv.start.y });
  }

  // ------------------------------------------------------------ gore

  function gore(lv, rand) {
    function dec(x, y, id) {
      x |= 0; y |= 0;
      if (x < 0 || y < 0 || x >= lv.w || y >= lv.h) return;
      if (lv.tiles[y * lv.w + x] !== 0) return;
      lv.decals[y * lv.w + x] = id;
    }
    function drag(x0, y0, x1, y1) {
      var horiz = y0 === y1, id = horiz ? D.TRAIL_H : D.TRAIL_V;
      var a = horiz ? Math.min(x0, x1) : Math.min(y0, y1);
      var b = horiz ? Math.max(x0, x1) : Math.max(y0, y1);
      for (var i = a; i <= b; i++) dec(horiz ? i : x0, horiz ? y0 : i, id);
    }
    function wall(x, y, mat) {
      var t = lv.at(x, y);
      if (t >= 1 && t <= 3) lv.tiles[y * lv.w + x] = mat;
    }

    var peor = lv.salas[lv.salas.length - 1];
    var tipos = ['hanging', 'gurney', 'slumped'];

    for (var i = 0; i < lv.salas.length; i++) {
      var s = lv.salas[i];
      var fuerte = (s === peor) ? 3 : 1;
      for (var k = 0; k < 4 * fuerte; k++) {
        dec(s.x + 1 + rand() * (s.w - 2), s.y + 1 + rand() * (s.h - 2), 1 + ((rand() * 3) | 0));
      }
      for (k = 0; k < fuerte; k++) {
        dec(s.x + 1 + rand() * (s.w - 2), s.y + 1 + rand() * (s.h - 2), D.BODY1 + ((rand() * 3) | 0));
      }
      if (rand() < 0.4 * fuerte) {
        dec(s.x + 1 + rand() * (s.w - 2), s.y + 1 + rand() * (s.h - 2), D.GUTS);
      }
      for (k = 0; k < 2 * fuerte; k++) {
        wall(s.x - 1, s.y + ((rand() * s.h) | 0), s.mat === 3 ? 8 : 7);
        wall(s.x + s.w, s.y + ((rand() * s.h) | 0), s.mat === 3 ? 8 : 7);
      }
      for (k = 0; k < fuerte; k++) {
        var px = s.x + 1 + rand() * (s.w - 2), py = s.y + 1 + rand() * (s.h - 2);
        if (lv.at(px | 0, py | 0) === 0) {
          lv.props.push({ type: tipos[(rand() * 3) | 0], x: px, y: py });
        }
      }
    }

    // reguero de arrastre desde el inicio hasta el matadero: se puede seguir
    var a = lv.salas[0];
    drag(a.cx | 0, a.cy | 0, peor.cx | 0, a.cy | 0);
    drag(peor.cx | 0, a.cy | 0, peor.cx | 0, peor.cy | 0);
    dec(peor.cx, peor.cy, D.POOL);
  }

  function computeLightMasks(lv) {
    lv.lights.forEach(function (L) {
      var m = new Uint8Array(lv.w * lv.h);
      var r = Math.ceil(L.rad) + 1;
      var x0 = Math.max(0, (L.x | 0) - r), x1 = Math.min(lv.w - 1, (L.x | 0) + r);
      var y0 = Math.max(0, (L.y | 0) - r), y1 = Math.min(lv.h - 1, (L.y | 0) + r);
      for (var y = y0; y <= y1; y++) {
        for (var x = x0; x <= x1; x++) {
          var dx = x + 0.5 - L.x, dy = y + 0.5 - L.y;
          if (dx * dx + dy * dy > L.rad * L.rad * 1.2) continue;
          if (lv.at(x, y) !== 0 || lv.los(L.x, L.y, x + 0.5, y + 0.5)) m[y * lv.w + x] = 1;
        }
      }
      L.mask = m;
    });
  }

  // ------------------------------------------------------------ API

  SH.buildLevel = function (opts) {
    opts = opts || {};
    var semilla = ((opts.seed || 12345) >>> 0) || 12345;
    var rand = SH.rng(semilla);
    var idx = (opts.layout !== undefined)
      ? (((opts.layout % PLANOS.length) + PLANOS.length) % PLANOS.length)
      : ((semilla >>> 3) % PLANOS.length);

    var lv = construir(PLANOS[idx], rand);
    garantizarConexion(lv);
    poblar(lv, rand, opts);
    gore(lv, rand);
    computeLightMasks(lv);
    return lv;
  };

  SH.LAYOUTS = PLANOS.map(function (p) { return { id: p.id, nombre: p.nombre }; });

  SH.flowField = function (lv, tx, ty, out, blockClosed) {
    var w = lv.w, h = lv.h, n = w * h;
    var d = (out && out.length === n) ? out : new Int16Array(n);
    d.fill(-1);
    var q = new Int32Array(n), head = 0, tail = 0;
    var si = (ty | 0) * w + (tx | 0);
    if (si < 0 || si >= n) return d;
    d[si] = 0; q[tail++] = si;
    while (head < tail) {
      var ci = q[head++], cx = ci % w, cy = (ci / w) | 0, nd = d[ci] + 1;
      for (var k = 0; k < 4; k++) {
        var nx = cx + (k === 0 ? 1 : k === 1 ? -1 : 0);
        var ny = cy + (k === 2 ? 1 : k === 3 ? -1 : 0);
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        var ni = ny * w + nx;
        if (d[ni] !== -1) continue;
        var t = lv.tiles[ni];
        if (t !== 0 && t !== 4 && t !== 5) continue;
        if (t === 4 || t === 5) {
          var dr = lv.doors[nx + ',' + ny];
          if (dr && (dr.locked || (blockClosed && dr.open < 0.8))) continue;
        }
        d[ni] = nd;
        q[tail++] = ni;
      }
    }
    return d;
  };

})(window.SH);
