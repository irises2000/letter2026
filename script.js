const canvas = document.getElementById("maneCanvas");
if (!canvas) {
  throw new Error('Cannot find canvas element with id "maneCanvas"');
}
const ctx = canvas.getContext("2d");

/* =========================
   기본 설정
========================= */
const BG_COLOR = "#c41e3a";

const MANE_SEGMENTS = 10;
const MANE_LENGTH_RATIO = 15;
const THICK_PORTION = 0.6;
const MANE_ROOT_JITTER = 3;

/* =========================
   인트로 애니메이션 설정
========================= */
const INTRO_DELAY = 700; // ms, 배경만 먼저 보여주는 시간
const INTRO_DURATION = 1500; // ms
let introStartTime = 0;

/* =========================
   배경 말 이미지 설정
========================= */
const HORSE_BG_SRC = "./redhorse11.png";
const horseBgImage = new Image();
horseBgImage.src = HORSE_BG_SRC;
let horseBgLoaded = false;

/*
  말 이미지 내부 기준 비율값
  이미지가 현재 화면에서 어떻게 crop되든,
  실제 draw된 rect 기준으로 이 비율 위치에 spine이 붙음.
*/
const SPINE_X_RATIO = 0.11;
const SPINE_TOP_Y_RATIO = 0.35;
const SPINE_BOTTOM_Y_RATIO = 1.0;

/*
  현재 화면에서 실제로 그려진 말 이미지 영역
*/
let horseImageRect = {
  x: 0,
  y: 0,
  width: 0,
  height: 0,
};

horseBgImage.onload = () => {
  horseBgLoaded = true;
};

horseBgImage.onerror = (err) => {
  console.warn("Horse background image failed to load:", err);
};

/* =========================
   갈기 길이 랜덤 설정
========================= */
const MANE_LENGTH_MIN_RATIO = 0.85;
const MANE_LENGTH_MAX_RATIO = 0.85;

/* =========================
   텍스트 설정
========================= */
const CORNER_TEXT = "";
const CORNER_TEXT_COLOR = "rgba(255, 168, 168, 0.9)";
const CORNER_TEXT_FONT_FAMILY = '"MyEnglishFont", serif';
const CORNER_TEXT_WEIGHT = "400";
const CORNER_TEXT_SIZE = 18;
const CORNER_TEXT_LEFT = 24;
const CORNER_TEXT_BOTTOM = 24;

const LETTER_TEXT_COLOR = "rgba(255, 168, 168, 0.95)";
const LETTER_ENG_TEXT_COLOR = "rgba(255, 168, 168, 0.95)";

const LETTER_TEXT_FONT_FAMILY = '"MyLocalFont", serif';
const LETTER_ENG_FONT_FAMILY = '"MyEnglishFont", serif';

const LETTER_TEXT_WEIGHT = "150";
const LETTER_ENG_TEXT_WEIGHT = "400";

const LETTER_TEXT_SIZE_RATIO = 0.01;
const LETTER_ENG_TEXT_SIZE_RATIO = 0.015;

const LETTER_TEXT_START_OFFSET = 40;

// 한글 / 영문 각각 뿌리선 offset
const LETTER_ROOT_OFFSET_SCALE = 0.65;
const LETTER_ENG_ROOT_OFFSET_SCALE = 0.45;

// 한글 / 영문 각각 글자 간격
const LETTER_VERTICAL_SPACING_SCALE = 1.15;
const LETTER_ENG_VERTICAL_SPACING_SCALE = 1.2;

/* =========================
   구글 시트 CSV 주소
========================= */
const SHEET_CSV_URL =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vRKi5g-6wPn9FoAMVi82Exy8t1sluR2jNqjXgtB4eCB1U6ncqyl69d60CWrd10e4F_2eW2v7Gl9Jubs/pub?gid=0&single=true&output=csv";

/* =========================
   리본 / 구슬 설정
========================= */
const RIBBON_CAPTURE_RADIUS = 30;
const RIBBON_TOGGLE_RADIUS = 15;
const RIBBON_SNAP_STRENGTH = 0.97;
const BEAD_RADIUS = 8;
const MAX_BIND_COUNT = 40;

/* =========================
   사운드 설정
========================= */
const ribbonSound = new Audio("./horse.mp3");
ribbonSound.preload = "auto";

const HOLD_SOUND_DELAY = 2000;
let holdSoundTimer = null;
let holdSoundPlayed = false;
let holdTriggeredAutoRelease = false;

function playRibbonSound() {
  try {
    ribbonSound.muted = false;
    ribbonSound.currentTime = 0;

    const playPromise = ribbonSound.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch((err) => {
        console.warn("Sound play failed:", err);
      });
    }
  } catch (err) {
    console.warn("Sound error:", err);
  }
}

function forceReleasePointerAfterHoldWhenAudioEnds() {
  pointerMoved = true;
  holdTriggeredAutoRelease = true;
  clearHoldSoundTimer();

  const releasePointer = () => {
    // 아직도 실제로 누르고 있는 경우에만 자동 해제
    if (isPointerPhysicallyDown) {
      mouseDown = false;
      isPointerPhysicallyDown = false;
    }

    ribbonSound.removeEventListener("ended", releasePointer);
  };

  ribbonSound.addEventListener("ended", releasePointer);
}

function startHoldSoundTimer() {
  clearHoldSoundTimer();
  holdSoundPlayed = false;
  holdTriggeredAutoRelease = false;

  holdSoundTimer = setTimeout(() => {
    // 실제로 아직 누르고 있을 때만 발동
    if (mouseDown && isPointerPhysicallyDown && !holdSoundPlayed) {
      playRibbonSound();
      holdSoundPlayed = true;
      forceReleasePointerAfterHoldWhenAudioEnds();
    }
  }, HOLD_SOUND_DELAY);
}

function clearHoldSoundTimer() {
  if (holdSoundTimer) {
    clearTimeout(holdSoundTimer);
    holdSoundTimer = null;
  }
}

/* =========================
   클릭 / 드래그 판정
========================= */
const CLICK_MOVE_THRESHOLD = 8;
const CLICK_TIME_THRESHOLD = 250;
const TOUCH_TAP_TIME_THRESHOLD = 280;
const TOUCH_TAP_MOVE_THRESHOLD = 16;

/* =========================
   포인터 힘
========================= */
const POINTER_INFLUENCE_RADIUS = 100;
const POINTER_FORCE_MULTIPLIER = 27;

const POINTER_SEGMENT_PULL_RADIUS = 70;
const POINTER_SEGMENT_FALLOFF = 1.8;
const POINTER_LENGTH_FALLOFF = 0.22;
const POINTER_MAX_AFFECTED_SEGMENTS = 3;

/* =========================
   바람 설정
========================= */
const WIND_DIRECTION_X = 0.9;
const WIND_DIRECTION_Y = 0.35;
const WIND_STRENGTH = 0.1;
const WIND_WAVE_STRENGTH = 0.012;

/* =========================
   전역 상태
========================= */
let manes = [];
let ribbons = [];
let sheetRows = [];
let selectedLetterRow = null;

let mouseX = 0;
let mouseY = 0;
let mouseDown = false;

let pointerStartX = 0;
let pointerStartY = 0;
let pointerCurrentX = 0;
let pointerCurrentY = 0;
let pointerDownTime = 0;
let pointerMoved = false;

let audioUnlocked = false;

let isPointerPhysicallyDown = false;

const ACTIVE_RIBBON_HUE = Math.random() * 360;

/* =========================
   easing / intro 유틸
========================= */
function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function getIntroProgress() {
  if (!introStartTime) return 0;

  const elapsed = performance.now() - introStartTime - INTRO_DELAY;
  if (elapsed <= 0) return 0;

  const raw = clamp(elapsed / INTRO_DURATION, 0, 1);
  return easeOutCubic(raw);
}

function getTextIntroAlpha() {
  const p = getIntroProgress();
  const delayed = clamp((p - 0.58) / 0.42, 0, 1);
  return easeInOutCubic(delayed);
}

/* =========================
   아이폰 오디오 이슈
========================= */
function unlockAudio() {
  if (audioUnlocked) return;

  try {
    ribbonSound.muted = true;
    ribbonSound.currentTime = 0;

    const playPromise = ribbonSound.play();

    if (playPromise && typeof playPromise.then === "function") {
      playPromise
        .then(() => {
          ribbonSound.pause();
          ribbonSound.currentTime = 0;
          ribbonSound.muted = false;
          audioUnlocked = true;
        })
        .catch((err) => {
          console.warn("Audio unlock failed:", err);
          ribbonSound.muted = false;
        });
    } else {
      ribbonSound.pause();
      ribbonSound.currentTime = 0;
      ribbonSound.muted = false;
      audioUnlocked = true;
    }
  } catch (err) {
    console.warn("Audio unlock error:", err);
    ribbonSound.muted = false;
  }
}

/* =========================
   랜덤 구슬 색상
========================= */
function getRandomRibbonColor() {
  const hue = Math.floor(Math.random() * 360);
  const saturation = 65 + Math.random() * 25;
  const lightness = 35 + Math.random() * 20;

  return {
    base: `hsl(${hue}, ${saturation}%, ${lightness}%)`,
    mid: `hsl(${hue}, ${saturation}%, ${Math.min(lightness + 12, 82)}%)`,
    highlight: `hsl(${hue}, ${Math.max(saturation - 10, 30)}%, ${Math.min(
      lightness + 28,
      92,
    )}%)`,
  };
}

// function getRandomRibbonColor() {
//   const isWhiteFamily = Math.random() < 0.3;

//   // 이번 세션의 기준 hue 근처에서만 돌게
//   const hueOffset = -18 + Math.random() * 36;
//   const hue = (ACTIVE_RIBBON_HUE + hueOffset + 360) % 360;

//   let saturation;
//   let lightness;

//   if (isWhiteFamily) {
//     // 흰색 / 아주 옅은 유색
//     saturation = 5 + Math.random() * 18;
//     lightness = 84 + Math.random() * 12;
//   } else {
//     // 기준 계열 안에서 진한 색
//     saturation = 55 + Math.random() * 28;
//     lightness = 44 + Math.random() * 24;
//   }

//   return {
//     base: `hsl(${hue}, ${saturation}%, ${lightness}%)`,
//     mid: `hsl(${hue}, ${Math.max(saturation - 8, 4)}%, ${Math.min(
//       lightness + 10,
//       92,
//     )}%)`,
//     highlight: `hsl(${hue}, ${Math.max(saturation - 16, 2)}%, ${Math.min(
//       lightness + 24,
//       98,
//     )}%)`,
//   };
// }

/* =========================
   CSV 유틸
========================= */
function cleanCell(value) {
  return String(value ?? "")
    .replace(/^\uFEFF/, "")
    .replace(/^"|"$/g, "")
    .replace(/""/g, '"')
    .replace(/\r/g, "")
    .trim();
}

function parseCSVLine(line) {
  const result = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    const next = line[i + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === "," && !inQuotes) {
      result.push(current);
      current = "";
    } else {
      current += char;
    }
  }

  result.push(current);
  return result;
}

async function loadSheetRows() {
  try {
    const res = await fetch(SHEET_CSV_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const csv = await res.text();
    const rows = csv
      .split(/\r?\n/)
      .filter((line) => line.trim().length > 0)
      .map(parseCSVLine);

    if (rows.length < 2) {
      sheetRows = [];
      selectedLetterRow = null;
      return;
    }

    const header = rows[0].map((v) => cleanCell(v).toLowerCase());
    const letterIndex = header.indexOf("letter");
    const engIndex = header.indexOf("eng");

    if (letterIndex === -1) {
      console.warn("CSV header must include 'letter'");
      console.log("Detected header:", header);
      sheetRows = [];
      selectedLetterRow = null;
      return;
    }

    sheetRows = rows
      .slice(1)
      .map((row) => ({
        letter: cleanCell(row[letterIndex]),
        eng: engIndex !== -1 ? cleanCell(row[engIndex]) : "",
      }))
      .filter((row) => row.letter);

    if (sheetRows.length > 0) {
      const randomIndex = Math.floor(Math.random() * sheetRows.length);
      selectedLetterRow = sheetRows[randomIndex];
    } else {
      selectedLetterRow = null;
    }
  } catch (err) {
    console.error("Failed to load sheet rows:", err);
    sheetRows = [];
    selectedLetterRow = null;
  }
}

/* =========================
   viewport / canvas 크기 유틸
========================= */
function getViewportSize() {
  const vv = window.visualViewport;

  if (vv) {
    return {
      width: Math.round(vv.width),
      height: Math.round(vv.height),
    };
  }

  return {
    width: Math.round(window.innerWidth),
    height: Math.round(window.innerHeight),
  };
}

function getViewSize() {
  const rect = canvas.getBoundingClientRect();
  return {
    width: rect.width || window.innerWidth,
    height: rect.height || window.innerHeight,
  };
}

/* =========================
   배경 이미지 rect 계산
========================= */
function updateHorseImageRect() {
  const { width: viewWidth, height: viewHeight } = getViewSize();

  if (!horseBgLoaded || !horseBgImage.width || !horseBgImage.height) {
    horseImageRect = {
      x: 0,
      y: 0,
      width: viewWidth,
      height: viewHeight,
    };
    return;
  }

  const img = horseBgImage;
  const canvasRatio = viewWidth / viewHeight;
  const imgRatio = img.width / img.height;

  let drawWidth;
  let drawHeight;
  let drawX;
  let drawY;

  if (imgRatio > canvasRatio) {
    drawHeight = viewHeight;
    drawWidth = drawHeight * imgRatio;
    drawX = (viewWidth - drawWidth) * 0.5;
    drawY = 0;
  } else {
    drawWidth = viewWidth;
    drawHeight = drawWidth / imgRatio;
    drawX = 0;
    drawY = (viewHeight - drawHeight) * 0.5;
  }

  horseImageRect = {
    x: drawX,
    y: drawY,
    width: drawWidth,
    height: drawHeight,
  };
}

/* =========================
   캔버스 / 갈기 배치
========================= */
function resizeCanvas() {
  const { width: cssWidth, height: cssHeight } = getViewportSize();
  const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 2.5));

  canvas.style.width = `${cssWidth}px`;
  canvas.style.height = `${cssHeight}px`;

  canvas.width = Math.round(cssWidth * dpr);
  canvas.height = Math.round(cssHeight * dpr);

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.scale(dpr, dpr);

  updateHorseImageRect();
  initManes();
}

function getLayoutValues() {
  const { width: viewWidth, height: viewHeight } = getViewSize();

  const segmentLength = viewWidth / MANE_LENGTH_RATIO;
  const thickLimit = Math.floor((MANE_SEGMENTS + 1) * THICK_PORTION);
  const thickManeLength = thickLimit * segmentLength;

  const spineX = horseImageRect.x + horseImageRect.width * SPINE_X_RATIO;
  const topPadding =
    horseImageRect.y + horseImageRect.height * SPINE_TOP_Y_RATIO;
  const bottomY =
    horseImageRect.y + horseImageRect.height * SPINE_BOTTOM_Y_RATIO;

  const totalLen = Math.max(0, bottomY - topPadding);

  return {
    thickManeLength,
    spineX,
    topPadding,
    bottomPadding: viewHeight - bottomY,
    totalLen,
    endX: spineX,
    endY: bottomY,
    vertLen: totalLen,
    arcLen: 0,
  };
}

function initManes() {
  manes = [];

  const layout = getLayoutValues();
  const spacing = 1.5;
  const maneCount = Math.max(2, Math.floor(layout.totalLen / spacing));

  for (let i = 0; i < maneCount; i++) {
    const t = i / (maneCount - 1);

    const x = layout.spineX;
    const y = layout.topPadding + t * layout.totalLen;

    const dirX = 1;
    const dirY = 0;

    const jitterX = (Math.random() - 0.5) * MANE_ROOT_JITTER;
    const jitterY = (Math.random() - 0.5) * MANE_ROOT_JITTER;

    manes.push(
      new ManeStrand(x + jitterX, y + jitterY, dirX, dirY, i, maneCount),
    );
  }
}

/* =========================
   갈기 클래스
========================= */
class ManeStrand {
  constructor(x, y, dirX, dirY, index, total) {
    this.index = index;
    this.segments = MANE_SEGMENTS;

    const { width: viewWidth } = getViewSize();
    const randomTotalLength =
      viewWidth *
      (MANE_LENGTH_MIN_RATIO +
        Math.random() * (MANE_LENGTH_MAX_RATIO - MANE_LENGTH_MIN_RATIO));

    this.segmentLength = randomTotalLength / MANE_SEGMENTS;

    this.points = [];
    this.velocities = [];
    this.touched = false;
    this.touchStrength = 0;
    this.windPhase = Math.random() * Math.PI * 2;
    this.windSpeed = 0.04 + Math.random() * 0.02;
    this.bindings = [];

    for (let i = 0; i <= this.segments; i++) {
      const px = x + i * this.segmentLength * dirX;
      const py = y + i * this.segmentLength * dirY;

      this.points.push({
        x: px,
        y: py,
        baseX: px,
        baseY: py,
      });

      this.velocities.push({ x: 0, y: 0 });
    }
  }

  getBindings() {
    return this.bindings
      .map((binding) => {
        const ribbon = ribbons.find((r) => r.id === binding.ribbonId);
        if (!ribbon) return null;
        return {
          ribbon,
          segmentIndex: binding.segmentIndex,
        };
      })
      .filter(Boolean);
  }

  isSegmentBound(segmentIndex) {
    return this.bindings.some((b) => b.segmentIndex === segmentIndex);
  }

  bindToRibbon(ribbonId, segmentIndex) {
    if (this.isSegmentBound(segmentIndex)) return false;

    this.bindings.push({ ribbonId, segmentIndex });
    return true;
  }

  unbindRibbon(ribbonId) {
    this.bindings = this.bindings.filter((b) => b.ribbonId !== ribbonId);
  }

  update(mouseX, mouseY, mouseDown) {
    this.points[0].x = this.points[0].baseX;
    this.points[0].y = this.points[0].baseY;

    this.windPhase += this.windSpeed;

    if (mouseDown) {
      let closestSegmentIndex = -1;
      let closestDist = Infinity;

      for (let i = 1; i < this.points.length; i++) {
        const dx = mouseX - this.points[i].x;
        const dy = mouseY - this.points[i].y;
        const dist = Math.hypot(dx, dy);

        if (dist < closestDist) {
          closestDist = dist;
          closestSegmentIndex = i;
        }
      }

      if (
        closestSegmentIndex !== -1 &&
        closestDist < POINTER_INFLUENCE_RADIUS
      ) {
        this.touched = true;
        this.touchStrength = Math.max(
          this.touchStrength,
          1 - closestDist / POINTER_INFLUENCE_RADIUS,
        );

        for (let i = 1; i < this.points.length; i++) {
          const segmentGap = Math.abs(i - closestSegmentIndex);
          if (segmentGap > POINTER_MAX_AFFECTED_SEGMENTS) continue;

          const dx = mouseX - this.points[i].x;
          const dy = mouseY - this.points[i].y;
          const dist = Math.hypot(dx, dy) || 0.0001;

          if (dist > POINTER_SEGMENT_PULL_RADIUS) continue;

          const segmentWeight = Math.pow(
            Math.max(0, 1 - segmentGap / (POINTER_MAX_AFFECTED_SEGMENTS + 1)),
            POINTER_SEGMENT_FALLOFF,
          );

          const alongWeight = Math.max(
            0.2,
            1 - (i / (this.points.length - 1)) * POINTER_LENGTH_FALLOFF,
          );

          const radialWeight = 1 - dist / POINTER_SEGMENT_PULL_RADIUS;
          const force =
            radialWeight *
            segmentWeight *
            alongWeight *
            POINTER_FORCE_MULTIPLIER;

          this.velocities[i].x += (dx / dist) * force;
          this.velocities[i].y += (dy / dist) * force;
        }
      }
    }

    const bindings = this.getBindings();

    for (let i = 1; i < this.points.length; i++) {
      this.velocities[i].y += 0.15;

      const windOsc = Math.sin(this.windPhase + i * 0.3);

      this.velocities[i].x += WIND_DIRECTION_X * WIND_STRENGTH;
      this.velocities[i].y += WIND_DIRECTION_Y * WIND_STRENGTH;

      this.velocities[i].x += windOsc * WIND_WAVE_STRENGTH;
      this.velocities[i].y += windOsc * WIND_WAVE_STRENGTH * 0.45;

      if (this.touched) {
        this.velocities[i].x +=
          (Math.random() - 0.5) * this.touchStrength * 0.08;
        this.velocities[i].y +=
          (Math.random() - 0.5) * this.touchStrength * 0.08;
      }

      const bindingAtPoint = bindings.find((b) => b.segmentIndex === i);
      const returnStrength = bindingAtPoint ? 0 : 0.02;

      this.velocities[i].x +=
        (this.points[i].baseX - this.points[i].x) * returnStrength;
      this.velocities[i].y +=
        (this.points[i].baseY - this.points[i].y) * returnStrength;

      if (bindingAtPoint) {
        const targetRibbon = bindingAtPoint.ribbon;

        this.velocities[i].x *= 0.35;
        this.velocities[i].y *= 0.35;

        this.points[i].x +=
          (targetRibbon.x - this.points[i].x) * RIBBON_SNAP_STRENGTH;
        this.points[i].y +=
          (targetRibbon.y - this.points[i].y) * RIBBON_SNAP_STRENGTH;
      }

      this.points[i].x += this.velocities[i].x;
      this.points[i].y += this.velocities[i].y;

      this.velocities[i].x *= 0.52;
      this.velocities[i].y *= 0.52;
    }

    for (let pass = 0; pass < 3; pass++) {
      this.points[0].x = this.points[0].baseX;
      this.points[0].y = this.points[0].baseY;

      this.getBindings().forEach(({ ribbon, segmentIndex }) => {
        this.points[segmentIndex].x = ribbon.x;
        this.points[segmentIndex].y = ribbon.y;
      });

      for (let i = 1; i < this.points.length; i++) {
        const dx = this.points[i].x - this.points[i - 1].x;
        const dy = this.points[i].y - this.points[i - 1].y;
        const dist = Math.hypot(dx, dy) || 0.0001;
        const diff = this.segmentLength - dist;
        const percent = diff / dist;

        const offsetX = dx * percent * 0.5;
        const offsetY = dy * percent * 0.5;

        if (i - 1 !== 0) {
          this.points[i - 1].x -= offsetX;
          this.points[i - 1].y -= offsetY;
        }

        this.points[i].x += offsetX;
        this.points[i].y += offsetY;
      }
    }

    this.touchStrength *= 0.95;
    if (this.touchStrength < 0.01) {
      this.touched = false;
    }
  }

  draw(growthProgress = 1) {
    const gp = clamp(growthProgress, 0, 1);
    if (gp <= 0) return;

    const visibleLength = this.segmentLength * this.segments * gp;
    const fullSegments = Math.floor(visibleLength / this.segmentLength);
    const partialT = visibleLength / this.segmentLength - fullSegments;

    const visiblePoints = [];
    visiblePoints.push({
      x: this.points[0].x,
      y: this.points[0].y,
    });

    const maxWholeIndex = Math.min(fullSegments, this.segments);

    for (let i = 1; i <= maxWholeIndex; i++) {
      visiblePoints.push({
        x: this.points[i].x,
        y: this.points[i].y,
      });
    }

    if (maxWholeIndex < this.segments && partialT > 0) {
      const a = this.points[maxWholeIndex];
      const b = this.points[maxWholeIndex + 1];

      visiblePoints.push({
        x: a.x + (b.x - a.x) * partialT,
        y: a.y + (b.y - a.y) * partialT,
      });
    }

    if (visiblePoints.length < 2) return;

    const first = visiblePoints[0];
    const last = visiblePoints[visiblePoints.length - 1];

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(first.x, first.y);

    if (visiblePoints.length === 2) {
      ctx.lineTo(last.x, last.y);
    } else {
      for (let i = 1; i < visiblePoints.length - 1; i++) {
        const xc = (visiblePoints[i].x + visiblePoints[i + 1].x) / 2;
        const yc = (visiblePoints[i].y + visiblePoints[i + 1].y) / 2;
        ctx.quadraticCurveTo(visiblePoints[i].x, visiblePoints[i].y, xc, yc);
      }
      ctx.lineTo(last.x, last.y);
    }

    const gradient = ctx.createLinearGradient(first.x, first.y, last.x, last.y);
    gradient.addColorStop(0, "rgba(196, 30, 58, 0)");
    gradient.addColorStop(0.1, "rgb(255, 186, 192)");
    gradient.addColorStop(0.5, "rgb(160, 0, 0)");
    gradient.addColorStop(0.85, "rgb(127, 0, 11)");
    gradient.addColorStop(1, "rgb(62, 0, 4)");

    ctx.strokeStyle = gradient;
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.stroke();
    ctx.restore();
  }
}

/* =========================
   갈기 뿌리 따라 텍스트
========================= */
function getLetterFontSize() {
  const { width: viewWidth } = getViewSize();
  return Math.max(20, viewWidth * LETTER_TEXT_SIZE_RATIO);
}

function getEngFontSize() {
  const { width: viewWidth } = getViewSize();
  return Math.max(20, viewWidth * LETTER_ENG_TEXT_SIZE_RATIO);
}

function setRootTextStyle(type = "ko") {
  if (type === "eng") {
    ctx.font = `${LETTER_ENG_TEXT_WEIGHT} ${getEngFontSize()}px ${LETTER_ENG_FONT_FAMILY}`;
    ctx.fillStyle = LETTER_ENG_TEXT_COLOR;
  } else {
    ctx.font = `${LETTER_TEXT_WEIGHT} ${getLetterFontSize()}px ${LETTER_TEXT_FONT_FAMILY}`;
    ctx.fillStyle = LETTER_TEXT_COLOR;
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
}

function measureRootText(text, type = "ko") {
  setRootTextStyle(type);

  const widths = [];
  let total = 0;

  for (const char of text) {
    const width = ctx.measureText(char).width;
    widths.push(width);
    total += width;
  }

  return { widths, total };
}

function getPointOnRootLine(distanceFromTop) {
  const layout = getLayoutValues();
  const d = Math.max(0, Math.min(distanceFromTop, layout.totalLen));

  return {
    x: layout.spineX,
    y: layout.topPadding + d,
  };
}

function drawTextAlongRootCentered(text, type = "ko") {
  const content = (text || "").trim();
  if (!content) return;

  const layout = getLayoutValues();
  const measure = measureRootText(content, type);

  const offsetScale =
    type === "eng" ? LETTER_ENG_ROOT_OFFSET_SCALE : LETTER_ROOT_OFFSET_SCALE;

  const spacingScale =
    type === "eng"
      ? LETTER_ENG_VERTICAL_SPACING_SCALE
      : LETTER_VERTICAL_SPACING_SCALE;

  const rootOffsetX = layout.thickManeLength * offsetScale;

  const steps = measure.widths.map((rawWidth) =>
    Math.max(rawWidth * spacingScale, 8),
  );

  const totalTextLength = steps.reduce((sum, step) => sum + step, 0);

  let cursor = (layout.totalLen + totalTextLength) / 2;

  for (let i = 0; i < content.length; i++) {
    const char = content[i];
    const step = steps[i];
    const charCenter = cursor - step / 2;

    if (charCenter <= 0 || charCenter >= layout.totalLen) {
      cursor -= step;
      continue;
    }

    const p = getPointOnRootLine(charCenter);

    ctx.save();
    ctx.translate(p.x + rootOffsetX, p.y);
    ctx.rotate(-Math.PI / 2);
    setRootTextStyle(type);
    ctx.fillText(char, 0, 0);
    ctx.restore();

    cursor -= step;
  }
}

function drawSelectedLetterOnSpine(alpha = 1) {
  if (!selectedLetterRow || alpha <= 0) return;

  ctx.save();
  ctx.globalAlpha = alpha;
  drawTextAlongRootCentered(selectedLetterRow.letter || "", "ko");
  drawTextAlongRootCentered(selectedLetterRow.eng || "", "eng");
  ctx.restore();
}

function drawCornerText(alpha = 1) {
  if (!CORNER_TEXT || alpha <= 0) return;

  const { height: viewHeight } = getViewSize();

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `${CORNER_TEXT_WEIGHT} ${CORNER_TEXT_SIZE}px ${CORNER_TEXT_FONT_FAMILY}`;
  ctx.fillStyle = CORNER_TEXT_COLOR;
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  ctx.fillText(CORNER_TEXT, CORNER_TEXT_LEFT, viewHeight - CORNER_TEXT_BOTTOM);
  ctx.restore();
}

/* =========================
   배경 이미지 렌더링
========================= */
function drawHorseBackground() {
  const { width: viewWidth, height: viewHeight } = getViewSize();

  ctx.fillStyle = BG_COLOR;
  ctx.fillRect(0, 0, viewWidth, viewHeight);

  if (!horseBgLoaded) return;

  updateHorseImageRect();

  ctx.save();
  ctx.drawImage(
    horseBgImage,
    horseImageRect.x,
    horseImageRect.y,
    horseImageRect.width,
    horseImageRect.height,
  );

  ctx.fillStyle = "rgba(255,255,255,0.04)";
  ctx.fillRect(0, 0, viewWidth, viewHeight);
  ctx.restore();
}

/* =========================
   리본 생성 / 제거
========================= */
function createRibbon(x, y) {
  const id = `${Date.now()}-${Math.random()}`;
  const candidateBindings = [];

  manes.forEach((mane) => {
    const root = mane.points[0];
    const rootDistY = Math.abs(root.baseY - y);

    if (rootDistY > RIBBON_CAPTURE_RADIUS) return;

    const dxFromRoot = x - root.baseX;
    const estimatedIndex = Math.round(dxFromRoot / mane.segmentLength);

    const segmentIndex = Math.max(
      1,
      Math.min(mane.points.length - 1, estimatedIndex),
    );

    if (mane.isSegmentBound(segmentIndex)) return;

    const point = mane.points[segmentIndex];
    const pointDist = Math.hypot(point.x - x, point.y - y);
    const xDist = Math.abs(point.baseX - x);

    if (pointDist > RIBBON_CAPTURE_RADIUS * 1.8) return;
    if (xDist > mane.segmentLength * 1.6) return;

    candidateBindings.push({
      mane,
      segmentIndex,
      dist: rootDistY + pointDist * 0.35,
    });
  });

  if (candidateBindings.length === 0) return;

  candidateBindings.sort((a, b) => a.dist - b.dist);

  const ribbon = {
    id,
    x,
    y,
    color: getRandomRibbonColor(),
  };

  ribbons.push(ribbon);

  candidateBindings
    .slice(0, MAX_BIND_COUNT)
    .forEach(({ mane, segmentIndex }) => {
      mane.bindToRibbon(id, segmentIndex);
    });
}

function removeRibbon(ribbonId) {
  ribbons = ribbons.filter((r) => r.id !== ribbonId);
  manes.forEach((mane) => mane.unbindRibbon(ribbonId));
}

function findRibbonAtPoint(x, y) {
  let hitRibbon = null;
  let bestDist = Infinity;

  ribbons.forEach((ribbon) => {
    const dist = Math.hypot(x - ribbon.x, y - ribbon.y);
    if (dist < RIBBON_TOGGLE_RADIUS && dist < bestDist) {
      bestDist = dist;
      hitRibbon = ribbon;
    }
  });

  return hitRibbon;
}

/* =========================
   리본 렌더링
========================= */
function drawRibbon(ribbon) {
  ctx.save();
  ctx.translate(ribbon.x, ribbon.y);

  const beadGradient = ctx.createRadialGradient(
    -BEAD_RADIUS * 0.28,
    -BEAD_RADIUS * 0.3,
    BEAD_RADIUS * 0.08,
    0,
    0,
    BEAD_RADIUS,
  );

  beadGradient.addColorStop(0, ribbon.color.highlight);
  beadGradient.addColorStop(0.22, ribbon.color.mid);
  beadGradient.addColorStop(0.5, ribbon.color.base);
  beadGradient.addColorStop(1, ribbon.color.base);

  ctx.beginPath();
  ctx.arc(0, 0, BEAD_RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = beadGradient;
  ctx.fill();

  ctx.restore();
}

function drawRibbons() {
  ribbons.forEach(drawRibbon);
}

function handleBindTap(x, y) {
  const existingRibbon = findRibbonAtPoint(x, y);

  if (existingRibbon) {
    removeRibbon(existingRibbon.id);
    return;
  }

  createRibbon(x, y);
}

/* =========================
   포인터 입력 처리
========================= */
function beginPointer(x, y) {
  unlockAudio();

  mouseX = x;
  mouseY = y;
  mouseDown = true;
  isPointerPhysicallyDown = true;

  pointerStartX = x;
  pointerStartY = y;
  pointerCurrentX = x;
  pointerCurrentY = y;
  pointerDownTime = performance.now();
  pointerMoved = false;
  holdTriggeredAutoRelease = false;

  startHoldSoundTimer();
}

function movePointer(x, y) {
  mouseX = x;
  mouseY = y;
  pointerCurrentX = x;
  pointerCurrentY = y;

  if (
    Math.hypot(
      pointerCurrentX - pointerStartX,
      pointerCurrentY - pointerStartY,
    ) > CLICK_MOVE_THRESHOLD
  ) {
    pointerMoved = true;
  }
}

function endPointer(x, y, isTouch = false) {
  mouseX = x;
  mouseY = y;
  pointerCurrentX = x;
  pointerCurrentY = y;

  // 사용자가 실제로 손을 뗐다는 사실을 먼저 반영
  isPointerPhysicallyDown = false;
  mouseDown = false;

  if (holdTriggeredAutoRelease) {
    clearHoldSoundTimer();
    holdTriggeredAutoRelease = false;
    return;
  }

  const duration = performance.now() - pointerDownTime;
  const dist = Math.hypot(
    pointerCurrentX - pointerStartX,
    pointerCurrentY - pointerStartY,
  );

  const moveThreshold = isTouch
    ? TOUCH_TAP_MOVE_THRESHOLD
    : CLICK_MOVE_THRESHOLD;
  const timeThreshold = isTouch
    ? TOUCH_TAP_TIME_THRESHOLD
    : CLICK_TIME_THRESHOLD;

  const isClick =
    !pointerMoved && dist <= moveThreshold && duration <= timeThreshold;

  if (isClick) {
    handleBindTap(x, y);
  }

  clearHoldSoundTimer();
}

function cancelPointer() {
  mouseDown = false;
  isPointerPhysicallyDown = false;
  clearHoldSoundTimer();
  holdTriggeredAutoRelease = false;
}

function getCanvasPointFromMouseEvent(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: e.clientX - rect.left,
    y: e.clientY - rect.top,
  };
}

function getCanvasPointFromTouch(touch) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: touch.clientX - rect.left,
    y: touch.clientY - rect.top,
  };
}

/* =========================
   이벤트 등록
========================= */
canvas.addEventListener("mousemove", (e) => {
  const { x, y } = getCanvasPointFromMouseEvent(e);

  if (mouseDown) {
    movePointer(x, y);
  } else {
    mouseX = x;
    mouseY = y;
  }
});

canvas.addEventListener("mousedown", (e) => {
  const { x, y } = getCanvasPointFromMouseEvent(e);
  beginPointer(x, y);
});

canvas.addEventListener("mouseup", (e) => {
  const { x, y } = getCanvasPointFromMouseEvent(e);
  endPointer(x, y);
});

canvas.addEventListener("mouseleave", () => {
  cancelPointer();
});

canvas.addEventListener(
  "touchstart",
  (e) => {
    e.preventDefault();
    const touch = e.touches[0];
    if (!touch) return;
    const { x, y } = getCanvasPointFromTouch(touch);
    beginPointer(x, y);
  },
  { passive: false },
);

canvas.addEventListener(
  "touchmove",
  (e) => {
    e.preventDefault();
    const touch = e.touches[0];
    if (!touch) return;
    const { x, y } = getCanvasPointFromTouch(touch);
    movePointer(x, y);
  },
  { passive: false },
);

canvas.addEventListener(
  "touchend",
  (e) => {
    e.preventDefault();
    endPointer(pointerCurrentX, pointerCurrentY, true);
  },
  { passive: false },
);

canvas.addEventListener("touchcancel", () => {
  cancelPointer();
});

/* =========================
   렌더 루프
========================= */
function animate() {
  const introProgress = getIntroProgress();
  const textAlpha = getTextIntroAlpha();

  drawHorseBackground();

  drawSelectedLetterOnSpine(textAlpha);
  drawCornerText(textAlpha);

  manes.forEach((mane) => {
    mane.update(mouseX, mouseY, mouseDown);
    mane.draw(introProgress);
  });

  drawRibbons();
  requestAnimationFrame(animate);
}

/* =========================
   시작
========================= */
async function init() {
  if (canvas.style) {
    canvas.style.display = "block";
    canvas.style.width = "100vw";
    canvas.style.height = "100dvh";
    canvas.style.touchAction = "none";
    canvas.style.webkitTapHighlightColor = "transparent";
    canvas.style.webkitUserSelect = "none";
    canvas.style.userSelect = "none";
  }

  resizeCanvas();

  window.addEventListener("resize", resizeCanvas);
  window.addEventListener("orientationchange", resizeCanvas);

  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", resizeCanvas);
  }

  await document.fonts.load('16px "MyLocalFont"');
  await document.fonts.load('16px "MyEnglishFont"');
  await document.fonts.ready;

  drawHorseBackground();

  await loadSheetRows();

  introStartTime = performance.now();
  animate();
}

init();
