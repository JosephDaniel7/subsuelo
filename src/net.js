// ============================================================================
// RED — cooperativo online sobre InsForge
//
// Modelo: host-autoritativo. El anfitrión simula el mundo y difunde el estado
// por el canal `room:CÓDIGO`; los demás publican solo lo suyo. Postgres queda
// fuera del bucle de juego: guarda salas, progreso e historial y nada más.
//
// Si el anfitrión se va, el mando pasa solo al hueco (slot) más bajo que siga
// conectado. La presencia se deduce de latidos propios y no del `presence` del
// SDK, para no depender de cómo identifique éste a cada miembro.
//
// El juego funciona sin este archivo: si no hay red, se juega en solitario.
// ============================================================================
(function (SH) {
  'use strict';

  // Credenciales públicas del proyecto. La anon key está pensada para vivir en
  // el cliente; la API key de administrador NO debe aparecer nunca aquí.
  var CONFIG = {
    baseUrl: 'https://yd2q32gw.us-east.insforge.app',
    anonKey: 'anon_46b7ac8ed0c4e41dca3bacecf169316e97984fac191458eb6450eea1deda04cb'
  };

  var GUEST_KEY = 'subsuelo.guest.v1';
  var HB_INTERVAL = 1.0;    // s entre latidos
  var HB_TIMEOUT = 5.0;     // s sin latido = desconectado
  var PROBE_TIMEOUT = 5.0;  // s esperando a que el servidor dé señales

  var Net = {
    available: false,     // ¿está el SDK cargado?
    reachable: null,      // ¿contesta el servidor? null = sin comprobar
    online: false,        // ¿sesión iniciada y socket conectado?
    client: null,
    me: { id: null, name: null, slot: -1 },
    room: null,           // fila de rooms
    isHost: false,
    roster: [],           // [{userId, slot, name, lastSeen, present}]
    channel: null,
    error: null
  };

  // ------------------------------------------------------------ bus interno
  var handlers = {};
  Net.on = function (ev, fn) { (handlers[ev] || (handlers[ev] = [])).push(fn); };
  Net.off = function (ev, fn) {
    var a = handlers[ev]; if (!a) return;
    var i = a.indexOf(fn); if (i >= 0) a.splice(i, 1);
  };
  function fire(ev, data) {
    var a = handlers[ev]; if (!a) return;
    for (var i = 0; i < a.length; i++) {
      try { a[i](data); } catch (e) { console.error('[net] handler', ev, e); }
    }
  }
  Net.fire = fire;

  // ------------------------------------------------------------ identidad
  function loadGuest() {
    try { return JSON.parse(localStorage.getItem(GUEST_KEY)); } catch (e) { return null; }
  }
  function saveGuest(c) {
    try { localStorage.setItem(GUEST_KEY, JSON.stringify(c)); } catch (e) {}
  }
  function randHex(n) {
    var s = '', d = '0123456789abcdef';
    for (var i = 0; i < n; i++) s += d[(Math.random() * 16) | 0];
    return s;
  }

  // Invitado: se crea una cuenta de usar y tirar en silencio y se guarda en
  // este navegador, para que conserves el progreso sin registrarte. Si algún
  // día quieres cuenta de verdad, se puede reclamar esa misma identidad.
  Net.signInGuest = function (name) {
    var displayName = (name || '').trim().slice(0, 24) || 'SUPERVIVIENTE';
    var creds = loadGuest();

    function finish(data) {
      Net.me.id = data.user.id;
      Net.me.name = displayName;
      Net.online = true;
      Net.error = null;
      fire('auth', Net.me);
      return Net.me;
    }

    var attempt = creds
      ? Net.client.auth.signInWithPassword({ email: creds.email, password: creds.password })
      : Promise.resolve({ error: { message: 'sin credenciales' } });

    return attempt.then(function (r) {
      if (r && r.data && r.data.accessToken) return finish(r.data);
      // primera vez en este navegador (o credenciales caducadas)
      var fresh = {
        email: 'g' + randHex(16) + '@guests.subsuelo.app',
        password: randHex(24)
      };
      return Net.client.auth.signUp({
        email: fresh.email, password: fresh.password, name: displayName
      }).then(function (r2) {
        if (r2.error) throw new Error(r2.error.message || 'no se pudo crear el invitado');
        if (!r2.data || !r2.data.accessToken) {
          throw new Error('el proyecto exige verificar el email: desactívalo para permitir invitados');
        }
        saveGuest(fresh);
        return finish(r2.data);
      });
    });
  };

  Net.setName = function (name) {
    Net.me.name = (name || '').trim().slice(0, 24) || 'SUPERVIVIENTE';
  };

  // ------------------------------------------------------------ arranque
  Net.init = function () {
    if (Net.client) return Promise.resolve(true);
    if (typeof InsForgeSDK === 'undefined' || !InsForgeSDK.createClient) {
      Net.available = false;
      Net.error = 'SDK no cargado';
      return Promise.resolve(false);
    }
    Net.client = InsForgeSDK.createClient({
      baseUrl: CONFIG.baseUrl,
      anonKey: CONFIG.anonKey
    });
    Net.available = true;

    Net.client.realtime.on('connect', function () { fire('socket', 'connect'); });
    Net.client.realtime.on('disconnect', function (r) { fire('socket', 'disconnect'); });
    Net.client.realtime.on('connect_error', function (e) {
      Net.error = 'conexión: ' + (e && e.message ? e.message : e);
      fire('socket', 'error');
    });
    Net.client.realtime.on('error', function (e) {
      Net.error = (e && e.message) || 'error de realtime';
      fire('neterror', Net.error);
    });
    return Promise.resolve(true);
  };

  // ------------------------------------------------------------ sondeo
  // ¿Hay alguien al otro lado? No basta con que la petición no falle: el
  // proxy sigue contestando aunque el backend esté parado, y en ese caso
  // `/api/health` devuelve 503 y sin cabeceras CORS, así que al navegador le
  // llega directamente como error de red. Las dos cosas significan lo mismo.
  //
  // Se comprueba una sola vez por carga, antes de pedirle el nombre a nadie:
  // más vale decirlo de entrada que dejarle escribirlo y fallar al crear la
  // sala.
  var sondeo = null;
  Net.probe = function () {
    if (sondeo) return sondeo;
    sondeo = new Promise(function (resolve) {
      var resuelto = false;
      function fin(ok) {
        if (resuelto) return;
        resuelto = true;
        Net.reachable = ok;
        resolve(ok);
      }
      var t = setTimeout(function () { fin(false); }, PROBE_TIMEOUT * 1000);
      try {
        fetch(CONFIG.baseUrl + '/api/health', { method: 'GET', cache: 'no-store' })
          .then(function (r) { clearTimeout(t); fin(!!r.ok); })
          .catch(function () { clearTimeout(t); fin(false); });
      } catch (e) { clearTimeout(t); fin(false); }
    });
    return sondeo;
  };

  // ------------------------------------------------------------ misiones
  Net.missions = function () {
    return Net.client.database.from('missions')
      .select('*').order('order_index', { ascending: true })
      .then(function (r) { return (r.data) || []; });
  };

  Net.progress = function () {
    return Net.client.database.from('campaign_progress')
      .select('*')
      .then(function (r) { return (r.data) || []; });
  };

  // ------------------------------------------------------------ salas
  function callRpc(name, params) {
    return Net.client.database.rpc(name, params).then(function (r) {
      if (r && r.error) throw new Error(r.error.message || name + ' falló');
      return r && r.data !== undefined ? r.data : r;
    });
  }
  Net.rpc = callRpc;

  Net.createRoom = function (missionId) {
    return callRpc('create_room', { p_mission: missionId, p_name: Net.me.name })
      .then(function (room) { return enterRoom(room, 0); });
  };

  Net.joinRoom = function (code) {
    return callRpc('join_room', {
      p_code: String(code || '').trim().toUpperCase(), p_name: Net.me.name
    }).then(function (res) { return enterRoom(res.room, res.slot); });
  };

  function enterRoom(room, slot) {
    Net.room = room;
    Net.me.slot = slot;
    Net.isHost = room.host_id === Net.me.id;
    Net.roster = [];
    return Net.client.realtime.connect().then(function () {
      return Net.client.realtime.subscribe('room:' + room.code);
    }).then(function (sub) {
      if (!sub.ok) throw new Error((sub.error && sub.error.message) || 'no se pudo entrar al canal');
      Net.channel = 'room:' + room.code;
      wireChannel();
      startHeartbeat();
      fire('room', Net.room);
      return Net.room;
    });
  }

  Net.leaveRoom = function () {
    stopHeartbeat();
    var room = Net.room;
    if (Net.channel) { try { Net.client.realtime.unsubscribe(Net.channel); } catch (e) {} }
    Net.channel = null; Net.room = null; Net.isHost = false; Net.roster = [];
    fire('room', null);
    if (!room) return Promise.resolve();
    return callRpc('leave_room', { p_room: room.id }).catch(function () {});
  };

  Net.refreshRoom = function () {
    if (!Net.room) return Promise.resolve(null);
    return Net.client.database.from('rooms').select('*').eq('id', Net.room.id)
      .then(function (r) {
        var row = r.data && r.data[0];
        if (row) {
          Net.room = row;
          Net.isHost = row.host_id === Net.me.id;
          fire('room', Net.room);
        }
        return Net.room;
      });
  };

  Net.setMission = function (missionId) {
    return callRpc('set_room_mission', { p_room: Net.room.id, p_mission: missionId })
      .then(function (room) {
        Net.room = room; fire('room', room);
        Net.send('lobby', { mission: missionId });
        return room;
      });
  };

  Net.startRun = function () {
    return callRpc('start_run', { p_room: Net.room.id }).then(function (room) {
      Net.room = room; fire('room', room);
      Net.send('start', { seed: room.seed, mission: room.mission_id });
      return room;
    });
  };

  Net.finishRun = function (outcome, duration, beastId) {
    if (!Net.room || !Net.isHost) return Promise.resolve(null);
    return callRpc('finish_run', {
      p_room: Net.room.id, p_outcome: outcome,
      p_duration: duration, p_beast: beastId || null
    }).catch(function (e) { console.warn('[net] finish_run', e.message); });
  };

  // ------------------------------------------------------------ mensajería
  var lastSent = {};

  // `minGap` limita la frecuencia por tipo de evento: en plan free el egress
  // se dispara enseguida si mandas estado completo a 30 Hz.
  Net.send = function (event, payload, minGap) {
    if (!Net.channel) return;
    if (minGap) {
      var now = performance.now();
      if (lastSent[event] && now - lastSent[event] < minGap * 1000) return;
      lastSent[event] = now;
    }
    payload = payload || {};
    payload.f = Net.me.slot;                    // de quién viene
    try { Net.client.realtime.publish(Net.channel, event, payload); }
    catch (e) { console.warn('[net] publish', event, e); }
  };

  function wireChannel() {
    Net.client.realtime.on('hb', onHeartbeat);
    Net.client.realtime.on('bye', onBye);
    // 'p' estado de un jugador · 'w' instantánea del mundo · 'ev' sucesos
    ['lobby', 'start', 'event', 'host', 'p', 'w', 'ev'].forEach(function (ev) {
      Net.client.realtime.on(ev, function (msg) {
        if (msg.f === Net.me.slot) return;      // no me escucho a mí mismo
        fire(ev, msg);
      });
    });
  }

  // ------------------------------------------------------------ presencia
  var hbTimer = null;

  function startHeartbeat() {
    stopHeartbeat();
    touch(Net.me.slot, Net.me.name, Net.me.id);
    hbTimer = setInterval(function () {
      Net.send('hb', { n: Net.me.name, u: Net.me.id, h: Net.isHost });
      prune();
    }, HB_INTERVAL * 1000);
  }
  function stopHeartbeat() {
    if (hbTimer) { clearInterval(hbTimer); hbTimer = null; }
  }

  function touch(slot, name, userId, isHost) {
    var e = null;
    for (var i = 0; i < Net.roster.length; i++) if (Net.roster[i].slot === slot) e = Net.roster[i];
    if (!e) {
      e = { slot: slot, name: name, userId: userId, lastSeen: 0, present: true };
      Net.roster.push(e);
      Net.roster.sort(function (a, b) { return a.slot - b.slot; });
      fire('roster', Net.roster);
    }
    e.name = name || e.name;
    e.userId = userId || e.userId;
    if (isHost !== undefined) e.claimsHost = isHost;
    e.lastSeen = performance.now();
    e.present = true;
  }

  function onHeartbeat(msg) {
    if (msg.f === Net.me.slot) return;
    touch(msg.f, msg.n, msg.u, msg.h);
  }

  function onBye(msg) {
    for (var i = 0; i < Net.roster.length; i++) {
      if (Net.roster[i].slot === msg.f) { Net.roster.splice(i, 1); break; }
    }
    fire('roster', Net.roster);
    electHost();
  }

  // Marca como ausente a quien lleve HB_TIMEOUT sin dar señales y recalcula
  // quién manda.
  function prune() {
    var now = performance.now(), changed = false;
    for (var i = Net.roster.length - 1; i >= 0; i--) {
      var e = Net.roster[i];
      if (e.slot === Net.me.slot) { e.lastSeen = now; continue; }
      var gone = (now - e.lastSeen) / 1000 > HB_TIMEOUT;
      if (gone && e.present) { e.present = false; changed = true; }
      else if (!gone && !e.present) { e.present = true; changed = true; }
    }
    if (changed) { fire('roster', Net.roster); electHost(); }
  }

  // El anfitrión es el hueco más bajo que siga conectado. Si ese soy yo y aún
  // no lo era, lo reclamo y aviso al resto.
  function electHost() {
    if (!Net.room) return;
    var lowest = Net.me.slot;
    for (var i = 0; i < Net.roster.length; i++) {
      var e = Net.roster[i];
      if (e.present && e.slot < lowest) lowest = e.slot;
    }
    var shouldBeHost = (lowest === Net.me.slot);
    if (shouldBeHost && !Net.isHost) {
      Net.isHost = true;
      fire('host', { slot: Net.me.slot, taken: true });
      Net.send('host', { slot: Net.me.slot });
      callRpc('claim_host', { p_room: Net.room.id })
        .then(function (room) { Net.room = room; fire('room', room); })
        .catch(function (e) { console.warn('[net] claim_host', e.message); });
    } else if (!shouldBeHost && Net.isHost) {
      Net.isHost = false;
      fire('host', { slot: lowest, taken: false });
    }
  }
  Net.electHost = electHost;

  Net.presentCount = function () {
    var n = 1;   // yo
    for (var i = 0; i < Net.roster.length; i++) {
      if (Net.roster[i].present && Net.roster[i].slot !== Net.me.slot) n++;
    }
    return n;
  };

  window.addEventListener('beforeunload', function () {
    if (Net.channel) { try { Net.send('bye', {}); } catch (e) {} }
  });

  SH.Net = Net;

})(window.SH);
