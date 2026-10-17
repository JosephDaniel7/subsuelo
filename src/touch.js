// ============================================================================
// CONTROLES TÁCTILES
//
// En el móvil no hay ratón ni bloqueo de puntero, así que:
//   · mitad izquierda = joystick analógico (aparece donde pongas el dedo)
//   · mitad derecha   = arrastrar para mirar
//   · botones         = interactuar, linterna, agacharse, enfocar, botiquín
//
// Correr no lleva botón: se corre empujando el joystick hasta el borde, que es
// como se hace en cualquier juego del móvil y libera un dedo.
// ============================================================================
(function (SH) {
  'use strict';

  var isTouch = ('ontouchstart' in window) ||
                (navigator.maxTouchPoints > 0) ||
                (navigator.msMaxTouchPoints > 0);

  var T = {
    enabled: isTouch,
    axis: { x: 0, y: 0 },     // -1..1, ya normalizado
    sprint: false,
    active: false             // ¿estamos en partida?
  };

  var root = null, stickBase = null, stickKnob = null, btnInteract = null;
  var moveId = null, lookId = null;
  var origin = { x: 0, y: 0 };
  var STICK_R = 62;           // px de recorrido máximo

  // ------------------------------------------------------------ interfaz
  function build() {
    root = document.createElement('div');
    root.id = 'touchui';
    // El orden manda: la E va la última para que quede a la derecha del todo.
    root.innerHTML =
      '<div id="tStick"><div id="tKnob"></div></div>' +
      '<button id="tEsc">PAUSA</button>' +
      '<div id="tBtns">' +
        '<button class="tb tb-sm" data-k="med">BOTIQUÍN</button>' +
        '<button class="tb" data-k="crouch">AGACHAR</button>' +
        '<button class="tb" data-k="focus">ENFOCAR</button>' +
        '<button class="tb" data-k="flash">LUZ</button>' +
        '<button class="tb tb-big" data-k="use">E</button>' +
      '</div>' +
      '<div id="tHint">GIRA EL MÓVIL</div>';
    document.body.appendChild(root);
    stickBase = document.getElementById('tStick');
    stickKnob = document.getElementById('tKnob');
    btnInteract = root.querySelector('[data-k="use"]');

    // Los botones no deben robarle el dedo a la cámara: se manejan aparte.
    root.querySelectorAll('.tb').forEach(function (b) {
      b.addEventListener('touchstart', function (e) {
        e.preventDefault(); e.stopPropagation();
        press(b.dataset.k, true, b);
      }, { passive: false });
      b.addEventListener('touchend', function (e) {
        e.preventDefault(); e.stopPropagation();
        press(b.dataset.k, false, b);
      }, { passive: false });
      b.addEventListener('touchcancel', function () { press(b.dataset.k, false, b); });
    });

    // Pausa. Se maneja con click para que valga también con ratón en un
    // portátil táctil, y se para la propagación para no mover la cámara.
    var esc = document.getElementById('tEsc');
    esc.addEventListener('touchstart', function (e) { e.preventDefault(); e.stopPropagation(); });
    esc.addEventListener('touchend', function (e) {
      e.preventDefault(); e.stopPropagation();
      if (SH.input) SH.input.press('Escape');
    }, { passive: false });
    esc.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      if (SH.input) SH.input.press('Escape');
    });
  }

  // ------------------------------------------------------------ botones
  // La partida empieza con la linterna encendida: el botón debe salir marcado.
  var toggles = { flash: true, crouch: false };

  function press(k, down, node) {
    if (!SH.input) return;
    if (node) node.classList.toggle('on', down || (k in toggles && toggles[k]));

    switch (k) {
      case 'use':
        // pulsar interactúa; mantener sirve para reanimar a un compañero
        if (down) SH.input.press('KeyE');
        else SH.input.release('KeyE');
        break;
      case 'med':
        if (down) SH.input.tap('KeyQ');
        break;
      case 'focus':
        SH.input.focus(down);
        break;
      case 'flash':
        if (down) {
          toggles.flash = !toggles.flash;
          SH.input.tap('KeyF');
          node.classList.toggle('on', toggles.flash);
        }
        break;
      case 'crouch':
        if (down) {
          toggles.crouch = !toggles.crouch;
          SH.input.setKey('ControlLeft', toggles.crouch);
          node.classList.toggle('on', toggles.crouch);
        }
        break;
    }
  }

  // ------------------------------------------------------------ dedos
  function onStart(e) {
    if (!T.active) return;
    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i];
      if (t.target && t.target.closest && t.target.closest('.tb')) continue;
      var izquierda = t.clientX < window.innerWidth * 0.45;
      if (izquierda && moveId === null) {
        moveId = t.identifier;
        origin.x = t.clientX; origin.y = t.clientY;
        stickBase.style.left = t.clientX + 'px';
        stickBase.style.top = t.clientY + 'px';
        stickBase.style.opacity = '1';
        knob(0, 0);
      } else if (!izquierda && lookId === null) {
        lookId = t.identifier;
        origin.lx = t.clientX; origin.ly = t.clientY;
      }
    }
    if (moveId !== null || lookId !== null) e.preventDefault();
  }

  function onMove(e) {
    if (!T.active) return;
    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i];
      if (t.identifier === moveId) {
        var dx = t.clientX - origin.x, dy = t.clientY - origin.y;
        var d = Math.hypot(dx, dy);
        var cl = Math.min(d, STICK_R);
        var nx = d > 0.001 ? dx / d : 0, ny = d > 0.001 ? dy / d : 0;
        knob(nx * cl, ny * cl);
        T.axis.x = nx * (cl / STICK_R);
        T.axis.y = ny * (cl / STICK_R);
        T.sprint = (cl / STICK_R) > 0.85 && T.axis.y < -0.3;
      } else if (t.identifier === lookId) {
        SH.input.look(t.clientX - origin.lx, t.clientY - origin.ly);
        origin.lx = t.clientX; origin.ly = t.clientY;
      }
    }
    e.preventDefault();
  }

  function onEnd(e) {
    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i];
      if (t.identifier === moveId) {
        moveId = null;
        T.axis.x = T.axis.y = 0; T.sprint = false;
        stickBase.style.opacity = '0';
        knob(0, 0);
      } else if (t.identifier === lookId) {
        lookId = null;
      }
    }
  }

  function knob(x, y) {
    stickKnob.style.transform = 'translate(' + (x - 22) + 'px,' + (y - 22) + 'px)';
  }

  // ------------------------------------------------------------ estado
  T.setActive = function (on) {
    T.active = on;
    if (!root) return;
    root.classList.toggle('playing', on);
    if (on) {
      // estado inicial de una partida
      toggles.flash = true; toggles.crouch = false;
      var f = root.querySelector('[data-k="flash"]');
      if (f) f.classList.add('on');
      var c = root.querySelector('[data-k="crouch"]');
      if (c) c.classList.remove('on');
    } else {
      T.axis.x = T.axis.y = 0; T.sprint = false;
      moveId = lookId = null;
      stickBase.style.opacity = '0';
      toggles.crouch = false;
      root.querySelectorAll('.tb').forEach(function (b) { b.classList.remove('on'); });
      if (SH.input) SH.input.setKey('ControlLeft', false);
    }
    checkOrientation();
  };

  // El botón de interactuar solo se enciende cuando hay algo delante: en el
  // móvil no cabe un texto de ayuda permanente.
  T.setPrompt = function (txt) {
    if (!btnInteract) return;
    btnInteract.classList.toggle('ready', !!txt);
  };

  // Pantalla completa: en el móvil gana muchísimo sitio y evita que la barra
  // del navegador se coma el HUD.
  T.goFullscreen = function () {
    var d = document.documentElement;
    var fn = d.requestFullscreen || d.webkitRequestFullscreen;
    if (fn) { try { fn.call(d); } catch (e) {} }
    if (screen.orientation && screen.orientation.lock) {
      try { screen.orientation.lock('landscape').catch(function () {}); } catch (e) {}
    }
  };

  function checkOrientation() {
    if (!root) return;
    var portrait = window.innerHeight > window.innerWidth;
    root.classList.toggle('portrait', portrait && T.active);
  }

  if (isTouch) {
    window.addEventListener('load', function () {
      build();
      document.addEventListener('touchstart', onStart, { passive: false });
      document.addEventListener('touchmove', onMove, { passive: false });
      document.addEventListener('touchend', onEnd);
      document.addEventListener('touchcancel', onEnd);
      window.addEventListener('resize', checkOrientation);
      window.addEventListener('orientationchange', checkOrientation);
      document.body.classList.add('is-touch');
      checkOrientation();
    });
  }

  SH.touch = T;

})(window.SH);
