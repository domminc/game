import { clayArtwork, poolLandscape } from "./clay-art.js";
import {
  fruitAndFriendArtwork,
  waterwayArtwork,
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
import { FRIENDS, SHOP_CATEGORIES, DECOR, COIN_PACKS, rewardCoins } from "./catalog.ts";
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
    (dialog.innerHTML = `<button class="dialog-close icon-button" data-action="close" aria-label="닫기">${icon("close")}</button><h2 id="dialog-title">${e}</h2>${t}`),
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
    ((currentPage = e),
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
    ["home", "water", "물놀이"],
    ["garden", "flower", "꾸미기"],
    ["friends", "heart", "친구들"],
    ["shop", "coin", "상점"],
  ]
    .map(
      ([e, t, r]) =>
        `<button data-action="page" data-page="${e}" class="${currentPage === e || (currentPage === "play" && e === "home") ? "active" : ""}" ${currentPage === e ? 'aria-current="page"' : ""}><span>${artwork(t)}</span>${r}</button>`,
    )
    .join("")}</nav>`;
}
function renderHeader() {
  return `<header class="topbar"><button class="brand" data-action="page" data-page="home"><span>${artwork("rabbit")}</span>작은 과수원</button><div class="top-controls"><div class="pocket" aria-label="코인 ${save.coins}, 별 ${stars(save)}"><button class="wallet-button" data-action="coins" aria-label="코인 ${save.coins}개. 코인 충전 안내">${artwork("coin")}<b id="coins">${save.coins}</b><span aria-hidden="true">+</span></button><span>${artwork("star")}<b id="stars">${stars(save)}</b></span></div><button class="icon-button" data-action="settings" aria-label="설정">${icon("settings")}</button></div></header>`;
}
function renderPool(e = save.placements, t = !1) {
  return `<div id="garden-stage" class="world ${t ? "editing" : ""} ${save.theme === "dusk" ? "dusk" : ""}" ${t ? 'tabindex="0" role="group" aria-label="정원 배치판. 친구와 장식을 끌어 옮기거나, 고른 뒤 놓을 곳을 누르세요. 방향키로도 옮길 수 있어요."' : 'role="img" aria-label="내가 꾸민 과일 수영장"'}><div class="pool-base"><img src="${poolLandscape}" alt="" draggable="false"></div>${e.map((r) => `<button class="placed ${selectedPlacementId === r.uid && editingGarden ? "selected" : ""}" data-placement="${r.uid}" style="left:${r.x}%;top:${r.y}%;--rotation:${r.rotation}deg;--scale:${r.scale}" aria-label="${escapeHtml(findDecor(r.decor).name)}${t ? " 선택하고 이동" : ""}" ${t ? "" : 'tabindex="-1"'}>${artwork(findDecor(r.decor).art)}</button>`).join("")}</div>`;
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
      t > 1 ? "좌우로 밀면 수영장이 더 있어요" : "수영장 전체가 보이고 있어요");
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
function renderWaterway() {
  const e =
      save.run?.status === "playing" ? save.run.level : unlockedLevel(save),
    t = e === 1 ? [1, 2, 3] : e === 30 ? [28, 29, 30] : [e - 1, e, e + 1];
  return `<div class="waterway">${waterwayArtwork}<div class="stepping-stones">${t.map((r) => `<button data-action="level" data-level="${r}" class="stone ${r === e ? "current" : ""} ${save.completed.includes(r) ? "done" : ""}" ${r > unlockedLevel(save) ? "disabled" : ""} aria-label="${r}레벨 ${r > unlockedLevel(save) ? "잠김" : save.completed.includes(r) ? "다시 하기" : "시작"}">${r > unlockedLevel(save) ? icon("lock") : r}</button>`).join("")}</div><button class="map-link" data-action="levels">물길 전체 보기 ${icon("arrow")}</button></div>`;
}
function renderStarReward() {
  const e = starGiftProgress(save);
  if (!e.next)
    return `<section class="star-reward all-earned"><span class="star-gift-art">${artwork("star")}</span><div><small>별 선물 ${e.earned}개를 모두 만났어요</small><b>우리 수영장을 더 채워 볼까요?</b><p>상점에 새로운 장식이 기다리고 있어요.</p></div></section>`;
  const t = findDecor(e.next.id);
  return `<section class="star-reward" aria-label="별 15개마다 꾸미기 선물 한 개"><span class="star-gift-art">${artwork(t.art)}</span><div><small>별 15개마다 선물 1개</small><b>다음 선물 · ${t.name}</b><div class="star-progress-label"><span>별 ${e.remaining}개 더 모으면 받아요</span><strong>${e.progress} / 15</strong></div><progress class="star-progress" max="15" value="${e.progress}" aria-label="다음 선물까지 모은 별 ${e.progress}개, 목표 15개"></progress></div></section>`;
}
function renderHome() {
  const e = FRIENDS.find((r) => !save.completed.includes(r.level)),
    t = save.run?.status === "playing" ? save.run.level : unlockedLevel(save);
  return `<div class="home-layout"><section class="world-column"><p class="eyebrow">첫 번째 물길</p><h1 tabindex="-1">과일 수영장</h1>${renderPool()}${save.completed.length ? "" : '<div class="invitation"><span>토끼 모모의</span><b>물놀이 초대</b></div>'}</section><section class="journey-column" aria-label="다음 물길">${renderWaterway()}${renderStarReward()}${e ? `<div class="next-friend"><span>${artwork(e.id)}</span><div><h2>${e.name}${e.id === "cat" ? "가" : "의"} ${e.id === "cat" ? "기다려요" : "초대장"}</h2><p>${e.level}레벨을 깨면 함께 놀 수 있어요</p></div></div>` : '<div class="next-friend"><span>' + artwork("heart") + "</span><div><h2>친구를 모두 만났어요</h2><p>정원에 친구들을 놓아 보세요.</p></div></div>"}<div class="continue-dock"><div><small>${save.run?.status === "playing" ? "이어서 놀아요" : "이어지는 물길"}</small><strong>레벨 ${t}</strong></div>${button("놀러 가기", "continue")}</div><button class="small-link" data-action="help">${icon("hint")} 처음이라면 놀이 방법</button><div class="home-decoration"><span>${artwork("flower")}</span><div><b>내 손으로 만드는 정원</b><p>${save.placements.length ? `${save.placements.length}개의 친구와 장식을 놓았어요.` : "선물로 받은 데이지를 직접 놓아 보세요."}</p><button class="text-button" data-action="edit">정원 꾸미기 ${icon("arrow")}</button></div></div></section></div>`;
}
function renderPlay() {
  const e = save.run;
  if (e.status === "lost")
    return `<section class="outcome"><h1 tabindex="-1">한 번 더 해볼까요?</h1><div class="outcome-mascot">${artwork("chick")}</div><p>${collected(e)}개를 수확했어요. 다시 하기는 무료예요.</p>${button("무료로 다시 하기", "retry")}${button("횟수 제한 없이 놀기", "retry-cozy", "secondary")}</section>`;
  const t = rules(e.level, e.size),
    r = e.ice.filter(Boolean).length,
    l = artwork(t.fruit),
    a = `${FRUIT_NAMES[t.fruit]}만 모아요`,
    i = `${FRUIT_NAMES[t.fruit]}만 수집 숫자가 올라가요. 다른 과일은 없애서 ${FRUIT_NAMES[t.fruit]}가 붙도록 길을 만들어요.`;
  return `<div class="play-layout"><section class="play-column"><div class="play-heading"><button class="icon-button" data-action="page" data-page="home" aria-label="수영장으로">${icon("arrow")}</button><h1 tabindex="-1">레벨 ${e.level} · ${FRUIT_NAMES[t.fruit]} 수집</h1><button class="icon-button" data-action="levels" aria-label="단계 선택">${icon("album")}</button></div><div class="goal-bar"><span class="goal-art">${l}</span><span class="goal-count"><small>${a}</small><strong><b id="collected">${collected(e)}</b> / ${t.goal}</strong></span>${t.ice ? `<span class="ice-count" aria-label="남은 얼음 ${r}개">❄ <b>${r}</b></span>` : ""}<span class="turns"><small>${save.cozy ? "느긋한 모드" : "남은 횟수"}</small><strong id="moves">${save.cozy ? "∞" : e.moves}</strong></span></div><p class="board-guide">붙어 있는 같은 과일 2개 이상을 눌러요.</p><div class="board" id="board" aria-busy="false" style="--size:${e.size}" role="group" aria-label="과일 퍼즐. 같은 과일 두 개 이상을 누르세요.">${e.board.map((s, n) => `<button class="fruit-tile ${hintCells.includes(n) ? "hinted" : ""} ${e.ice[n] ? "iced" : ""} ${e.powers[n] ? "water-power" : ""}" data-action="tile" data-tile="${n}" data-fruit="${s}" aria-label="${Math.floor(n / e.size) + 1}행 ${(n % e.size) + 1}열 ${FRUIT_NAMES[s]}${e.powers[n] ? " 물방울. 직접 누르면 주변 과일도 함께 터져요." : ""}${e.ice[n] ? " 얼음" : ""}">${artwork(s)}${e.powers[n] ? `<span class="power" aria-hidden="true">${artwork("water")}</span><span class="power-caption" aria-hidden="true">물방울</span>` : ""}${e.ice[n] ? '<span class="frost" aria-hidden="true">❄</span>' : ""}</button>`).join("")}</div><div class="game-tools">${button(icon("hint") + " 힌트", "hint", "secondary")}${button(icon("shuffle") + " 섞기", "shuffle", "secondary")}${button(icon("sound") + (save.sound ? " 소리 켬" : " 소리 끔"), "sound", "secondary", `aria-pressed="${save.sound}"`)}</div><div class="buddy-tip"><span>${artwork("chick")}</span><p>${e.powers.some(Boolean) ? "파란 물방울을 직접 누르면 주변 과일도 함께 터져요. 수집은 목표 과일만 세어요." : i}${t.ice ? " 얼음도 모두 깨 주세요." : ""}</p></div></section></div>`;
}
function renderReward() {
  const e = save.run,
    t = FRIENDS.find((a) => a.level === e.level),
    r = lastAward?.first ?? !1,
    l = (lastAward?.gifts ?? []).filter((a) => findDecor(a).cost > 0);
  return `<section class="reward-screen"><h1 tabindex="-1">${r ? (t ? "새 친구를 만났어요" : "물길을 하나 더 열었어요!") : "다시 해내셨네요!"}</h1><div class="friend-ticket"><span class="ticket-label">${t ? "물놀이 친구증" : `${e.level}레벨 수확 기록`}</span><div class="ticket-portrait">${artwork(t?.id ?? "strawberry")}</div><h2>${t?.name ?? "달콤한 수확 성공"}</h2><p>${e.level}레벨 · ${collected(e)}개 수확</p><div class="ticket-rewards">${r ? `${artwork("coin")}<b>${rewardCoins(e.level)}</b>${artwork("star")}<b>3</b>` : "이미 최초 보상을 받은 물길이에요"}</div></div>${l.length ? `<div class="gift-list">${l.map((a) => `<span>${artwork(findDecor(a).art)}<b>${findDecor(a).name}</b></span>`).join("")}</div><p class="reward-note">선물은 보관함에 있어요. 원하는 자리에 직접 놓아 보세요.</p>` : ""}${r ? renderStarReward() : ""}<div class="reward-actions">${(lastAward?.gifts.length ?? 0) > 0 ? button(l.length ? "선물 배치하기" : "친구 배치하기", "place-gift") : ""}${e.level < 30 ? button("다음 물길로", "next", "secondary") : button("우리 정원으로", "page", "secondary", 'data-page="garden"')}</div></section>`;
}
function renderGarden() {
  const e = editingGarden ? draftPlacements : save.placements,
    t = e.find((l) => l.uid === selectedPlacementId),
    r = DECOR.filter((l) =>
      inventoryTab === "friends"
        ? l.cost === 0
        : l.cost > 0 && save.inventory[l.id] > 0,
    );
  return `<div class="page-title"><div><p class="eyebrow">내 손으로 만드는 물놀이 정원</p><h1 tabindex="-1">우리 정원</h1></div>${editingGarden ? button("배치 저장", "garden-save") : button("꾸미기 시작", "edit")}</div><div class="garden-layout"><section class="garden-canvas"><div class="garden-caption" role="status">${editingGarden ? (selectedInventoryItem ? `${findDecor(selectedInventoryItem).name} · 끌어 놓거나 놓을 곳을 누르세요` : t ? `${findDecor(t.decor).name} · 끌어서 옮겨 보세요` : "보관함의 그림을 정원으로 끌어 놓아 보세요") : "보관함의 그림을 끌어 놓고, 정원 안에서도 끌어 옮겨요."}</div><div class="garden-viewport" tabindex="0" role="region" aria-label="내가 꾸미는 과일 수영장">${renderPool(e, editingGarden)}</div><div class="pool-pan-tools"><button class="icon-button" data-action="pool-pan-left" aria-label="수영장 왼쪽 보기">${icon("arrow")}</button><p>좌우로 밀면 수영장이 더 있어요</p><button class="icon-button" data-action="pool-pan-right" aria-label="수영장 오른쪽 보기">${icon("arrow")}</button></div>${editingGarden ? `<div class="edit-tools">${button(icon("shuffle") + " 회전", "rotate", "secondary", selectedPlacementId ? "" : "disabled")}${button("작게", "smaller", "secondary", selectedPlacementId ? "" : "disabled")}${button("크게", "larger", "secondary", selectedPlacementId ? "" : "disabled")}${button("보관함으로", "remove", "secondary", selectedPlacementId ? "" : "disabled")}</div><div class="edit-secondary">${button("되돌리기", "undo", "quiet", undoHistory.length ? "" : "disabled")}${button("추천 배치", "recommend", "quiet")}${button("편집 취소", "garden-cancel", "quiet")}</div>` : `<div class="garden-options">${button(save.theme === "day" ? "저녁 색 보기" : "햇살 색 보기", "theme", "secondary")}${button("친구 만나기", "page", "secondary", 'data-page="friends"')}${button("정원 백업", "export", "secondary")}</div>`}</section><aside class="inventory"><div class="inventory-top"><h2>내 보관함</h2><span>${e.length} / 40 배치</span></div><div class="segmented"><button data-action="inventory-tab" data-tab="decor" class="${inventoryTab === "decor" ? "active" : ""}">장식</button><button data-action="inventory-tab" data-tab="friends" class="${inventoryTab === "friends" ? "active" : ""}">친구</button></div><div class="inventory-grid">${r.map((l) => `<button class="inventory-item ${selectedInventoryItem === l.id ? "chosen" : ""} ${save.inventory[l.id] ? "" : "not-owned"}" data-action="pick" data-decor="${l.id}" ${save.inventory[l.id] ? "" : "disabled"}><span class="inventory-art">${artwork(l.art)}</span><b>${l.name}</b><small>${save.inventory[l.id] ? `${available(save, l.id, e)}개 꺼낼 수 있어요` : l.level ? `${l.level}레벨 완료 후` : "상점에서 만나요"}</small></button>`).join("")}</div>${button("코인으로 장식 고르기", "page", "secondary", 'data-page="shop"')}<p class="small">저장하기 전에는 자유롭게 되돌릴 수 있어요. 추천 배치도 직접 누를 때만 적용돼요.</p></aside></div>`;
}
function renderFriends() {
  return `<div class="page-title"><div><p class="eyebrow">만남은 모두 무료 레벨 보상이에요</p><h1 tabindex="-1">물놀이 친구들</h1></div><span class="count-badge">${FRIENDS.filter((e) => save.completed.includes(e.level)).length} / 6</span></div><div class="friend-grid">${FRIENDS.map(
    (e) => {
      const t = save.completed.includes(e.level);
      return `<article class="friend-card ${t ? "" : "locked"}"><span class="portrait">${artwork(e.id)}</span><h2>${e.name}</h2><p>${e.text}</p><span class="friend-level">${e.level}레벨 ${t ? "함께하는 중" : "완료 보상"}</span>${t ? button("정원에 놓기", "friend-place", "secondary", `data-decor="${e.id}"`) : button(icon("lock") + " 기다리는 중", "noop", "quiet", "disabled")}</article>`;
    },
  ).join("")}</div>`;
}
function renderShop() {
  const e = DECOR.filter((r) => r.cost > 0),
    t = e.filter((r) => shopCategory === "all" || r.category === shopCategory);
  return `<div class="page-title"><div><p class="eyebrow">골라서 만드는 나만의 수영장</p><h1 tabindex="-1">작은 상점 <span class="shop-total">${e.length}종</span></h1></div><button class="count-badge" data-action="coins" aria-label="코인 충전 안내">${artwork("coin")} ${save.coins} <span aria-hidden="true">+</span></button></div><p class="shop-description">별 15개마다 꾸미기 선물 하나. 더 놓고 싶은 장식은 코인으로 골라요.</p><nav class="shop-filters" aria-label="장식 종류"><button data-action="shop-filter" data-category="all" class="${shopCategory === "all" ? "active" : ""}" aria-pressed="${shopCategory === "all"}">전체 ${e.length}</button>${SHOP_CATEGORIES.map((r) => `<button data-action="shop-filter" data-category="${r.id}" class="${shopCategory === r.id ? "active" : ""}" aria-pressed="${shopCategory === r.id}">${r.name} ${e.filter((l) => l.category === r.id).length}</button>`).join("")}</nav><div class="shop-grid">${t
    .map((r) => {
      const l = r.level > 0 && !save.completed.includes(r.level);
      return `<article class="shop-item ${l ? "locked" : ""}"><div class="shop-art">${artwork(r.art)}</div><h2>${r.name}</h2><p>${r.text}</p><span class="shop-owned">${l ? `${r.level}레벨 완료 후 구매 가능` : `${save.inventory[r.id]}개 보유`}</span>${button(`${artwork("coin")} ${r.cost.toLocaleString("ko-KR")} 코인 · 구매`, "buy", "secondary", `data-decor="${r.id}" ${l || save.coins < r.cost || save.inventory[r.id] >= 99 ? "disabled" : ""}`)}</article>`;
    })
    .join(
      "",
    )}</div><section class="coin-store-preview"><div><p class="eyebrow">조금 더 꾸미고 싶을 때</p><h2>코인 주머니</h2><p>레벨을 깨서 코인을 모으거나, 코인 상품을 골라요.</p><span class="store-pending">실제 코인 구매는 준비 중이에요</span></div>${button("코인 상품 보기", "coins", "secondary")}</section>`;
}
function openCoinShop() {
  openDialog(
    "코인 충전",
    `<p>꾸미기 아이템을 고르는 데 사용하는 코인이에요. 구매한 아이템의 모습과 가격을 먼저 확인할 수 있어요.</p><div class="coin-packs">${COIN_PACKS.map((e) => `<button class="coin-pack" disabled><span>${artwork("coin")}</span><b>${e.coins.toLocaleString("ko-KR")} 코인</b><strong>예정 가격 ${e.amount.toLocaleString("ko-KR")}원</strong><small>${e.name} · 판매 준비 중</small></button>`).join("")}</div><p class="purchase-note">현재 실제 결제와 코인 지급은 진행되지 않아요. 구매는 보호자 또는 성인이 직접 진행해 주세요. 기본 퍼즐과 별 선물은 무료예요.</p>${button("보호자 구매 안내", "parent", "secondary")}${button("돌아가기", "close", "quiet")}`,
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
    (app.innerHTML = `<div class="shell">${renderHeader()}<main id="main">${{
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
  openDialog(
    "편안하게 놀아요",
    `<label class="setting-row"><span><b>느긋한 모드</b><small>횟수 제한 없이 즐겨요</small></span><input id="cozy-setting" type="checkbox" role="switch" ${save.cozy ? "checked" : ""}></label><label class="setting-row"><span><b>큰 터치 모드</b><small>다음 판부터 5 × 5로 놀아요</small></span><input id="big-setting" type="checkbox" role="switch" ${save.big ? "checked" : ""}></label><label class="setting-row"><span><b>효과음</b><small>수확할 때 작은 소리가 나요</small></span><input id="sound-setting" type="checkbox" role="switch" ${save.sound ? "checked" : ""}></label><p class="small">${cloudSave.active ? "연결해서 저장돼요. 같은 브라우저에서 이어 놀 수 있어요." : "지금은 이 브라우저에 저장돼요."} 다른 기기에서 이어하기는 준비 중이에요.</p>${button("설정 저장", "save-settings")}`,
  );
}
function openParentGuide() {
  openDialog(
    "보호자 구매 안내",
    `<div class="modal-mascot">${artwork("rabbit")}</div><p>기본 퍼즐과 친구, 별 15개마다 받는 꾸미기 선물은 무료예요. 상점의 아이템은 레벨 보상으로 모은 코인으로도 고를 수 있어요.</p><p>코인 상품은 아직 판매하지 않아요. 판매를 시작하면 보호자 또는 성인이 상품과 금액을 확인한 뒤 직접 결제해 주세요. 지금은 카드 입력이나 결제를 진행하지 않아요.</p>${button("확인했어요", "close")}`,
  );
}
async function handleClick(e) {
  const t = e.target;
  if (busy) return;
  const r = t.closest("[data-placement]");
  if (r && currentPage === "garden") {
    if (!editingGarden) {
      toast("꾸미기 시작을 누르면 옮길 수 있어요.");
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
      (await saveGarden()) && (render(), toast("정원을 저장했어요."));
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
      openCoinShop();
      break;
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
      toast("저장 연결을 확인해 주세요. 기록을 불러오면 다시 놀 수 있어요."));
})();
"serviceWorker" in navigator &&
  navigator.serviceWorker.register("/sw.js").catch(() => {});
