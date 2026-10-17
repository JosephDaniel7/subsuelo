// ============================================================================
// MULTIJUGADOR EN PARTIDA
//
// Reparto de autoridad:
//   · Cada jugador manda sobre SÍ MISMO (posición, mirada, linterna). Nadie le
//     corrige: en cooperativo contra la máquina no hay nada que ganar mintiendo.
//   · El ANFITRIÓN manda sobre el mundo: bichos, puertas, objetos, vidas y el
//     final de la misión. Los demás solo pintan lo que él dice.
//
// Todo va cuantizado a enteros y a 10-12 Hz: en plan free el egress se dispara
// si mandas estado completo en coma flotante a 30 Hz.
// ============================================================================
(function (SH) {
  'use strict';

  var TX_SELF = 1 / 12;      // s entre envíos de mi estado
  var TX_WORLD = 1 / 10;     // s entre instantáneas del mundo (solo anfitrión)
  var PEER_TIMEOUT = 6;      // s sin noticias => se le da por desconectado
  var DOWN_SECONDS = 45;     // aguantas derribado antes de gastar una vida
  var REVIVE_SECONDS = 4;    // lo que tarda un compañero en levantarte
  var REVIVE_RANGE = 1.4;
  var EVAC_SECONDS = 60;     // margen para los demás desde que sale el primero

  var MP = {
    DOWN_SECONDS: DOWN_SECONDS,
    REVIVE_SECONDS: REVIVE_SECONDS,
    reviving: null,
    EVAC_SECONDS: EVAC_SECONDS,
    fuera: [],           // slots que ya han salido
    evacT: -1,           // cuenta atrás de evacuación (-1 = aún no empezó)
    penaltyNext: 0,      // vidas que se pierden en la SIGUIENTE misión
    active: false,
    isHost: false,
    peers: {},        // slot -> {x,y,a,tx,ty,ta,crouch,down,flash,name,last}
    lives: 0,
    ended: false
  };

  var st = null, txSelf = 0, txWorld = 0, sprite = null, wired = false, wTick = 0;
  var lucesPeer = [];        // una luz móvil por compañero con la linterna dada

  // ------------------------------------------------------------ sprite
  // Un superviviente visto de lejos: abrigo oscuro, cara pálida y el halo de su
  // linterna. Lo importante es distinguirlo del bicho de un vistazo.
  function buildSprite() {
    var c = document.createElement('canvas');
    c.width = 48; c.height = 72;
    var g = c.getContext('2d');
    var skin = '#c3ab94', coat = '#3a4148', coatHi = '#4d555d';

    g.strokeStyle = '#15181a'; g.lineWidth = 9; g.lineCap = 'round';
    g.beginPath(); g.moveTo(19, 50); g.lineTo(18, 68); g.stroke();
    g.beginPath(); g.moveTo(29, 50); g.lineTo(30, 68); g.stroke();
    g.strokeStyle = '#22262a'; g.lineWidth = 6;
    g.beginPath(); g.moveTo(19, 50); g.lineTo(18, 67); g.stroke();
    g.beginPath(); g.moveTo(29, 50); g.lineTo(30, 67); g.stroke();

    g.fillStyle = '#15181a';
    g.beginPath();
    g.moveTo(11, 24); g.lineTo(37, 24); g.lineTo(35, 54); g.lineTo(13, 54);
    g.closePath(); g.fill();
    g.fillStyle = coat;
    g.beginPath();
    g.moveTo(12.5, 25); g.lineTo(35.5, 25); g.lineTo(33.5, 52.5); g.lineTo(14.5, 52.5);
    g.closePath(); g.fill();
    g.fillStyle = coatHi;
    g.fillRect(14, 25, 8, 27);
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.fillRect(27, 25, 8, 27);

    // brazos: uno sujeta la linterna
    g.strokeStyle = '#15181a'; g.lineWidth = 8;
    g.beginPath(); g.moveTo(13, 29); g.lineTo(8, 44); g.stroke();
    g.beginPath(); g.moveTo(35, 29); g.lineTo(40, 40); g.stroke();
    g.strokeStyle = coat; g.lineWidth = 5.5;
    g.beginPath(); g.moveTo(13, 29); g.lineTo(8, 44); g.stroke();
    g.beginPath(); g.moveTo(35, 29); g.lineTo(40, 40); g.stroke();

    g.fillStyle = '#8d949a';
    g.fillRect(38, 36, 7, 5);
    g.fillStyle = '#ffeec2';
    g.fillRect(44, 37, 3, 3);

    // cabeza
    g.fillStyle = '#15181a';
    g.beginPath(); g.ellipse(24, 16, 9, 10, 0, 0, 7); g.fill();
    g.fillStyle = skin;
    g.beginPath(); g.ellipse(24, 16, 7.5, 8.5, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(40,30,24,0.35)';
    g.beginPath(); g.ellipse(26, 17, 5.5, 7, 0, 0, 7); g.fill();
    g.fillStyle = '#2b2620';
    g.beginPath(); g.ellipse(21, 14, 1.7, 1.9, 0, 0, 7); g.fill();
    g.beginPath(); g.ellipse(27, 14, 1.7, 1.9, 0, 0, 7); g.fill();
    g.fillStyle = '#1d1a16';
    g.beginPath(); g.ellipse(24, 8, 8.5, 4.5, 0, 0, 7); g.fill();

    var d = g.getImageData(0, 0, 48, 72);
    return { w: 48, h: 72, data: new Uint32Array(d.data.buffer), canvas: c };
  }

  // ------------------------------------------------------------ arranque
  MP.begin = function (state) {
    st = state;
    MP.ended = false;
    MP.peers = {};
    txSelf = txWorld = 0;

    MP.active = !!(state.net && SH.Net && SH.Net.room);
    MP.isHost = MP.active ? SH.Net.isHost : true;
    MP.lives = state.lives || 0;
    MP.fuera = [];
    MP.evacT = -1;

    // Los que no llegaron a la salida la última vez se pagan aquí.
    MP.aviso = '';
    if (MP.active && MP.penaltyNext > 0) {
      MP.lives = Math.max(1, MP.lives - MP.penaltyNext);
      // el texto lo recoge newGame: si lo dijera aquí lo pisaría el briefing
      MP.aviso = 'Empezáis con ' + MP.lives + ' vidas: ' + MP.penaltyNext +
                 ' menos por quien no subió.';
      MP.penaltyNext = 0;
    }

    // Una luz móvil por compañero: sus linternas alumbran de verdad, así que
    // quien se quede sin pila puede seguir la luz de otro.
    lucesPeer = [];
    if (MP.active) {
      for (var li = 0; li < 3; li++) {
        var L = { x: -99, y: -99, r: 1.0, g: 0.97, b: 0.88, rad: 7.5, inten: 1.25,
                  on: false, flick: 0, phase: 0, mask: null, k: 0 };
        lucesPeer.push(L);
        state.level.lights.push(L);
      }
    }

    if (!sprite) sprite = buildSprite();
    if (MP.active && !wired) { wire(); wired = true; }

    // estado de caída del jugador local
    st.player.down = false;
    st.player.downT = 0;
    st.player.reviveT = 0;
  };

  MP.leave = function () {
    MP.active = false; MP.peers = {}; st = null;
  };

  // ------------------------------------------------------------ envío
  function q(v, f) { return Math.round(v * f); }

  function sendSelf() {
    var p = st.player;
    SH.Net.send('p', {
      x: q(p.x, 100), y: q(p.y, 100), a: q(p.a, 100),
      s: (p.crouch ? 1 : 0) | (p.down ? 2 : 0) | (p.flashLevel > 0.2 ? 4 : 0) |
         (p.extracted ? 8 : 0),
      h: Math.round(p.hp),
      n: Math.round(p.noise)      // para que el bicho pueda oír a los demás
    });
  }

  // Instantánea del mundo. Solo van los bichos y las puertas que se mueven:
  // los objetos estáticos no se reenvían nunca, solo su evento de recogida.
  function sendWorld() {
    var e = [], i;
    for (i = 0; i < st.enemies.length; i++) {
      var en = st.enemies[i];
      e.push([q(en.x, 100), q(en.y, 100), q(en.a, 100),
              Math.round(en.walk * 10), en.atkAnim > 0 ? 1 : 0]);
    }
    var d = [];
    for (var k in st.level.doors) {
      var dr = st.level.doors[k];
      if (dr.open > 0.01 || dr.target > 0.01) d.push([k, q(dr.open, 100), q(dr.target, 100)]);
    }
    var msg = {
      e: e, d: d,
      t: Math.round(st.timeLeft || 0),
      l: MP.lives,
      pw: st.power ? 1 : 0,
      fu: st.fuses,
      g: st.goalDone || 0,
      sv: Math.round(st.surviveT || 0),
      xo: MP.fuera,
      xt: Math.round(MP.evacT)
    };
    // Los objetos ya cogidos van una vez por segundo, no en cada tic: sirven
    // para que un cliente que perdió un mensaje vuelva a cuadrar.
    if ((++wTick % 10) === 0) {
      var ti = [];
      for (var j = 0; j < st.level.items.length; j++) if (st.level.items[j].taken) ti.push(j);
      msg.ti = ti;
    }
    SH.Net.send('w', msg);
  }

  // ------------------------------------------------------------ recepción
  function wire() {
    SH.Net.on('p', function (m) {
      var pe = MP.peers[m.f];
      if (!pe) {
        pe = MP.peers[m.f] = { x: m.x / 100, y: m.y / 100, a: m.a / 100,
                               tx: 0, ty: 0, ta: 0, name: nameOf(m.f) };
      }
      pe.tx = m.x / 100; pe.ty = m.y / 100; pe.ta = m.a / 100;
      pe.crouch = !!(m.s & 1);
      pe.down = !!(m.s & 2);
      pe.flash = !!(m.s & 4);
      pe.extracted = !!(m.s & 8);
      pe.hp = m.h;
      pe.noise = m.n || 0;
      pe.last = performance.now();
    });

    SH.Net.on('w', function (m) {
      if (MP.isHost || !st) return;      // el anfitrión no se corrige a sí mismo
      applyWorld(m);
    });

    SH.Net.on('ev', function (m) { onEvent(m); });

    // Relevo de anfitrión a mitad de partida.
    SH.Net.on('host', function () {
      var eraHost = MP.isHost;
      MP.isHost = SH.Net.isHost;
      if (!st || eraHost || !MP.isHost) return;

      // Tomo el mando: fijo los bichos en la última posición recibida y los
      // pongo a buscar. Si los dejara en 'idle' se olvidarían de todos justo
      // en el peor momento, y el relevo se notaría como un respiro gratis.
      for (var i = 0; i < st.enemies.length; i++) {
        var e = st.enemies[i];
        if (e.netX !== undefined) { e.x = e.netX; e.y = e.netY; }
        e.state = 'hunt';
        e.alert = 1;
        e.lastX = st.player.x; e.lastY = st.player.y;
        e.field = null; e.fieldT = 0;
      }
      txWorld = 0;   // difunde ya, sin esperar al siguiente tic
      say('Has quedado al mando de la instalación.');
    });
  }

  function nameOf(slot) {
    if (!SH.Net) return 'JUGADOR ' + (slot + 1);
    for (var i = 0; i < SH.Net.roster.length; i++) {
      if (SH.Net.roster[i].slot === slot) return SH.Net.roster[i].name;
    }
    return 'JUGADOR ' + (slot + 1);
  }

  function applyWorld(m) {
    // bichos: se crean o se sobran para cuadrar con lo que dice el anfitrión
    while (st.enemies.length < m.e.length) SH.game.spawnEnemyAt(0, 0);
    while (st.enemies.length > m.e.length) st.enemies.pop();
    for (var i = 0; i < m.e.length; i++) {
      var src = m.e[i], en = st.enemies[i];
      en.netX = src[0] / 100; en.netY = src[1] / 100;
      en.a = src[2] / 100;
      en.walk = src[3] / 10;
      en.atkAnim = src[4] ? 0.3 : 0;
      if (en.x === undefined || Math.hypot(en.netX - en.x, en.netY - en.y) > 4) {
        en.x = en.netX; en.y = en.netY;   // salto grande: teletransporta
      }
    }
    // puertas
    for (i = 0; i < m.d.length; i++) {
      var dr = st.level.doors[m.d[i][0]];
      if (dr) { dr.open = m.d[i][1] / 100; dr.target = m.d[i][2] / 100; }
    }
    st.timeLeft = m.t;
    MP.lives = m.l;
    if (m.pw && !st.power) SH.game.applyPower();
    st.fuses = m.fu;
    if (m.g !== undefined) st.goalDone = m.g;
    if (m.xo) MP.fuera = m.xo;
    if (m.xt !== undefined) MP.evacT = m.xt;
    if (m.sv !== undefined) st.surviveT = m.sv;
    if (m.ti) {
      for (var q = 0; q < m.ti.length; q++) {
        var itq = st.level.items[m.ti[q]];
        if (itq) itq.taken = true;
      }
    }
  }

  // ------------------------------------------------------------ eventos
  MP.emit = function (kind, data) {
    if (!MP.active) return;
    data = data || {}; data.k = kind;
    SH.Net.send('ev', data);
  };

  function onEvent(m) {
    if (!st) return;
    switch (m.k) {
      case 'door':                       // alguien abrió o cerró una puerta
        var dr = st.level.doors[m.d];
        if (dr) { dr.target = m.o; SH.game.doorSound(dr); }
        break;
      case 'pick':                       // alguien cogió un objeto
        var it = st.level.items[m.i];
        var nuevo = it && !it.taken;
        if (nuevo) it.taken = true;
        // Solo el anfitrión suma. Los demás reciben el total en la
        // instantánea del mundo, así dos recogidas a la vez no se pisan.
        if (nuevo && MP.isHost && m.t === 'fuse') st.fuses++;
        break;
      case 'power':
        SH.game.applyPower();
        break;
      case 'goal':                        // nido quemado / herido estabilizado
        var gi = st.level.items[m.i];
        if (gi && !gi.taken) {
          gi.taken = true;
          if (MP.isHost) {
            st.goalDone++;
            if (st.goalDone >= st.goalCount && !st.power) {
              SH.game.applyPower();
              MP.emit('power', {});
            }
          }
        }
        break;
      case 'out':                         // alguien ha llegado a la salida
        if (MP.peers[m.f]) MP.peers[m.f].extracted = true;
        marcarFuera(m.s !== undefined ? m.s : m.f);
        say(nameOf(m.f) + ' está fuera.');
        break;
      case 'hurt':                        // el anfitrión dice que me han dado
        if (m.s === SH.Net.me.slot) {
          SH.game.hurt(m.d, (m.kx || 0) / 100, (m.ky || 0) / 100);
        }
        break;
      case 'down':
        if (MP.peers[m.f]) MP.peers[m.f].down = true;
        say(nameOf(m.f) + ' está en el suelo.');
        break;
      case 'up':
        if (MP.peers[m.f]) MP.peers[m.f].down = false;
        say(nameOf(m.f) + ' vuelve a estar en pie.');
        break;
      case 'life':                       // el anfitrión gastó una vida del equipo
        MP.lives = m.l;
        say('Una vida menos. Quedan ' + m.l + '.');
        break;
      case 'end':
        MP.ended = true;
        if (m.pen !== undefined) MP.penaltyNext = m.pen;
        SH.game.endRun(m.o);
        break;
    }
  }

  function say(t) { if (SH.game && SH.game.say) SH.game.say(t, 4); }

  // ------------------------------------------------------------ bucle
  MP.update = function (dt) {
    if (!MP.active || !st) return;

    // --- interpolación de los compañeros ---
    var now = performance.now();
    for (var k in MP.peers) {
      var pe = MP.peers[k];
      var t = Math.min(1, dt * 12);
      pe.x += (pe.tx - pe.x) * t;
      pe.y += (pe.ty - pe.y) * t;
      pe.a += SH.angDiff(pe.ta, pe.a) * t;
      pe.gone = (now - (pe.last || 0)) / 1000 > PEER_TIMEOUT;
    }

    // --- envíos ---
    txSelf -= dt;
    if (txSelf <= 0) { txSelf = TX_SELF; sendSelf(); }
    if (MP.isHost) {
      txWorld -= dt;
      if (txWorld <= 0) { txWorld = TX_WORLD; sendWorld(); }
    }

    // cuenta atrás de evacuación (solo la lleva el anfitrión)
    if (MP.isHost && MP.evacT > 0 && !MP.ended) {
      MP.evacT -= dt;
      if (MP.evacT <= 0) { MP.evacT = 0; cerrarEvac(); }
    }

    lucesDeCompaneros();
    updateDown(dt);
  };

  // La linterna de un compañero se ve como una luz por delante de él. Solo se
  // enciende si hay línea de visión: la luz no atraviesa muros.
  function lucesDeCompaneros() {
    if (!lucesPeer.length || !st) return;
    var lv = st.level, p = st.player, i = 0;
    for (var k in MP.peers) {
      if (i >= lucesPeer.length) break;
      var pe = MP.peers[k], L = lucesPeer[i++];
      if (pe.gone || pe.extracted || !pe.flash) { L.on = false; continue; }
      L.x = pe.x + Math.cos(pe.a) * 1.6;
      L.y = pe.y + Math.sin(pe.a) * 1.6;
      L.on = lv.los(L.x, L.y, p.x, p.y);
    }
    for (; i < lucesPeer.length; i++) lucesPeer[i].on = false;
  }

  // ------------------------------------------------------------ evacuación
  //
  // Llegar a la salida no acaba la misión: te pone a salvo y arranca la cuenta
  // atrás para el resto. Quien no suba a tiempo le cuesta una vida al equipo,
  // pero en la misión SIGUIENTE, no en esta.
  MP.extract = function () {
    var p = st.player;
    if (p.extracted) return;
    p.extracted = true;
    MP.emit('out', { s: SH.Net.me.slot });
    marcarFuera(SH.Net.me.slot);
    say('Estás fuera. Aguanta a que suban los demás.');
  };

  function marcarFuera(slot) {
    if (MP.fuera.indexOf(slot) < 0) MP.fuera.push(slot);
    if (!MP.isHost) return;
    if (MP.evacT < 0) MP.evacT = EVAC_SECONDS;   // la arranca el primero
    comprobarEvac();
  }

  // ¿cuántos siguen en la partida con señal? (yo + compañeros no perdidos)
  function enPartida() {
    var n = 1;
    for (var k in MP.peers) if (!MP.peers[k].gone) n++;
    return n;
  }

  function comprobarEvac() {
    if (!MP.isHost || MP.ended) return;
    if (MP.fuera.length >= enPartida()) cerrarEvac();
  }

  function cerrarEvac() {
    if (MP.ended) return;
    MP.ended = true;
    var faltan = Math.max(0, enPartida() - MP.fuera.length);
    MP.penaltyNext = faltan;
    MP.emit('end', { o: 'win', pen: faltan });
    if (faltan > 0) say(faltan + ' no subieron. Esa cuenta se paga en la siguiente.');
    SH.game.endRun('win');
  }

  // ------------------------------------------------------------ derribo
  // Al llegar a cero no mueres: caes. Un compañero puede levantarte; si no
  // llega nadie, el equipo gasta una vida y reapareces en el vestíbulo.
  MP.goDown = function () {
    var p = st.player;
    if (p.down) return;
    p.down = true;
    p.downT = DOWN_SECONDS;
    p.hp = 0;
    p.reviveT = 0;
    MP.emit('down', {});
    say('Estás en el suelo. Aguanta.');
  };

  function updateDown(dt) {
    var p = st.player;
    if (p.extracted) { MP.reviving = null; return; }   // ya estás arriba

    // ¿me está levantando alguien? lo decide quien reanima, yo solo obedezco
    if (p.down) {
      p.downT -= dt;
      if (p.downT <= 0) {
        p.down = false;
        loseLife();
      }
      return;
    }

    // ¿estoy levantando a alguien?
    var target = null, best = REVIVE_RANGE;
    for (var k in MP.peers) {
      var pe = MP.peers[k];
      if (!pe.down || pe.gone) continue;
      var d = Math.hypot(pe.x - p.x, pe.y - p.y);
      if (d < best) { best = d; target = pe; }
    }
    if (target && SH.game.holdingUse()) {
      p.reviveT += dt;
      if (p.reviveT >= REVIVE_SECONDS) {
        p.reviveT = 0;
        target.down = false;
        MP.emit('up', { s: +Object.keys(MP.peers).find(function (kk) { return MP.peers[kk] === target; }) });
        say('Has levantado a ' + target.name + '.');
      }
    } else {
      p.reviveT = Math.max(0, p.reviveT - dt * 2);
    }
    MP.reviving = target ? { name: target.name, t: p.reviveT / REVIVE_SECONDS } : null;
  }

  function loseLife() {
    var p = st.player;
    if (MP.isHost) {
      MP.lives = Math.max(0, MP.lives - 1);
      MP.emit('life', { l: MP.lives });
      if (MP.lives <= 0) { MP.emit('end', { o: 'wipe' }); SH.game.endRun('wipe'); return; }
    }
    // reaparece en el vestíbulo con lo justo
    p.x = st.level.start.x; p.y = st.level.start.y; p.a = st.level.start.a;
    p.hp = 55; p.bat = Math.max(p.bat, 25);
    say('Te han sacado a rastras. Vuelves a empezar desde el vestíbulo.');
  }

  // ------------------------------------------------------------ sprites
  MP.addSprites = function (sp) {
    if (!MP.active || !sprite) return;
    for (var k in MP.peers) {
      var pe = MP.peers[k];
      if (pe.gone || pe.extracted) continue;   // los que ya salieron no están
      var h = pe.down ? 0.30 : (pe.crouch ? 0.62 : 0.88);
      sp.push({
        x: pe.x, y: pe.y, z: 0, w: h * 48 / 72, h: h, tex: sprite,
        emis: pe.down ? 0.05 : (pe.flash ? 0.30 : 0.12), emisG: 0.95, emisB: 0.8
      });
    }
  };

  MP.peerCount = function () {
    var n = 0;
    for (var k in MP.peers) if (!MP.peers[k].gone) n++;
    return n;
  };

  SH.MP = MP;

})(window.SH);
