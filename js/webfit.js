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
        var sh = TV.fitShift || [0, 0];     // deslocamento da proteção de tela (js/saver.js), junto com a escala
        b.style.transform = (sh[0] || sh[1] ? "translate(" + sh[0] + "px," + sh[1] + "px) " : "") + "scale(" + s + ")";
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

    /* ---------- Tela cheia (botão no canto superior direito) ----------
       Android (Chrome): API de tela cheia. iPhone: o Safari não permite em páginas;
       lá use Compartilhar > Adicionar à Tela de Início (abre sem barras). */
    var de = doc.documentElement;
    var reqFs = de.requestFullscreen || de.webkitRequestFullscreen || de.msRequestFullscreen;
    var standalone = !!(global.navigator.standalone || (global.matchMedia && global.matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches));
    function isFs() { return !!(doc.fullscreenElement || doc.webkitFullscreenElement); }
    function save(v) { try { global.localStorage.setItem("apltv.fullscreen", v ? "1" : "0"); } catch (e) {} }
    function wants() { try { return global.localStorage.getItem("apltv.fullscreen") === "1"; } catch (e) { return false; } }
    function enter() {
        try {
            var p = reqFs.call(de);
            if (p && p.then) p.then(function () {
                try { if (global.screen.orientation && global.screen.orientation.lock) global.screen.orientation.lock("landscape").catch(function () {}); } catch (e) {}
            }, function () {});
        } catch (e) {}
    }
    function leave() {
        try { (doc.exitFullscreen || doc.webkitExitFullscreen || doc.msExitFullscreen).call(doc); } catch (e) {}
    }
    if (reqFs && !standalone) {
        var btn = doc.createElement("button");
        btn.type = "button";
        btn.setAttribute("aria-label", "Tela cheia / Fullscreen");
        btn.style.cssText = "position:fixed;top:12px;right:calc(12px + env(safe-area-inset-right, 0px));z-index:10000;width:46px;height:46px;" +
            "border:1.5px solid rgba(255,255,255,.7);border-radius:12px;background:rgba(40,40,48,.85);color:#fff;" +
            "font:600 26px/42px -apple-system,Segoe UI,sans-serif;text-align:center;padding:0;box-shadow:0 2px 10px rgba(0,0,0,.6);" +
            "opacity:.95;touch-action:manipulation;-webkit-tap-highlight-color:transparent;";
        function paint() { btn.textContent = isFs() ? "\u2715" : "\u26F6"; btn.title = isFs() ? "Sair da tela cheia" : "Tela cheia"; }
        // o toque no botão não deve virar tecla do controle (js/touch.js escuta o documento)
        ["touchstart", "touchmove", "touchend", "mousedown", "click"].forEach(function (ev) {
            btn.addEventListener(ev, function (e) { e.stopPropagation(); }, false);
        });
        btn.addEventListener("click", function (e) {
            e.preventDefault();
            if (isFs()) { save(false); leave(); } else { save(true); enter(); }
        }, false);
        function mount() { if (!btn.parentNode) doc.documentElement.appendChild(btn); paint(); }
        if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", mount); else mount();
        ["fullscreenchange", "webkitfullscreenchange"].forEach(function (ev) {
            doc.addEventListener(ev, function () { paint(); setTimeout(fit, 150); setTimeout(fit, 500); });
        });
        // se você deixou em tela cheia da última vez, o primeiro toque na página volta para ela (o navegador exige um toque)
        if (wants()) {
            var again = function () { doc.removeEventListener("touchend", again, true); if (!isFs()) enter(); };
            doc.addEventListener("touchend", again, true);
        }
    }
})(window);
