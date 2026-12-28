'use strict';

var react = require('react');

// src/useTouchPitch.ts
function useTouchPitch({
  viewState,
  setViewState,
  maxPitch = 85,
  sensitivity = 0.3
}) {
  const isPitchingRef = react.useRef(false);
  const cfgRef = react.useRef({ maxPitch, sensitivity });
  cfgRef.current = { maxPitch, sensitivity };
  const vsRef = react.useRef(viewState);
  vsRef.current = viewState;
  const setRef = react.useRef(setViewState);
  setRef.current = setViewState;
  react.useEffect(() => {
    const g = { state: "idle", sx0: 0, sy0: 0, sx1: 0, sy1: 0, ly0: 0, ly1: 0, pitch: 0 };
    const onTouchStart = (e) => {
      if (e.touches.length === 2) {
        g.state = "pending";
        g.sx0 = e.touches[0].clientX;
        g.sy0 = e.touches[0].clientY;
        g.sx1 = e.touches[1].clientX;
        g.sy1 = e.touches[1].clientY;
        g.ly0 = g.sy0;
        g.ly1 = g.sy1;
      } else {
        g.state = "idle";
        isPitchingRef.current = false;
      }
    };
    const onTouchMove = (e) => {
      if (e.touches.length !== 2 || g.state === "idle" || g.state === "passthrough") return;
      const x0 = e.touches[0].clientX, y0 = e.touches[0].clientY;
      const x1 = e.touches[1].clientX, y1 = e.touches[1].clientY;
      if (g.state === "pending") {
        const dy0 = y0 - g.sy0, dy1 = y1 - g.sy1;
        const dx0 = x0 - g.sx0, dx1 = x1 - g.sx1;
        const avgDy = (dy0 + dy1) / 2, avgDx = (dx0 + dx1) / 2;
        const startSpread = Math.hypot(g.sx1 - g.sx0, g.sy1 - g.sy0);
        const curSpread = Math.hypot(x1 - x0, y1 - y0);
        const spreadDelta = Math.abs(curSpread - startSpread);
        const startAngle = Math.atan2(g.sy1 - g.sy0, g.sx1 - g.sx0);
        const curAngle = Math.atan2(y1 - y0, x1 - x0);
        let rotDelta = curAngle - startAngle;
        if (rotDelta > Math.PI) rotDelta -= 2 * Math.PI;
        if (rotDelta < -Math.PI) rotDelta += 2 * Math.PI;
        const vert = Math.abs(avgDy);
        if (Math.max(vert, Math.abs(avgDx), spreadDelta) < 15) return;
        const sameDir = dy0 > 0 === dy1 > 0;
        if (sameDir && vert > Math.abs(avgDx) * 1.5 && spreadDelta < vert * 0.5 && Math.abs(rotDelta) < 0.2) {
          g.state = "pitching";
          g.pitch = vsRef.current.pitch ?? 0;
          isPitchingRef.current = true;
        } else {
          g.state = "passthrough";
          return;
        }
      }
      e.preventDefault();
      const { maxPitch: mp, sensitivity: s } = cfgRef.current;
      const frameDy = (y0 - g.ly0 + (y1 - g.ly1)) / 2;
      g.pitch = Math.max(0, Math.min(mp, g.pitch - frameDy * s));
      setRef.current({ ...vsRef.current, pitch: g.pitch });
      g.ly0 = y0;
      g.ly1 = y1;
    };
    const onTouchEnd = () => {
      g.state = "idle";
      isPitchingRef.current = false;
    };
    document.addEventListener("touchstart", onTouchStart, { passive: true });
    document.addEventListener("touchmove", onTouchMove, { passive: false });
    document.addEventListener("touchend", onTouchEnd, { passive: true });
    document.addEventListener("touchcancel", onTouchEnd, { passive: true });
    return () => {
      document.removeEventListener("touchstart", onTouchStart);
      document.removeEventListener("touchmove", onTouchMove);
      document.removeEventListener("touchend", onTouchEnd);
      document.removeEventListener("touchcancel", onTouchEnd);
    };
  }, []);
  return isPitchingRef;
}

// src/basemap.ts
function stadiaSlug(theme) {
  return theme === "dark" ? "alidade_smooth_dark" : "alidade_smooth";
}
function stadiaTileUrl(theme, opts = {}) {
  const at = opts.retina ? "@2x" : "";
  const key = opts.apiKey ? `?api_key=${opts.apiKey}` : "";
  return `https://tiles.stadiamaps.com/tiles/${stadiaSlug(theme)}/{z}/{x}/{y}${at}.png${key}`;
}
var STADIA_ATTRIBUTION = "\xA9 Stadia Maps \xA9 OpenMapTiles \xA9 OpenStreetMap contributors";
function stadiaRasterStyle(theme, opts = {}) {
  return {
    version: 8,
    sources: {
      stadia: {
        type: "raster",
        tiles: [stadiaTileUrl(theme, opts)],
        tileSize: 256,
        attribution: STADIA_ATTRIBUTION
      }
    },
    layers: [{ id: "stadia", type: "raster", source: "stadia" }]
  };
}
function cartoVectorStyleUrl(theme) {
  const slug = theme === "dark" ? "dark-matter" : "positron";
  return `https://basemaps.cartocdn.com/gl/${slug}-gl-style/style.json`;
}

// src/focusToZoom.ts
var { abs } = Math;
var CLICK = "Click the map to zoom by scrolling";
var TAP = "Tap the map to move it with one finger";
function focusToZoomOptions({ desktop = CLICK, mac = desktop, mobile = TAP } = {}) {
  return {
    cooperativeGestures: true,
    locale: {
      "CooperativeGesturesHandler.WindowsHelpText": desktop,
      "CooperativeGesturesHandler.MacHelpText": mac,
      "CooperativeGesturesHandler.MobileHelpText": mobile
    }
  };
}
var FOCUS_TO_ZOOM = focusToZoomOptions();
var meantForMap = (g) => g.kind === "wheel" || abs(g.dx) > 12 && abs(g.dx) > 1.5 * abs(g.dy);
function hintPolicy({ quietMs = 15e3, gapMs = 400 } = {}) {
  let hinting = null;
  let quietUntil = -Infinity;
  return (g, now) => {
    if (hinting && ("touch" in hinting ? g.kind === "touch" && g.touch === hinting.touch : g.kind === "wheel" && now < hinting.until)) {
      if (g.kind === "wheel") hinting = { until: now + gapMs };
      return true;
    }
    if (now < quietUntil || !meantForMap(g)) return false;
    hinting = g.kind === "touch" ? { touch: g.touch } : { until: now + gapMs };
    quietUntil = now + quietMs;
    return true;
  };
}
var stored = {
  get: (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key, value) => {
    try {
      localStorage.setItem(key, value);
    } catch {
    }
  }
};
function quietHint(map, quiet) {
  const screen = map.getCanvasContainer().querySelector(".maplibregl-cooperative-gesture-screen");
  if (!screen) return;
  const { style } = screen;
  if (quiet === (style.getPropertyValue("opacity") === "0")) return;
  if (!quiet) {
    style.removeProperty("opacity");
    style.removeProperty("transition");
    return;
  }
  const from = getComputedStyle(screen).opacity;
  if (from !== "0") {
    style.setProperty("transition", "none", "important");
    style.setProperty("opacity", from, "important");
    void getComputedStyle(screen).opacity;
  }
  style.setProperty("transition", "opacity .3s", "important");
  style.setProperty("opacity", "0", "important");
}
function focusToZoom(map, root, onChange, { releasePx = 60, storageKey = "focusToZoom.used", ...timing } = {}) {
  let focused = false;
  let held = false;
  let scrollY = 0;
  let used = storageKey !== null && stored.get(storageKey) === "1";
  const set = (next) => {
    if (next) {
      scrollY = window.scrollY;
      if (!used && storageKey !== null) stored.set(storageKey, "1");
      used = true;
    }
    if (next === focused) return;
    focused = next;
    if (focused) map.cooperativeGestures.disable();
    else if (!document.fullscreenElement) map.cooperativeGestures.enable();
    onChange(focused);
  };
  const onPress = (e) => {
    if (!held) set(root.contains(e.target));
  };
  const onScroll = () => {
    if (focused && !held && !document.fullscreenElement && abs(window.scrollY - scrollY) > releasePx) set(false);
  };
  const hint = hintPolicy(timing);
  let touch = 0;
  let start = null;
  const onTouch = (e) => {
    const [t] = e.touches;
    touch++;
    start = e.touches.length === 1 && t ? { x: t.clientX, y: t.clientY } : null;
  };
  const onBlocked = ({ gestureType, originalEvent }) => {
    const t = "touches" in originalEvent ? originalEvent.touches[0] : void 0;
    const g = gestureType === "wheel_zoom" ? { kind: "wheel" } : { kind: "touch", touch, dx: t && start ? t.clientX - start.x : 0, dy: t && start ? t.clientY - start.y : 0 };
    quietHint(map, used || !hint(g, performance.now()));
  };
  map.on("cooperativegestureprevented", onBlocked);
  document.addEventListener("mousedown", onPress, true);
  root.addEventListener("touchstart", onTouch, { capture: true, passive: true });
  window.addEventListener("scroll", onScroll, { passive: true });
  const stop = () => {
    map.off("cooperativegestureprevented", onBlocked);
    map.off("remove", stop);
    document.removeEventListener("mousedown", onPress, true);
    root.removeEventListener("touchstart", onTouch, true);
    window.removeEventListener("scroll", onScroll);
  };
  map.once("remove", stop);
  return {
    stop,
    hold: (on) => {
      held = on;
      if (on) set(true);
      else scrollY = window.scrollY;
    }
  };
}
function useFocusToZoom(map, root, { free = false, hold = false, quietMs, gapMs, releasePx, storageKey } = {}) {
  const [focused, setFocused] = react.useState(false);
  const [ctl, setCtl] = react.useState(null);
  react.useEffect(() => {
    const el = root.current;
    if (!map || !el) return;
    const f = focusToZoom(map, el, setFocused, { quietMs, gapMs, releasePx, storageKey });
    setCtl(f);
    return () => {
      f.stop();
      setCtl(null);
    };
  }, [map, root, quietMs, gapMs, releasePx, storageKey]);
  react.useEffect(() => {
    ctl?.hold(hold);
  }, [ctl, hold]);
  react.useEffect(() => {
    if (!map) return;
    if (free || focused) map.cooperativeGestures.disable();
    else if (!document.fullscreenElement) map.cooperativeGestures.enable();
  }, [map, free, focused]);
  return focused;
}

// src/foldCredits.ts
var HIDDEN = "foldCredits: the credits' (i) button is hidden, so they stay open (folded, they couldn't be shown again)";
function foldCredits(map, { afterMs = 5e3 } = {}) {
  let timer;
  const fold = () => {
    clearTimeout(timer);
    const credits = map.getContainer().querySelector(".maplibregl-ctrl-attrib.maplibregl-compact");
    if (!credits) {
      timer = setTimeout(fold, 1e3);
      return;
    }
    const button = credits.querySelector(".maplibregl-ctrl-attrib-button");
    const reachable = button && (button.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) ?? getComputedStyle(button).display !== "none");
    if (reachable) credits.classList.remove("maplibregl-compact-show");
    else console.warn(HIDDEN);
    stop();
  };
  const seen = new IntersectionObserver(([entry]) => {
    if (entry?.isIntersecting && timer === void 0) timer = setTimeout(fold, afterMs);
  });
  seen.observe(map.getContainer());
  const onMove = (e) => {
    if (e.originalEvent) fold();
  };
  map.on("movestart", onMove);
  map.on("click", fold);
  function stop() {
    clearTimeout(timer);
    seen.disconnect();
    map.off("movestart", onMove);
    map.off("click", fold);
    map.off("remove", stop);
  }
  map.once("remove", stop);
  return stop;
}

// src/liveRegion.ts
function outside({ left, top, width, height }) {
  const far = 1e5;
  return `path(evenodd, "M${-far} ${-far}H${far}V${far}H${-far}Z M${left} ${top}h${width}v${height}h${-width}Z")`;
}
function liveRegion(map, rect, { className = "map-live-region-mask", background = "rgba(0, 0, 0, .6)" } = {}) {
  const mask = document.createElement("div");
  mask.className = className;
  Object.assign(mask.style, { position: "absolute", inset: "0", zIndex: "1", touchAction: "pan-y", background });
  map.getContainer().appendChild(mask);
  const set = (rect2) => {
    mask.style.clipPath = outside(rect2);
  };
  set(rect);
  const stop = () => {
    mask.remove();
    map.off("remove", stop);
  };
  map.once("remove", stop);
  return { set, stop };
}

exports.FOCUS_TO_ZOOM = FOCUS_TO_ZOOM;
exports.STADIA_ATTRIBUTION = STADIA_ATTRIBUTION;
exports.cartoVectorStyleUrl = cartoVectorStyleUrl;
exports.focusToZoom = focusToZoom;
exports.focusToZoomOptions = focusToZoomOptions;
exports.foldCredits = foldCredits;
exports.hintPolicy = hintPolicy;
exports.liveRegion = liveRegion;
exports.meantForMap = meantForMap;
exports.outside = outside;
exports.stadiaRasterStyle = stadiaRasterStyle;
exports.stadiaTileUrl = stadiaTileUrl;
exports.useFocusToZoom = useFocusToZoom;
exports.useTouchPitch = useTouchPitch;
//# sourceMappingURL=index.cjs.map
//# sourceMappingURL=index.cjs.map