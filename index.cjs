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

exports.STADIA_ATTRIBUTION = STADIA_ATTRIBUTION;
exports.cartoVectorStyleUrl = cartoVectorStyleUrl;
exports.stadiaRasterStyle = stadiaRasterStyle;
exports.stadiaTileUrl = stadiaTileUrl;
exports.useTouchPitch = useTouchPitch;
//# sourceMappingURL=index.cjs.map
//# sourceMappingURL=index.cjs.map