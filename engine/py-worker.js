// RotaMD's rules, checker, database and exports, running in Python inside the browser. Nothing leaves the device.
import { loadPyodide } from "./pyodide/pyodide.mjs";

const here = p => new URL(p, import.meta.url).href;
let web, pending = new Map(), seq = 0, lastChange = -1, saving = Promise.resolve();

// ---------------------------------------------------------------- storage on this device
const idb = () => new Promise((ok, no) => { const r = indexedDB.open("rotamd", 1); r.onupgradeneeded = () => r.result.createObjectStore("files"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function readAll(db) {
  return new Promise((ok, no) => { const t = db.transaction("files"), s = t.objectStore("files"), k = s.getAllKeys(), v = s.getAll(); t.oncomplete = () => ok(k.result.map((p, i) => [p, v.result[i]])); t.onerror = () => no(t.error); });
}
let db;
/** All changed files are written in one transaction: either everything is saved or nothing is. */
function persist() {
  return saving = saving.catch(() => {}).then(async () => {
    const p = web.snapshot(), files = p.toJs({ create_proxies: false }); p.destroy();
    lastChange = web.changes();
    try {
      await new Promise((ok, no) => {
        const t = db.transaction("files", "readwrite", { durability: "strict" }), s = t.objectStore("files"), names = new Set(files.map(f => f[0]));
        for (const [name, , bytes] of files) if (bytes) s.put(bytes, name);
        const k = s.getAllKeys(); k.onsuccess = () => { for (const n of k.result) if (!names.has(n)) s.delete(n); };
        t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error || new Error("storage refused the write"));
      });
      postMessage({ type: "saved", at: Date.now() });
    } catch (e) { web.forget(); postMessage({ type: "savefailed", message: String(e?.message || e) }); throw e; }
  });
}

// ---------------------------------------------------------------- the scheduling engine lives in its own worker, started by the page
function engine(model, seconds, seed, progress, improve) {
  const id = ++seq;
  const result = new Promise((ok, no) => pending.set(id, { ok, no, progress }));
  postMessage({ type: "solve", id, model, seconds, seed, improve }, [model.buffer]);
  return [result, () => postMessage({ type: "stop", id })];
}

/** If Python itself has stopped, say so at once instead of leaving buttons that do nothing. Everything up to the last change is already saved. */
let dead = false;
function alive() {
  if (dead) return false;
  try { web.changes(); return true; } catch { dead = true; postMessage({ type: "broken", message: "It stopped unexpectedly, possibly because the device ran low on memory. Everything up to your last change is saved." }); return false; }
}

async function boot() {
  // Count real bytes so that the opening screen shows true progress.
  const plain = self.fetch.bind(self); let got = 0;
  self.fetch = async (...a) => {
    const r = await plain(...a);
    if (!r.ok || !r.body) return r;
    const count = new TransformStream({ transform(c, k) { got += c.length; postMessage({ type: "progress", got }); k.enqueue(c); } });
    return new Response(r.body.pipeThrough(count), { status: r.status, headers: r.headers });
  };
  db = await idb();
  const [py, app] = await Promise.all([loadPyodide({ indexURL: here("./pyodide/") }), fetch(here("./app.zip")).then(r => { if (!r.ok) throw new Error("app.zip " + r.status); return r.arrayBuffer(); })]);
  self.fetch = plain;
  postMessage({ type: "stage", text: "Opening your rotas…" });
  py.unpackArchive(app, "zip", { extractDir: "/app" });
  py.FS.mkdirTree("/data/backups"); py.FS.mkdirTree("/data/templates");
  for (const [name, bytes] of await readAll(db)) py.FS.writeFile("/data/" + name, bytes);
  py.runPython("import sys, os; sys.path.insert(0, '/app'); os.environ['ROTAMD_DATA'] = '/data'");
  web = py.pyimport("rotamd.web");
  web.start_in_browser(engine);
  await persist();
  setInterval(() => { if (alive() && web.changes() !== lastChange) persist().catch(() => {}); }, 1500);      // e.g. a generation that finished meanwhile
}
const ready = boot().then(() => postMessage({ type: "ready" }), e => postMessage({ type: "broken", message: String(e?.message || e).split("\n").slice(-3).join(" ") }));

onmessage = async ({ data: d }) => {
  if (d.type === "solution") return pending.get(d.id)?.progress?.(d.n, d.objective, d.bound);
  if (d.type === "solved" || d.type === "solvefailed") {
    const p = pending.get(d.id); pending.delete(d.id);
    return d.type === "solved" ? p?.ok(d.result) : p?.no(new Error(d.message));
  }
  await ready;
  try {
    const r = await web.handle(d.method, d.url, d.body, d.filename), [status, headers, body] = r.toJs({ dict_converter: Object.fromEntries }); r.destroy();
    if (d.method !== "GET" || web.changes() !== lastChange) await persist();
    postMessage({ type: "reply", id: d.id, status, headers, body }, [body.buffer]);
  } catch (e) {
    console.error(e);
    alive();
    postMessage({ type: "reply", id: d.id, status: 500, headers: {}, body: new TextEncoder().encode(JSON.stringify({ message: /storage|quota/i.test(String(e)) ? "This device could not save the change. Free some space, then try again." : "Something went wrong inside RotaMD. Please try again." })) });
  }
};
