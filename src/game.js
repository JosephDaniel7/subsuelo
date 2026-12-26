(function (SH) {
  'use strict';

  var R, A, st = null, keys = {};
  var cfg = { sens: 1.0, res: 1, vol: 85, inv: false, diff: 3 }; // diff 3 = aleatoria
  var RES = [[320, 180], [480, 270], [640, 360]];
  var el = {};
  var lastT = 0, mode = 'menu', panelReturn = 'menu', menuIdx = 0;

  // pantalla asociada a cada modo (las que no aparecen no tienen overlay)
  var SCREENS = {
    menu: 'menu', pause: 'pause', config: 'panelConfig', controls: 'panelControls',
    quit: 'panelQuit', bye: 'panelBye', dead: 'dead', win: 'win', note: 'noteBox',
    name: 'panelName', coop: 'panelCoop', join: 'panelJoin', lobby: 'panelLobby',
    campaign: 'panelCampaign'
  };

  // ---------------------------------------------------------------- init

  function $(id) { return document.getElementById(id); }

  function init() {
    ['screen', 'hud', 'menu', 'pause', 'dead', 'win', 'noteBox', 'noteText',
     'panelConfig', 'panelControls', 'panelQuit', 'panelBye',
     'panelName', 'panelCoop', 'panelJoin', 'panelLobby', 'panelCampaign',
     'hpBar', 'batBar', 'stamBar', 'fuseN', 'fuseLbl', 'medN', 'prompt', 'objective',
     'batWarn', 'timeOut', 'winTime', 'resLabel', 'sensLabel', 'volLabel',
     'invLabel', 'diffLabel', 'revealD', 'revealW',
     'coopHud', 'livesDots', 'timeRow', 'timeLbl', 'timeLeft', 'squad',
     'reviveBox', 'reviveTxt', 'reviveBar',
     'crosshair', 'deadFace', 'flashIcon'].forEach(function (id) { el[id] = $(id); });

    // El móvil mueve muchos menos píxeles: se arranca a 320x180.
    if (SH.touch && SH.touch.enabled) cfg.res = 0;

    R = new SH.Renderer(el.screen);
    A = new SH.Audio();

    el.deadFace.src = R.art.creature[8].canvas.toDataURL();

    applyRes();
    refreshLabels();
    window.addEventListener('resize', layout);
    layout();

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', function (e) { keys[e.code] = false; });
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mousedown', function (e) {
      A.init();
      if (mode === 'play' && e.button === 2) { st.player.focus = true; }
    });
    document.addEventListener('mouseup', function (e) {
      if (e.button === 2 && st) st.player.focus = false;
    });
    document.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    // Las notas se cierran tocándolas. En el móvil no hay teclas, y el overlay
    // táctil se oculta mientras lees, así que sin esto te quedabas atrapado.
    el.noteBox.addEventListener('click', function () {
      if (mode === 'note') { setMode('play'); grabPointer(); }
    });

    document.addEventListener('pointerlockchange', function () {
      if (SH.touch && SH.touch.enabled) return;
      if (!document.pointerLockElement && mode === 'play') setMode('pause');
    });

    // Delegación: un único manejador para todos los botones de todos los menús
    document.addEventListener('click', function (e) {
      var opt = e.target.closest ? e.target.closest('[data-opt]') : null;
      if (opt) { adjust(opt.dataset.opt, +opt.dataset.d); return; }
      var act = e.target.closest ? e.target.closest('[data-act]') : null;
      if (act) doAction(act.dataset.act);
    });
    // el cursor también mueve la selección, para que teclado y ratón no se peleen
    document.addEventListener('mouseover', function (e) {
      var mi = e.target.closest ? e.target.closest('.mi') : null;
      if (!mi) return;
      var items = menuItems();
      for (var i = 0; i < items.length; i++) if (items[i] === mi) select(i);
    });

    setMode('menu');
    requestAnimationFrame(frame);
  }

  function applyRes() {
    R.setSize(RES[cfg.res][0], RES[cfg.res][1]);
    layout();
  }

  function refreshLabels() {
    el.resLabel.textContent = RES[cfg.res][0] + 'x' + RES[cfg.res][1];
    el.sensLabel.textContent = cfg.sens.toFixed(1);
    el.volLabel.textContent = cfg.vol + '%';
    el.invLabel.textContent = cfg.inv ? 'SÍ' : 'NO';
    el.diffLabel.textContent = SH.Bestiary.tiersName[cfg.diff];
  }

  function adjust(opt, d) {
    if (opt === 'diff') cfg.diff = (cfg.diff + d + 4) % 4;
    else if (opt === 'res') { cfg.res = SH.clamp(cfg.res + d, 0, RES.length - 1) | 0; applyRes(); }
    else if (opt === 'sens') cfg.sens = Math.round(SH.clamp(cfg.sens + d * 0.1, 0.3, 3) * 10) / 10;
    else if (opt === 'vol') { cfg.vol = SH.clamp(cfg.vol + d * 5, 0, 100) | 0; A.setVolume(cfg.vol / 100); }
    else if (opt === 'inv') cfg.inv = !cfg.inv;
    refreshLabels();
    A.click();
  }

  // ---- navegación de menús ----

  // en configuración las filas de opciones también se navegan con el teclado.
  // Los botones apagados se saltan: que el cursor se pose en uno muerto hace
  // pensar que el menú está roto.
  function menuItems() {
    var host = el[SCREENS[mode]];
    if (!host) return [];
    return host.querySelectorAll(mode === 'config'
      ? '.opt, .mi:not(:disabled)'
      : '.mi:not(:disabled)');
  }

  function select(i) {
    var items = menuItems();
    if (!items.length) return;
    menuIdx = (i + items.length) % items.length;
    for (var k = 0; k < items.length; k++) items[k].classList.toggle('sel', k === menuIdx);
  }

  function move(d) {
    if (!menuItems().length) return;
    select(menuIdx + d);
    A.click();
  }

  function doAction(act) {
    A.init(); A.resume();
    switch (act) {
      case 'play': start(); break;
      case 'resume': lock(); break;
      case 'config': panelReturn = mode; setMode('config'); break;
      case 'controls': panelReturn = mode; setMode('controls'); break;
      case 'quit': panelReturn = mode; setMode('quit'); break;
      case 'quitYes':
        // el navegador solo deja cerrar pestañas que abrió un script
        try { window.close(); } catch (e) {}
        setMode('bye');
        break;
      case 'tomenu': st = null; setMode('menu'); break;
      case 'coop':
        panelReturn = 'menu';
        if (SH.Lobby) SH.Lobby.open();
        break;
      case 'back':
        // desde las pantallas del cooperativo se retrocede en cadena
        if (mode === 'name') { setMode(SH.Net && SH.Net.online ? 'coop' : 'menu'); break; }
        if (mode === 'join') { setMode('coop'); break; }
        if (mode === 'coop') { setMode('menu'); break; }
        if (mode === 'campaign') { SH.Campaign && SH.Campaign.salir(); setMode('menu'); break; }
        setMode(panelReturn === 'bye' ? 'menu' : (panelReturn || 'menu'));
        break;
      default:
        if (SH.Campaign && SH.Campaign.action(act)) break;
        if (SH.Lobby && SH.Lobby.action(act)) break;
    }
  }

  // Puente para los controles táctiles: mismas rutas que el teclado y el ratón,
  // para que no haya dos caminos distintos que mantener.
  SH.input = {
    press: function (code) { onKeyDown({ code: code, preventDefault: function () {} }); },
    release: function (code) { keys[code] = false; },
    setKey: function (code, down) { keys[code] = !!down; },
    tap: function (code) {
      onKeyDown({ code: code, preventDefault: function () {} });
      keys[code] = false;
    },
    look: function (dx, dy) {
      if (mode !== 'play' || !st) return;
      var p = st.player;
      p.a += dx * 0.0042 * cfg.sens;
      if (p.a > Math.PI) p.a -= Math.PI * 2;
      if (p.a < -Math.PI) p.a += Math.PI * 2;
      p.pitchN = SH.clamp(p.pitchN - dy * 0.0030 * cfg.sens * (cfg.inv ? -1 : 1), -0.38, 0.38);
    },
    focus: function (on) { if (st) st.player.focus = !!on; }
  };

  // Puente para lobby.js: no toca el estado interno, solo pide pantallas y
  // arranca misiones.
  SH.ui = {
    setMode: function (m) { setMode(m); },
    mode: function () { return mode; },
    startMission: function (mission, seed) {
      A.init(); A.resume();
      newGame({ mission: mission, seed: seed, net: !!(SH.Net && SH.Net.room) });
      setMode('play');
      grabPointer();
    }
  };

  function layout() {
    var w = window.innerWidth, h = window.innerHeight;
    var ar = R.W / R.H;
    var cw = w, ch = w / ar;
    if (ch > h) { ch = h; cw = h * ar; }
    el.screen.style.width = Math.round(cw) + 'px';
    el.screen.style.height = Math.round(ch) + 'px';
  }

  function lock() {
    grabPointer();
    setMode('play');
  }

  // En el móvil no existe el bloqueo de puntero: se pide pantalla completa.
  function grabPointer() {
    if (SH.touch && SH.touch.enabled) { SH.touch.goFullscreen(); return; }
    el.screen.requestPointerLock();
  }

  function setMode(m) {
    mode = m;
    // las pantallas de fin cambian de botones según el modo en curso
    var enSala = !!(SH.Net && SH.Net.room);
    document.body.classList.toggle('in-room', enSala);
    document.body.classList.toggle('in-campaign',
      !enSala && !!(SH.Campaign && SH.Campaign.active));
    for (var k in SCREENS) {
      var node = el[SCREENS[k]];
      if (node) node.style.display = (k === m) ? 'flex' : 'none';
    }
    el.hud.style.display = (m === 'play' || m === 'note') ? 'block' : 'none';
    if (SH.touch && SH.touch.enabled) SH.touch.setActive(m === 'play');
    if (m !== 'play' && document.pointerLockElement) document.exitPointerLock();
    menuIdx = 0;
    select(0);
  }

  function start() {
    A.init(); A.resume();
    if (SH.Campaign) SH.Campaign.salir();
    newGame();
    setMode('play');
    grabPointer();
  }

  // ---------------------------------------------------------------- estado

  function newGame(opts) {
    opts = opts || {};
    var mission = opts.mission || null;
    var mods = (mission && mission.modifiers) || {};

    // Cada misión trae su propio plano, y la semilla de la sala decide el
    // reparto. Los cuatro jugadores generan exactamente el mismo mapa.
    var lv = SH.buildLevel({
      fuses: mission ? mission.fuses : 4,
      noMedkits: !!mods.no_medkits,
      seed: opts.seed || (mission ? (mission.order_index * 7919 + 13) : (Math.random() * 1e9 | 0)),
      layout: mission ? (mission.order_index - 1) : undefined,
      objective: mission ? (mission.objective || 'fusibles') : 'fusibles'
    });

    // Qué baja contigo esta noche. No se te dice: lo averiguas por cómo suena.
    var B = (mission && mission.beast_id)
      ? SH.Bestiary.byId(mission.beast_id)
      : SH.Bestiary.pick(mission ? mission.beast_tier : cfg.diff);
    if (!B._frames) B._frames = B.build();

    st = {
      beast: B,
      mission: mission,
      objective: lv.objective,
      goalCount: lv.goalCount,
      goalDone: 0,
      surviveT: 0,
      fusesNeeded: lv.fuseCount,
      lives: mission ? mission.team_lives : 0,
      timeLeft: 0,
      net: !!opts.net,
      level: lv,
      player: {
        x: lv.start.x, y: lv.start.y, a: lv.start.a,
        pitchN: 0, pitch: 0, eyeZ: 0.55, eyeBase: 0.55,
        hp: 100, stam: 100, stamLock: 0, bat: 100,
        flashOn: true, flashLevel: 1, focus: false,
        crouch: false, bobT: 0, bobStep: 0, noise: 0,
        vx: 0, vy: 0, healT: 0, breathT: 2, extracted: false
      },
      meds: 0, fuses: 0, installed: 0, power: false,
      enemies: [], sprites: [],
      time: 0, elapsed: 0,
      msg: '', msgT: 0,
      // capa 0 = sangre permanente al estar malherido; 1 y 2 = impactos recientes
      blood: [{ tex: 2, a: 0 }, { tex: 0, a: 0 }, { tex: 1, a: 0 }],
      bloodSlot: 1,
      hurtFlash: 0, staticAmt: 0, fade: 1,
      heartT: 0, growlT: 2, fieldT: 0,
      dead: false, deadT: 0, won: false,
      tension: 0, dynLights: []
    };

    // En 'aguantar' el reloj no te mata: cuando llega a cero se abre la salida.
    var lim = (mission && mission.time_limit_s) ? mission.time_limit_s : 0;
    if (st.objective === 'aguantar') st.surviveT = lim || 300;
    else st.timeLeft = lim;

    if (mods.battery_start !== undefined) st.player.bat = mods.battery_start;

    var startCount = mission ? mission.beast_count : B.behavior.count;
    for (var i = 0; i < startCount; i++) spawnEnemy(i % lv.spawns.length);

    // los que arden se traen su propia luz: la ves llegar por el pasillo
    if (B.behavior.glows) {
      for (i = 0; i < B.behavior.maxCount; i++) {
        var L = { x: -99, y: -99, r: 1.0, g: 0.44, b: 0.16, rad: 9, inten: 1.7,
                  on: false, flick: 0.28, phase: i * 3.1, mask: null, k: 0.6 };
        st.dynLights.push(L);
        lv.lights.push(L);
      }
    }

    el.deadFace.src = B._frames[8].canvas.toDataURL();
    el.revealD.innerHTML = ''; el.revealW.innerHTML = '';

    if (SH.MP) SH.MP.begin(st);

    if (mission) {
      var extra = (SH.MP && SH.MP.aviso) ? ' ' + SH.MP.aviso : '';
      say(mission.name + ' — ' + mission.briefing + extra, 9);
    } else {
      say('Instalación 7 — nivel -2. Encuentra los ' + st.fusesNeeded +
          ' fusibles y restaura la corriente.', 7);
    }
  }

  function revealBeast(node) {
    var B = st.beast;
    node.innerHTML = 'ESTA NOCHE BAJASTE CON <b>' + B.name + '</b>' +
                     '<span>' + B.tag + '</span>';
  }

  function spawnEnemy(i) {
    var s = st.level.spawns[i];
    st.enemies.push({
      x: s.x, y: s.y, a: 0, state: 'idle',
      tx: s.x, ty: s.y, homeX: s.x, homeY: s.y,
      field: null, fieldT: 0, fieldTx: -1, fieldTy: -1,
      speed: 1.0, atkCd: 0, stun: 0, stunAcc: 0, breakT: 0, breakDoor: null,
      walk: 0, lastWalk: 0, stepN: 0, rattleT: 3 + Math.random() * 3,
      alert: 0, seeT: 0, growlT: 1 + Math.random() * 3, atkAnim: 0,
      decoyT: 8 + Math.random() * 10, frozen: false,
      lastX: s.x, lastY: s.y
    });
  }

  function say(t, dur) {
    st.msg = t; st.msgT = dur || 5;
    el.objective.textContent = t;
    el.objective.style.opacity = '1';
  }

  // ---------------------------------------------------------------- input

  function onKeyDown(e) {
    keys[e.code] = true;

    if (e.code === 'Escape') {
      if (mode === 'play') setMode('pause');
      else if (mode === 'note') { setMode('play'); grabPointer(); }
      else if (mode === 'config' || mode === 'controls' || mode === 'quit') doAction('back');
      else if (mode === 'pause') lock();
      return;
    }
    if (mode === 'note' && (e.code === 'KeyE' || e.code === 'Enter')) {
      setMode('play'); grabPointer(); return;
    }

    // menús: flechas para moverse, izquierda/derecha para ajustar, enter para elegir
    if (mode !== 'play' && mode !== 'note') {
      if (e.code === 'ArrowDown' || e.code === 'KeyS' || e.code === 'Tab') { e.preventDefault(); move(1); return; }
      if (e.code === 'ArrowUp' || e.code === 'KeyW') { e.preventDefault(); move(-1); return; }
      if (mode === 'config' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) {
        var row = menuItems()[menuIdx];
        var ob = row && row.querySelector ? row.querySelector('[data-opt]') : null;
        if (ob) adjust(ob.dataset.opt, e.code === 'ArrowRight' ? 1 : -1);
        return;
      }
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        var items = menuItems();
        var cur = items[menuIdx];
        if (!cur) return;
        if (cur.classList.contains('opt')) {
          var b2 = cur.querySelector('[data-opt][data-d="1"]');
          if (b2) adjust(b2.dataset.opt, 1);
        } else cur.click();
        return;
      }
      if ((mode === 'dead' || mode === 'win') && e.code === 'KeyR') { start(); return; }
      return;
    }
    if (mode !== 'play') return;

    if (e.code === 'KeyF') {
      var p = st.player;
      if (p.bat > 0) { p.flashOn = !p.flashOn; A.click(); }
      else A.click();
    }
    if (e.code === 'KeyE') interact();
    if (e.code === 'KeyQ') useMed();
    if (e.code === 'Tab') e.preventDefault();
  }

  function onMouseMove(e) {
    if (mode !== 'play' || !document.pointerLockElement) return;
    var p = st.player;
    p.a += e.movementX * 0.0022 * cfg.sens;
    if (p.a > Math.PI) p.a -= Math.PI * 2;
    if (p.a < -Math.PI) p.a += Math.PI * 2;
    p.pitchN = SH.clamp(p.pitchN - e.movementY * 0.0016 * cfg.sens * (cfg.inv ? -1 : 1), -0.38, 0.38);
  }

  // ---------------------------------------------------------------- acciones

  function lookTarget() {
    var p = st.player, lv = st.level;
    var dx = Math.cos(p.a), dy = Math.sin(p.a);

    // objeto cercano al frente
    var best = null, bestD = 1.6;
    for (var i = 0; i < lv.items.length; i++) {
      var it = lv.items[i];
      if (it.taken) continue;
      var ex = it.x - p.x, ey = it.y - p.y;
      var d = Math.sqrt(ex * ex + ey * ey);
      if (d > bestD) continue;
      if (d > 0.4 && (ex * dx + ey * dy) / d < 0.25) continue;
      best = { kind: 'item', item: it, d: d }; bestD = d;
    }
    if (best) return best;

    // pared / puerta enfrente
    for (var t = 0.4; t <= 1.7; t += 0.25) {
      var cx = (p.x + dx * t) | 0, cy = (p.y + dy * t) | 0;
      var tile = lv.at(cx, cy);
      if (tile === 4 || tile === 5) return { kind: 'door', door: lv.door(cx, cy) };
      if (tile === 6) return { kind: 'breaker' };
      if (tile !== 0) return null;
    }
    return null;
  }

  function interact() {
    var tgt = lookTarget();
    if (!tgt) return;
    var p = st.player, lv = st.level;

    if (tgt.kind === 'item') {
      var it = tgt.item;
      if (it.type === 'nido' || it.type === 'herido') {
        say(it.type === 'nido' ? 'Mantén [E] para quemarlo.'
                               : 'Mantén [E] para estabilizarlo.', 2);
        return;
      }
      if (it.type === 'note') {
        el.noteText.textContent = it.text;
        setMode('note');
        A.pickup();
        return;
      }
      it.taken = true;
      A.pickup();
      // El recuento de fusibles lo lleva SOLO el anfitrión: si cada uno manda
      // su total, dos recogidas simultáneas se pisan y se pierde un fusible.
      if (SH.MP && SH.MP.active) {
        SH.MP.emit('pick', { i: lv.items.indexOf(it), t: it.type });
      }
      if (it.type === 'fuse') {
        if (!SH.MP || !SH.MP.active || SH.MP.isHost) st.fuses++;
        say('Fusible ' + st.fuses + '/' + st.fusesNeeded +
          (st.fuses >= st.fusesNeeded ? ' — al cuadro C-7, sala de generadores.' : ''), 5);
        if (st.fuses === 2 && st.enemies.length < st.beast.behavior.maxCount) {
          spawnEnemy(st.enemies.length % lv.spawns.length);
          if (!st.beast.behavior.silent) A.scream(0.35);
        }
      } else if (it.type === 'battery') {
        p.bat = Math.min(100, p.bat + 45);
        say('Pila de repuesto (+45%)', 3);
      } else if (it.type === 'med') {
        st.meds++;
        say('Botiquín — pulsa Q para usarlo', 3.5);
      }
      return;
    }

    if (tgt.kind === 'door') {
      var d = tgt.door;
      if (!d) return;
      if (d.exit && d.locked) { say('Cerradura eléctrica. Sin corriente no cede.', 3); A.click(); return; }
      if (d.broken && d.open > 0.9) { say('La puerta está reventada.', 2); return; }
      if (d.target > 0.5) {
        // No se cierra si hay ALGUIEN en el hueco: antes solo miraba a los
        // bichos y podías encerrarte a ti mismo dentro del marco.
        var dcx = d.x + 0.5, dcy = d.y + 0.5;
        function enElHueco(ox, oy) {
          return Math.abs(ox - dcx) < 0.85 && Math.abs(oy - dcy) < 0.85;
        }
        var blocked = enElHueco(p.x, p.y);
        for (var i = 0; i < st.enemies.length && !blocked; i++) {
          if (enElHueco(st.enemies[i].x, st.enemies[i].y)) blocked = true;
        }
        if (!blocked && SH.MP && SH.MP.active) {
          for (var pk in SH.MP.peers) {
            var pe = SH.MP.peers[pk];
            if (!pe.gone && enElHueco(pe.x, pe.y)) { blocked = true; break; }
          }
        }
        if (blocked) { say('Hay alguien en el hueco.', 2); A.click(); return; }
        d.target = 0; A.doorMove(0.9);
        noise(7);
      } else {
        d.target = 1; A.doorMove(0.8);
        noise(6);
      }
      if (SH.MP && SH.MP.active) SH.MP.emit('door', { d: d.x + ',' + d.y, o: d.target });
      return;
    }

    if (tgt.kind === 'breaker') {
      if (st.power) { say('La corriente ya está restablecida.', 2.5); return; }
      if (st.objective !== 'fusibles') {
        say('El cuadro está bien. El problema de esta noche es otro.', 3); A.click(); return;
      }
      if (st.fuses < st.fusesNeeded) {
        say('Faltan ' + (st.fusesNeeded - st.fuses) + ' fusibles.', 3); A.click(); return;
      }
      applyPower();
      if (SH.MP && SH.MP.active) SH.MP.emit('power', {});
      noise(20);
    }
  }

  // Restaurar la corriente. Vive aparte porque en cooperativo lo dispara
  // también el aviso de otro jugador, no solo tu propia interacción.
  function applyPower() {
    if (st.power) return;
    st.installed = 4; st.fuses = 0; st.power = true;
    st.level.lights.forEach(function (L) { L.on = true; });
    (st.level.exitDoors || []).forEach(function (k) {
      var ex = st.level.doors[k];
      if (ex) ex.locked = false;
    });
    A.power();
    say('Corriente restablecida. La salida del pasillo este está abierta. Corre.', 8);
    if (!SH.MP || !SH.MP.active || SH.MP.isHost) {
      if (st.enemies.length < st.beast.behavior.maxCount) {
        spawnEnemy(st.enemies.length % st.level.spawns.length);
      }
    }
    st.enemies.forEach(function (e) { e.speed = 1.18; });
  }

  // Nidos y heridos no se recogen: hay que aguantar sobre ellos. Te deja
  // quieto y expuesto, que es justo la gracia.
  var HOLD_SEG = { nido: 4.0, herido: 3.0 };

  function actualizarObjetivo(dt) {
    var p = st.player, lv = st.level;
    st.holding = null;
    if (p.down || st.dead || st.won) return;

    var tgt = lookTarget();
    var it = (tgt && tgt.kind === 'item') ? tgt.item : null;
    var seg = it ? HOLD_SEG[it.type] : 0;
    if (!it || !seg) {
      // se pierde el progreso si te apartas, pero no de golpe
      for (var i = 0; i < lv.items.length; i++) {
        if (lv.items[i].prog > 0) lv.items[i].prog = Math.max(0, lv.items[i].prog - dt * 1.5);
      }
      return;
    }

    if (!keys.KeyE) {
      it.prog = Math.max(0, it.prog - dt * 1.5);
      st.holding = { type: it.type, t: it.prog / seg };
      return;
    }

    it.prog += dt;
    noise(it.type === 'nido' ? 6 : 3);      // hacer esto se oye
    st.holding = { type: it.type, t: Math.min(1, it.prog / seg) };
    if (it.prog >= seg) {
      it.taken = true;
      completarObjetivo(lv.items.indexOf(it), it.type);
      if (SH.MP && SH.MP.active) SH.MP.emit('goal', { i: lv.items.indexOf(it), t: it.type });
    }
  }

  // Suma uno al objetivo y, si ya están todos, abre la salida.
  function completarObjetivo(idx, tipo) {
    if (!SH.MP || !SH.MP.active || SH.MP.isHost) st.goalDone++;
    A.pickup();
    if (tipo === 'nido') { A.slam(0.5); say('Nido quemado.', 2); }
    else say('Estabilizado. Aguantará hasta que salgáis.', 2.5);
    if ((!SH.MP || !SH.MP.active || SH.MP.isHost) && st.goalDone >= st.goalCount) {
      applyPower();
      if (SH.MP && SH.MP.active) SH.MP.emit('power', {});
    }
  }
  SH.gameCompletarObjetivo = completarObjetivo;

  function useMed() {
    var p = st.player;
    // Sin aviso parecía que el botón no hacía nada; ahora siempre contesta.
    if (p.healT > 0) return;
    if (st.meds <= 0) { say('No llevas botiquines.', 2); A.click(); return; }
    if (p.hp >= 100) { say('Estás entero. No lo gastes.', 2); A.click(); return; }
    st.meds--; p.healT = 1.6;
    say('Curándote…', 2);
  }

  function noise(r) { st.player.noise = Math.max(st.player.noise, r); }

  // Salpicadura en la lente al recibir un golpe
  function splashLens() {
    var s = st.blood[st.bloodSlot];
    s.tex = (Math.random() * 3) | 0;
    s.a = 0.85;
    st.bloodSlot = st.bloodSlot === 1 ? 2 : 1;
  }

  // Tu propia sangre queda en el suelo donde te alcanzan
  function bleedOnFloor() {
    var lv = st.level, p = st.player;
    var cx = p.x | 0, cy = p.y | 0;
    var i = cy * lv.w + cx;
    if (lv.tiles[i] === 0 && !lv.decals[i]) {
      lv.decals[i] = Math.random() < 0.55 ? SH.DECAL.SPLAT : SH.DECAL.POOL2;
    }
  }

  // ---------------------------------------------------------------- update

  function collide(nx, ny, r, lv) {
    var o = [[-r, -r], [r, -r], [-r, r], [r, r], [0, -r], [0, r], [-r, 0], [r, 0]];
    for (var i = 0; i < o.length; i++)
      if (lv.solid(nx + o[i][0], ny + o[i][1])) return true;
    return false;
  }

  // Busca en espiral el punto libre más cercano y te coloca ahí.
  function desatascar(p, lv) {
    for (var r = 0.35; r <= 2.2; r += 0.35) {
      for (var k = 0; k < 12; k++) {
        var a = k / 12 * Math.PI * 2;
        var nx = p.x + Math.cos(a) * r, ny = p.y + Math.sin(a) * r;
        if (!lv.solid(nx, ny) && !collide(nx, ny, 0.22, lv)) {
          p.x = nx; p.y = ny;
          return true;
        }
      }
    }
    return false;
  }

  function updatePlayer(dt) {
    var p = st.player, lv = st.level;

    if (p.healT > 0) {
      p.healT -= dt;
      p.hp = Math.min(100, p.hp + 40 * dt / 1.6);
    }

    var fwd = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
    var strafe = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
    // el joystick del móvil es analógico: se suma como eje, no como tecla
    var touchSprint = false;
    if (SH.touch && SH.touch.enabled && SH.touch.active) {
      fwd += -SH.touch.axis.y;
      strafe += SH.touch.axis.x;
      touchSprint = SH.touch.sprint;
    }
    p.crouch = !!(keys.ControlLeft || keys.ControlRight || keys.KeyC);

    var moving = (Math.abs(fwd) > 0.03 || Math.abs(strafe) > 0.03);
    var wantSprint = (!!keys.ShiftLeft || touchSprint) && fwd > 0.3 &&
                     !p.crouch && p.stam > 1 && p.healT <= 0;
    var speed = p.crouch ? 1.25 : (wantSprint ? 4.3 : 2.5);
    if (p.healT > 0) speed *= 0.45;
    if (p.down) { speed = 0.55; wantSprint = false; }   // te arrastras

    if (wantSprint) { p.stam -= 18 * dt; p.stamLock = 0.9; }
    else {
      p.stamLock -= dt;
      if (p.stamLock <= 0) p.stam += 15 * dt;
    }
    p.stam = SH.clamp(p.stam, 0, 100);

    var dx = Math.cos(p.a), dy = Math.sin(p.a);
    var rx = -dy, ry = dx;
    var mx = dx * fwd + rx * strafe, my = dy * fwd + ry * strafe;
    var ml = Math.hypot(mx, my);
    if (ml > 0.001) { mx /= ml; my /= ml; } else { mx = my = 0; }

    var vx = mx * speed, vy = my * speed;
    var rad = 0.22;

    // Si acabas dentro de una casilla sólida (otro jugador te cierra la puerta
    // encima, o el bicho te empuja al marco) te sacamos al hueco más cercano.
    if (lv.solid(p.x, p.y)) desatascar(p, lv);
    if (!collide(p.x + vx * dt, p.y, rad, lv)) p.x += vx * dt;
    if (!collide(p.x, p.y + vy * dt, rad, lv)) p.y += vy * dt;

    // balanceo y pasos
    if (moving && ml > 0.001) {
      var prev = Math.sin(p.bobT);
      p.bobT += dt * speed * 3.4;
      if (prev <= 0 && Math.sin(p.bobT) > 0) {
        A.step(p.crouch ? 0.35 : (wantSprint ? 1.0 : 0.6), p.crouch, wantSprint);
        noise(p.crouch ? 2.0 : (wantSprint ? 9.5 : 5.0));
      }
    } else p.bobT += dt * 1.2;

    // --- objetivos que se resuelven manteniendo pulsado ---
    actualizarObjetivo(dt);

    // jadeo: se te oye a ti mismo cuando estás sin aliento o malherido
    p.breathT -= dt;
    if (p.breathT <= 0) {
      var ex = SH.clamp(1 - p.stam / 45, 0, 1) * 0.8 + SH.clamp(1 - p.hp / 55, 0, 1) * 0.7;
      if (ex > 0.12) {
        A.breath(SH.clamp(ex, 0, 1));
        p.breathT = SH.lerp(1.7, 0.6, SH.clamp(ex, 0, 1));
      } else p.breathT = 0.8;
    }

    var targetEye = p.down ? 0.13 : (p.crouch ? 0.33 : 0.55);
    p.eyeBase += (targetEye - p.eyeBase) * Math.min(1, dt * 9);
    p.eyeZ = p.eyeBase + Math.sin(p.bobT) * (moving ? 0.016 : 0.004);
    p.noise = Math.max(0, p.noise - dt * 9);

    // linterna
    if (p.flashOn && p.bat > 0) {
      p.bat -= dt * (p.focus ? 3.4 : 1.05);
      if (p.bat <= 0) { p.bat = 0; p.flashOn = false; A.click(); say('La linterna se ha agotado.', 4); }
    }
    var lvl = 0;
    if (p.flashOn && p.bat > 0) {
      lvl = 1;
      if (p.bat < 22) {
        var t = st.time * 9;
        var fk = Math.sin(t) * Math.sin(t * 2.7 + 1.1) * Math.sin(t * 5.3);
        lvl = SH.clamp(0.35 + fk * 1.2, 0.05, 1) * (0.4 + p.bat / 22 * 0.6);
        if (Math.sin(st.time * 23) > 0.9) lvl *= 0.15;
      }
    }
    p.flashLevel = lvl;
    p.pitch = p.pitchN * R.H;
  }

  // --- IA ---

  // ¿te está viendo el jugador a ti? (para el que se congela cuando lo miras)
  // ---------------------------------------------------------------- objetivos
  //
  // Antes el bicho solo miraba a `st.player`, así que en cooperativo perseguía
  // únicamente al anfitrión y los demás eran invisibles. Ahora considera a todo
  // el equipo — y descarta a los derribados: un monstruo no se ceba con quien
  // ya está en el suelo, va a por los que siguen en pie.
  function targets() {
    var out = [], p = st.player;
    if (!p.down && !p.extracted) {
      out.push({ x: p.x, y: p.y, a: p.a, noise: p.noise, crouch: p.crouch,
                 flash: p.flashLevel, focus: p.focus, local: true, slot: -1 });
    }
    if (SH.MP && SH.MP.active) {
      for (var k in SH.MP.peers) {
        var pe = SH.MP.peers[k];
        if (pe.gone || pe.down || pe.extracted) continue;
        out.push({ x: pe.x, y: pe.y, a: pe.a || 0, noise: pe.noise || 0,
                   crouch: !!pe.crouch, flash: pe.flash ? 1 : 0, focus: false,
                   local: false, slot: +k });
      }
    }
    return out;
  }

  // ¿alguien del equipo lo tiene a la vista? (para EL SECO)
  function watchedByAnyone(e) {
    var lv = st.level, ts = targets();
    for (var i = 0; i < ts.length; i++) {
      var T = ts[i];
      var d = Math.hypot(e.x - T.x, e.y - T.y);
      if (d > 18) continue;
      if (Math.abs(SH.angDiff(Math.atan2(e.y - T.y, e.x - T.x), T.a)) > 0.62) continue;
      if (!lv.los(T.x, T.y, e.x, e.y)) continue;
      if (T.flash > 0.12 || d < 2.5) return true;   // a oscuras no lo ves… y avanza
    }
    return false;
  }

  function enemySeesTarget(e, T) {
    var lv = st.level, B = st.beast.behavior;
    var dx = T.x - e.x, dy = T.y - e.y;
    var d = Math.hypot(dx, dy);
    // a un palmo te detecta cualquiera, aunque sea ciego
    if (d < 1.6 && lv.los(e.x, e.y, T.x, T.y)) return true;
    if (B.sight <= 0) return false;
    var sight = B.sight;
    if (T.crouch) sight *= 0.65;
    // el haz de la linterna delata
    if (T.flash > 0.2) {
      var off = Math.abs(SH.angDiff(Math.atan2(-dy, -dx), T.a));
      if (off < (T.focus ? 0.3 : 0.6)) sight *= 1.55;
    }
    if (d > sight) return false;
    if (d > 2.2 && Math.abs(SH.angDiff(Math.atan2(dy, dx), e.a)) > 1.35) return false;
    return lv.los(e.x, e.y, T.x, T.y);
  }

  // Elige a quién ir: el más cercano de los que detecta, por vista o por oído.
  function pickTarget(e) {
    var ts = targets(), B = st.beast.behavior;
    var best = null, bestD = 1e9, heard = null, heardD = 1e9;
    for (var i = 0; i < ts.length; i++) {
      var T = ts[i];
      var d = Math.hypot(T.x - e.x, T.y - e.y);
      if (enemySeesTarget(e, T)) {
        if (d < bestD) { bestD = d; best = T; }
      } else if (T.noise * B.hearing > d && d < heardD) {
        heardD = d; heard = T;
      }
    }
    return { seen: best, heard: heard, any: best || heard };
  }

  function pathStep(e, tx, ty) {
    var lv = st.level;
    var cx = e.x | 0, cy = e.y | 0;
    if (!e.field || e.fieldTx !== (tx | 0) || e.fieldTy !== (ty | 0) || e.fieldT <= 0) {
      // los que no saben abrir puertas tienen que rodear
      e.field = SH.flowField(lv, tx, ty, e.field, st.beast.behavior.cantOpenDoors);
      e.fieldTx = tx | 0; e.fieldTy = ty | 0;
      e.fieldT = 0.4;
    }
    var f = e.field, w = lv.w;
    var cur = f[cy * w + cx];
    if (cur <= 0) return null;
    var best = cur, bx = -1, by = -1;
    var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (var i = 0; i < 4; i++) {
      var nx = cx + dirs[i][0], ny = cy + dirs[i][1];
      if (nx < 0 || ny < 0 || nx >= lv.w || ny >= lv.h) continue;
      var v = f[ny * w + nx];
      if (v === -1) continue;
      if (v < best) { best = v; bx = nx; by = ny; }
    }
    if (bx < 0) return null;
    return { x: bx + 0.5, y: by + 0.5, cx: bx, cy: by };
  }

  function updateEnemy(e, dt) {
    var p = st.player, lv = st.level;
    var B = st.beast.behavior, S = st.beast.sound;
    e.fieldT -= dt;
    e.atkCd -= dt;
    if (e.atkAnim > 0) e.atkAnim -= dt;

    // A quién persigue de todo el equipo (los derribados quedan descartados)
    var det = pickTarget(e);
    var T = det.any;
    var sees = !!det.seen;
    if (sees) T = det.seen;

    // referencia para todo lo posicional: si no detecta a nadie, se usa el
    // último rastro conocido para no dejar el cálculo sin punto de mira
    var refX = T ? T.x : e.lastX, refY = T ? T.y : e.lastY;
    var dx = refX - e.x, dy = refY - e.y;
    var d = Math.hypot(dx, dy);
    e.tgtSlot = T ? T.slot : null;

    // EL SECO: mientras alguien lo tenga a la vista no se mueve. En cuanto
    // todos apartan la mirada (o se agotan las pilas) recupera el terreno.
    if (B.freezeWhenWatched && watchedByAnyone(e)) {
      e.frozen = true;
      e.a += SH.angDiff(Math.atan2(dy, dx), e.a) * Math.min(1, dt * 2);
      if (sees) { e.state = 'chase'; e.alert = 1; e.seeT = B.memory; e.lastX = T.x; e.lastY = T.y; }
      return;
    }
    e.frozen = false;

    // EL HORNO: no hace falta que os vea, sabe dónde estáis. Si nadie sigue en
    // pie se queda con el último rastro.
    if (B.alwaysKnows) {
      var vivos = targets();
      if (vivos.length) {
        var cerca = vivos[0], cd = 1e9;
        for (var vi = 0; vi < vivos.length; vi++) {
          var vd = Math.hypot(vivos[vi].x - e.x, vivos[vi].y - e.y);
          if (vd < cd) { cd = vd; cerca = vivos[vi]; }
        }
        e.lastX = cerca.x; e.lastY = cerca.y; e.alert = 1;
        if (e.state === 'idle') e.state = 'hunt';
      }
    }

    // aturdimiento por haz enfocado (solo a quien le afecta)
    if (B.lightStun && p.focus && p.flashLevel > 0.4 &&
        Math.hypot(p.x - e.x, p.y - e.y) > 2.0 && Math.hypot(p.x - e.x, p.y - e.y) < 14 &&
        lv.los(p.x, p.y, e.x, e.y)) {
      var toE2 = Math.atan2(e.y - p.y, e.x - p.x);
      if (Math.abs(SH.angDiff(toE2, p.a)) < 0.22) {
        e.stunAcc += dt;
        if (e.stunAcc > 0.55 && e.stun <= 0) {
          e.stun = 1.7; e.stunAcc = 0;
          A.growl(SH.clamp(1.6 / (1 + d * 0.35), 0, 1), SH.clamp(Math.sin(SH.angDiff(toE2, p.a)) * 2, -1, 1));
        }
      }
    } else e.stunAcc = Math.max(0, e.stunAcc - dt * 0.6);

    if (e.stun > 0) {
      e.stun -= dt;
      e.a += SH.angDiff(Math.atan2(dy, dx), e.a) * Math.min(1, dt * 3);
      var back = 0.7 * dt;
      if (d > 0.01 && !collide(e.x - dx / d * back, e.y - dy / d * back, 0.28, lv)) {
        e.x -= dx / d * back; e.y -= dy / d * back;
      }
      e.state = 'stun';
      return;
    }

    if (sees) {
      if (e.state !== 'chase' && e.alert < 0.5 && !B.silent) {
        A.scream(SH.clamp(1.2 / (1 + d * 0.25), 0.15, 0.9));
      }
      e.state = 'chase';
      e.alert = 1;
      e.seeT = B.memory;
      e.lastX = T.x; e.lastY = T.y;
    } else {
      e.seeT -= dt;
      if (e.seeT <= 0 && e.state === 'chase') e.state = 'hunt';
    }

    // oído (EL CIEGO oye más del doble de lejos)
    if (!sees && det.heard && e.state !== 'chase') {
      e.state = 'hunt'; e.lastX = det.heard.x; e.lastY = det.heard.y; e.alert = 1;
    }

    // EL DESGARRADO: aprendió a imitar a los que se comió
    if (B.decoyScream) {
      e.decoyT -= dt;
      if (e.decoyT <= 0) {
        e.decoyT = 15 + Math.random() * 15;
        if (e.state !== 'chase' && d > 6) {
          for (var dk = 0; dk < 25; dk++) {
            var rx = 1 + (Math.random() * (lv.w - 2)) | 0;
            var ry = 1 + (Math.random() * (lv.h - 2)) | 0;
            if (lv.at(rx, ry) !== 0) continue;
            var dd = Math.hypot(rx + 0.5 - p.x, ry + 0.5 - p.y);
            if (dd < 5 || dd > 24) continue;
            var da = SH.angDiff(Math.atan2(ry + 0.5 - p.y, rx + 0.5 - p.x), p.a);
            A.decoy(SH.clamp(1.5 / (1 + dd * 0.28), 0.10, 0.75),
                    SH.clamp(Math.sin(da) * 1.3, -1, 1));
            break;
          }
        }
      }
    }

    // destino
    var tx, ty;
    if (e.state === 'chase' && T) { tx = T.x; ty = T.y; }
    else if (e.state === 'chase') { tx = e.lastX; ty = e.lastY; }
    else if (e.state === 'hunt') {
      tx = e.lastX; ty = e.lastY;
      if (Math.hypot(e.x - tx, e.y - ty) < 0.8) {
        e.state = 'idle';
        e.alert = 0;
      }
    } else {
      // deambular por la instalación
      if (Math.hypot(e.x - e.tx, e.y - e.ty) < 0.9 || e.fieldT <= 0 && Math.random() < 0.02) {
        for (var k = 0; k < 30; k++) {
          var rx = 1 + (Math.random() * (lv.w - 2)) | 0;
          var ry = 1 + (Math.random() * (lv.h - 2)) | 0;
          if (lv.at(rx, ry) === 0) { e.tx = rx + 0.5; e.ty = ry + 0.5; break; }
        }
      }
      tx = e.tx; ty = e.ty;
    }

    // ataque: puede ser a mí o a un compañero
    if (T && d < 1.05 && e.state === 'chase' && lv.los(e.x, e.y, T.x, T.y)) {
      e.a += SH.angDiff(Math.atan2(dy, dx), e.a) * Math.min(1, dt * 8);
      if (e.atkCd <= 0) {
        e.atkCd = B.atkCd; e.atkAnim = 0.45;
        var dmg = B.damage * (0.85 + Math.random() * 0.3);
        if (T.local) {
          hurtLocal(dmg, dx, dy, d);
        } else {
          // el golpe lo aplica el propio afectado en su navegador
          SH.MP.emit('hurt', { s: T.slot, d: Math.round(dmg),
                               kx: Math.round(dx * 100), ky: Math.round(dy * 100) });
        }
      }
      return;
    }

    // romper puerta
    if (e.breakT > 0) {
      e.breakT -= dt;
      if (Math.random() < dt * 4) A.bang(SH.clamp(1.1 / (1 + d * 0.3), 0.05, 0.8), panOf(e));
      if (e.breakT <= 0 && e.breakDoor) {
        e.breakDoor.target = 1; e.breakDoor.broken = true;
        A.slam(SH.clamp(1.4 / (1 + d * 0.3), 0.05, 1));
        e.breakDoor = null;
      }
      return;
    }

    var stepT = pathStep(e, tx, ty);
    if (stepT) {
      var tile = lv.at(stepT.cx, stepT.cy);
      if (tile === 4 || tile === 5) {
        var dr = lv.door(stepT.cx, stepT.cy);
        if (dr && dr.open < 0.8) {
          if (Math.hypot(e.x - (stepT.cx + 0.5), e.y - (stepT.cy + 0.5)) < 1.15) {
            if (dr.locked || B.cantOpenDoors) { e.state = 'idle'; e.tx = e.x; e.ty = e.y; }
            else { e.breakT = e.state === 'chase' ? B.doorTime[0] : B.doorTime[1]; e.breakDoor = dr; }
            return;
          }
        }
      }
      var ang = Math.atan2(stepT.y - e.y, stepT.x - e.x);
      // EL CIEGO gira despacio: por eso puedes perderlo doblando esquinas
      e.a += SH.angDiff(ang, e.a) * Math.min(1, dt * 6 * (B.turnRate || 1));
      var sp = (e.state === 'chase' ? B.chase : (e.state === 'hunt' ? B.hunt : B.wander)) * e.speed;
      if (st.power) sp *= 1.08;
      var mvx = Math.cos(e.a) * sp * dt, mvy = Math.sin(e.a) * sp * dt;
      if (!collide(e.x + mvx, e.y, 0.28, lv)) e.x += mvx;
      if (!collide(e.x, e.y + mvy, 0.28, lv)) e.y += mvy;
      e.walk += sp * dt * 2.2;

      // Pasos: cojea, así que alterna pisada seca y pie arrastrado.
      // Si hay un muro por medio suenan amortiguados, no en silencio.
      if (!B.silent && ((e.walk / 2.2) | 0) !== ((e.lastWalk / 2.2) | 0)) {
        e.stepN++;
        var seen = lv.los(e.x, e.y, p.x, p.y);
        var reach = B.loud ? 0.24 : 0.42;     // EL COLOSO se oye por toda la planta
        var svol = SH.clamp(1.5 / (1 + d * reach), 0, 1) * (seen ? 1 : 0.8);
        if (e.state === 'chase') svol *= 1.2;
        A.creatureStep(SH.clamp(svol, 0, 1), panOf(e), !seen, (e.stepN & 1) === 1,
                       S.step, S.pitch);
      }
      e.lastWalk = e.walk;
    } else if (e.state === 'idle') {
      // destino inalcanzable: forzar uno nuevo en el próximo ciclo
      e.tx = e.x; e.ty = e.y;
    }

    if (B.silent) return;   // EL SECO no da ni un aviso

    // gruñidos
    e.growlT -= dt;
    if (e.growlT <= 0) {
      e.growlT = (e.state === 'chase' ? 1.6 : 4.5) + Math.random() * 3;
      var vol = SH.clamp(1.5 / (1 + d * 0.42), 0, 1) * (e.state === 'chase' ? 1 : 0.65);
      if (vol > 0.04) A.growl(vol, panOf(e), S.growl, S.pitch);
    }

    // respiración a corta distancia
    e.rattleT -= dt;
    if (e.rattleT <= 0) {
      e.rattleT = 2.2 + Math.random() * 2.6;
      if (d < 6) A.rattle(SH.clamp(1.3 / (1 + d * 0.55), 0, 1), panOf(e));
    }
  }

  // Cliente: acercar el bicho a la posición que manda el anfitrión, y hacer
  // sonar sus pasos igual (el sonido no viaja por la red, se recrea aquí).
  function lerpEnemy(e, dt) {
    if (e.netX === undefined) return;
    var t = Math.min(1, dt * 10);
    e.x += (e.netX - e.x) * t;
    e.y += (e.netY - e.y) * t;
    var B = st.beast.behavior, S = st.beast.sound;
    if (!B.silent && ((e.walk / 2.2) | 0) !== ((e.lastWalk / 2.2) | 0)) {
      e.stepN++;
      var p = st.player, lv = st.level;
      var d = Math.hypot(e.x - p.x, e.y - p.y);
      var seen = lv.los(e.x, e.y, p.x, p.y);
      var reach = B.loud ? 0.24 : 0.42;
      var vol = SH.clamp(1.5 / (1 + d * reach), 0, 1) * (seen ? 1 : 0.8);
      A.creatureStep(vol, panOf(e), !seen, (e.stepN & 1) === 1, S.step, S.pitch);
    }
    e.lastWalk = e.walk;
  }

  function panOf(e) {
    var p = st.player;
    var ang = SH.angDiff(Math.atan2(e.y - p.y, e.x - p.x), p.a);
    return SH.clamp(Math.sin(ang) * 1.3, -1, 1);
  }

  // Recibir un golpe. Lo llama la IA cuando el objetivo soy yo, y también el
  // evento de red cuando el anfitrión decide que me han alcanzado.
  function hurtLocal(dmg, dx, dy, d) {
    var p = st.player, lv = st.level;
    if (p.down || st.dead || p.extracted) return;
    p.hp -= dmg;
    st.hurtFlash = 1;
    A.hurt(); A.squelch(0.95);
    splashLens(); bleedOnFloor();
    if (d > 0.01) {
      var px2 = p.x - dx / d * 0.45, py2 = p.y - dy / d * 0.45;
      if (!collide(px2, py2, 0.22, lv)) { p.x = px2; p.y = py2; }
    }
    p.healT = 0;
    if (p.hp <= 0) { p.hp = 0; die(); }
  }

  function die() {
    if (st.dead) return;
    // En cooperativo no mueres de golpe: caes, y aún te pueden levantar.
    if (SH.MP && SH.MP.active) { SH.MP.goDown(); return; }
    st.dead = true; st.deadT = 0;
    A.scream(0.95); A.lose();
  }

  function endRun(outcome) {
    if (!st || st.dead || st.won) return;
    if (outcome === 'win') {
      st.won = true;
      A.win();
      el.winTime.textContent = fmtTime(st.elapsed);
      revealBeast(el.revealW);
      setTimeout(function () { setMode('win'); }, 900);
    } else {
      st.dead = true; st.deadT = 0;
      A.scream(0.95); A.lose();
    }
    if (SH.Net && SH.Net.room && SH.MP && SH.MP.isHost) {
      SH.Net.finishRun(outcome, st.elapsed, st.beast.id);
      if (SH.Lobby) SH.Lobby.reload();
    } else if (SH.Campaign && SH.Campaign.active) {
      SH.Campaign.onRunEnd(outcome, st.elapsed, st.beast.id);
      var bn = $('btnCampNext');
      if (bn) bn.style.display = SH.Campaign.haySiguiente() ? '' : 'none';
    }
  }

  // Puente que usa mp.js. Se expone lo mínimo: nada de tocar `st` desde fuera.
  SH.game = {
    say: function (t, d) { if (st) say(t, d); },
    applyPower: function () { if (st) applyPower(); },
    endRun: endRun,
    doorSound: function (dr) { A.doorMove(dr.target > 0.5 ? 0.8 : 0.9); },
    holdingUse: function () { return !!keys.KeyE; },
    hurt: function (dmg, dx, dy) { if (st) hurtLocal(dmg, dx, dy, Math.hypot(dx, dy) || 1); },
    spawnEnemyAt: function (x, y) {
      spawnEnemy(0);
      var e = st.enemies[st.enemies.length - 1];
      if (x || y) { e.x = x; e.y = y; }
      return e;
    },
    state: function () { return st; }
  };

  // ---------------------------------------------------------------- bucle

  function update(dt) {
    var p = st.player, lv = st.level;
    st.time += dt;
    if (!st.dead && !st.won) st.elapsed += dt;

    // puertas
    for (var key in lv.doors) {
      var d = lv.doors[key];
      if (d.open !== d.target) {
        var dir = d.target > d.open ? 1 : -1;
        d.open = SH.clamp(d.open + dir * d.speed * dt, 0, 1);
      }
    }

    if (!st.dead) updatePlayer(dt);

    // En cooperativo solo el anfitrión simula a los bichos; el resto los
    // interpola hacia donde él dice que están.
    var simulate = !SH.MP || !SH.MP.active || SH.MP.isHost;
    for (var i = 0; i < st.enemies.length; i++) {
      if (st.dead) break;
      if (simulate) updateEnemy(st.enemies[i], dt);
      else lerpEnemy(st.enemies[i], dt);
    }
    if (SH.MP) SH.MP.update(dt);

    // la luz que llevan encima los que arden sigue al bicho. Solo se enciende
    // si hay línea de visión: así no atraviesa muros al no tener máscara.
    for (i = 0; i < st.dynLights.length; i++) {
      var DL = st.dynLights[i], src = st.enemies[i];
      if (src) { DL.x = src.x; DL.y = src.y; DL.on = lv.los(src.x, src.y, p.x, p.y); }
      else DL.on = false;
    }

    // tensión / audio
    var near = 99, chasing = false;
    for (i = 0; i < st.enemies.length; i++) {
      var e = st.enemies[i];
      var dd = Math.hypot(e.x - p.x, e.y - p.y);
      if (dd < near) near = dd;
      if (e.state === 'chase') chasing = true;
    }
    var prox = SH.clamp(1 - near / 14, 0, 1);
    st.tension = SH.clamp(prox * (chasing ? 1.15 : 0.55), 0, 1);
    st.staticAmt = SH.clamp((1 - near / 6.5), 0, 1) * (chasing ? 0.9 : 0.5);
    A.setMood(SH.clamp(0.3 + prox * 0.5, 0, 1), st.dead ? 0 : st.tension);

    // latido
    var hpFactor = 1 - p.hp / 100;
    var rate = 1.35 - st.tension * 0.75 - hpFactor * 0.3;
    st.heartT -= dt;
    if (st.heartT <= 0 && (st.tension > 0.18 || hpFactor > 0.45) && !st.dead) {
      st.heartT = Math.max(0.35, rate);
      A.heart(SH.clamp(0.25 + st.tension * 0.9 + hpFactor * 0.4, 0, 1.3));
    }

    st.hurtFlash = Math.max(0, st.hurtFlash - dt * 1.6);

    // la sangre de la lente se seca; la de estar malherido no se va
    for (var bi = 1; bi < st.blood.length; bi++) {
      st.blood[bi].a = Math.max(0, st.blood[bi].a - dt * 0.28);
    }
    st.blood[0].a = SH.smoothstep(62, 10, p.hp) * 0.45;
    if (st.msgT > 0) {
      st.msgT -= dt;
      if (st.msgT <= 0) el.objective.style.opacity = '0';
    }

    // salida
    // Llegar a la salida: en solitario es ganar; en cooperativo te pone a salvo
    // y arranca la cuenta atrás para los demás.
    if (!st.won && !st.dead && !p.down && !p.extracted &&
        Math.hypot(p.x - lv.exit.x, p.y - lv.exit.y) < 1.3 && st.power) {
      if (SH.MP && SH.MP.active) SH.MP.extract();
      else endRun('win');
    }

    // 'AGUANTAR': sobrevivir hasta que se abra la salida
    if (st.surviveT > 0 && !st.won && !st.dead) {
      if (!SH.MP || !SH.MP.active || SH.MP.isHost) {
        st.surviveT -= dt;
        if (st.surviveT <= 0) {
          st.surviveT = 0;
          applyPower();
          if (SH.MP && SH.MP.active) SH.MP.emit('power', {});
        }
      }
    }

    // límite de tiempo de la misión (lo lleva el anfitrión y lo difunde)
    if (st.timeLeft > 0 && !st.won && !st.dead) {
      if (!SH.MP || !SH.MP.active || SH.MP.isHost) {
        st.timeLeft -= dt;
        if (st.timeLeft <= 0) {
          st.timeLeft = 0;
          if (SH.MP && SH.MP.active) SH.MP.emit('end', { o: 'timeout' });
          endRun('timeout');
        }
      }
    }

    if (st.dead) {
      st.deadT += dt;
      st.fade = SH.clamp(1 - st.deadT / 1.4, 0, 1);
      if (st.deadT > 1.6 && mode === 'play') {
        el.timeOut.textContent = fmtTime(st.elapsed);
        revealBeast(el.revealD);
        setMode('dead');
      }
    } else {
      st.fade = SH.clamp(st.fade + dt * 2, 0, 1);
    }
  }

  function fmtTime(t) {
    var m = Math.floor(t / 60), s = Math.floor(t % 60);
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  function buildSprites() {
    var lv = st.level, sp = st.sprites, p = st.player;
    sp.length = 0;
    var art = R.art;
    for (var i = 0; i < lv.items.length; i++) {
      var it = lv.items[i];
      if (it.taken) continue;
      var tex, em = 0.16, eg = 1, eb = 1, hh = 0.34;
      if (it.type === 'fuse') { tex = art.fuse; em = 0.34; eg = 0.8; eb = 0.35; hh = 0.36; }
      else if (it.type === 'battery') { tex = art.battery; em = 0.14; eg = 2.0; eb = 0.9; hh = 0.32; }
      else if (it.type === 'med') { tex = art.med; em = 0.26; eg = 0.7; eb = 0.7; hh = 0.30; }
      else if (it.type === 'nido') { tex = art.nido; em = 0.30; eg = 0.55; eb = 0.45; hh = 0.42; }
      else if (it.type === 'herido') { tex = art.herido; em = 0.22; eg = 0.85; eb = 0.75; hh = 0.62; }
      else { tex = art.note; em = 0.20; eg = 0.9; eb = 0.6; hh = 0.30; }
      // el resplandor sirve para localizarlos de lejos; de cerca satura, así
      // que se atenúa a bocajarro
      var dxp = it.x - st.player.x, dyp = it.y - st.player.y;
      var near = SH.clamp(Math.sqrt(dxp * dxp + dyp * dyp) / 2.5, 0.22, 1);
      var bob = Math.sin(st.time * 1.7 + it.bob) * 0.03;
      var suelo = (it.type === 'nido' || it.type === 'herido');
      var zz = suelo ? 0 : (0.28 + bob);
      var ww = suelo ? hh * (tex.w / tex.h) : hh;
      sp.push({ x: it.x, y: it.y, z: zz, w: ww, h: hh, tex: tex,
                emis: em * near, emisG: eg, emisB: eb });
    }
    if (SH.MP) SH.MP.addSprites(sp);

    // restos fijos del escenario
    for (i = 0; i < lv.props.length; i++) {
      var pr = lv.props[i];
      if (pr.type === 'hanging')
        sp.push({ x: pr.x, y: pr.y, z: 0.06, w: 0.47, h: 0.94, tex: art.props.hanging, emis: 0 });
      else if (pr.type === 'slumped')
        sp.push({ x: pr.x, y: pr.y, z: 0, w: 0.56, h: 0.56, tex: art.props.slumped, emis: 0 });
      else
        sp.push({ x: pr.x, y: pr.y, z: 0, w: 0.60, h: 0.45, tex: art.props.gurney, emis: 0 });
    }
    // el techo está a 1.0: ningún bicho pasa de 0.99 para no atravesarlo
    var B = st.beast, fr = B._frames;
    var bw = B.worldH * B.srcW / B.srcH;
    for (i = 0; i < st.enemies.length; i++) {
      var e = st.enemies[i];
      var frame = e.atkAnim > 0 ? fr[8] : fr[((e.walk | 0) % 8 + 8) % 8];
      sp.push({ x: e.x, y: e.y, z: 0, w: bw, h: B.worldH, tex: frame, emis: 0 });

      // Ojos y brasas devuelven el haz de la linterna. En un pasillo largo
      // verás el reflejo antes que al bicho.
      if (B.eye) {
        var edx = e.x - p.x, edy = e.y - p.y;
        var ed = Math.sqrt(edx * edx + edy * edy);
        var off = Math.abs(SH.angDiff(Math.atan2(edy, edx), p.a));
        var cone = SH.smoothstep(p.focus ? 0.30 : 0.62, p.focus ? 0.12 : 0.26, off);
        var shine = p.flashLevel * cone * SH.clamp(1 - ed / (p.focus ? 17 : 11), 0, 1);
        var col = B.eye.color || [1, 1.05, 1.15];
        sp.push({ x: e.x, y: e.y, z: B.eye.z, w: B.eye.size, h: B.eye.size, tex: art.eyeGlow,
                  emis: B.eye.base + shine * B.eye.gain,
                  emisG: col[1] / col[0], emisB: col[2] / col[0] });
      }
    }
  }

  function updateHUD() {
    var p = st.player;
    el.hpBar.style.width = SH.clamp(p.hp, 0, 100) + '%';
    el.hpBar.style.background = p.hp > 55 ? '#8fae7e' : (p.hp > 25 ? '#c9a24a' : '#b5372c');
    el.batBar.style.width = SH.clamp(p.bat, 0, 100) + '%';
    el.stamBar.style.width = SH.clamp(p.stam, 0, 100) + '%';
    if (st.objective === 'fusibles') {
      el.fuseLbl.textContent = 'Fusibles';
      el.fuseN.textContent = st.power ? '✔' : (st.fuses + '/' + st.fusesNeeded);
    } else if (st.objective === 'aguantar') {
      el.fuseLbl.textContent = 'Aguantar';
      el.fuseN.textContent = st.power ? '✔' : fmtTime(Math.max(0, st.surviveT));
    } else {
      el.fuseLbl.textContent = (st.objective === 'purga') ? 'Nidos' : 'Heridos';
      el.fuseN.textContent = st.power ? '✔' : (st.goalDone + '/' + st.goalCount);
    }
    el.medN.textContent = st.meds;
    el.batWarn.style.opacity = (p.bat < 22 && p.flashOn) ? '1' : '0';
    el.flashIcon.style.opacity = p.flashOn ? '1' : '0.25';
    el.crosshair.style.opacity = p.focus ? '0.5' : '0.18';

    var tgt = st.dead ? null : lookTarget();
    var txt = '';
    if (tgt) {
      if (tgt.kind === 'item') {
        var n = { fuse: 'Coger fusible', battery: 'Coger pila', med: 'Coger botiquín',
                  note: 'Leer nota', nido: 'Mantener [E] para quemar el nido',
                  herido: 'Mantener [E] para estabilizar' };
        var et = tgt.item.type;
        txt = (et === 'nido' || et === 'herido') ? n[et] : ('[E] ' + n[et]);
      } else if (tgt.kind === 'door') {
        var d = tgt.door;
        if (d.exit && d.locked) txt = '[E] Puerta de salida — bloqueada';
        else if (d.broken && d.open > 0.9) txt = 'Puerta reventada';
        else txt = '[E] ' + (d.target > 0.5 ? 'Cerrar puerta' : 'Abrir puerta');
      } else if (tgt.kind === 'breaker') {
        txt = st.power ? 'Cuadro C-7 — activo' :
              (st.fuses >= st.fusesNeeded ? '[E] Instalar fusibles'
                             : '[E] Cuadro C-7 (' + st.fuses + '/' + st.fusesNeeded + ')');
      }
    }
    el.prompt.textContent = txt;
    if (SH.touch && SH.touch.enabled) SH.touch.setPrompt(txt);

    updateCoopHUD(p);
  }

  // Vidas del equipo, cuenta atrás de la misión, estado de los compañeros y la
  // barra de reanimación. Solo se ve en campaña.
  function updateCoopHUD(p) {
    var mp = SH.MP;
    if (!mp || !mp.active) {
      el.coopHud.classList.remove('on');
      el.reviveBox.className = '';
      return;
    }
    el.coopHud.classList.add('on');

    var total = st.mission ? st.mission.team_lives : mp.lives;
    var dots = '';
    for (var i = 0; i < total; i++) dots += '<i class="' + (i < mp.lives ? '' : 'spent') + '"></i>';
    el.livesDots.innerHTML = dots;

    // La evacuación manda sobre el reloj de misión: es la cuenta que importa
    if (mp.evacT >= 0 && !st.won) {
      el.timeRow.style.display = 'flex';
      el.timeLbl.textContent = 'EVACUAR';
      el.timeLeft.textContent = fmtTime(Math.max(0, mp.evacT));
      el.timeLeft.classList.add('urgent');
    } else if (st.timeLeft > 0) {
      el.timeRow.style.display = 'flex';
      el.timeLbl.textContent = 'TIEMPO';
      el.timeLeft.textContent = fmtTime(st.timeLeft);
      el.timeLeft.classList.toggle('urgent', st.timeLeft < 60);
    } else {
      el.timeRow.style.display = 'none';
    }

    var sq = '';
    for (var k in mp.peers) {
      var pe = mp.peers[k];
      var cls = pe.gone ? 'gone' : (pe.extracted ? 'out' : (pe.down ? 'down' : ''));
      var nota = pe.gone ? '' : (pe.extracted ? ' — FUERA' : (pe.down ? ' — EN EL SUELO' : ''));
      sq += '<div class="' + cls + '">' + pe.name + nota + '</div>';
    }
    el.squad.innerHTML = sq;

    var bar = el.reviveBar.firstElementChild;
    if (p.extracted && mp.evacT > 0) {
      el.reviveBox.className = 'on';
      el.reviveTxt.textContent = 'ESTÁS FUERA — ESPERANDO AL RESTO';
      bar.style.width = SH.clamp(mp.evacT / mp.EVAC_SECONDS * 100, 0, 100) + '%';
      return;
    }
    if (st.holding && st.holding.t > 0.01 && !p.down) {
      el.reviveBox.className = 'on';
      el.reviveTxt.textContent = (st.holding.type === 'nido' ? 'QUEMANDO EL NIDO' : 'ESTABILIZANDO');
      bar.style.width = SH.clamp(st.holding.t * 100, 0, 100) + '%';
      return;
    }
    if (p.down) {
      el.reviveBox.className = 'on downed';
      el.reviveTxt.textContent = 'ESTÁS EN EL SUELO — ' + Math.ceil(p.downT) + 's';
      bar.style.width = SH.clamp(p.downT / mp.DOWN_SECONDS * 100, 0, 100) + '%';
    } else if (mp.reviving) {
      el.reviveBox.className = 'on';
      el.reviveTxt.textContent = 'LEVANTANDO A ' + mp.reviving.name;
      bar.style.width = SH.clamp(mp.reviving.t * 100, 0, 100) + '%';
    } else {
      el.reviveBox.className = '';
    }
  }

  function frame(t) {
    requestAnimationFrame(frame);
    var dt = (t - lastT) / 1000;
    lastT = t;
    if (!st) return;
    if (dt > 0.1) dt = 0.1;
    if (dt < 0) dt = 0;

    if (mode === 'play') {
      update(dt);
      updateHUD();
    } else if (mode === 'note') {
      // el mundo sigue vivo mientras lees: no estás a salvo
      update(dt * 0.85);
      updateHUD();
    }
    if (mode === 'play' || mode === 'note' || mode === 'pause') {
      buildSprites();
      R.render(st);
    }
  }

  // Gancho de depuración: permite avanzar el juego paso a paso sin ratón.
  SH.debug = {
    start: function () { newGame(); mode = 'play'; },
    tick: function (dt) { update(dt); buildSprites(); R.render(st); },
    state: function () { return st; },
    renderer: function () { return R; },
    teleport: function (x, y, a) { st.player.x = x; st.player.y = y; if (a !== undefined) st.player.a = a; }
  };

  window.addEventListener('load', init);

})(window.SH);
