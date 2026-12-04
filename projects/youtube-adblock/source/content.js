// Layer 3: the safety net. If a video ad still plays, skip it, or mute it
// and fast-forward to the end. Also closes the "ad blockers not allowed" popup
// if it appears (layer 2 usually prevents the ads that trigger it).
(() => {
  const SKIP_SELECTORS = [
    ".ytp-ad-skip-button",
    ".ytp-ad-skip-button-modern",
    ".ytp-skip-ad-button",
    "button[id^='skip-button']",
  ];
  let mutedByUs = false;

  function handleAds() {
    const player = document.querySelector("#movie_player");
    const video = document.querySelector("video");
    if (!player || !video) return;

    const adPlaying = player.classList.contains("ad-showing") ||
                      player.classList.contains("ad-interrupting");

    if (adPlaying) {
      // Try the Skip button first.
      for (const sel of SKIP_SELECTORS) {
        const btn = document.querySelector(sel);
        if (btn) { btn.click(); break; }
      }
      // Unskippable? Mute it and jump to the end.
      if (!video.muted) { video.muted = true; mutedByUs = true; }
      video.playbackRate = 16;
      if (isFinite(video.duration) && video.duration > 0) {
        video.currentTime = Math.max(video.duration - 0.1, 0);
      }
    } else if (mutedByUs) {
      // Ad finished: give the sound back and reset speed.
      video.muted = false;
      video.playbackRate = 1;
      mutedByUs = false;
    }

    // Close the anti-adblock nag dialog if YouTube shows one.
    const nag = document.querySelector("ytd-enforcement-message-view-model");
    if (nag) {
      const popup = nag.closest("tp-yt-paper-dialog");
      (popup || nag).remove();
      document.querySelector("tp-yt-iron-overlay-backdrop")?.remove();
      if (video.paused) video.play().catch(() => {});
    }
  }

  // Watch the page for changes and react instantly, plus a slow backup timer.
  const start = () => {
    new MutationObserver(handleAds).observe(document.documentElement, {
      subtree: true, childList: true, attributes: true, attributeFilter: ["class"],
    });
    setInterval(handleAds, 500);
  };
  if (document.documentElement) start();
  else document.addEventListener("DOMContentLoaded", start);
})();
