(function (SH) {
  'use strict';

  function Audio() {
    this.ready = false;
    this.ctx = null;
    this.muted = false;
    this.vol = 0.85;
  }

  Audio.prototype.init = function () {
    if (this.ready) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    var ctx = new AC();
    this.ctx = ctx;

    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 6;
    comp.attack.value = 0.004;
    comp.release.value = 0.25;
    comp.connect(ctx.destination);

    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.vol;
    this.master.connect(comp);

    // Buffer de ruido blanco reutilizable
    var len = Math.floor(ctx.sampleRate * 2);
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;

    this._buildAmbient();
    this.ready = true;
  };

  Audio.prototype.resume = function () {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  };

  Audio.prototype.setMuted = function (m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : this.vol;
  };

  Audio.prototype.setVolume = function (v) {
    this.vol = SH.clamp(v, 0, 1);
    if (this.master && !this.muted) this.master.gain.value = this.vol;
  };

  // ---- helpers ----

  Audio.prototype._noise = function () {
    var s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    s.loop = true;
    return s;
  };

  Audio.prototype._pan = function (p) {
    if (this.ctx.createStereoPanner) {
      var n = this.ctx.createStereoPanner();
      n.pan.value = SH.clamp(p, -1, 1);
      return n;
    }
    var g = this.ctx.createGain();
    return g;
  };

  Audio.prototype._env = function (node, t0, a, d, peak) {
    var g = node.gain;
    g.cancelScheduledValues(t0);
    g.setValueAtTime(0.0001, t0);
    g.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t0 + a);
    g.exponentialRampToValueAtTime(0.0001, t0 + a + d);
  };

  // ---- capas ambientales continuas ----

  Audio.prototype._buildAmbient = function () {
    var ctx = this.ctx, t = ctx.currentTime;

    // Zumbido base de la instalación
    this.ambGain = ctx.createGain();
    this.ambGain.gain.value = 0.0;
    this.ambGain.connect(this.master);

    var lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 190; lp.Q.value = 3;
    lp.connect(this.ambGain);

    var o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 37;
    var o2 = ctx.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = 37.7;
    var og = ctx.createGain(); og.gain.value = 0.5;
    o1.connect(og); o2.connect(og); og.connect(lp);
    o1.start(t); o2.start(t);

    // Corriente de aire / conductos
    var n = this._noise();
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 340; bp.Q.value = 0.6;
    var ng = ctx.createGain(); ng.gain.value = 0.10;
    n.connect(bp); bp.connect(ng); ng.connect(this.ambGain);
    n.start(t);

    var lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.07;
    var lfoG = ctx.createGain(); lfoG.gain.value = 0.05;
    lfo.connect(lfoG); lfoG.connect(ng.gain);
    lfo.start(t);

    // Capa de persecución (dread)
    this.dreadGain = ctx.createGain();
    this.dreadGain.gain.value = 0.0001;
    this.dreadGain.connect(this.master);

    var dlp = ctx.createBiquadFilter();
    dlp.type = 'lowpass'; dlp.frequency.value = 420; dlp.Q.value = 6;
    dlp.connect(this.dreadGain);

    var d1 = ctx.createOscillator(); d1.type = 'sawtooth'; d1.frequency.value = 82;
    var d2 = ctx.createOscillator(); d2.type = 'square'; d2.frequency.value = 55.3;
    var dg = ctx.createGain(); dg.gain.value = 0.35;
    d1.connect(dg); d2.connect(dg); dg.connect(dlp);
    d1.start(t); d2.start(t);

    var trem = ctx.createOscillator(); trem.type = 'sine'; trem.frequency.value = 6.2;
    var tremG = ctx.createGain(); tremG.gain.value = 0.5;
    trem.connect(tremG); tremG.connect(dg.gain);
    trem.start(t);
  };

  // nivel 0..1 de ambiente, 0..1 de tensión
  Audio.prototype.setMood = function (amb, tension) {
    if (!this.ready) return;
    var t = this.ctx.currentTime;
    this.ambGain.gain.setTargetAtTime(0.18 + amb * 0.25, t, 0.6);
    this.dreadGain.gain.setTargetAtTime(Math.max(0.0001, tension * tension * 0.30), t, 0.35);
  };

  // ---- efectos puntuales ----

  // Paso del jugador en tres capas: impacto del talón, peso del cuerpo y roce
  // de la suela. La variación de tono evita que suene a bucle.
  Audio.prototype.step = function (vol, crouch, sprint) {
    if (!this.ready) return;
    var ctx = this.ctx, t = ctx.currentTime;
    var v = 0.86 + Math.random() * 0.38;

    var n = this._noise();
    var f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = (crouch ? 400 : (sprint ? 1500 : 1050)) * v;
    var hp = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 150;
    var g = ctx.createGain();
    n.connect(f); f.connect(hp); hp.connect(g); g.connect(this.master);
    this._env(g, t, 0.005, crouch ? 0.05 : (sprint ? 0.13 : 0.09), vol * 0.30);
    n.start(t); n.stop(t + 0.3);

    var o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(96 * v, t);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.12);
    var g2 = ctx.createGain();
    o.connect(g2); g2.connect(this.master);
    this._env(g2, t, 0.004, 0.13, vol * (crouch ? 0.10 : 0.22));
    o.start(t); o.stop(t + 0.28);

    if (!crouch) {
      var n2 = this._noise();
      var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.9;
      bp.frequency.setValueAtTime(2700 * v, t + 0.03);
      bp.frequency.exponentialRampToValueAtTime(1150, t + 0.03 + (sprint ? 0.16 : 0.10));
      var g3 = ctx.createGain();
      n2.connect(bp); bp.connect(g3); g3.connect(this.master);
      this._env(g3, t + 0.03, 0.02, sprint ? 0.16 : 0.09, vol * (sprint ? 0.12 : 0.06));
      n2.start(t + 0.03); n2.stop(t + 0.32);
    }
  };

  // Herramientas cortas para componer pisadas de cada especie
  Audio.prototype._thump = function (head, t, freq, drop, dec, vol, type) {
    var ctx = this.ctx;
    var o = ctx.createOscillator(); o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(12, drop), t + dec * 0.8);
    var g = ctx.createGain();
    o.connect(g); g.connect(head);
    this._env(g, t, 0.004, dec, vol);
    o.start(t); o.stop(t + dec + 0.12);
  };

  Audio.prototype._burst = function (head, t, type, f0, f1, dur, vol, q) {
    var ctx = this.ctx;
    var n = this._noise();
    var f = ctx.createBiquadFilter();
    f.type = type; f.Q.value = q || 1;
    f.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    var g = ctx.createGain();
    n.connect(f); f.connect(g); g.connect(head);
    this._env(g, t, 0.004, dur, vol);
    n.start(t); n.stop(t + dur + 0.12);
  };

  // Paso de la criatura. Cada especie pisa distinto: es la pista que te dice
  // qué te está buscando antes de verlo. `drag` alterna la pierna que cojea.
  Audio.prototype.creatureStep = function (vol, pan, muffled, drag, style, pitch) {
    if (!this.ready || vol <= 0.012) return;
    style = style || 'wet';
    if (style === 'none') return;
    pitch = pitch || 1;

    var ctx = this.ctx, t = ctx.currentTime;
    var out = this._pan(pan);
    out.connect(this.master);
    var head = out;
    if (muffled) {
      var mf = ctx.createBiquadFilter();
      mf.type = 'lowpass'; mf.frequency.value = 330; mf.Q.value = 0.6;
      mf.connect(out); head = mf;
      vol *= 0.72;
    }
    var v = (0.88 + Math.random() * 0.3) * pitch;

    switch (style) {
      case 'heavy':   // EL CIEGO: mole enorme, golpe sordo
        this._thump(head, t, 48 * v, 22, 0.30, vol * 0.75);
        this._burst(head, t, 'lowpass', 200 * v, 200 * v, 0.22, vol * 0.40);
        if (drag) this._burst(head, t + 0.05, 'bandpass', 900 * v, 300, 0.40, vol * 0.22, 0.8);
        break;

      case 'boom':    // EL COLOSO: retumba la planta entera
        this._thump(head, t, 38 * v, 16, 0.45, vol * 0.95);
        this._burst(head, t, 'lowpass', 150 * v, 150 * v, 0.30, vol * 0.50);
        this._thump(head, t + 0.09, 26 * v, 14, 0.5, vol * 0.35);   // eco del peso
        break;

      case 'claws':   // EL SABUESO: uñas contra el hormigón
        for (var i = 0; i < 3; i++) {
          this._burst(head, t + i * 0.016, 'highpass', 2600 * v, 2600 * v, 0.05, vol * 0.26);
        }
        this._thump(head, t, 120 * v, 60, 0.09, vol * 0.22);
        break;

      case 'skitter': // EL DESGARRADO: manos y pies a destiempo
        this._burst(head, t, 'bandpass', 1700 * v, 700, 0.09, vol * 0.30, 1.2);
        this._thump(head, t, 90 * v, 44, 0.11, vol * 0.28);
        if (drag) this._burst(head, t + 0.07, 'highpass', 3200 * v, 3200 * v, 0.06, vol * 0.18);
        break;

      case 'ember':   // EL HORNO: pezuña al rojo, chisporrotea
        this._thump(head, t, 62 * v, 28, 0.22, vol * 0.55);
        this._burst(head, t, 'lowpass', 260 * v, 260 * v, 0.16, vol * 0.32);
        for (i = 0; i < 4; i++) {
          this._burst(head, t + 0.02 + Math.random() * 0.22, 'bandpass',
                      2200 + Math.random() * 2600, 1400, 0.05, vol * 0.14, 3);
        }
        break;

      case 'sludge':  // LOS AHOGADOS: pie empapado
        this._burst(head, t, 'bandpass', 700 * v, 180, 0.30, vol * 0.34, 1.1);
        this._thump(head, t, 66 * v, 30, 0.18, vol * 0.34);
        this._burst(head, t + 0.10, 'bandpass', 1400 * v, 500, 0.16, vol * 0.16, 2);
        break;

      default:        // 'wet' — EL COSIDO
        if (drag) {
          this._burst(head, t, 'bandpass', 1500 * v, 430, 0.34, vol * 0.26, 0.8);
          this._thump(head, t, 58 * v, 38, 0.30, vol * 0.22);
        } else {
          this._thump(head, t, 74 * v, 31, 0.19, vol * 0.55);
          this._burst(head, t, 'lowpass', 320 * v, 320 * v, 0.13, vol * 0.38);
          this._burst(head, t + 0.01, 'bandpass', 950 * v, 300, 0.12, vol * 0.20, 1.6);
        }
    }
  };

  // Respiración húmeda de la criatura a corta distancia
  Audio.prototype.rattle = function (vol, pan) {
    if (!this.ready || vol <= 0.02) return;
    var ctx = this.ctx, t = ctx.currentTime;
    var out = this._pan(pan); out.connect(this.master);

    var n = this._noise();
    var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.1;
    bp.frequency.setValueAtTime(240, t);
    bp.frequency.linearRampToValueAtTime(520, t + 0.35);
    bp.frequency.linearRampToValueAtTime(190, t + 0.8);
    var g = ctx.createGain();
    n.connect(bp); bp.connect(g); g.connect(out);
    this._env(g, t, 0.12, 0.7, vol * 0.30);
    n.start(t); n.stop(t + 0.95);

    var trem = ctx.createOscillator(); trem.type = 'sine'; trem.frequency.value = 17;
    var tg = ctx.createGain(); tg.gain.value = vol * 0.12;
    trem.connect(tg); tg.connect(g.gain);
    trem.start(t); trem.stop(t + 0.95);
  };

  // Jadeo del jugador (aliento agotado o herido)
  Audio.prototype.breath = function (inten) {
    if (!this.ready) return;
    var ctx = this.ctx, t = ctx.currentTime;
    var n = this._noise();
    var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.85;
    var up = Math.random() < 0.5;
    bp.frequency.setValueAtTime(up ? 480 : 900, t);
    bp.frequency.exponentialRampToValueAtTime(up ? 950 : 420, t + 0.34);
    var g = ctx.createGain();
    n.connect(bp); bp.connect(g); g.connect(this.master);
    this._env(g, t, 0.09, 0.30, 0.05 + inten * 0.16);
    n.start(t); n.stop(t + 0.5);
  };

  // Impacto húmedo (te alcanzan)
  Audio.prototype.squelch = function (vol) {
    if (!this.ready) return;
    var ctx = this.ctx, t = ctx.currentTime;
    var n = this._noise();
    var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.3;
    bp.frequency.setValueAtTime(1300, t);
    bp.frequency.exponentialRampToValueAtTime(220, t + 0.26);
    var g = ctx.createGain();
    n.connect(bp); bp.connect(g); g.connect(this.master);
    this._env(g, t, 0.004, 0.26, vol * 0.45);
    n.start(t); n.stop(t + 0.4);

    var o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.22);
    var g2 = ctx.createGain();
    o.connect(g2); g2.connect(this.master);
    this._env(g2, t, 0.003, 0.24, vol * 0.5);
    o.start(t); o.stop(t + 0.38);
  };

  Audio.prototype.doorMove = function (vol) {
    if (!this.ready) return;
    var ctx = this.ctx, t = ctx.currentTime;
    var o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(70, t);
    o.frequency.linearRampToValueAtTime(150, t + 0.45);
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 620; bp.Q.value = 7;
    var g = ctx.createGain();
    o.connect(bp); bp.connect(g); g.connect(this.master);
    this._env(g, t, 0.05, 0.5, vol * 0.22);
    o.start(t); o.stop(t + 0.7);

    var n = this._noise();
    var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 1.2;
    var g2 = ctx.createGain();
    n.connect(f); f.connect(g2); g2.connect(this.master);
    this._env(g2, t, 0.08, 0.4, vol * 0.06);
    n.start(t); n.stop(t + 0.6);
  };

  Audio.prototype.slam = function (vol) {
    if (!this.ready) return;
    var ctx = this.ctx, t = ctx.currentTime;
    var n = this._noise();
    var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500;
    var g = ctx.createGain();
    n.connect(f); f.connect(g); g.connect(this.master);
    this._env(g, t, 0.003, 0.28, vol * 0.5);
    n.start(t); n.stop(t + 0.4);

    var o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.25);
    var g2 = ctx.createGain();
    o.connect(g2); g2.connect(this.master);
    this._env(g2, t, 0.004, 0.3, vol * 0.4);
    o.start(t); o.stop(t + 0.4);
  };

  Audio.prototype.bang = function (vol, pan) {
    if (!this.ready) return;
    var ctx = this.ctx, t = ctx.currentTime;
    var p = this._pan(pan || 0);
    p.connect(this.master);
    var n = this._noise();
    var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 1.1;
    var g = ctx.createGain();
    n.connect(f); f.connect(g); g.connect(p);
    this._env(g, t, 0.002, 0.22, vol * 0.55);
    n.start(t); n.stop(t + 0.35);

    var o = ctx.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(210, t);
    o.frequency.exponentialRampToValueAtTime(90, t + 0.3);
    var g2 = ctx.createGain();
    o.connect(g2); g2.connect(p);
    this._env(g2, t, 0.003, 0.32, vol * 0.35);
    o.start(t); o.stop(t + 0.45);
  };

  Audio.prototype.pickup = function () {
    if (!this.ready) return;
    var ctx = this.ctx, t = ctx.currentTime;
    [520, 690].forEach(function (fr, i) {
      var o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = fr;
      var g = ctx.createGain();
      o.connect(g); g.connect(this.master);
      this._env(g, t + i * 0.07, 0.01, 0.16, 0.10);
      o.start(t + i * 0.07); o.stop(t + i * 0.07 + 0.25);
    }, this);
  };

  Audio.prototype.click = function () {
    if (!this.ready) return;
    var ctx = this.ctx, t = ctx.currentTime;
    var n = this._noise();
    var f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2600;
    var g = ctx.createGain();
    n.connect(f); f.connect(g); g.connect(this.master);
    this._env(g, t, 0.001, 0.035, 0.22);
    n.start(t); n.stop(t + 0.08);
  };

  Audio.prototype.hurt = function () {
    if (!this.ready) return;
    var ctx = this.ctx, t = ctx.currentTime;
    var o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(220, t);
    o.frequency.exponentialRampToValueAtTime(60, t + 0.45);
    var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    var g = ctx.createGain();
    o.connect(f); f.connect(g); g.connect(this.master);
    this._env(g, t, 0.006, 0.5, 0.34);
    o.start(t); o.stop(t + 0.6);

    var n = this._noise();
    var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500;
    var g2 = ctx.createGain();
    n.connect(bp); bp.connect(g2); g2.connect(this.master);
    this._env(g2, t, 0.004, 0.22, 0.3);
    n.start(t); n.stop(t + 0.3);
  };

  // Voz de la criatura. Cada especie tiene la suya.
  Audio.prototype.growl = function (vol, pan, style, pitch) {
    if (!this.ready || vol <= 0.01) return;
    style = style || 'low';
    if (style === 'none') return;
    pitch = pitch || 1;

    var ctx = this.ctx, t = ctx.currentTime;
    var p = this._pan(pan);
    p.connect(this.master);
    var self = this;

    function voice(type, f0, f1, dur, lfoHz, lfoAmt, lpf, q, amp, atk) {
      var o = ctx.createOscillator(); o.type = type;
      o.frequency.setValueAtTime(f0 * pitch, t);
      o.frequency.linearRampToValueAtTime(f1 * pitch, t + dur);
      if (lfoHz) {
        var lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = lfoHz;
        var lg = ctx.createGain(); lg.gain.value = lfoAmt;
        lfo.connect(lg); lg.connect(o.frequency);
        lfo.start(t); lfo.stop(t + dur + 0.3);
      }
      var f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = lpf; f.Q.value = q;
      var g = ctx.createGain();
      o.connect(f); f.connect(g); g.connect(p);
      self._env(g, t, atk || 0.18, dur, vol * amp);
      o.start(t); o.stop(t + dur + 0.3);
    }
    function breathy(f0, f1, dur, amp, q) {
      var n = self._noise();
      var bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.Q.value = q || 1.4;
      bp.frequency.setValueAtTime(f0, t);
      bp.frequency.linearRampToValueAtTime(f1, t + dur);
      var g = ctx.createGain();
      n.connect(bp); bp.connect(g); g.connect(p);
      self._env(g, t, 0.16, dur, vol * amp);
      n.start(t); n.stop(t + dur + 0.2);
    }

    switch (style) {
      case 'voice':    // EL DESGARRADO: casi una persona, y eso es lo peor
        voice('sawtooth', 210, 160, 0.9, 5.5, 26, 1300, 7, 0.30, 0.08);
        voice('sawtooth', 318, 236, 0.9, 5.5, 18, 2200, 9, 0.14, 0.08);
        breathy(700, 380, 0.8, 0.10, 2.2);
        break;
      case 'breath':   // EL CIEGO: te está escuchando
        breathy(180, 520, 0.55, 0.30, 0.9);
        breathy(520, 150, 0.75, 0.26, 0.9);
        voice('sine', 44, 38, 1.0, 3, 4, 200, 2, 0.16, 0.25);
        break;
      case 'snarl':    // EL SABUESO
        voice('sawtooth', 120, 92, 0.55, 22, 30, 1500, 5, 0.34, 0.03);
        breathy(900, 420, 0.5, 0.20, 1.1);
        break;
      case 'roar':     // EL HORNO
        voice('sawtooth', 70, 120, 0.35, 8, 16, 900, 6, 0.42, 0.05);
        voice('sawtooth', 120, 46, 0.9, 6, 20, 700, 6, 0.36, 0.05);
        breathy(300, 1500, 0.7, 0.18, 0.8);
        break;
      case 'bellow':   // EL COLOSO
        voice('sawtooth', 46, 34, 1.6, 3.5, 8, 420, 5, 0.55, 0.20);
        voice('square', 23, 18, 1.6, 3.5, 4, 260, 3, 0.22, 0.25);
        break;
      case 'gurgle':   // LOS AHOGADOS
        breathy(160, 240, 0.9, 0.30, 6);
        voice('triangle', 82, 64, 0.9, 14, 24, 500, 4, 0.20, 0.12);
        breathy(430, 180, 0.6, 0.14, 8);
        break;
      default:         // 'low' — EL COSIDO
        voice('sawtooth', 58 + Math.random() * 14, 42 + Math.random() * 10, 1.0,
              11 + Math.random() * 6, 14, 700, 4, 0.50);
        breathy(260, 260, 0.9, 0.25);
    }
  };

  // Grito señuelo del DESGARRADO: suena a alguien pidiendo ayuda desde otro sitio
  Audio.prototype.decoy = function (vol, pan) {
    if (!this.ready || vol <= 0.02) return;
    var ctx = this.ctx, t = ctx.currentTime, self = this;
    var p = this._pan(pan);
    var rev = ctx.createBiquadFilter();
    rev.type = 'lowpass'; rev.frequency.value = 1800;   // suena "lejos"
    rev.connect(p); p.connect(this.master);

    [[300, 470, 0.34], [455, 300, 0.5]].forEach(function (seg, i) {
      var o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(seg[0], t + i * 0.36);
      o.frequency.linearRampToValueAtTime(seg[1], t + i * 0.36 + seg[2]);
      var vib = ctx.createOscillator(); vib.type = 'sine'; vib.frequency.value = 6.2;
      var vg = ctx.createGain(); vg.gain.value = 11;
      vib.connect(vg); vg.connect(o.frequency);
      var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 2.4;
      var g = ctx.createGain();
      o.connect(f); f.connect(g); g.connect(rev);
      self._env(g, t + i * 0.36, 0.07, seg[2], vol * (i ? 0.30 : 0.38));
      o.start(t + i * 0.36); vib.start(t + i * 0.36);
      o.stop(t + i * 0.36 + seg[2] + 0.2); vib.stop(t + i * 0.36 + seg[2] + 0.2);
    });
  };

  Audio.prototype.scream = function (vol) {
    if (!this.ready) return;
    var ctx = this.ctx, t = ctx.currentTime;
    var o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(320, t);
    o.frequency.exponentialRampToValueAtTime(1150, t + 0.18);
    o.frequency.exponentialRampToValueAtTime(240, t + 0.85);
    var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 2.2;
    var g = ctx.createGain();
    o.connect(f); f.connect(g); g.connect(this.master);
    this._env(g, t, 0.03, 0.9, vol * 0.42);
    o.start(t); o.stop(t + 1.1);

    var n = this._noise();
    var hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1200;
    var g2 = ctx.createGain();
    n.connect(hp); hp.connect(g2); g2.connect(this.master);
    this._env(g2, t, 0.03, 0.7, vol * 0.20);
    n.start(t); n.stop(t + 0.9);
  };

  Audio.prototype.heart = function (vol) {
    if (!this.ready) return;
    var ctx = this.ctx, t = ctx.currentTime;
    var self = this;
    [0, 0.19].forEach(function (off, i) {
      var o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(62, t + off);
      o.frequency.exponentialRampToValueAtTime(34, t + off + 0.14);
      var g = ctx.createGain();
      o.connect(g); g.connect(self.master);
      self._env(g, t + off, 0.008, 0.15, vol * (i ? 0.6 : 1) * 0.5);
      o.start(t + off); o.stop(t + off + 0.28);
    });
  };

  Audio.prototype.power = function () {
    if (!this.ready) return;
    var ctx = this.ctx, t = ctx.currentTime;
    var o = ctx.createOscillator(); o.type = 'square';
    o.frequency.setValueAtTime(40, t);
    o.frequency.exponentialRampToValueAtTime(120, t + 1.2);
    var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600;
    var g = ctx.createGain();
    o.connect(f); f.connect(g); g.connect(this.master);
    this._env(g, t, 0.4, 1.1, 0.22);
    o.start(t); o.stop(t + 1.7);
    this.click();
  };

  Audio.prototype.win = function () {
    if (!this.ready) return;
    var ctx = this.ctx, t = ctx.currentTime, self = this;
    [196, 261, 392].forEach(function (fr, i) {
      var o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = fr;
      var g = ctx.createGain();
      o.connect(g); g.connect(self.master);
      self._env(g, t + i * 0.28, 0.06, 1.4, 0.16);
      o.start(t + i * 0.28); o.stop(t + i * 0.28 + 1.6);
    });
  };

  Audio.prototype.lose = function () {
    if (!this.ready) return;
    var ctx = this.ctx, t = ctx.currentTime;
    var o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(28, t + 2.2);
    var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500;
    var g = ctx.createGain();
    o.connect(f); f.connect(g); g.connect(this.master);
    this._env(g, t, 0.05, 2.4, 0.3);
    o.start(t); o.stop(t + 2.6);
  };

  SH.Audio = Audio;

})(window.SH);
