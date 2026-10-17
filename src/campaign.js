// ============================================================================
// CAMPAÑA EN SOLITARIO
//
// Las mismas ocho misiones que en cooperativo, pero sin sala ni conexión: el
// catálogo va copiado aquí y el progreso se guarda en este navegador. Así el
// juego sigue siendo jugable abriendo el archivo desde el disco.
//
// Si además hay sesión iniciada, al arrancar se fusiona el progreso del
// servidor (para que lo superado en cooperativo cuente) y al terminar una
// misión se registra allí también.
// ============================================================================
(function (SH) {
  'use strict';

  var PROG_KEY = 'subsuelo.campana.v1';

  // Copia local del catálogo. Debe cuadrar con la tabla `missions`; si hay
  // conexión, lo que diga el servidor manda.
  var CATALOGO = [
    { id: 'm1', order_index: 1, name: 'TURNO DE NOCHE', objective: 'fusibles',
      briefing: 'Corte de corriente en el nivel −2. Reunid los 3 fusibles, dadle al cuadro C-7 y subid. Rutina.',
      beast_tier: 0, beast_id: null, beast_count: 1, fuses: 3, team_lives: 4,
      time_limit_s: null, modifiers: {} },
    { id: 'm2', order_index: 2, name: 'NO QUEDA NADIE', objective: 'rescate',
      briefing: 'Tres del turno anterior siguen vivos ahí abajo. Estabilízalos y sal. Mantén [E] sobre cada uno.',
      beast_tier: 0, beast_id: null, beast_count: 1, fuses: 3, team_lives: 3,
      time_limit_s: null, modifiers: {} },
    { id: 'm3', order_index: 3, name: 'SIN CORRIENTE', objective: 'fusibles',
      briefing: 'Las luces de emergencia también han caído. Cuatro fusibles, y vas con lo que lleves en la mano.',
      beast_tier: 1, beast_id: null, beast_count: 1, fuses: 4, team_lives: 3,
      time_limit_s: null, modifiers: { battery_start: 60 } },
    { id: 'm4', order_index: 4, name: 'DESINFECCIÓN', objective: 'purga',
      briefing: 'Han encontrado nidos pegados al suelo en cuatro salas. Quémalos todos antes de que revienten.',
      beast_tier: 1, beast_id: null, beast_count: 1, fuses: 4, team_lives: 3,
      time_limit_s: 600, modifiers: {} },
    { id: 'm5', order_index: 5, name: 'CUARENTENA', objective: 'fusibles',
      briefing: 'Cinco fusibles y dos firmas térmicas moviéndose por plantas distintas.',
      beast_tier: 1, beast_id: null, beast_count: 2, fuses: 5, team_lives: 2,
      time_limit_s: null, modifiers: {} },
    { id: 'm6', order_index: 6, name: 'APAGÓN TOTAL', objective: 'aguantar',
      briefing: 'La compuerta se abre sola en seis minutos. Sin botiquines y con la pila a la mitad. Aguanta.',
      beast_tier: 2, beast_id: null, beast_count: 1, fuses: 1, team_lives: 2,
      time_limit_s: 360, modifiers: { battery_start: 45, no_medkits: true } },
    { id: 'm7', order_index: 7, name: 'DESALOJO', objective: 'purga',
      briefing: 'Cinco nidos y ocho minutos antes de que sellen el sector contigo dentro.',
      beast_tier: 2, beast_id: null, beast_count: 2, fuses: 5, team_lives: 2,
      time_limit_s: 480, modifiers: {} },
    { id: 'm8', order_index: 8, name: 'NIVEL −4', objective: 'rescate',
      briefing: 'Cuatro supervivientes. No hace ruido, no enciende y no perdona. Tráelos a todos.',
      beast_tier: 2, beast_id: 'seco', beast_count: 2, fuses: 4, team_lives: 1,
      time_limit_s: 420, modifiers: { battery_start: 40, no_medkits: true } }
  ];

  var C = {
    active: false,        // ¿la partida en curso es de campaña en solitario?
    missions: CATALOGO,
    progress: {},         // id -> {completed, best}
    actual: null          // misión en curso
  };

  var el = {};
  function $(id) { return document.getElementById(id); }

  // ------------------------------------------------------------ progreso
  // Si el navegador no deja guardar (pasa al abrir el archivo desde el disco en
  // algunos navegadores), se juega igual y el progreso vive en memoria durante
  // la sesión. Lo que NO puede hacer es borrar lo que ya haya en memoria.
  C.persiste = true;
  function cargar() {
    try {
      var raw = localStorage.getItem(PROG_KEY);
      if (raw) C.progress = JSON.parse(raw) || C.progress;
    } catch (e) { C.persiste = false; }
  }
  function guardar() {
    try { localStorage.setItem(PROG_KEY, JSON.stringify(C.progress)); }
    catch (e) { C.persiste = false; }
  }

  // Trae el catálogo y el progreso del servidor si hay sesión. Sin conexión no
  // pasa nada: se sigue con la copia local.
  function sincronizar() {
    if (!SH.Net || !SH.Net.online || !SH.Net.client) return Promise.resolve();
    return SH.Net.missions().then(function (ms) {
      if (ms && ms.length) C.missions = ms;
      return SH.Net.progress();
    }).then(function (rows) {
      (rows || []).forEach(function (r) {
        if (!r.completed) return;
        var p = C.progress[r.mission_id] || {};
        p.completed = true;
        if (r.best_time_s && (!p.best || r.best_time_s < p.best)) p.best = r.best_time_s;
        C.progress[r.mission_id] = p;
      });
      guardar();
    }).catch(function () { /* sin conexión: da igual */ });
  }

  function superada(id) { return !!(C.progress[id] && C.progress[id].completed); }

  function desbloqueada(i) {
    if (i === 0) return true;
    return superada(C.missions[i - 1].id);
  }

  function primeraPendiente() {
    for (var i = 0; i < C.missions.length; i++) {
      if (!superada(C.missions[i].id)) return i;
    }
    return C.missions.length - 1;
  }

  // ------------------------------------------------------------ pantalla
  C.open = function () {
    el.list = $('campList');
    el.err = $('campErr');
    cargar();
    render();
    SH.ui.setMode('campaign');
    sincronizar().then(render);
  };

  function fmt(t) {
    var m = Math.floor(t / 60), s = Math.floor(t % 60);
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  var ETIQUETA = {
    fusibles: 'FUSIBLES', purga: 'NIDOS', rescate: 'RESCATE', aguantar: 'AGUANTAR'
  };

  function render() {
    if (!el.list) return;
    var html = '';
    for (var i = 0; i < C.missions.length; i++) {
      var m = C.missions[i];
      var abierta = desbloqueada(i);
      var hecha = superada(m.id);
      var pr = C.progress[m.id] || {};
      var estado = hecha ? ('SUPERADA' + (pr.best ? ' · ' + fmt(pr.best) : ''))
                         : (abierta ? (ETIQUETA[m.objective || 'fusibles'] + ' · ' +
                                       m.team_lives + ' VIDAS')
                                    : 'BLOQUEADA');
      html += '<button class="miss' + (hecha ? ' done' : '') + '" data-camp="' + m.id + '"' +
              (abierta ? '' : ' disabled') + '>' +
              '<span class="num">' + m.order_index + '</span>' +
              '<span class="nm">' + esc(m.name) + '</span>' +
              '<span class="st' + (hecha ? ' done' : '') + '">' + estado + '</span>' +
              '</button>';
    }
    el.list.innerHTML = html;

    var hechas = C.missions.filter(function (m) { return superada(m.id); }).length;
    var t = $('campProg');
    if (t) {
      t.textContent = hechas + ' DE ' + C.missions.length + ' SUPERADAS';
      if (!C.persiste) t.textContent += ' · SIN GUARDAR EN ESTE NAVEGADOR';
    }
  }

  function esc(s) {
    return String(s).replace(/[<>&"]/g, function (c) {
      return { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c];
    });
  }

  // ------------------------------------------------------------ jugar
  C.lanzar = function (id) {
    var m = null;
    for (var i = 0; i < C.missions.length; i++) if (C.missions[i].id === id) m = C.missions[i];
    if (!m) return;
    C.active = true;
    C.actual = m;
    // semilla nueva en cada intento: el plano es el de la misión, pero el
    // reparto de objetos y pilares cambia, así no te lo aprendes de memoria
    SH.ui.startMission(m, (Math.random() * 2147483647) | 0);
  };

  C.reintentar = function () {
    if (C.actual) C.lanzar(C.actual.id);
  };

  C.siguiente = function () {
    if (!C.actual) { C.open(); return; }
    var i = C.missions.indexOf(C.actual);
    if (i >= 0 && i + 1 < C.missions.length && superada(C.actual.id)) {
      C.lanzar(C.missions[i + 1].id);
    } else {
      C.open();
    }
  };

  C.haySiguiente = function () {
    if (!C.actual) return false;
    var i = C.missions.indexOf(C.actual);
    return superada(C.actual.id) && i >= 0 && i + 1 < C.missions.length;
  };

  // Fin de misión: se anota aquí y, si hay conexión, también en el servidor.
  C.onRunEnd = function (outcome, duration, beastId) {
    if (!C.active || !C.actual) return;
    var id = C.actual.id;
    var p = C.progress[id] || { completed: false, attempts: 0 };
    p.attempts = (p.attempts || 0) + 1;
    if (outcome === 'win') {
      p.completed = true;
      if (!p.best || duration < p.best) p.best = duration;
    }
    C.progress[id] = p;
    guardar();

    if (SH.Net && SH.Net.online && SH.Net.rpc) {
      SH.Net.rpc('record_solo_run', {
        p_mission: id, p_outcome: outcome,
        p_duration: duration, p_beast: beastId || null
      }).catch(function () { /* offline: ya está guardado en local */ });
    }
  };

  C.salir = function () { C.active = false; C.actual = null; };

  // ------------------------------------------------------------ enganches
  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-camp]') : null;
    if (b && !b.disabled) C.lanzar(b.dataset.camp);
  });

  C.action = function (act) {
    switch (act) {
      case 'campaign':   C.open(); return true;
      case 'campRetry':  C.reintentar(); return true;
      case 'campNext':   C.siguiente(); return true;
      case 'campList':   C.salir(); C.open(); return true;
    }
    return false;
  };

  window.addEventListener('load', cargar);

  SH.Campaign = C;

})(window.SH);
