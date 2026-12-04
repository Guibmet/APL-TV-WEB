/* ============================================================
   webfit.js: APL TV as a web app on a phone or a tablet (web.html; Safari on iPhone, Chrome on Android).
   The app is drawn on a 1920 x 1080 surface. Here the surface is scaled to fit the screen (black bars around it,
   like the Android app does) and kept fitted when the phone turns. js/touch.js reads TV.fit.scale.
   ============================================================ */
(function (global) {
    "use strict";
    var TV = global.TV = global.TV || {};
    var doc = global.document;
    TV.fit = { scale: 1, left: 0, top: 0 };

    // "turn the phone": shown only while the screen is taller than wide
    var turn = doc.createElement("div");
    turn.id = "turn";
    turn.innerHTML = "<div><b>↻</b><span>Gire o aparelho para a horizontal<br>Rotate your device</span></div>";
    function fit() {
        var vv = global.visualViewport;
        var w = (vv && vv.width) || global.innerWidth, h = (vv && vv.height) || global.innerHeight;
        var s = Math.min(w / 1920, h / 1080);
        var left = Math.max(0, (w - 1920 * s) / 2), top = Math.max(0, (h - 1080 * s) / 2);
        var b = doc.body;
        if (!b) return;
        b.style.position = "absolute";
        b.style.left = left + "px"; b.style.top = top + "px";
        b.style.transformOrigin = "0 0";
        b.style.transform = "scale(" + s + ")";
        TV.fit = { scale: s, left: left, top: top };
        turn.style.display = h > w ? "flex" : "none";
        if (global.scrollX || global.scrollY) global.scrollTo(0, 0);      // the keyboard of the phone may have moved the page
    }
    function start() { if (!turn.parentNode) doc.documentElement.appendChild(turn); fit(); }
    if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", start); else start();
    global.addEventListener("resize", fit);
    global.addEventListener("orientationchange", function () { setTimeout(fit, 120); });
    if (global.visualViewport) global.visualViewport.addEventListener("resize", fit);
    TV.fitNow = fit;
})(window);
