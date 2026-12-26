// ============================================================================
// LOBBY — nombre de invitado, crear/entrar en sala, elegir misión y arrancar.
//
// Toda la parte de red vive en net.js; aquí solo está la pantalla y el pegamento
// con el menú del juego (SH.ui).
// ============================================================================
(function (SH) {
  'use strict';

  var el = {};
  var missions = [];      // catálogo
  var progress = {};      // mission_id -> {completed, best_time_s}
  var picked = 'm1';      // misión seleccionada en la sala
  var busy = false;

  function $(id) { return document.getElementById(id); }

  function grab() {
    ['nameInput', 'nameErr', 'coopWho', 'coopErr', 'codeInput', 'joinErr',
     'lobbyCode', 'lobbySlots', 'lobbyMissions', 'lobbyErr', 'btnStartRun',
     'copyHint'].forEach(function (id) { el[id] = $(id); });
  }

  function err(node, msg) { if (node) node.textContent = msg || ''; }

  var NAME_KEY = 'subsuelo.name';
  function savedName() { try { return localStorage.getItem(NAME_KEY) || ''; } catch (e) { return ''; } }
  function saveName(n) { try { localStorage.setItem(NAME_KEY, n); } catch (e) {} }

  // ------------------------------------------------------------ entrada
  var Lobby = {};

  var SIN_SERVIDOR = 'Sin servidor: el servicio que alojaba el cooperativo cerró. ' +
                     'El modo sigue programado y funciona levantando uno propio; ' +
                     'la campaña en solitario no necesita conexión.';

  // Con el servidor caído, de este panel solo tiene sentido VOLVER.
  function botonesCoop(vivos) {
    var p = $('panelCoop');
    if (!p) return;
    var bs = p.querySelectorAll('button[data-act]');
    for (var i = 0; i < bs.length; i++) {
      if (bs[i].getAttribute('data-act') === 'back') continue;
      bs[i].disabled = !vivos;    // el apagado se pinta desde la hoja de estilo
      // el cursor del teclado puede haberse posado antes de apagarlo
      if (!vivos) bs[i].classList.remove('sel');
    }
    if (!p.querySelector('.mi.sel')) {
      var util = p.querySelector('.mi:not(:disabled)');
      if (util) util.classList.add('sel');
    }
  }

  function pedirNombre() {
    el.nameInput.value = savedName();
    err(el.nameErr, '');
    SH.ui.setMode('name');
    setTimeout(function () { el.nameInput.focus(); }, 60);
  }

  Lobby.open = function () {
    grab();
    if (!SH.Net || !SH.Net.available) {
      SH.Net && SH.Net.init();
    }
    if (!SH.Net || typeof InsForgeSDK === 'undefined') {
      SH.ui.setMode('coop');
      err(el.coopErr, 'Sin conexión: el cooperativo necesita abrir el juego desde su dirección web, no desde el disco.');
      botonesCoop(false);
      return;
    }
    if (SH.Net.online && SH.Net.me.name) {
      showCoop();
      return;
    }

    // Mirar si hay alguien al otro lado ANTES de pedirle el nombre: si no lo
    // hay, que se entere aquí y no después de escribirlo y darle a crear.
    SH.ui.setMode('coop');
    el.coopWho.textContent = '—';
    err(el.coopErr, 'Comprobando servidor…');
    botonesCoop(false);
    SH.Net.probe().then(function (vivo) {
      if (SH.ui.mode() !== 'coop') return;     // se fue a otra pantalla mientras
      if (!vivo) { err(el.coopErr, SIN_SERVIDOR); return; }
      botonesCoop(true);
      pedirNombre();
    });
  };

  function showCoop() {
    el.coopWho.textContent = 'ENTRAS COMO ' + (SH.Net.me.name || '—');
    err(el.coopErr, '');
    botonesCoop(true);
    SH.ui.setMode('coop');
  }

  // ------------------------------------------------------------ acciones
  // El menú también se recorre con las flechas, y eso llega a los botones
  // apagados: la puerta se cierra aquí además de en el DOM.
  var NECESITAN_SERVIDOR = {
    createRoom: 1, joinPrompt: 1, joinOk: 1, rename: 1, nameOk: 1
  };

  Lobby.action = function (act) {
    if (NECESITAN_SERVIDOR[act] && SH.Net && SH.Net.reachable === false) {
      SH.ui.setMode('coop');
      err(el.coopErr, SIN_SERVIDOR);
      botonesCoop(false);
      return true;
    }
    switch (act) {
      case 'nameOk':    return doName();
      case 'rename':    return doRename();
      case 'createRoom':return doCreate();
      case 'joinPrompt':
        el.codeInput.value = ''; err(el.joinErr, '');
        SH.ui.setMode('join');
        setTimeout(function () { el.codeInput.focus(); }, 60);
        return true;
      case 'joinOk':    return doJoin();
      case 'startRun':  return doStart();
      case 'leaveRoom': return doLeave();
      case 'toLobby':   return doBackToLobby();
    }
    return false;
  };

  // Al terminar una misión se vuelve a la sala, no al menú: así el grupo
  // encadena la campaña sin volver a montar la partida.
  function doBackToLobby() {
    if (!SH.Net || !SH.Net.room) { SH.ui.setMode('menu'); return true; }

    function volver() {
      busy = false;
      loadCatalog().then(function () {
        picked = firstUnlocked();            // deja apuntada la siguiente
        if (SH.Net.isHost) SH.Net.setMission(picked).catch(function () {});
        enterLobby();
      });
    }

    busy = true;
    if (SH.Net.isHost) {
      SH.Net.rpc('reopen_lobby', { p_room: SH.Net.room.id }).then(function (room) {
        SH.Net.room = room;
        SH.Net.send('lobby', { reopen: 1 });   // arrastra al resto a la sala
        volver();
      }).catch(function (e) {
        err(el.lobbyErr, e.message || 'no se pudo reabrir la sala');
        volver();
      });
    } else {
      volver();
    }
    return true;
  }
  Lobby.backToLobby = doBackToLobby;

  function doName() {
    if (busy) return true;
    var n = (el.nameInput.value || '').trim().slice(0, 16) || 'SUPERVIVIENTE';
    busy = true; err(el.nameErr, 'conectando…');
    SH.Net.init().then(function (ok) {
      if (!ok) throw new Error('no se pudo cargar el cliente de red');
      return SH.Net.signInGuest(n);
    }).then(function () {
      saveName(n);
      busy = false;
      return loadCatalog();
    }).then(function () {
      showCoop();
    }).catch(function (e) {
      busy = false;
      err(el.nameErr, e.message || 'no se pudo conectar');
    });
    return true;
  }

  function doRename() {
    el.nameInput.value = SH.Net.me.name || savedName();
    err(el.nameErr, '');
    SH.ui.setMode('name');
    setTimeout(function () { el.nameInput.focus(); }, 60);
    return true;
  }

  function loadCatalog() {
    return SH.Net.missions().then(function (ms) {
      missions = ms || [];
      return SH.Net.progress();
    }).then(function (rows) {
      progress = {};
      (rows || []).forEach(function (r) { progress[r.mission_id] = r; });
    }).catch(function (e) {
      console.warn('[lobby] catálogo', e.message);
    });
  }

  function doCreate() {
    if (busy) return true;
    busy = true; err(el.coopErr, 'creando sala…');
    var first = firstUnlocked();
    SH.Net.createRoom(first).then(function () {
      busy = false; picked = first; enterLobby();
    }).catch(function (e) {
      busy = false; err(el.coopErr, e.message || 'no se pudo crear la sala');
    });
    return true;
  }

  function doJoin() {
    if (busy) return true;
    var code = (el.codeInput.value || '').trim().toUpperCase();
    if (code.length !== 5) { err(el.joinErr, 'el código tiene 5 letras'); return true; }
    busy = true; err(el.joinErr, 'entrando…');
    SH.Net.joinRoom(code).then(function (room) {
      busy = false; picked = room.mission_id; enterLobby();
    }).catch(function (e) {
      busy = false;
      var m = e.message || '';
      err(el.joinErr,
        /not found/i.test(m) ? 'no existe ninguna sala con ese código' :
        /full/i.test(m)      ? 'la sala está llena' :
        /started/i.test(m)   ? 'esa partida ya ha empezado' : m);
    });
    return true;
  }

  function doStart() {
    if (busy || !SH.Net.isHost) return true;
    busy = true; err(el.lobbyErr, 'arrancando…');
    SH.Net.startRun().then(function (room) {
      busy = false;
      launch(room.mission_id, room.seed);
    }).catch(function (e) {
      busy = false; err(el.lobbyErr, e.message || 'no se pudo empezar');
    });
    return true;
  }

  function doLeave() {
    SH.Net.leaveRoom().then(showCoop, showCoop);
    return true;
  }

  // ------------------------------------------------------------ sala
  function enterLobby() {
    grab();
    err(el.lobbyErr, '');
    el.lobbyCode.textContent = SH.Net.room.code;
    SH.ui.setMode('lobby');
    render();
  }

  function firstUnlocked() {
    for (var i = 0; i < missions.length; i++) {
      if (!progress[missions[i].id] || !progress[missions[i].id].completed) return missions[i].id;
    }
    return missions.length ? missions[missions.length - 1].id : 'm1';
  }

  // Una misión se abre si es la primera o si el anfitrión superó la anterior.
  function unlocked(idx) {
    if (idx === 0) return true;
    var prev = missions[idx - 1];
    return !!(progress[prev.id] && progress[prev.id].completed);
  }

  function render() {
    if (!SH.Net.room) return;

    // --- huecos ---
    var html = '';
    for (var s = 0; s < 4; s++) {
      var who = null;
      if (s === SH.Net.me.slot) {
        who = { name: SH.Net.me.name + ' (tú)', present: true };
      } else {
        for (var i = 0; i < SH.Net.roster.length; i++) {
          if (SH.Net.roster[i].slot === s) who = SH.Net.roster[i];
        }
      }
      var isHost = (s === hostSlot());
      html += '<div class="slot' + (who ? ' filled' : '') + (isHost && who ? ' host' : '') +
              (who && !who.present ? ' gone' : '') + '">' +
              '<span class="who">' + (who ? esc(who.name) : '—') + '</span>' +
              '<span class="tagline">' + (who ? (isHost ? 'ANFITRIÓN' : (who.present ? 'LISTO' : 'SIN SEÑAL')) : 'LIBRE') +
              '</span></div>';
    }
    el.lobbySlots.innerHTML = html;

    // --- misiones ---
    var mh = '';
    for (var m = 0; m < missions.length; m++) {
      var ms = missions[m];
      var open = unlocked(m);
      var done = progress[ms.id] && progress[ms.id].completed;
      mh += '<button class="miss' + (ms.id === picked ? ' sel' : '') + '" data-miss="' + ms.id + '"' +
            (open && SH.Net.isHost ? '' : ' disabled') + '>' +
            '<span class="num">' + ms.order_index + '</span>' +
            '<span class="nm">' + esc(ms.name) + '</span>' +
            '<span class="st' + (done ? ' done' : '') + '">' +
            (done ? 'SUPERADA' : (open ? (ms.team_lives + ' VIDAS') : 'BLOQUEADA')) +
            '</span></button>';
    }
    el.lobbyMissions.innerHTML = mh;

    // --- botón ---
    el.btnStartRun.textContent = SH.Net.isHost ? 'EMPEZAR' : 'ESPERANDO AL ANFITRIÓN';
    el.btnStartRun.disabled = !SH.Net.isHost;
    el.btnStartRun.style.opacity = SH.Net.isHost ? '1' : '.4';
  }

  function hostSlot() {
    if (SH.Net.isHost) return SH.Net.me.slot;
    for (var i = 0; i < SH.Net.roster.length; i++) {
      if (SH.Net.roster[i].claimsHost && SH.Net.roster[i].present) return SH.Net.roster[i].slot;
    }
    var low = 99;
    for (i = 0; i < SH.Net.roster.length; i++) {
      if (SH.Net.roster[i].present && SH.Net.roster[i].slot < low) low = SH.Net.roster[i].slot;
    }
    return Math.min(low, SH.Net.me.slot);
  }

  function esc(s) {
    return String(s).replace(/[<>&"]/g, function (c) {
      return { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c];
    });
  }

  // ------------------------------------------------------------ arranque
  function launch(missionId, seed) {
    var ms = null;
    for (var i = 0; i < missions.length; i++) if (missions[i].id === missionId) ms = missions[i];
    if (!ms) { err(el.lobbyErr, 'misión desconocida'); return; }
    SH.ui.startMission(ms, seed);
  }
  Lobby.launch = launch;
  Lobby.render = render;
  Lobby.missionById = function (id) {
    for (var i = 0; i < missions.length; i++) if (missions[i].id === id) return missions[i];
    return null;
  };
  Lobby.reload = loadCatalog;

  // ------------------------------------------------------------ eventos red
  function wire() {
    if (!SH.Net) return;
    SH.Net.on('roster', function () { if (SH.ui.mode() === 'lobby') render(); });
    SH.Net.on('room', function (room) {
      if (room && room.mission_id) picked = room.mission_id;
      if (SH.ui.mode() === 'lobby') render();
    });
    SH.Net.on('host', function () { if (SH.ui.mode() === 'lobby') render(); });
    // el anfitrión cambió de misión
    SH.Net.on('lobby', function (msg) {
      // el anfitrión ha reabierto la sala tras terminar una misión
      if (msg.reopen) {
        loadCatalog().then(function () {
          if (SH.Net.room) { SH.Net.room.status = 'lobby'; enterLobby(); }
        });
        return;
      }
      if (msg.mission) { picked = msg.mission; if (SH.ui.mode() === 'lobby') render(); }
    });
    // el anfitrión ha dado a empezar
    SH.Net.on('start', function (msg) {
      if (SH.ui.mode() === 'lobby') launch(msg.mission, msg.seed);
    });
    SH.Net.on('neterror', function (m) {
      if (SH.ui.mode() === 'lobby') err(el.lobbyErr, m);
    });
  }

  // clics en la lista de misiones y en el código
  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-miss]') : null;
    if (b && SH.Net && SH.Net.isHost) {
      picked = b.dataset.miss;
      render();
      SH.Net.setMission(picked).catch(function (x) { err(el.lobbyErr, x.message); });
      return;
    }
    var cb = e.target.closest ? e.target.closest('.codebox') : null;
    if (cb && SH.Net && SH.Net.room) {
      var code = SH.Net.room.code;
      if (navigator.clipboard) navigator.clipboard.writeText(code).catch(function () {});
      if (el.copyHint) {
        el.copyHint.textContent = 'copiado';
        setTimeout(function () { if (el.copyHint) el.copyHint.textContent = 'clic para copiar'; }, 1500);
      }
    }
  });

  // Enter en los campos de texto
  document.addEventListener('keydown', function (e) {
    if (e.code !== 'Enter') return;
    var m = SH.ui && SH.ui.mode();
    if (m === 'name') { e.preventDefault(); doName(); }
    else if (m === 'join') { e.preventDefault(); doJoin(); }
  });

  window.addEventListener('load', function () { grab(); wire(); });

  SH.Lobby = Lobby;

})(window.SH);
