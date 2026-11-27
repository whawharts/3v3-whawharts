const tournamentHero = document.querySelector(".tournament-hero");
const heroTitle = tournamentHero.querySelector(".hero-title");
const titleVideo = heroTitle.querySelector("video");
const heroMotion = window.matchMedia("(prefers-reduced-motion: no-preference)");

if (heroMotion.matches) {
  tournamentHero.dataset.opening = "";
  const revealAssets = [...tournamentHero.querySelectorAll(".hero-camera img, .hero-fighter-pair, .hero-title-poster")];
  let stallTimer;
  let playbackDeadline;

  const showPoster = () => {
    window.clearTimeout(stallTimer);
    window.clearTimeout(playbackDeadline);
    delete heroTitle.dataset.playback;
    titleVideo.pause();
  };

  const watchProgress = () => {
    if (!heroTitle.dataset.playback) return;
    window.clearTimeout(stallTimer);
    stallTimer = window.setTimeout(showPoster, 1100);
  };

  titleVideo.addEventListener("playing", () => {
    if (!heroTitle.dataset.playback) {
      titleVideo.pause();
      return;
    }
    heroTitle.dataset.playback = "playing";
    watchProgress();
  });
  titleVideo.addEventListener("timeupdate", watchProgress);
  titleVideo.addEventListener("ended", showPoster);
  titleVideo.addEventListener("error", showPoster);

  const revealTitle = (delay) => {
    const hasAlphaPlayback = titleVideo.canPlayType('video/webm; codecs="vp9"');
    if (!hasAlphaPlayback && !titleVideo.canPlayType('video/mp4; codecs="avc1.640028"')) return;
    heroTitle.dataset.playback = "pending";
    titleVideo.preload = "auto";
    heroTitle.dataset.render = hasAlphaPlayback ? "alpha" : "preview";
    titleVideo.src = hasAlphaPlayback ? titleVideo.dataset.src : titleVideo.dataset.previewSrc;
    titleVideo.playbackRate = 2.35;
    window.setTimeout(() => {
      if (!heroTitle.dataset.playback) return;
      watchProgress();
      playbackDeadline = window.setTimeout(showPoster, 5500);
      titleVideo.play().catch(showPoster);
    }, delay);
  };

  function finishOpening() {
    if (!tournamentHero.hasAttribute("data-opening")) return;
    if (heroTitle.dataset.playback && titleVideo.currentTime < 0.72) showPoster();
    delete tournamentHero.dataset.opening;
    tournamentHero.dispatchEvent(new Event("hero-opening-complete"));
  }

  heroTitle.addEventListener("animationend", (event) => {
    if (event.target === heroTitle && event.animationName === "title-arrival") finishOpening();
  });

  const imagesReady = Promise.allSettled(revealAssets.map((asset) => asset.decode()));
  const loadLimit = new Promise((resolve) => window.setTimeout(resolve, 1800));
  Promise.race([imagesReady, loadLimit]).then(() => {
    if (heroMotion.matches) {
      const titleStyle = getComputedStyle(heroTitle);
      const delay = parseFloat(titleStyle.getPropertyValue("--title-arrival"));
      const fade = parseFloat(titleStyle.getPropertyValue("--title-duration"));
      revealTitle(delay);
      window.setTimeout(finishOpening, delay + fade + 650);
    } else {
      finishOpening();
    }
    tournamentHero.classList.add("hero-revealing");
  });

  heroMotion.addEventListener("change", () => {
    if (heroMotion.matches) return;
    showPoster();
    finishOpening();
  });
}

const factionEffects = Array.from(tournamentHero.querySelectorAll(".hero-effects-video"));
let heroInView = false;

function useEffectsStills(video) {
  video.parentElement.classList.remove("effects-playing");
}

function syncFactionEffects() {
  const animate = heroInView && heroMotion.matches;
  for (const video of factionEffects) {
    if (animate && video.canPlayType('video/webm; codecs="vp9"')) {
      if (!video.hasAttribute("src")) video.src = video.dataset.src;
      video.play().catch(() => useEffectsStills(video));
    } else {
      video.pause();
      if (!heroMotion.matches) useEffectsStills(video);
    }
  }
}

for (const video of factionEffects) {
  video.addEventListener("playing", () => {
    if (heroInView && heroMotion.matches) video.parentElement.classList.add("effects-playing");
  });
  video.addEventListener("error", () => useEffectsStills(video));
}

new IntersectionObserver(([entry]) => {
  heroInView = entry.intersectionRatio >= 0.01;
  syncFactionEffects();
}, { threshold: 0.01 }).observe(tournamentHero);

heroMotion.addEventListener("change", syncFactionEffects);
