const DURATION = 67;

const stageEl = document.getElementById("stage");
const captionEl = document.getElementById("caption");
const sceneLabelEl = document.getElementById("sceneLabel");
const timeLabelEl = document.getElementById("timeLabel");
const progressFillEl = document.getElementById("progressFill");
const progressEl = document.getElementById("progress");
const btnPlay = document.getElementById("btnPlay");
const btnRestart = document.getElementById("btnRestart");
const btnNarr = document.getElementById("btnNarr");
const btnFull = document.getElementById("btnFull");
const startOverlay = document.getElementById("startOverlay");
const playBtn = document.getElementById("playBtn");

document.querySelectorAll("[data-char]").forEach((el) => {
  el.innerHTML = charSVG(el.dataset.char);
});

const humansEl = document.getElementById("humans");
if (humansEl) {
  let html = "";
  for (let i = 0; i < 8; i++) {
    html += personSVG((0.75 - i * 0.08).toFixed(2));
  }
  humansEl.innerHTML = html;
}

const sci2 = sciParts(YEAR2);
const sci100 = sciParts(YEAR100);

const finalNumEl = document.getElementById("finalNum");
finalNumEl.innerHTML = "≈ " + sci100.head + " × 10<sup class=\"exp\">" + sci100.exp + "</sup> $";

const zerosEl = document.getElementById("zeros");
const montNumEl = document.getElementById("montNum");
const montDayEl = document.getElementById("montDay");
const stacksEl = document.getElementById("stacks");
const calcScreenEl = document.getElementById("calcScreen");
const expClimbEl = document.getElementById("expClimb");

const narrState = { on: true, voice: null, lastScene: null, lastBills: 0, lastStep: -1, errOn: false };

if ("speechSynthesis" in window) {
  const pickVoice = () => {
    const voices = speechSynthesis.getVoices();
    narrState.voice = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith("es")) || null;
  };
  pickVoice();
  speechSynthesis.onvoiceschanged = pickVoice;
}

function speak(text) {
  if (!narrState.on || !("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "es-ES";
  if (narrState.voice) u.voice = narrState.voice;
  u.rate = 1.02;
  u.pitch = 0.9;
  speechSynthesis.speak(u);
}

function stopSpeech() {
  if ("speechSynthesis" in window) speechSynthesis.cancel();
}

function fmtMoney(n) {
  return "$" + Math.round(n).toLocaleString("es-ES");
}

function activateScene(id) {
  document.querySelectorAll(".scene.active").forEach((s) => s.classList.remove("active"));
  const el = stageEl.querySelector('[data-scene="' + id + '"]');
  if (el) {
    void el.offsetWidth;
    el.classList.add("active");
  }
  narrState.lastBills = 0;
  narrState.lastStep = -1;
  narrState.errOn = false;
}

function montageStep(t) {
  let step = MONTAGE_STEPS[0];
  for (const s of MONTAGE_STEPS) {
    if (t >= s[0]) step = s;
  }
  return step;
}

function addBill(count) {
  while (narrState.lastBills < count && narrState.lastBills < 16) {
    const b = document.createElement("div");
    b.className = "bill";
    b.style.transform = "rotate(" + ((Math.random() * 6 - 3).toFixed(2)) + "deg)";
    stacksEl.appendChild(b);
    narrState.lastBills++;
  }
}

const UPDATERS = {
  yearMontage(local) {
    const step = montageStep(local);
    if (step !== narrState.lastStep) {
      narrState.lastStep = step;
      montDayEl.textContent = "DÍA " + step[1];
      if (step[2] === null) {
        montNumEl.classList.add("final");
        montNumEl.textContent = "≈ $1,88 × 10^111";
      } else {
        montNumEl.classList.remove("final");
        montNumEl.textContent = fmtMoney(step[2]);
      }
      montNumEl.classList.remove("bump");
      void montNumEl.offsetWidth;
      montNumEl.classList.add("bump");
      addBill(step === MONTAGE_STEPS[0] ? 1 : narrState.lastBills + 1);
    }
  },
  yearTotal(local) {
    const n = Math.max(0, Math.min(109, Math.floor((local - 1.1) * 90)));
    const text = "0".repeat(n);
    if (zerosEl.textContent !== text) zerosEl.textContent = text;
  },
  twoYears(local) {
    if (local < 0.4) {
      calcScreenEl.textContent = "0";
      calcScreenEl.classList.remove("err");
      narrState.errOn = false;
    } else if (local < 2.6) {
      const count = Math.max(1, Math.floor((local - 0.4) * 34));
      const src = sci2.raw;
      let out = "";
      for (let i = 0; i < count; i++) out += src[i % src.length];
      calcScreenEl.textContent = out;
      calcScreenEl.classList.remove("err");
      narrState.errOn = false;
    } else {
      calcScreenEl.textContent = "ERROR";
      if (!narrState.errOn) {
        calcScreenEl.classList.add("err");
        narrState.errOn = true;
      }
    }
  },
  hundredYears(local) {
    const p = Math.max(0, Math.min(1, (local - 0.4) / 4.2));
    const expo = Math.floor(p * p * (3 - 2 * p) * sci100.exp);
    const text = String(Math.max(3, expo));
    if (expClimbEl.textContent !== text) expClimbEl.textContent = text;
  }
};

function render(t) {
  let scene = SCENES[SCENES.length - 1];
  for (const s of SCENES) {
    if (t >= s.start && t < s.end) {
      scene = s;
      break;
    }
  }
  if (narrState.lastScene !== scene.id) {
    narrState.lastScene = scene.id;
    activateScene(scene.id);
    captionEl.textContent = scene.line;
    speak(scene.line);
    sceneLabelEl.textContent = "ESCENA " + (SCENES.indexOf(scene) + 1) + "/8";
  }
  const updater = UPDATERS[scene.id];
  if (updater) updater(t - scene.start);

  const pct = Math.min(100, (t / DURATION) * 100);
  progressFillEl.style.width = pct + "%";
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  timeLabelEl.textContent = m + ":" + String(s).padStart(2, "0") + " / 1:07";
}

const player = { playing: false, t0: 0, pausedAt: 0, raf: null };

function tick() {
  if (!player.playing) return;
  const t = player.pausedAt + (performance.now() - player.t0) / 1000;
  if (t >= DURATION) {
    finish();
    return;
  }
  render(t);
  player.raf = requestAnimationFrame(tick);
}

function play() {
  if (player.playing) return;
  if (player.pausedAt >= DURATION) player.pausedAt = 0;
  player.playing = true;
  player.t0 = performance.now();
  btnPlay.textContent = "❚❚";
  tick();
}

function pause() {
  if (!player.playing) return;
  player.pausedAt += (performance.now() - player.t0) / 1000;
  player.playing = false;
  cancelAnimationFrame(player.raf);
  btnPlay.textContent = "▶";
  stopSpeech();
}

function finish() {
  player.playing = false;
  player.pausedAt = DURATION;
  cancelAnimationFrame(player.raf);
  btnPlay.textContent = "▶";
  stopSpeech();
  render(DURATION - 0.01);
}

function restart() {
  pause();
  player.pausedAt = 0;
  narrState.lastScene = null;
  stacksEl.innerHTML = "";
  render(0);
  play();
}

function seek(frac) {
  const t = Math.max(0, Math.min(DURATION - 0.01, frac * DURATION));
  const wasPlaying = player.playing;
  pause();
  player.pausedAt = t;
  narrState.lastScene = null;
  if (t < SCENES[2].start) stacksEl.innerHTML = "";
  render(t);
  if (wasPlaying) play();
}

btnPlay.addEventListener("click", () => (player.playing ? pause() : play()));
btnRestart.addEventListener("click", restart);
btnNarr.addEventListener("click", () => {
  narrState.on = !narrState.on;
  btnNarr.textContent = narrState.on ? "🔊" : "🔇";
  btnNarr.classList.toggle("off", !narrState.on);
  if (!narrState.on) stopSpeech();
});
btnFull.addEventListener("click", () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen();
});
progressEl.addEventListener("click", (e) => {
  const rect = progressEl.getBoundingClientRect();
  seek((e.clientX - rect.left) / rect.width);
});
playBtn.addEventListener("click", () => {
  startOverlay.style.display = "none";
  play();
});
document.addEventListener("keydown", (e) => {
  if (e.code === "Space") {
    e.preventDefault();
    if (startOverlay.style.display !== "none") {
      startOverlay.style.display = "none";
      play();
    } else if (player.playing) pause();
    else play();
  }
  if (e.key === "r" || e.key === "R") restart();
});
