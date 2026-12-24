import { readSave } from "./save.ts";
const cloudCacheKey = "little-orchard-cloud-cache",
  cloudSave = {
    active: !1,
    connected: !1,
    revision: 0,
    state: null,
  };
function acceptEnvelope(e) {
  ((cloudSave.state = readSave(JSON.stringify(e.state))),
    (cloudSave.revision = e.revision),
    (cloudSave.connected = !0));
  try {
    localStorage.setItem(
      cloudCacheKey,
      JSON.stringify({
        ...e,
        state: cloudSave.state,
      }),
    );
  } catch {}
  return {
    ...e,
    state: cloudSave.state,
  };
}
async function loadCloudSave() {
  let e = null;
  try {
    e = JSON.parse(localStorage.getItem(cloudCacheKey) ?? "null");
  } catch {}
  try {
    const t = await fetch("/api/health", {
      cache: "no-store",
      signal: AbortSignal.timeout(5e3),
    });
    if (
      !t.ok ||
      !t.headers.get("Content-Type")?.includes("application/json") ||
      (await t.json()).storage !== "server"
    )
      return null;
    cloudSave.active = !0;
    const l = await fetch("/api/state", {
      credentials: "same-origin",
      cache: "no-store",
      signal: AbortSignal.timeout(12e3),
    });
    if (!l.ok) throw Error("Unavailable");
    return acceptEnvelope(await l.json()).state;
  } catch {
    return e?.state && Number.isSafeInteger(e.revision)
      ? ((cloudSave.active = !0),
        (cloudSave.connected = !1),
        (cloudSave.revision = e.revision),
        (cloudSave.state = readSave(JSON.stringify(e.state))),
        cloudSave.state)
      : null;
  }
}
async function sendCloudCommand(e) {
  let t = !1;
  try {
    if (!cloudSave.state) {
      const a = await fetch("/api/state", {
        credentials: "same-origin",
        cache: "no-store",
        signal: AbortSignal.timeout(12e3),
      });
      if (!a.ok) throw Error("저장 연결을 확인해 주세요.");
      acceptEnvelope(await a.json());
    }
    const r = await fetch("/api/action", {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        revision: cloudSave.revision,
        requestId: crypto.randomUUID(),
        command: e,
      }),
      signal: AbortSignal.timeout(15e3),
    });
    t = !0;
    const l = await r.json();
    if (
      (l.state && Number.isSafeInteger(l.revision) && acceptEnvelope(l), !r.ok)
    )
      throw Error(l.error ?? "연결을 확인해 주세요.");
    return acceptEnvelope(l);
  } catch (r) {
    throw (
      (cloudSave.connected = t),
      r instanceof Error ? r : Error("연결을 확인해 주세요.")
    );
  }
}
export { cloudSave, loadCloudSave, sendCloudCommand };
