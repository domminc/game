import { clayArtwork, yardLandscape } from "./clay-art.js";
import {
  fruitAndFriendArtwork,
  decorArtwork,
  icon,
} from "./artwork.js";
import {
  cloudSave,
  loadCloudSave,
  sendCloudCommand,
} from "./browser-storage.js";
import { bindPointerDrag } from "./pointer-drag.js";
import { placementSize, fitPlacement } from "./garden-geometry.js";
import {
  FRUIT_NAMES,
  rules,
  createRun,
  collected,
  isWon,
  selectionAt,
  move,
  shuffle,
  bestHint,
} from "./game.ts";
import { FRIENDS, SHOP_CATEGORIES, DECOR, rewardCoins } from "./catalog.ts";
import {
  freshSave,
  stars,
  starGiftProgress,
  unlockedLevel,
  cleanPlacement,
  readSave,
  complete,
  available,
  purchase,
  place,
} from "./save.ts";
const saveKey = "little-orchard-v2",
  legacySaveKey = "little-orchard-v1",
  gardenCameraKey = "little-orchard-garden-camera";
let gardenCamera = (() => {
    try {
      const e = Number(localStorage.getItem(gardenCameraKey));
      return Number.isFinite(e) ? Math.max(0, Math.min(1, e)) : 0;
    } catch {
      return 0;
    }
  })(),
  cameraInputActive = !1,
  cameraInputTimeout = 0,
  storageAvailable = !0,
  save = readSave(
    (() => {
      try {
        return (
          localStorage.getItem(saveKey) ?? localStorage.getItem(legacySaveKey)
        );
      } catch {
        return ((storageAvailable = !1), null);
      }
    })(),
  );
const pages = ["home", "play", "reward", "garden", "friends", "shop"];
let currentPage = pages.includes(location.hash.slice(1))
  ? location.hash.slice(1)
  : "home";
((currentPage === "play" && !save.run) ||
  (currentPage === "reward" && save.run?.status !== "won")) &&
  (currentPage = "home");
let starting = !0,
  busy = !1,
  hintCells = [],
  runGeneration = 0,
  editingGarden = !1,
  draftPlacements = [],
  selectedPlacementId = null,
  selectedInventoryItem = null,
  undoHistory = [],
  pressedTile = null,
  inventoryTab = "decor",
  shopCategory = "all",
  lastAward = null,
  toastTimer = 0,
  soundContext,
  dialogReturnFocus = null;
const app = document.querySelector("#app"),
  gardenResizeObserver = new ResizeObserver(() => {
    document.body.classList.contains("dragging-icons") ||
      (resizePlacements(), restoreCamera());
  });
document.body.insertAdjacentHTML(
  "beforeend",
  '<div id="toast" class="toast" role="status" aria-live="polite"></div><dialog id="dialog" aria-labelledby="dialog-title"></dialog>',
);
const dialog = document.querySelector("#dialog"),
  escapeHtml = (e) =>
    e.replace(
      /[&<>"']/g,
      (t) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[t],
    ),
  artwork = (e) =>
    clayArtwork(e) ?? (
      decorArtwork[e] ??
      fruitAndFriendArtwork[e] ??
      fruitAndFriendArtwork.flower
    ).replace("<svg ", '<svg aria-hidden="true" focusable="false" '),
  findDecor = (e) => DECOR.find((t) => t.id === e),
  copyPlacements = (e) =>
    e.map((t) => ({
      ...t,
    })),
  newId = () => crypto.randomUUID(),
  button = (e, t, r = "primary", l = "") =>
    `<button class="button ${r}" data-action="${t}" ${l}>${e}</button>`;
function persistSave() {
  if (!cloudSave.active)
    try {
      localStorage.setItem(saveKey, JSON.stringify(save));
    } catch {
      ((storageAvailable = !1),
        toast("저장 공간을 사용할 수 없어요. 브라우저 설정을 확인해 주세요."));
    }
}
async function runCloudAction(e) {
  busy = !0;
  try {
    const t = await sendCloudCommand(e);
    return ((save = t.state), t);
  } catch (t) {
    return (
      cloudSave.state && (save = cloudSave.state),
      closeDialog(),
      render(),
      toast(t instanceof Error ? t.message : "연결을 확인해 주세요."),
      null
    );
  } finally {
    busy = !1;
  }
}
function toast(e) {
  const t = document.querySelector("#toast");
  (clearTimeout(toastTimer),
    (t.textContent = e),
    t.classList.add("visible"),
    (toastTimer = window.setTimeout(
      () => t.classList.remove("visible"),
      3200,
    )));
}
function playFeedback(e = !1) {
  if (save.sound)
    try {
      ((soundContext ??= new AudioContext()), soundContext.resume());
      const t = soundContext.createOscillator(),
        r = soundContext.createGain();
      ((t.frequency.value = e ? 660 : 440),
        r.gain.setValueAtTime(0.04, soundContext.currentTime),
        r.gain.exponentialRampToValueAtTime(
          0.001,
          soundContext.currentTime + 0.2,
        ),
        t.connect(r),
        r.connect(soundContext.destination),
        t.start(),
        t.stop(soundContext.currentTime + 0.21));
    } catch {}
}
function openDialog(e, t) {
  ((dialogReturnFocus = document.activeElement),
    (dialog.innerHTML = `<button class="dialog-close icon-button" data-action="close" aria-label="닫기">${icon("close")}</button><h2 id="dialog-title" tabindex="-1" autofocus>${e}</h2>${t}`),
    dialog.open || dialog.showModal());
}
function closeDialog() {
  dialog.close();
}
dialog.addEventListener("close", () => {
  dialogReturnFocus?.isConnected &&
    dialogReturnFocus.focus({
      preventScroll: !0,
    });
});
function navigate(e, t = !1) {
  if (!busy) {
    if (editingGarden && e !== "garden" && !t) {
      openDialog(
        "꾸민 정원을 저장할까요?",
        `<p>아직 저장하지 않은 배치가 있어요.</p>${button("저장하고 이동", "leave-save", "primary", `data-target="${e}"`)}${button("편집 취소하고 이동", "leave-discard", "secondary", `data-target="${e}"`)}${button("계속 꾸미기", "close", "quiet")}`,
      );
      return;
    }
    (dialog.open && dialog.close(),
      e === "home" && (levelPage = null),
      (currentPage = e),
      history.pushState(null, "", `#${currentPage}`),
      render(),
      window.scrollTo({
        top: 0,
        behavior: "instant",
      }),
      document.querySelector("main h1")?.focus({
        preventScroll: !0,
      }));
  }
}
function renderNavigation() {
  return `<nav class="bottom-nav" aria-label="주 메뉴">${[
    ["home", "star", "놀이"],
    ["garden", "flower", "정원"],
    ["friends", "heart", "친구"],
    ["shop", "coin", "상점"],
  ]
    .map(([e, t, r]) => {
      const l =
        currentPage === e ||
        ((currentPage === "play" || currentPage === "reward") && e === "home");
      return `<button data-action="page" data-page="${e}" class="${l ? "active" : ""}" ${currentPage === e ? 'aria-current="page"' : ""}><span>${artwork(t)}</span>${r}</button>`;
    })
    .join("")}</nav>`;
}
const backIcon =
  '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M14.5 6 8.5 12l6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
// 판매 전 미리보기로만 보여 주는 꾸미기 묶음. 가격과 결제는 연결되어 있지 않다.
const THEME_PACKS = [
  {
    id: "picnic",
    name: "딸기빛 피크닉",
    art: "picnicBasket",
    text: "정원 배경 1종 + 피크닉 장식 3종",
    set: "피크닉 꾸미기 세트",
    lines: ["정원 배경 1종", "피크닉 장식 3종"],
  },
  {
    id: "grape",
    name: "포도빛 여름밤",
    art: "grapeLantern",
    text: "별빛 아래 보랏빛 정원",
    set: "여름밤 꾸미기 세트",
    lines: ["정원 배경 1종", "등불 장식 3종"],
  },
  {
    id: "melon",
    name: "수박 수영 파티",
    art: "melonPool",
    text: "친구들과 첨벙! 여름 물놀이",
    set: "수영 파티 꾸미기 세트",
    lines: ["정원 배경 1종", "물놀이 장식 3종"],
  },
];
const LEVELS_PER_PAGE = 20;
let levelPage = null;
function renderHeader() {
  const e = (t, r, l, a) =>
    `<span class="stat-pill" role="img" aria-label="${r}"><span class="stat-art">${artwork(t)}</span><b ${a ? `id="${a}"` : ""}>${l}</b></span>`;
  return `<header class="stats-bar">${currentPage === "home" ? "" : `<button class="round-button stats-back" data-action="page" data-page="home" aria-label="처음으로">${backIcon}</button>`}<button class="stats-brand" data-action="page" data-page="home"><span>${artwork("rabbit")}</span>작은 과수원</button><div class="stat-pills">${e("heart", "하트 제한 없음. 언제든 무료로 다시 도전해요", "∞")}${e("coin", `코인 ${save.coins}`, save.coins, "coins")}${e("star", `별 ${stars(save)}`, stars(save), "stars")}</div><div class="stats-links">${button("친구 도감", "page", "secondary", 'data-page="friends"')}${button("보호자", "parent", "secondary")}</div></header>`;
}
function renderTitleBar(e, t = "home") {
  return `<div class="title-bar"><button class="round-button" data-action="page" data-page="${t}" aria-label="뒤로">${backIcon}</button><h1 tabindex="-1">${e}</h1><button class="round-button" data-action="settings" aria-label="설정">${artwork("gear")}</button></div>`;
}
function renderGardenCard(e = "우리 정원", t = !0) {
  return `<div class="garden-card">${renderPool()}<span class="garden-chip">${e}</span>${t ? button("꾸미기", "edit", "secondary garden-edit") : ""}</div>`;
}
function renderPool(e = save.placements, t = !1) {
  return `<div id="garden-stage" class="world ${t ? "editing" : ""} ${save.theme === "dusk" ? "dusk" : ""}" ${t ? 'tabindex="0" role="group" aria-label="정원 배치판. 친구와 장식을 끌어 옮기거나, 고른 뒤 놓을 곳을 누르세요. 방향키로도 옮길 수 있어요."' : 'role="img" aria-label="내가 꾸민 우리 정원"'}><div class="pool-base"><img src="${yardLandscape}" alt="" draggable="false"></div>${e.map((r) => `<button class="placed ${selectedPlacementId === r.uid && editingGarden ? "selected" : ""}" data-placement="${r.uid}" style="left:${r.x}%;top:${r.y}%;--rotation:${r.rotation}deg;--scale:${r.scale}" aria-label="${escapeHtml(findDecor(r.decor).name)}${t ? " 선택하고 이동" : ""}" ${t ? "" : 'tabindex="-1"'}>${artwork(findDecor(r.decor).art)}</button>`).join("")}</div>`;
}
function rememberCamera(e) {
  if (
    (updatePanControls(),
    !cameraInputActive && !document.body.classList.contains("dragging-icons"))
  )
    return;
  const t = e.scrollWidth - e.clientWidth;
  if (!(t <= 0)) {
    gardenCamera = Math.max(0, Math.min(1, e.scrollLeft / t));
    try {
      localStorage.setItem(gardenCameraKey, String(gardenCamera));
    } catch {}
  }
}
function markCameraInput() {
  ((cameraInputActive = !0),
    clearTimeout(cameraInputTimeout),
    (cameraInputTimeout = window.setTimeout(() => {
      cameraInputActive = !1;
    }, 1e3)));
}
function restoreCamera() {
  const e = document.querySelector(".garden-viewport");
  (e && (e.scrollLeft = gardenCamera * (e.scrollWidth - e.clientWidth)),
    updatePanControls());
}
function updatePanControls() {
  const e = document.querySelector(".garden-viewport");
  if (!e) return;
  const t = e.scrollWidth - e.clientWidth,
    r = document.querySelector('[data-action="pool-pan-left"]'),
    l = document.querySelector('[data-action="pool-pan-right"]');
  (r && (r.disabled = e.scrollLeft <= 1),
    l && (l.disabled = e.scrollLeft >= t - 1));
  const controls = document.querySelector(".pool-pan-tools");
  if (controls) controls.hidden = t <= 1;
  const a = document.querySelector(".pool-pan-tools p");
  a &&
    (a.textContent =
      t > 1 ? "좌우로 밀면 정원이 더 있어요" : "정원 전체가 보이고 있어요");
}
function revealSelectedPlacement() {
  if (!selectedPlacementId) return;
  const e = document.querySelector(".garden-viewport"),
    t = document.querySelector(`[data-placement="${selectedPlacementId}"]`);
  if (!e || !t) return;
  markCameraInput();
  const r = e.getBoundingClientRect(),
    l = t.getBoundingClientRect();
  (l.left < r.left + 4
    ? (e.scrollLeft -= r.left + 4 - l.left)
    : l.right > r.right - 4 && (e.scrollLeft += l.right - r.right + 4),
    rememberCamera(e));
}
function fitInPool(e) {
  const t = document.querySelector("#garden-stage");
  return t ? fitPlacement(e, t.clientWidth, t.clientHeight) : e;
}
function resizePlacements() {
  const e = document.querySelector("#garden-stage");
  if (!e) return;
  const t =
    currentPage === "garden" && editingGarden
      ? draftPlacements
      : save.placements;
  for (const r of t) {
    const l = e.querySelector(`[data-placement="${r.uid}"]`);
    if (!l) continue;
    const a = fitPlacement(r, e.clientWidth, e.clientHeight),
      i = placementSize(e.clientWidth);
    ((l.style.width = `${i}px`),
      (l.style.height = `${i}px`),
      (l.style.left = `${a.x}%`),
      (l.style.top = `${a.y}%`));
  }
}
function renderLevelPanel() {
  const e =
      save.run?.status === "playing" ? save.run.level : unlockedLevel(save),
    t = Math.ceil(30 / LEVELS_PER_PAGE);
  levelPage === null && (levelPage = Math.floor((e - 1) / LEVELS_PER_PAGE));
  levelPage = Math.max(0, Math.min(t - 1, levelPage));
  const r = levelPage * LEVELS_PER_PAGE + 1,
    l = Math.min(30, r + LEVELS_PER_PAGE - 1),
    a = unlockedLevel(save),
    i = `<span class="level-stars" aria-hidden="true">${artwork("star").repeat(3)}</span>`;
  return `<section class="level-panel" aria-label="레벨 선택"><div class="level-pager"><button data-action="level-page" data-step="-1" aria-label="앞 레벨 보기" ${levelPage === 0 ? "disabled" : ""}>‹</button><h2>레벨 ${r} ~ ${l}</h2><button data-action="level-page" data-step="1" aria-label="다음 레벨 보기" ${levelPage >= t - 1 ? "disabled" : ""}>›</button></div><div class="level-tiles">${Array.from(
    { length: l - r + 1 },
    (s, n) => {
      const o = r + n,
        c = save.completed.includes(o),
        d = o > a;
      return `<button data-action="level" data-level="${o}" class="level-tile ${c ? "done" : ""} ${o === e ? "current" : ""} ${d ? "locked" : ""}" ${d ? "disabled" : ""} aria-label="${o}레벨 ${d ? "잠김" : c ? "다시 하기" : "시작"}">${d ? `<span class="level-lock">${artwork("lock")}</span>` : `<b>${o}</b>${c || o === e ? i : ""}`}</button>`;
    },
  ).join("")}</div></section>`;
}
function renderStarReward() {
  const e = starGiftProgress(save);
  if (!e.next)
    return `<section class="star-card all-earned"><div class="star-track"><span style="width:100%"></span><b>별 선물 ${e.earned}개를 모두 받았어요</b></div><p>상점에서 새로운 장식을 골라 보세요.</p><span class="star-gift">${artwork("star")}</span></section>`;
  const t = findDecor(e.next.id);
  return `<section class="star-card" aria-label="별 15개마다 꾸미기 선물 한 개"><div class="star-track" role="progressbar" aria-valuemin="0" aria-valuemax="15" aria-valuenow="${e.progress}" aria-label="다음 선물까지 모은 별"><span style="width:${Math.max(e.progress ? 8 : 0, (e.progress / 15) * 100)}%"></span><b>별 ${e.progress} / 15</b></div><p>별 ${e.remaining}개 더 모으면 ${t.name}${hasFinalConsonant(t.name) ? "을" : "를"} 받아요</p><span class="star-gift">${artwork(t.art)}</span></section>`;
}
function hasFinalConsonant(e) {
  const t = e.charCodeAt(e.length - 1) - 44032;
  return t >= 0 && t <= 11171 && t % 28 !== 0;
}
function renderHome() {
  const e = FRIENDS.find((a) => !save.completed.includes(a.level)),
    t = save.run?.status === "playing" ? save.run.level : unlockedLevel(save),
    r = FRIENDS.filter((a) => save.completed.includes(a.level)),
    l = r.length
      ? `<div class="friends-strip"><span class="strip-art">${r
          .slice(-2)
          .map((a) => artwork(a.id))
          .join(
            "",
          )}</span><p>${r.length === 1 ? `${r[0].name}${hasFinalConsonant(r[0].name) ? "이" : "가"} 함께해요.` : `친구 ${r.length}명이 함께해요.`}</p>${button("정원 보기", "page", "secondary", 'data-page="garden"')}</div>`
      : "";
  return `<div class="home-grid"><section class="home-main"><h1 class="sr-only" tabindex="-1">작은 과수원</h1><div class="parent-row"><button class="quiet-link" data-action="parent"><span>${artwork("gear")}</span>보호자</button></div>${renderGardenCard()}${renderStarReward()}<div class="start-row">${button(`레벨 ${t} ${save.run?.status === "playing" ? "이어하기" : "시작"}`, "continue", "primary start-button")}</div>${l}</section><section class="home-side">${renderLevelPanel()}${e ? `<div class="info-card next-friend"><span class="info-art">${artwork(e.id)}</span><div><h2>다음 친구는 ${e.name}</h2><p>${e.level}레벨을 완료하면 정원에 찾아와요.</p><span class="free-chip">무료 레벨 보상</span></div></div>` : `<div class="info-card next-friend"><span class="info-art">${artwork("heart")}</span><div><h2>친구를 모두 만났어요</h2><p>정원에 친구들을 놓아 보세요.</p></div></div>`}<div class="info-card free-note"><h2><span>${artwork("heart")}</span>기다림 없이, 무료로 다시 도전해요.</h2><p>느긋한 모드에서는 횟수 제한도 없어요.</p><button class="quiet-link" data-action="help">처음이라면 놀이 방법 보기</button></div></section></div>`;
}
function renderPlay() {
  const e = save.run;
  if (e.status === "lost") {
    const s = rules(e.level, e.size);
    return `${renderTitleBar("다시 도전")}<section class="sheet-screen"><div class="sheet-card center"><div class="sheet-art">${artwork("chick")}</div><h2>한 번 더 해볼까요?</h2><p class="sheet-score">과일 ${collected(e)} / ${s.goal}</p><p>구매 없이 다시 도전할 수 있어요.<br>느긋한 모드에서는 횟수 제한도 없어요.</p></div><div class="sheet-actions">${button("무료로 다시 하기", "retry", "secondary big")}${button("횟수 제한 없이 놀기", "retry-cozy", "secondary")}</div></section>`;
  }
  const t = rules(e.level, e.size),
    r = e.ice.filter(Boolean).length,
    l = e.powers.some(Boolean)
      ? "파란 물방울을 직접 누르면 주변 과일도 함께 터져요."
      : `붙어 있는 같은 과일을 톡!<br>2개 이상이면 함께 모을 수 있어요.`;
  return `${renderTitleBar(`레벨 ${e.level}`)}<div class="play-grid"><section class="play-column"><div class="goal-card"><span class="goal-art">${artwork(t.fruit)}</span><span class="goal-count"><small>${FRUIT_NAMES[t.fruit]} 모으기</small><strong><b id="collected">${collected(e)}</b> / ${t.goal}</strong></span>${t.ice ? `<span class="goal-count ice-count" aria-label="남은 얼음 ${r}개"><small>남은 얼음</small><strong>❄ ${r}</strong></span>` : ""}<span class="goal-count turns"><small>${save.cozy ? "느긋한 모드" : "남은 횟수"}</small><strong id="moves">${save.cozy ? "∞" : e.moves}</strong></span></div><div class="board" id="board" aria-busy="false" style="--size:${e.size}" role="group" aria-label="과일 퍼즐. 같은 과일 두 개 이상을 누르세요.">${e.board.map((a, i) => `<button class="fruit-tile ${hintCells.includes(i) ? "hinted" : ""} ${e.ice[i] ? "iced" : ""} ${e.powers[i] ? "water-power" : ""}" data-action="tile" data-tile="${i}" data-fruit="${a}" aria-label="${Math.floor(i / e.size) + 1}행 ${(i % e.size) + 1}열 ${FRUIT_NAMES[a]}${e.powers[i] ? " 물방울. 직접 누르면 주변 과일도 함께 터져요." : ""}${e.ice[i] ? " 얼음" : ""}">${artwork(a)}${e.powers[i] ? `<span class="power" aria-hidden="true">${artwork("water")}</span><span class="power-caption" aria-hidden="true">물방울</span>` : ""}${e.ice[i] ? '<span class="frost" aria-hidden="true">❄</span>' : ""}</button>`).join("")}</div><div class="game-tools">${button("힌트", "hint", "secondary")}${button("섞기", "shuffle", "secondary")}${button(save.cozy ? "느긋하게 켬" : "느긋하게", "cozy", "secondary", `aria-pressed="${save.cozy}"`)}</div><div class="tip-card mobile-only"><span>${artwork("rabbit")}</span><p>${l}${t.ice ? " 얼음도 모두 깨 주세요." : ""}</p></div></section><aside class="play-side">${renderGardenCard("우리 정원", !1)}${renderStarReward()}<div class="info-card tip-wide"><span class="info-art">${artwork("rabbit")}</span><div><h2>같은 과일을 두 개 이상 톡!</h2><p>${FRUIT_NAMES[t.fruit]}만 수집 숫자가 올라가요.<br>방향키와 Enter로도 놀 수 있어요.</p></div></div>${button("우리 정원으로", "page", "secondary", 'data-page="garden"')}</aside></div>`;
}
function renderReward() {
  const e = save.run,
    t = FRIENDS.find((i) => i.level === e.level),
    r = lastAward?.first ?? !1,
    l = (lastAward?.gifts ?? []).filter((i) => findDecor(i).cost > 0),
    a = t && r;
  return `${renderTitleBar(`레벨 ${e.level} 완료`)}<section class="sheet-screen"><div class="sheet-card center reward-card"><div class="reward-stars" aria-label="별 3개">${artwork("star").repeat(3)}</div><h2>${a ? "새 친구가 왔어요!" : r ? "레벨을 완료했어요!" : "다시 해냈어요!"}</h2><div class="sheet-art">${artwork(a ? t.id : rules(e.level, e.size).fruit)}</div><h3>${a ? t.name : `${FRUIT_NAMES[rules(e.level, e.size).fruit]} ${collected(e)}개 수확`}</h3><p class="reward-coins">${r ? `<span>${artwork("coin")}</span>코인 ${rewardCoins(e.level)} + 별 3` : "이미 보상을 받은 레벨이에요"}</p>${l.length ? `<div class="gift-list">${l.map((i) => `<span>${artwork(findDecor(i).art)}<b>${findDecor(i).name}</b></span>`).join("")}</div>` : ""}<p class="reward-note">${a ? `정원에서 ${t.name.split(" ").pop()}를 만나 보세요.` : l.length ? "별 선물은 보관함에 있어요. 정원에 직접 놓아 보세요." : "모은 코인으로 정원을 꾸며 보세요."}</p></div><div class="sheet-actions">${(lastAward?.gifts.length ?? 0) > 0 ? button(a ? `${t.name.split(" ").pop()} 만나러 가기` : "선물 놓으러 가기", "place-gift", "primary") : ""}${e.level < 30 ? button("다음 레벨", "next", "primary big") : button("우리 정원으로", "page", "primary big", 'data-page="garden"')}</div></section>`;
}
function renderGarden() {
  if (!editingGarden) {
    const s = FRIENDS.filter((n) => save.completed.includes(n.level));
    return `${renderTitleBar("우리 정원")}<div class="garden-grid"><section class="garden-main">${renderGardenCard()}${renderStarReward()}</section><section class="garden-side"><div class="info-card friends-card"><span class="strip-art">${(s.length ? s.slice(0, 3) : FRIENDS.slice(0, 1)).map((n) => artwork(n.id)).join("")}</span><h2>${s.length ? `친구 ${s.length}명과<br>함께 놀아요` : "1레벨을 깨면<br>토끼 모모가 와요"}</h2></div><div class="two-buttons">${button("친구 도감", "page", "secondary", 'data-page="friends"')}${button("수영장 미리보기", "pool-preview", "secondary")}</div><div class="quiet-row"><button class="quiet-link" data-action="theme">${save.theme === "day" ? "저녁 색 보기" : "햇살 색 보기"}</button><button class="quiet-link" data-action="export">정원 백업</button></div></section></div>`;
  }
  const e = draftPlacements,
    t = e.find((l) => l.uid === selectedPlacementId),
    r = DECOR.filter((l) =>
      inventoryTab === "friends"
        ? l.cost === 0
        : l.cost > 0 && save.inventory[l.id] > 0,
    );
  return `<div class="edit-head"><button class="quiet-link" data-action="page" data-page="home">‹ 우리 정원</button><div><h1 tabindex="-1">감귤 마당</h1><span>정원 꾸미기</span></div></div><div class="garden-layout"><section class="garden-canvas"><div class="garden-viewport" tabindex="0" role="region" aria-label="내가 꾸미는 우리 정원">${renderPool(e, !0)}</div><div class="pool-pan-tools"><button class="icon-button" data-action="pool-pan-left" aria-label="정원 왼쪽 보기">${icon("arrow")}</button><p>좌우로 밀면 정원이 더 있어요</p><button class="icon-button" data-action="pool-pan-right" aria-label="정원 오른쪽 보기">${icon("arrow")}</button></div><div class="edit-guide" role="status"><h2>${selectedInventoryItem ? "어디에 놓을까요?" : t ? `${findDecor(t.decor).name}${hasFinalConsonant(findDecor(t.decor).name) ? "을" : "를"} 골랐어요` : "장식 고르기"}</h2><p>${selectedInventoryItem ? "마당에서 놓을 자리를 눌러 주세요. 끌어다 놓아도 돼요." : t ? "끌어서 옮기거나 아래 단추로 돌리고 크기를 바꿔요." : "마당에 놓고 싶은 장식을 골라 주세요."}</p></div><div class="edit-tools" ${selectedPlacementId ? "" : "hidden"}>${button("회전", "rotate", "secondary", selectedPlacementId ? "" : "disabled")}${button("작게", "smaller", "secondary", selectedPlacementId ? "" : "disabled")}${button("크게", "larger", "secondary", selectedPlacementId ? "" : "disabled")}${button("보관함", "remove", "secondary", selectedPlacementId ? "" : "disabled")}</div></section><aside class="inventory"><div class="inventory-top"><h2>내 보관함</h2><span>${e.length} / 40 배치</span></div><div class="segmented"><button data-action="inventory-tab" data-tab="decor" class="${inventoryTab === "decor" ? "active" : ""}">장식</button><button data-action="inventory-tab" data-tab="friends" class="${inventoryTab === "friends" ? "active" : ""}">친구</button></div><div class="inventory-grid">${r.map((l) => `<button class="inventory-item ${selectedInventoryItem === l.id ? "chosen" : ""} ${save.inventory[l.id] ? "" : "not-owned"}" data-action="pick" data-decor="${l.id}" ${save.inventory[l.id] ? "" : "disabled"}><span class="inventory-art">${artwork(l.art)}</span><b>${l.name}</b><small>${save.inventory[l.id] ? `${available(save, l.id, e)}개 남음` : `${l.level}레벨에 만나요`}</small></button>`).join("")}</div><div class="edit-finish">${button("배치 완료", "garden-save", "primary")}<div class="edit-secondary">${button("되돌리기", "undo", "quiet", undoHistory.length ? "" : "disabled")}${button("추천 배치", "recommend", "quiet")}${button("편집 취소", "garden-cancel", "quiet")}</div>${button("코인으로 장식 고르기", "page", "secondary", 'data-page="shop"')}</div></aside></div>`;
}
function renderFriends() {
  const e = FRIENDS.filter((t) => save.completed.includes(t.level)).length;
  return `${renderTitleBar("친구 도감")}<p class="page-lead">${e ? `${e}명의 친구가 정원에서 기다려요` : "레벨을 깨면 친구가 정원에 찾아와요"}</p><div class="friend-grid">${FRIENDS.map(
    (t) => {
      const r = save.completed.includes(t.level);
      return `<button class="friend-card ${r ? "" : "locked"}" data-action="friend-place" data-decor="${t.id}" ${r ? "" : "disabled"} aria-label="${t.name}. ${r ? "함께하는 중. 정원에 놓기" : `${t.level}레벨에 만나요`}"><span class="portrait">${artwork(t.id)}</span><b>${t.name}</b><small>${r ? `${t.level}레벨 · 함께해요` : `${t.level}레벨에 만나요`}</small></button>`;
    },
  ).join("")}</div><p class="page-note">친구는 모두 무료 레벨 보상이에요. 함께하는 친구를 누르면 정원에 놓을 수 있어요.</p>`;
}
function renderPackScene(e) {
  return `<div class="pack-scene"><img src="${yardLandscape}" alt="" draggable="false"><span class="pack-scene-art">${artwork(e.art)}</span><span class="garden-chip">${e.name}</span></div>`;
}
function renderShop() {
  const e = DECOR.filter((l) => l.cost > 0),
    t = e.filter((l) => shopCategory === "all" || l.category === shopCategory),
    r = THEME_PACKS[0];
  return `${renderTitleBar("작은 상점")}<div class="shop-layout"><section class="shop-packs"><div class="info-card pack-feature">${renderPackScene(r)}<h2>${r.name}</h2><p>${r.text}</p><div class="pack-status"><span class="pending-chip">판매 준비 중</span><b>가격 미정</b></div>${button("구성 살펴보기", "pack", "secondary", `data-pack="${r.id}"`)}</div>${THEME_PACKS.slice(
    1,
  )
    .map(
      (l) =>
        `<button class="info-card pack-row" data-action="pack" data-pack="${l.id}"><span class="info-art">${artwork(l.art)}</span><span><b>${l.name}</b><small>${l.text}</small></span></button>`,
    )
    .join(
      "",
    )}<p class="page-note">기본 퍼즐과 친구 보상은 모두 무료예요.</p></section><section class="shop-decor"><div class="shop-head"><h2>코인으로 고르는 장식 <span class="shop-total">${e.length}종</span></h2><p>레벨을 깨고 모은 코인으로 골라요.</p></div><nav class="shop-filters" aria-label="장식 종류"><button data-action="shop-filter" data-category="all" class="${shopCategory === "all" ? "active" : ""}" aria-pressed="${shopCategory === "all"}">전체 ${e.length}</button>${SHOP_CATEGORIES.map((l) => `<button data-action="shop-filter" data-category="${l.id}" class="${shopCategory === l.id ? "active" : ""}" aria-pressed="${shopCategory === l.id}">${l.name} ${e.filter((a) => a.category === l.id).length}</button>`).join("")}</nav><div class="shop-grid">${t
    .map((l) => {
      const a = l.level > 0 && !save.completed.includes(l.level);
      return `<article class="shop-item ${a ? "locked" : ""}"><div class="shop-art">${artwork(l.art)}</div><h3>${l.name}</h3><span class="shop-owned">${a ? `${l.level}레벨 완료 후` : `${save.inventory[l.id]}개 보유`}</span>${button(`<span class="coin-art">${artwork("coin")}</span>${l.cost.toLocaleString("ko-KR")}`, "buy", "secondary", `data-decor="${l.id}" aria-label="${l.name} ${l.cost} 코인으로 구매" ${a || save.coins < l.cost || save.inventory[l.id] >= 99 ? "disabled" : ""}`)}</article>`;
    })
    .join("")}</div></section></div>`;
}
function openPack(e) {
  const t = THEME_PACKS.find((r) => r.id === e) ?? THEME_PACKS[0];
  openDialog(
    t.name,
    `${renderPackScene(t)}<h3 class="sheet-title">${t.set}</h3><p class="sheet-lines">${t.lines.join("<br>")}</p><span class="pending-chip wide">판매 준비 중 · 가격 미정</span><p class="small">1회 구매 예정 · 정기 결제 없음<br>구성은 출시 전 달라질 수 있어요.</p>${button("보호자 구매 안내", "parent", "secondary")}${button("상점으로", "close", "secondary")}`,
  );
}
function openPurchaseCheck() {
  const e = THEME_PACKS[0];
  openDialog(
    "구매 전 확인",
    `<div class="check-head"><span>${artwork("strawberry")}</span><b>${e.name}</b></div><p class="sheet-lines">정원 배경 1종 + 장식 3종</p><div class="price-box"><small>최종 결제금액</small><b>가격 미정</b></div><p class="small">1회 구매 예정 · 정기 결제 없음<br>판매처와 환불 안내는 출시 전 확정해요.</p><span class="pending-chip wide">지금은 판매 전이에요</span>${button("취소하고 돌아가기", "purchase-cancel", "secondary")}`,
  );
}
function openPurchaseCancelled() {
  openDialog(
    "구매 취소",
    `<div class="modal-mascot">${artwork("cat")}</div><h3 class="sheet-title center">구매를 취소했어요</h3><p>청구된 금액은 없어요.<br>정원과 퍼즐은 그대로 즐길 수 있어요.</p>${button("다시 놀러 가기", "page", "primary", 'data-page="home"')}`,
  );
}
function openPoolPreview() {
  const e = save.completed.includes(12),
    t = FRIENDS.filter((r) => save.completed.includes(r.level)).slice(0, 3);
  openDialog(
    "수영장 미리보기",
    `<div class="pool-preview">${artwork("melonPool")}${t.map((r, l) => `<button class="pool-friend spot-${l}" data-action="greet" data-friend="${r.id}" aria-label="${r.name}에게 인사하기">${artwork(r.id)}</button>`).join("")}</div><h3 class="sheet-title">친구들과 다 함께 첨벙!</h3><p>${e ? "수박 수영장이 열렸어요." : "12레벨을 완료하면 열려요."}<br>물 위의 친구를 누르면 인사를 나눠요.</p><span class="free-chip wide">무료 레벨 달성 보상</span>${button("우리 정원으로", "close", "secondary")}`,
  );
}
function openConnectionCheck() {
  openDialog(
    "연결 확인",
    `<div class="modal-mascot">${artwork("rabbit")}</div><h3 class="sheet-title center">연결을 잠깐 놓쳤어요</h3><p>이 기기의 기록으로 계속 놀 수 있어요.<br>연결되면 보상을 다시 확인할게요.</p>${button("연결 다시 확인", "reconnect", "secondary")}${button("계속 놀기", "close", "secondary")}`,
  );
}
function render() {
  const e = document.querySelector(".garden-viewport");
  (e && rememberCamera(e),
    gardenResizeObserver.disconnect(),
    (pressedTile = null),
    app.setAttribute("aria-busy", String(starting)),
    (document.documentElement.dataset.page = currentPage),
    (document.documentElement.dataset.theme = save.theme),
    (document.documentElement.dataset.editing = String(
      currentPage === "garden" && editingGarden,
    )),
    (app.innerHTML = `<div class="awning" aria-hidden="true"></div><div class="frame">${renderHeader()}<main id="main">${{
      home: renderHome,
      play: renderPlay,
      reward: renderReward,
      garden: renderGarden,
      friends: renderFriends,
      shop: renderShop,
    }[
      currentPage
    ]()}</main><footer class="footer"><span>${starting ? "저장을 확인하고 있어요" : cloudSave.active ? (cloudSave.connected ? "연결해서 저장돼요" : "연결을 확인해 주세요") : storageAvailable ? "이 기기에 저장돼요" : "기기 저장을 사용할 수 없어요"}</span><button data-action="privacy">보호자 안내 · 개인정보</button></footer></div>${renderNavigation()}`),
    resizePlacements());
  const t = document.querySelector("#garden-stage");
  t && gardenResizeObserver.observe(t);
  const r = document.querySelector(".garden-viewport");
  if (r) {
    (restoreCamera(), gardenResizeObserver.observe(r));
    for (const l of ["pointerdown", "wheel", "keydown", "focusin"])
      r.addEventListener(l, markCameraInput, {
        passive: !0,
      });
    r.addEventListener(
      "scroll",
      () => {
        cameraInputActive || document.body.classList.contains("dragging-icons")
          ? (markCameraInput(), rememberCamera(r))
          : requestAnimationFrame(restoreCamera);
      },
      {
        passive: !0,
      },
    );
  }
  (document
    .querySelector("#board")
    ?.addEventListener("keydown", handleBoardKey),
    document
      .querySelector("#garden-stage.editing")
      ?.addEventListener("keydown", handleGardenKey));
}
async function startLevel(e = unlockedLevel(save), t = !1) {
  if (e < 1 || e > unlockedLevel(save) || !Number.isInteger(e)) return;
  const r = save.big || innerWidth < 360 ? 5 : 6;
  if (cloudSave.active) {
    if (
      !(await runCloudAction({
        type: "start",
        level: e,
        size: r,
        fresh: t,
      }))
    )
      return;
    runGeneration++;
  } else
    (t || !save.run || save.run.level !== e || save.run.status !== "playing") &&
      (runGeneration++, (save.run = createRun(e, r, newId())));
  ((hintCells = []), persistSave(), navigate("play"));
}
async function harvest(e) {
  if (busy || !save.run) return;
  const t = move(save.run, e, save.cozy);
  if (!t.removed.length) {
    toast("상하좌우로 붙은 같은 과일 두 개 이상을 찾아보세요.");
    return;
  }
  const r = save.run.id,
    l = runGeneration;
  ((busy = !0), (hintCells = []), playFeedback());
  const a = document.querySelector("#board");
  if (
    (a?.setAttribute("aria-busy", "true"),
    a?.classList.add("resolving"),
    a?.querySelectorAll("[data-tile]").forEach((i) => {
      i.disabled = !0;
    }),
    t.removed.forEach((i) =>
      document.querySelector(`[data-tile="${i}"]`)?.classList.add("popping"),
    ),
    await new Promise((i) => setTimeout(i, 150)),
    l !== runGeneration || save.run?.id !== r)
  ) {
    ((busy = !1), render());
    return;
  }
  if (((busy = !1), cloudSave.active)) {
    const i = await runCloudAction({
      type: "move",
      runId: r,
      index: e,
    });
    if (!i) return;
    i.award && (lastAward = i.award);
  } else if (((save.run = t.run), t.run.status === "won")) {
    const i = complete(save, t.run);
    ((save = i.save),
      (lastAward = {
        first: i.first,
        gifts: i.gifts,
        level: t.run.level,
      }));
  }
  if (save.run?.status === "won") {
    (persistSave(), playFeedback(!0), navigate("reward"));
    return;
  }
  (persistSave(),
    render(),
    document.querySelector(`[data-tile="${e}"]`)?.focus({
      preventScroll: !0,
    }),
    t.special
      ? toast("물방울 과일이 생겼어요! 누르면 주변 과일도 함께 수확해요.")
      : t.splash
        ? toast(
            "물방울이 주변 과일을 함께 터뜨렸어요. 수집은 목표 과일만 세어요.",
          )
        : t.iceBroken && toast(`얼음 ${t.iceBroken}개를 깨뜨렸어요!`));
}
function handleBoardKey(e) {
  const t = e,
    r = t.target.closest("[data-tile]");
  if (!r || !save.run) return;
  const l = Number(r.dataset.tile),
    a = save.run.size;
  let i = l;
  if (t.key === "ArrowRight" && l % a < a - 1) i++;
  else if (t.key === "ArrowLeft" && l % a > 0) i--;
  else if (t.key === "ArrowDown" && l + a < a * a) i += a;
  else if (t.key === "ArrowUp" && l - a >= 0) i -= a;
  else return;
  (t.preventDefault(), document.querySelector(`[data-tile="${i}"]`)?.focus());
}
function beginGardenEdit(e) {
  (editingGarden ||
    ((draftPlacements = copyPlacements(save.placements)),
    (undoHistory = []),
    (editingGarden = !0),
    (selectedPlacementId = null),
    (selectedInventoryItem = null)),
    e &&
      ((inventoryTab = FRIENDS.some((t) => t.id === e) ? "friends" : "decor"),
      available(save, e, draftPlacements) > 0
        ? ((selectedInventoryItem = e), (selectedPlacementId = null))
        : ((selectedPlacementId =
            draftPlacements.find((t) => t.decor === e)?.uid ?? null),
          (selectedInventoryItem = null))),
    (currentPage = "garden"),
    history.replaceState(null, "", "#garden"),
    render());
}
function pushUndo() {
  (undoHistory.push(copyPlacements(draftPlacements)),
    undoHistory.length > 30 && undoHistory.shift());
}
function chooseInventory(e) {
  save.inventory[e] &&
    (beginGardenEdit(e),
    revealSelectedPlacement(),
    document.querySelector("#garden-stage")?.focus({
      preventScroll: !0,
    }));
}
async function saveGarden() {
  if (((draftPlacements = draftPlacements.map(fitInPool)), cloudSave.active)) {
    if (
      !(await runCloudAction({
        type: "layout",
        placements: copyPlacements(draftPlacements),
        theme: save.theme,
      }))
    )
      return !1;
  } else save.placements = copyPlacements(draftPlacements);
  return (
    (editingGarden = !1),
    (selectedPlacementId = null),
    (selectedInventoryItem = null),
    (undoHistory = []),
    persistSave(),
    !0
  );
}
function updateSelectedPlacement(e) {
  const t = draftPlacements.findIndex((l) => l.uid === selectedPlacementId);
  if (t < 0) return;
  pushUndo();
  const r = cleanPlacement(e(draftPlacements[t]));
  (r &&
    (draftPlacements = draftPlacements.map((l, a) =>
      a === t ? fitInPool(r) : l,
    )),
    render(),
    revealSelectedPlacement(),
    document.querySelector("#garden-stage")?.focus({
      preventScroll: !0,
    }));
}
function handleGardenKey(e) {
  const t = e;
  if (!editingGarden) return;
  const r = {
    ArrowRight: [2, 0],
    ArrowLeft: [-2, 0],
    ArrowUp: [0, -2],
    ArrowDown: [0, 2],
  };
  if (t.key in r && selectedPlacementId) {
    t.preventDefault();
    const [l, a] = r[t.key];
    updateSelectedPlacement((i) => ({
      ...i,
      x: i.x + l,
      y: i.y + a,
    }));
  } else
    (t.key === "Enter" || t.key === " ") && selectedInventoryItem
      ? (t.preventDefault(), placeOrMove(50, 50))
      : t.key.toLowerCase() === "r" && selectedPlacementId
        ? (t.preventDefault(),
          updateSelectedPlacement((l) => ({
            ...l,
            rotation: (l.rotation + 90) % 360,
          })))
        : t.key === "Delete" &&
          selectedPlacementId &&
          (t.preventDefault(), returnToInventory());
}
function placeOrMove(e, t) {
  if (selectedInventoryItem) {
    const r = place(
      save,
      draftPlacements,
      selectedInventoryItem,
      e,
      t,
      newId(),
    );
    if (r === draftPlacements) {
      toast("꺼낼 수 있는 수량이 없거나 정원이 가득 찼어요.");
      return;
    }
    (pushUndo(),
      (draftPlacements = r.map(fitInPool)),
      (selectedPlacementId = r.at(-1).uid),
      (selectedInventoryItem = null),
      render());
  } else
    selectedPlacementId
      ? updateSelectedPlacement((r) => ({
          ...r,
          x: e,
          y: t,
        }))
      : toast("보관함에서 친구나 장식을 먼저 골라 주세요.");
}
function returnToInventory() {
  selectedPlacementId &&
    (pushUndo(),
    (draftPlacements = draftPlacements.filter(
      (e) => e.uid !== selectedPlacementId,
    )),
    (selectedPlacementId = null),
    (selectedInventoryItem = null),
    render());
}
function locateDrop(e, t) {
  const r = document.querySelector(".garden-canvas #garden-stage");
  if (!r) return null;
  const l = r.getBoundingClientRect(),
    a = l.left + r.clientLeft,
    i = l.top + r.clientTop,
    s = r.closest(".garden-viewport")?.getBoundingClientRect() ?? l;
  return {
    stage: r,
    x: ((e.x - t.x - a) / r.clientWidth) * 100,
    y: ((e.y - t.y - i) / r.clientHeight) * 100,
    inside:
      e.x >= Math.max(a, s.left) &&
      e.x <= Math.min(a + r.clientWidth, s.right) &&
      e.y >= Math.max(i, s.top) &&
      e.y <= Math.min(i + r.clientHeight, s.bottom),
  };
}
bindPointerDrag(app, {
  scroll: (e) => e.kind === "item",
  scrollContainer: () => document.querySelector(".garden-viewport"),
  pick(e, t, r) {
    if (busy || starting || currentPage !== "garden" || dialog.open)
      return null;
    const l = e.closest(".garden-canvas [data-placement]");
    if (l) {
      const n = (editingGarden ? draftPlacements : save.placements).find(
        (F) => F.uid === l.dataset.placement,
      );
      if (!n) return null;
      const v = l.getBoundingClientRect();
      return {
        kind: "item",
        placement: {
          ...n,
        },
        decor: n.decor,
        offset: {
          x: t.x - (v.left + v.width / 2),
          y: t.y - (v.top + v.height / 2),
        },
        inside: !0,
      };
    }
    const a = e.closest(".garden-viewport");
    if (a && r.pointerType === "mouse")
      return {
        kind: "pan",
        originX: t.x,
        scrollLeft: a.scrollLeft,
      };
    const i = e.closest(".inventory-art")?.closest('[data-action="pick"]'),
      s = i?.dataset.decor;
    return !i ||
      i.disabled ||
      !s ||
      !DECOR.some((n) => n.id === s) ||
      available(save, s, editingGarden ? draftPlacements : save.placements) <=
        0 ||
      (editingGarden ? draftPlacements : save.placements).length >= 40
      ? null
      : {
          kind: "item",
          decor: s,
          offset: {
            x: 0,
            y: 0,
          },
          inside: !1,
        };
  },
  start(e) {
    if (e.kind === "pan") return !0;
    (editingGarden || beginGardenEdit(),
      (selectedPlacementId = e.placement?.uid ?? null),
      (selectedInventoryItem = null),
      render(),
      e.placement ||
        ((e.ghost = document.createElement("div")),
        (e.ghost.className = "garden-drag-ghost"),
        e.ghost.setAttribute("aria-hidden", "true"),
        (e.ghost.innerHTML = artwork(findDecor(e.decor).art)),
        document.body.appendChild(e.ghost)));
    const t = document.querySelector(".garden-caption");
    return (
      t &&
        (t.textContent = `${findDecor(e.decor).name} · 원하는 곳에 놓아 주세요`),
      !0
    );
  },
  move(e, t) {
    if (e.kind === "pan") {
      const l = document.querySelector(".garden-viewport");
      l && (l.scrollLeft = e.scrollLeft + e.originX - t.x);
      return;
    }
    const r = locateDrop(t, e.offset);
    if (r)
      if (
        ((e.inside = r.inside),
        r.stage.classList.toggle("drag-over", r.inside),
        e.placement)
      ) {
        const l = cleanPlacement({
          ...e.placement,
          x: r.x,
          y: r.y,
        });
        e.preview = l
          ? fitPlacement(l, r.stage.clientWidth, r.stage.clientHeight)
          : void 0;
        const a = document.querySelector(
          `[data-placement="${e.placement.uid}"]`,
        );
        a &&
          e.preview &&
          ((a.style.left = `${e.preview.x}%`),
          (a.style.top = `${e.preview.y}%`),
          a.classList.add("dragging"));
      } else
        e.ghost &&
          ((e.ghost.style.left = `${t.x}px`),
          (e.ghost.style.top = `${t.y}px`),
          e.ghost.classList.toggle("can-drop", r.inside));
  },
  end(e, t, r) {
    if (e.kind === "pan") {
      const l = document.querySelector(".garden-viewport");
      l && (r && (l.scrollLeft = e.scrollLeft), rememberCamera(l));
      return;
    }
    if ((e.ghost?.remove(), !r)) {
      if (e.placement && e.preview) {
        const l = e.preview,
          a = draftPlacements.findIndex((i) => i.uid === l.uid);
        a >= 0 &&
          (draftPlacements[a].x !== l.x || draftPlacements[a].y !== l.y) &&
          (pushUndo(),
          (draftPlacements = draftPlacements.map((i, s) => (s === a ? l : i))));
      } else if (e.inside) {
        const l = locateDrop(t, e.offset);
        if (l) {
          const a = place(save, draftPlacements, e.decor, l.x, l.y, newId());
          a !== draftPlacements &&
            (pushUndo(),
            (draftPlacements = a.map(fitInPool)),
            (selectedPlacementId = a.at(-1).uid));
        }
      }
    }
    (render(),
      document.querySelector("#garden-stage")?.focus({
        preventScroll: !0,
      }));
  },
});
function openLevelPicker() {
  openDialog(
    "물길 전체 보기",
    `<p>완료한 레벨은 무료로 다시 놀 수 있어요.</p><div class="level-grid">${Array.from(
      {
        length: 30,
      },
      (e, t) =>
        `<button data-action="level" data-level="${t + 1}" ${t + 1 > unlockedLevel(save) ? "disabled" : ""} class="${save.completed.includes(t + 1) ? "done" : ""}" aria-label="${t + 1}레벨 ${t + 1 > unlockedLevel(save) ? "잠김" : save.completed.includes(t + 1) ? "완료" : "시작"}">${t + 1 > unlockedLevel(save) ? icon("lock") : t + 1}${save.completed.includes(t + 1) ? icon("check") : ""}</button>`,
    ).join("")}</div>`,
  );
}
function openHelp() {
  openDialog(
    "과일 모으기, 이렇게 놀아요",
    `<div class="help-fruits">${artwork("strawberry")}${artwork("strawberry")}${artwork("water")}</div><ol><li><b>붙어 있는 같은 과일을 두 개 이상 눌러요.</b><p>상하좌우만 연결돼요. 모은 과일 자리에는 새 과일이 내려와요.</p></li><li><b>목표 그림을 확인해요.</b><p>모든 레벨에서 표시된 한 종류의 과일만 수집해요. 다른 과일은 없애서 길을 만들 수 있지만 수집 숫자는 오르지 않아요.</p></li><li><b>5개 이상 모으면 물방울 과일!</b><p>파란 물방울을 직접 누르면 주변 과일까지 함께 터져요. 이때도 목표 과일만 수집해요. 9레벨부터는 얼음도 모두 깨 주세요.</p></li><li><b>받은 선물로 정원을 꾸며요.</b><p>보관함의 그림을 정원으로 끌어 놓아요. 놓은 친구와 장식도 끌어 옮길 수 있어요. 배치 저장을 누르면 다음에도 그대로예요.</p></li></ol>${button("해볼게요", "close")}`,
  );
}
function openSettings() {
  const e = (t, r, l, a, i = "") =>
    `<label class="setting-row"><span><b>${r}</b><small>${l}</small></span><input id="${t}" type="checkbox" role="switch" ${a ? "checked" : ""} ${i}></label>`;
  openDialog(
    "편안한 놀이",
    `<div class="setting-list">${e("cozy-setting", "느긋한 모드", "횟수 제한 없이", save.cozy)}${e("big-setting", "큰 터치 모드", "작은 화면은 5 × 5", save.big)}${e("sound-setting", "효과음", "수확할 때 작은 소리", save.sound)}${e("motion-setting", "움직임 줄이기", "기기 설정에 맞게", matchMedia("(prefers-reduced-motion: reduce)").matches, "disabled")}</div><p class="small">${cloudSave.active ? "연결해서 저장돼요." : "지금은 이 브라우저에 저장돼요."} 큰 터치 모드는 다음 판부터 바뀌어요.</p>${button("이대로 놀기", "save-settings", "secondary")}`,
  );
}
function openParentGuide() {
  openDialog(
    "보호자 확인",
    `<div class="modal-mascot">${artwork("rabbit")}</div><h3 class="sheet-title center">보호자와 함께해요</h3><p>상품 구매와 계정 변경은<br>보호자 계정 확인 후 이용할 수 있어요.</p><p class="free-line"><span>${artwork("heart")}</span><b>기본 퍼즐은 계속 무료예요</b></p><p>카드 정보는 게임에 저장하지 않아요.<br>지금은 상품을 판매하지 않아요.</p>${button("보호자 확인", "purchase-check", "primary")}${button("놀이로 돌아가기", "close", "secondary")}<button class="quiet-link center" data-action="privacy">개인정보 안내 보기</button>`,
  );
}
async function handleClick(e) {
  const t = e.target;
  if (busy) return;
  const r = t.closest("[data-placement]");
  if (r && currentPage === "garden") {
    if (!editingGarden) {
      toast("꾸미기를 누르면 옮길 수 있어요.");
      return;
    }
    ((selectedPlacementId = r.dataset.placement),
      (selectedInventoryItem = null),
      render(),
      document.querySelector("#garden-stage")?.focus({
        preventScroll: !0,
      }));
    return;
  }
  const l = t.closest("[data-action]");
  if (!l) {
    const i = t.closest("#garden-stage.editing");
    if (i) {
      const s = i.getBoundingClientRect();
      placeOrMove(
        ((e.clientX - s.left) / s.width) * 100,
        ((e.clientY - s.top) / s.height) * 100,
      );
    }
    return;
  }
  if (l.disabled) return;
  const a = l.dataset;
  switch (a.action) {
    case "close":
      closeDialog();
      break;
    case "page":
      pages.includes(a.page) && navigate(a.page);
      break;
    case "continue":
      await startLevel(
        save.run?.status === "playing" ? save.run.level : unlockedLevel(save),
      );
      break;
    case "level":
      (closeDialog(), await startLevel(Number(a.level)));
      break;
    case "levels":
      openLevelPicker();
      break;
    case "tile":
      if (
        e.detail !== 0 &&
        (!pressedTile || pressedTile.node !== l || pressedTile.run !== save.run)
      )
        break;
      ((pressedTile = null), clearTilePreview(), await harvest(Number(a.tile)));
      break;
    case "hint":
      save.run?.status === "playing" &&
        ((hintCells = bestHint(save.run)),
        render(),
        toast("테두리가 빛나는 과일을 눌러 보세요."));
      break;
    case "shuffle":
      if (save.run) {
        if (cloudSave.active) {
          if (
            !(await runCloudAction({
              type: "shuffle",
              runId: save.run.id,
            }))
          )
            break;
        } else save.run = shuffle(save.run);
        ((hintCells = []),
          persistSave(),
          render(),
          toast("횟수를 쓰지 않고 섞었어요. 얼음과 물방울은 그대로예요."));
      }
      break;
    case "sound":
      if (cloudSave.active) {
        if (
          !(await runCloudAction({
            type: "settings",
            sound: !save.sound,
            cozy: save.cozy,
            big: save.big,
          }))
        )
          break;
      } else save.sound = !save.sound;
      (persistSave(), playFeedback(), render());
      break;
    case "retry":
      await startLevel(save.run.level, !0);
      break;
    case "retry-cozy":
      if (cloudSave.active) {
        if (
          !(await runCloudAction({
            type: "settings",
            cozy: !0,
            big: save.big,
            sound: save.sound,
          }))
        )
          break;
      } else save.cozy = !0;
      await startLevel(save.run.level, !0);
      break;
    case "next":
      await startLevel(Math.min(30, save.run.level + 1), !0);
      break;
    case "help":
      openHelp();
      break;
    case "settings":
      openSettings();
      break;
    case "save-settings": {
      const i = document.querySelector("#cozy-setting").checked,
        s = document.querySelector("#big-setting").checked,
        n = document.querySelector("#sound-setting").checked;
      if (cloudSave.active) {
        if (
          !(await runCloudAction({
            type: "settings",
            cozy: i,
            big: s,
            sound: n,
          }))
        )
          break;
      } else
        ((save.cozy = i),
          (save.big = s),
          (save.sound = n),
          save.run &&
            save.run.status !== "won" &&
            (save.run.status = save.cozy
              ? "playing"
              : save.run.moves === 0
                ? "lost"
                : "playing"));
      (persistSave(), closeDialog(), render());
      break;
    }
    case "pool-pan-left":
    case "pool-pan-right": {
      const i = document.querySelector(".garden-viewport");
      i &&
        (markCameraInput(),
        i.scrollBy({
          left: i.clientWidth * 0.7 * (a.action === "pool-pan-left" ? -1 : 1),
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "auto"
            : "smooth",
        }));
      break;
    }
    case "edit":
      beginGardenEdit();
      break;
    case "place-gift": {
      const i =
        lastAward?.gifts.find((s) => findDecor(s).cost > 0) ??
        lastAward?.gifts[0];
      beginGardenEdit(i);
      break;
    }
    case "inventory-tab":
      ((inventoryTab = a.tab === "friends" ? "friends" : "decor"), render());
      break;
    case "pick":
    case "friend-place":
      DECOR.some((i) => i.id === a.decor) && chooseInventory(a.decor);
      break;
    case "garden-save":
      (await saveGarden()) && (render(), toast("정원에 놓았어요. 배치한 모습을 확인하세요."));
      break;
    case "garden-cancel":
      ((editingGarden = !1),
        (selectedPlacementId = null),
        (selectedInventoryItem = null),
        (undoHistory = []),
        render());
      break;
    case "rotate":
      updateSelectedPlacement((i) => ({
        ...i,
        rotation: (i.rotation + 90) % 360,
      }));
      break;
    case "smaller":
      updateSelectedPlacement((i) => ({
        ...i,
        scale: i.scale - 0.25,
      }));
      break;
    case "larger":
      updateSelectedPlacement((i) => ({
        ...i,
        scale: i.scale + 0.25,
      }));
      break;
    case "remove":
      returnToInventory();
      break;
    case "undo":
      undoHistory.length &&
        ((draftPlacements = undoHistory.pop()),
        (selectedPlacementId = null),
        (selectedInventoryItem = null),
        render());
      break;
    case "recommend": {
      (pushUndo(),
        (draftPlacements = []),
        DECOR.filter((i) => save.inventory[i.id] > 0)
          .slice(0, 16)
          .forEach((i, s) => {
            draftPlacements = place(
              save,
              draftPlacements,
              i.id,
              18 + (s % 4) * 21,
              20 + Math.floor(s / 4) * 20,
              newId(),
            );
          }),
        (selectedPlacementId = null),
        (selectedInventoryItem = null),
        render(),
        toast("추천 배치가 준비됐어요. 마음에 들면 저장해 주세요."));
      break;
    }
    case "coins":
    case "pack":
      openPack(a.pack);
      break;
    case "purchase-check":
      openPurchaseCheck();
      break;
    case "purchase-cancel":
      openPurchaseCancelled();
      break;
    case "pool-preview":
      openPoolPreview();
      break;
    case "greet": {
      const i = FRIENDS.find((s) => s.id === a.friend);
      i && toast(`${i.name}: 안녕! 같이 놀자!`);
      break;
    }
    case "reconnect":
      location.reload();
      break;
    case "level-page":
      ((levelPage = (levelPage ?? 0) + Number(a.step)), render());
      break;
    case "cozy": {
      const i = !save.cozy;
      if (cloudSave.active) {
        if (
          !(await runCloudAction({
            type: "settings",
            cozy: i,
            big: save.big,
            sound: save.sound,
          }))
        )
          break;
      } else
        ((save.cozy = i),
          save.run &&
            save.run.status !== "won" &&
            (save.run.status = i
              ? "playing"
              : save.run.moves === 0
                ? "lost"
                : "playing"));
      (persistSave(),
        render(),
        toast(
          i
            ? "느긋한 모드예요. 횟수 제한 없이 놀아요."
            : "남은 횟수 안에 과일을 모아 보세요.",
        ));
      break;
    }
    case "shop-filter":
      (a.category === "all" ||
        SHOP_CATEGORIES.some((i) => i.id === a.category)) &&
        ((shopCategory = a.category), render());
      break;
    case "buy": {
      if (!DECOR.some((s) => s.id === a.decor)) break;
      const i = a.decor;
      openDialog(
        `${findDecor(i).name} 구매`,
        `<div class="modal-mascot">${artwork(findDecor(i).art)}</div><p>코인 ${findDecor(i).cost}개로 1개를 보관함에 넣어요.</p>${button(`${findDecor(i).cost} 코인으로 구매`, "buy-confirm", "primary", `data-decor="${i}"`)}${button("돌아가기", "close", "quiet")}`,
      );
      break;
    }
    case "buy-confirm": {
      const i = a.decor;
      if (cloudSave.active) {
        if (
          !(await runCloudAction({
            type: "buy",
            decor: i,
          }))
        )
          break;
        (persistSave(),
          closeDialog(),
          render(),
          toast("보관함에 새 장식을 넣었어요."));
      } else {
        const s = purchase(save, i);
        s !== save
          ? ((save = s),
            persistSave(),
            closeDialog(),
            render(),
            toast(`${findDecor(i).name}를 보관함에 넣었어요.`))
          : (closeDialog(), toast("코인이나 레벨 조건을 확인해 주세요."));
      }
      break;
    }
    case "theme":
      if (stars(save) < 30) {
        toast("별 30개를 모으면 저녁 색 정원이 열려요.");
        break;
      }
      if (cloudSave.active) {
        if (
          !(await runCloudAction({
            type: "layout",
            placements: copyPlacements(save.placements),
            theme: save.theme === "day" ? "dusk" : "day",
          }))
        )
          break;
      } else save.theme = save.theme === "day" ? "dusk" : "day";
      (persistSave(), render());
      break;
    case "leave-save":
    case "leave-discard": {
      if (a.action === "leave-save") {
        if (!(await saveGarden())) break;
      } else
        ((editingGarden = !1),
          (selectedPlacementId = null),
          (selectedInventoryItem = null));
      (closeDialog(), pages.includes(a.target) && navigate(a.target, !0));
      break;
    }
    case "export": {
      try {
        let i;
        if (cloudSave.active) {
          const v = await fetch("/api/garden-file", {
            credentials: "same-origin",
          });
          if (!v.ok) {
            const F = await v.json();
            throw Error(F.error ?? "백업 연결을 확인해 주세요.");
          }
          i = await v.blob();
        } else
          i = new Blob(
            [
              JSON.stringify(
                {
                  version: 1,
                  theme: save.theme,
                  placements: save.placements,
                },
                null,
                2,
              ),
            ],
            {
              type: "application/json",
            },
          );
        const s = URL.createObjectURL(i),
          n = document.createElement("a");
        ((n.href = s),
          (n.download = "little-orchard-garden.json"),
          n.click(),
          setTimeout(() => URL.revokeObjectURL(s), 1e3));
      } catch (i) {
        toast(i instanceof Error ? i.message : "백업 연결을 확인해 주세요.");
      }
      break;
    }
    case "parent":
      openParentGuide();
      break;
    case "privacy":
      openDialog(
        "보호자 안내 · 개인정보",
        `<h3>진행 기록과 정원</h3><p>진행 단계, 코인, 선물, 정원 배치와 설정을 저장해요. 계정 없이 연결 저장을 사용하는 경우 이 브라우저의 안전한 쿠키로 정원을 찾습니다. 쿠키나 기기 데이터를 삭제하면 이전 정원에 다시 접근하지 못할 수 있어요.</p><h3>함께 즐기는 무료 놀이</h3><p>실제 결제, 광고, 채팅, 개인정보 입력 기능은 없습니다. 유료 테마와 계정 이어하기는 준비 중입니다.</p>${button("확인", "close")}`,
      );
      break;
  }
}
function clearTilePreview() {
  document
    .querySelectorAll(
      ".fruit-tile.pressed-group,.fruit-tile.splash-preview,.fruit-tile.pressed-origin",
    )
    .forEach((e) =>
      e.classList.remove("pressed-group", "splash-preview", "pressed-origin"),
    );
}
app.addEventListener("pointerdown", (e) => {
  if (
    ((pressedTile = null),
    clearTilePreview(),
    busy ||
      starting ||
      !e.isPrimary ||
      e.button !== 0 ||
      !save.run ||
      !(e.target instanceof Element))
  )
    return;
  const t = e.target.closest("[data-tile]");
  if (!t) return;
  pressedTile = {
    node: t,
    run: save.run,
  };
  const r = selectionAt(save.run, Number(t.dataset.tile));
  (r.cells.forEach((l) =>
    document
      .querySelector(`[data-tile="${l}"]`)
      ?.classList.add(r.splash ? "splash-preview" : "pressed-group"),
  ),
    t.classList.add("pressed-origin"));
});
window.addEventListener("pointerup", clearTilePreview);
window.addEventListener("pointercancel", () => {
  ((pressedTile = null), clearTilePreview());
});
app.addEventListener("click", (e) => {
  handleClick(e);
});
dialog.addEventListener("click", (e) => {
  handleClick(e);
});
window.addEventListener("popstate", () => {
  if (editingGarden) {
    (history.pushState(null, "", "#garden"),
      toast("배치를 저장하거나 편집을 취소해 주세요."));
    return;
  }
  const e = location.hash.slice(1);
  ((currentPage = pages.includes(e) ? e : "home"),
    ((currentPage === "play" && !save.run) ||
      (currentPage === "reward" && save.run?.status !== "won")) &&
      (currentPage = "home"),
    render());
});
render();
busy = !0;
(async () => {
  const e = await loadCloudSave();
  (e ? (save = e) : cloudSave.active && (save = freshSave()),
    (starting = !1),
    (busy = !1),
    ((currentPage === "play" && !save.run) ||
      (currentPage === "reward" && save.run?.status !== "won")) &&
      (currentPage = "home"),
    render(),
    persistSave(),
    cloudSave.active &&
      !cloudSave.connected &&
      openConnectionCheck());
})();
"serviceWorker" in navigator &&
  navigator.serviceWorker.register("/sw.js").catch(() => {});
