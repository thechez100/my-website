// Layer 2: strip ads out of YouTube's player data BEFORE the player reads it.
// Runs in the page's own JavaScript world ("MAIN"), at document_start.
(() => {
  const AD_KEYS = ["adPlacements", "adSlots", "playerAds"];

  // Remove ad fields from any object that looks like player data.
  function clean(obj) {
    if (!obj || typeof obj !== "object") return obj;
    for (const k of AD_KEYS) if (k in obj) delete obj[k];
    if (obj.playerResponse) clean(obj.playerResponse);
    return obj;
  }

  // 1) The first page load: YouTube sets window.ytInitialPlayerResponse.
  let initial;
  try {
    Object.defineProperty(window, "ytInitialPlayerResponse", {
      configurable: true,
      get: () => initial,
      set: (v) => { initial = clean(v); },
    });
  } catch (_) {}

  // 2) Later videos (YouTube is a single-page app) arrive as JSON.
  //    Wrapping JSON.parse catches player data however it was fetched.
  const origParse = JSON.parse;
  JSON.parse = function (...args) {
    const out = origParse.apply(this, args);
    try {
      if (out && typeof out === "object" &&
          (out.adPlacements || out.playerAds || out.adSlots ||
           (out.playerResponse && out.playerResponse.adPlacements))) {
        clean(out);
      }
    } catch (_) {}
    return out;
  };

  // 3) Same idea for fetch().json() on the /player endpoint.
  const origJson = Response.prototype.json;
  Response.prototype.json = async function () {
    const data = await origJson.call(this);
    try { if (this.url && this.url.includes("/youtubei/v1/player")) clean(data); } catch (_) {}
    return data;
  };
})();
