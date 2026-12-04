/* ============================================================
   touch.js: the touch screen of a phone or a tablet.
   The app is made for a remote (arrows, OK, Back). Instead of rewriting every screen, the fingers are
   turned into the keys of that remote, so every screen answers to touch the way it answers to the remote:
   - tap: the focus goes to what was touched (arrow by arrow, the way the remote would), then OK;
   - long press: OK held (the menu of a title, a channel…);
   - swipe: moves the focus (up = down the list, left = next card); a quick flick goes on a little;
   - two fingers tap: Back;
   - player: tap shows the controls, then pauses / resumes; a swipe sideways jumps in the video, a swipe up or
     down changes the channel (Live TV); a tap on the timeline jumps there;
   - typing: the phone's own keyboard opens by itself (TV.editText); a tap anywhere else closes it.
   Does nothing until the first touch: on a TV the remote works as before.
   ============================================================ */
(function (global) {
    "use strict";

    var TV = global.TV;
    if (!TV || !TV.KEY) return;
    var KEY = TV.KEY, doc = document;
    TV.TOUCH = false;

    /* What can have the focus (the classes the style sheets draw as focused), plus what a tap can use */
    var SEL = ".alert__btn,.btn,.card,.chip,.crow,.ep,.gcell,.kb__key,.lcard,.lrow,.menu__item,.mvt,.osd__popitem,.pcard," +
              ".pv__btn,.pv__tab,.scal__day,.search__field,.setup__row,.sfav__key,.sfav__tile,.srow,.tab,.sfav__field,.osd__seek";
    var LAYERS = [["alert", "is-open"], ["menu", "is-open"], ["sheet", "is-open"], ["osd", "is-on"], ["mvui", "is-on"],
                  ["person", "is-open"], ["sfav", "is-open"], ["detail", "is-open"], ["match", "is-open"]];
    var SLOP = 30, LONG_MS = 520;
    function S() { return (TV.fit && TV.fit.scale) || 1; }          // screen px per page px (1 unless js/webfit.js scales the page)

    function $(id) { return doc.getElementById(id); }
    function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
    function rectOf(e) { return e.getBoundingClientRect(); }

    /* ---------- the remote's keys, sent to the page ---------- */
    function fire(type, code) {
        var e;
        try { e = new KeyboardEvent(type, { bubbles: true, cancelable: true }); }
        catch (x) { e = doc.createEvent("Event"); e.initEvent(type, true, true); }
        try {
            Object.defineProperty(e, "keyCode", { get: function () { return code; } });
            Object.defineProperty(e, "which", { get: function () { return code; } });
        } catch (x) {}
        doc.body.dispatchEvent(e);
    }
    function press(code) { fire("keydown", code); fire("keyup", code); }

    /* ---------- where a touch lands ----------
       The top bar and the player's controls ignore the pointer (pointer-events: none), so elementFromPoint
       cannot be used: the rectangles of what can be focused, in the layer on top, are tested instead. */
    function layerRoot() {
        for (var i = 0; i < LAYERS.length; i++) {
            var n = $(LAYERS[i][0]);
            if (n && n.classList.contains(LAYERS[i][1])) return n;
        }
        return doc.body;
    }
    function layerOf(e) {
        for (var n = e; n && n !== doc.body; n = n.parentNode) if (n.id) for (var i = 0; i < LAYERS.length; i++) if (LAYERS[i][0] === n.id) return n.id;
        return "main";
    }
    function shown(e) {
        var r = rectOf(e);
        if (r.width <= 0 || r.height <= 0) return false;
        for (var n = e; n && n !== doc.body; n = n.parentNode) {
            var st = global.getComputedStyle(n);
            if (st.display === "none" || st.visibility === "hidden") return false;
            // a box that is closed (the dialogs only fade out): what is left in it is not on screen
            if (n.id) for (var i = 0; i < LAYERS.length; i++) if (LAYERS[i][0] === n.id && !n.classList.contains(LAYERS[i][1])) return false;
        }
        return true;
    }
    function hit(x, y) {
        var root = layerRoot(), list = root.querySelectorAll(SEL), best = null, bestArea = Infinity;
        for (var i = 0; i < list.length; i++) {
            var e = list[i], r = rectOf(e), padX = 10 * S(), padY = (e.classList.contains("osd__seek") ? 46 : 10) * S();   // a finger is wider than the timeline
            if (x < r.left - padX || x > r.right + padX || y < r.top - padY || y > r.bottom + padY) continue;
            if (!shown(e)) continue;
            // inside a row that slid out of its frame (clipped): not touchable
            var area = r.width * r.height;
            if (area < bestArea) { best = e; bestArea = area; }
        }
        return best;
    }
    // the element and the ones around it that the app may call "focused"
    function chainOf(t) {
        var c = [];
        for (var n = t; n && n !== doc.body; n = n.parentNode) if (n.matches && n.matches(SEL)) c.push(n);
        return c;
    }

    /* The focused element, as the screens mark it */
    function focused() {
        var root = layerRoot(), f = root.querySelectorAll(".is-focused");     // only in the layer on top: the screens behind keep theirs
        for (var i = f.length - 1; i >= 0; i--) if (shown(f[i])) return f[i];
        return null;
    }
    /* Some screens (the player's bar) draw their buttons again at each key: the same place, a new element */
    function base(e) { return String(e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className || "").replace(/\bis-[a-z-]+\b/g, "").replace(/\s+/g, " ").trim(); }
    function sig(e) {
        var p = e.parentNode, i = 0, b = base(e);
        if (p) for (var k = 0; k < p.children.length; k++) { if (p.children[k] === e) break; if (base(p.children[k]) === b) i++; }
        return b + "#" + i + "@" + (p ? base(p) : "") + "@" + (p && p.parentNode && p.parentNode.className ? base(p.parentNode) : "");
    }
    function findBySig(sg, layer) {
        var list = layerRoot().querySelectorAll(SEL);
        for (var i = 0; i < list.length; i++) if (sig(list[i]) === sg && layerOf(list[i]) === layer && shown(list[i])) return list[i];
        return null;
    }

    /* ---------- the focus walks to what was touched ---------- */
    var walking = 0;
    function goTo(chain, cb) {
        var t0 = chain[0], sg = sig(t0), lay = layerOf(t0), n = 0, last = null, stuck = 0, nulls = 0, token = ++walking;
        doc.body.classList.add("touch-nav");               // nothing slides while walking: the places read are the final ones
        function end(ok) { setTimeout(function () { doc.body.classList.remove("touch-nav"); }, 80); cb(ok); }
        (function step() {
            if (token !== walking) { doc.body.classList.remove("touch-nav"); return; }
            var F = focused();
            if (F && (chain.indexOf(F) >= 0 || (!t0.isConnected && sig(F) === sg))) return end(true);
            if (n++ >= 50) return end(false);
            var tgt = t0.isConnected ? t0 : findBySig(sg, lay);
            if (!tgt) return end(false);
            if (!t0.isConnected) { t0 = tgt; chain = [tgt]; }
            var osd = $("osd"), inOsd = lay === "osd", live = inOsd && osd && osd.className.indexOf("osd--vod") < 0;
            if (!F) {
                // nothing focused: in the player the bar must be shown first, then the right zone entered
                if (!inOsd || ++nulls > 3) return end(false);
                if (nulls === 1) press(KEY.INFO);
                else if (live) press(KEY.RIGHT);
                else press(rectOf(tgt).top + rectOf(tgt).height / 2 < rectOf(osd.querySelector(".osd__seek") || tgt).top ? KEY.UP : KEY.DOWN);
                return setTimeout(step, 70);
            }
            if (layerOf(F) !== lay) return end(false);
            if (F === last) { if (++stuck > 2) return end(false); } else stuck = 0;
            last = F;
            var a = rectOf(F), b = rectOf(tgt);
            var acx = (a.left + a.right) / 2, acy = (a.top + a.bottom) / 2, bcx = (b.left + b.right) / 2, bcy = (b.top + b.bottom) / 2;
            var sameRow = (bcy >= a.top && bcy <= a.bottom) || (acy >= b.top && acy <= b.bottom);
            var vertical = bcy > acy ? KEY.DOWN : KEY.UP, horizontal = bcx > acx ? KEY.RIGHT : KEY.LEFT;
            // up and down first when the target is on another line; if the focus does not move, the other axis
            press(stuck === 0 ? (sameRow ? horizontal : vertical) : (sameRow ? vertical : horizontal));
            setTimeout(step, 30);
        })();
    }

    /* ---------- the player ---------- */
    function playerPlain() {
        var o = $("osd");
        if (!o || !o.classList.contains("is-on")) return false;
        var top = layerRoot();
        if (top !== o) return false;
        return !o.classList.contains("has-list") && !o.querySelector(".osd__pop.is-on");
    }
    function playerVod() { var o = $("osd"); return !!o && o.className.indexOf("osd--vod") >= 0; }
    function playerTap(x, y, e) {
        var o = $("osd"), isShown = o.classList.contains("is-shown");
        if (e && e.classList.contains("osd__seek") && playerVod() && TV.osd && TV.osd.voice && isShown) {
            var r = rectOf(e), d = TV.player.duration();
            if (d) TV.osd.voice.seekTo(clamp((x - r.left) / Math.max(1, r.width), 0, 1) * d);
            return;
        }
        if (!isShown) { press(KEY.INFO); return; }              // first tap: the controls
        if (playerVod() && TV.osd && TV.osd.voice) TV.osd.voice.play(TV.player.state() !== "PLAYING");
        else press(KEY.ENTER);                                 // Live TV: the channel list
    }

    /* ---------- gestures ---------- */
    var g = null, g2 = null;
    function stepSizes() {
        var F = focused(), r = F ? rectOf(F) : null;
        var k = S();
        return { h: r ? clamp(r.height, 90 * k, 200 * k) : 110 * k, w: r ? clamp(r.width, 140 * k, 280 * k) : 160 * k };
    }
    function onStart(e) {
        if (TV.typing && e.target && e.target.id === "ime") return;      // the typing bar: the browser opens its keyboard
        TV.TOUCH = true;
        doc.body.classList.add("is-touch");
        if (e.touches.length > 1) { if (g) { clearTimeout(g.lp); g = null; } g2 = { t: Date.now(), n: e.touches.length }; e.preventDefault(); return; }
        e.preventDefault();
        var t = e.touches[0];
        // typing: a touch outside the keyboard closes it, the text kept
        if (TV.typing && TV.typingEnd) { TV.typingEnd(); g = { dead: true }; return; }
        var el = hit(t.clientX, t.clientY);
        g = { x: t.clientX, y: t.clientY, lx: t.clientX, ly: t.clientY, t: Date.now(), moved: false, axis: null, accX: 0, accY: 0, seekDx: 0,
              el: el, chain: el ? chainOf(el) : [], hist: [{ t: Date.now(), x: t.clientX, y: t.clientY }], long: false, plain: playerPlain() };
        g.lp = setTimeout(function () { if (g && !g.moved && !g.dead) onLong(g); }, LONG_MS);
    }
    function holdOk() {
        var s = TV.topNav && TV.topNav();
        if (s && s.longOk && (!s.canHold || s.canHold())) { fire("keydown", KEY.ENTER); setTimeout(function () { fire("keyup", KEY.ENTER); }, 720); }
        else press(KEY.ENTER);
    }
    function onLong(gg) {
        gg.long = true;
        if (gg.plain) { holdOk(); return; }                     // the player's menu (OK held)
        if (!gg.chain.length || gg.chain[0].classList.contains("osd__seek")) return;
        goTo(gg.chain, function (ok) { if (ok) holdOk(); });
    }
    function onMove(e) {
        if (!g && !g2) return;                                        // not ours (the typing bar): the browser handles it
        e.preventDefault();
        if (!g || g.dead || e.touches.length !== 1) return;
        var t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y;
        if (!g.moved) {
            if (Math.abs(dx) < SLOP * S() && Math.abs(dy) < SLOP * S()) return;
            g.moved = true; clearTimeout(g.lp);
            g.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
            g.lx = g.x; g.ly = g.y;
        }
        var ddx = t.clientX - g.lx, ddy = t.clientY - g.ly;
        g.lx = t.clientX; g.ly = t.clientY;
        g.hist.push({ t: Date.now(), x: t.clientX, y: t.clientY });
        if (g.hist.length > 8) g.hist.shift();
        if (g.plain) {
            if (g.axis === "x") g.seekDx += ddx;
            else if (!playerVod()) {                              // Live TV: up or down changes the channel
                g.accY += ddy;
                if (Math.abs(g.accY) >= 260 * S()) { press(g.accY < 0 ? KEY.DOWN : KEY.UP); g.accY = 0; }
            }
            return;
        }
        var s = stepSizes(), n = 0;
        if (g.axis === "y") {
            g.accY += ddy;
            while (Math.abs(g.accY) >= s.h && n++ < 3) { press(g.accY < 0 ? KEY.DOWN : KEY.UP); g.accY += g.accY < 0 ? s.h : -s.h; }
        } else {
            g.accX += ddx;
            while (Math.abs(g.accX) >= s.w && n++ < 3) { press(g.accX < 0 ? KEY.RIGHT : KEY.LEFT); g.accX += g.accX < 0 ? s.w : -s.w; }
        }
    }
    function flick(gg) {
        var h = gg.hist, a = h[0], b = h[h.length - 1], dt = b.t - a.t;
        if (dt < 10 || dt > 220) return;
        var v = (gg.axis === "y" ? b.y - a.y : b.x - a.x) / dt;       // CSS px per ms; negative: up or left
        if (Math.abs(v) < 1.4 * S()) return;
        var s = stepSizes(), size = gg.axis === "y" ? s.h : s.w, more = Math.min(12, Math.round(Math.abs(v) * 110 / size));
        var code = gg.axis === "y" ? (v < 0 ? KEY.DOWN : KEY.UP) : (v < 0 ? KEY.RIGHT : KEY.LEFT);
        (function go(i) { if (i >= more || !TV.TOUCH) return; press(code); setTimeout(function () { go(i + 1); }, 55); })(0);
    }
    function onEnd(e) {
        if (!g && !g2) return;
        e.preventDefault();
        if (g2) {
            if (e.touches.length === 0) { var quick = Date.now() - g2.t < 380; g2 = null; if (quick) press(KEY.RETURN); }
            return;
        }
        if (!g) return;
        var gg = g;
        if (e.touches.length) return;
        g = null;
        clearTimeout(gg.lp);
        if (gg.dead || gg.long) return;
        if (!gg.moved) { tap(gg); return; }
        if (gg.plain) {
            if (gg.axis === "x" && playerVod() && TV.osd && TV.osd.voice) {
                var sec = Math.round(gg.seekDx / S() * 0.12 / 5) * 5;           // a swipe across the screen: about 2 minutes
                if (sec) { TV.osd.voice.seekBy(sec); if (TV.toast) TV.toast((sec > 0 ? "+" : "−") + Math.abs(sec) + " s"); }
            }
            return;
        }
        flick(gg);
    }
    function tap(gg) {
        var x = gg.x, y = gg.y, c = gg.chain;
        if (c.length && c[0]._tap) { c[0]._tap(); return; }          // a screen's own answer (the tabs, a text field)
        if (playerPlain()) {
            var seek = c.length && c[0].classList.contains("osd__seek") ? c[0] : null;
            if (c.length && !seek) { goTo(c, function (ok) { if (ok) press(KEY.ENTER); }); return; }   // a button of the player
            playerTap(x, y, seek);
            return;
        }
        if (!c.length) {
            // outside a menu or a box: it closes (Back)
            var m = $("menu"), a = $("alert");
            var o = $("osd");
            // a menu or a list of the player (languages, channels): a touch outside closes it
            if (o && o.classList.contains("is-on") && layerRoot() === o && (o.classList.contains("has-list") || o.querySelector(".osd__pop.is-on"))) { press(KEY.RETURN); return; }
            if (m && m.classList.contains("is-open")) { if (!m.firstChild || !hitBox(m.firstChild, x, y)) press(KEY.RETURN); }
            else if (a && a.classList.contains("is-open")) { var bx = a.querySelector(".alert__box"); if (!bx || !hitBox(bx, x, y)) press(KEY.RETURN); }
            return;
        }
        goTo(c, function (ok) { if (ok) press(KEY.ENTER); });
    }
    function hitBox(e, x, y) { var r = rectOf(e); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }

    doc.addEventListener("touchstart", onStart, { passive: false });
    doc.addEventListener("touchmove", onMove, { passive: false });
    doc.addEventListener("touchend", onEnd, { passive: false });
    doc.addEventListener("touchcancel", function () { if (g) clearTimeout(g.lp); g = null; g2 = null; }, false);
    // no menu of the browser on a long press, no selection
    doc.addEventListener("contextmenu", function (e) { if (TV.TOUCH) e.preventDefault(); }, false);

    TV.touch = { press: press, goTo: goTo };
})(window);
