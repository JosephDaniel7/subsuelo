window.SH = window.SH || {};
(function (SH) {
  'use strict';

  SH.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  SH.lerp = function (a, b, t) { return a + (b - a) * t; };

  SH.smoothstep = function (e0, e1, x) {
    var t = SH.clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  };

  // Generador pseudoaleatorio determinista (mulberry32)
  SH.rng = function (seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  // Diferencia angular en [-PI, PI]
  SH.angDiff = function (a, b) {
    var d = (a - b) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  };

  SH.dist = function (ax, ay, bx, by) {
    var dx = ax - bx, dy = ay - by;
    return Math.sqrt(dx * dx + dy * dy);
  };

  SH.choice = function (arr, rand) { return arr[(rand() * arr.length) | 0]; };

})(window.SH);
