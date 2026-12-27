// Keeps the whole app on the device so that it opens and works without internet. It only ever stores the app itself;
// residents, requests and rotas live in the browser's database and are never sent anywhere.
const VERSION = "501daa3da659", FILES = ["./", "apple-touch-icon.png", "assets/Gate-DSAIz8be.js", "assets/cormorant-garamond-cyrillic-500-normal-BO7bLWhN.woff2", "assets/cormorant-garamond-cyrillic-600-italic-TElGU15G.woff2", "assets/cormorant-garamond-cyrillic-600-normal-CTDAqwrI.woff2", "assets/cormorant-garamond-cyrillic-ext-500-normal-bYI5Qapf.woff2", "assets/cormorant-garamond-cyrillic-ext-600-italic-B8yZLPxE.woff2", "assets/cormorant-garamond-cyrillic-ext-600-normal-re4KgK1k.woff2", "assets/cormorant-garamond-extra-500-normal-zpU3II3R.woff2", "assets/cormorant-garamond-extra-600-italic-HXpR3Wgj.woff2", "assets/cormorant-garamond-extra-600-normal-B0ksc3US.woff2", "assets/cormorant-garamond-latin-500-normal-Dax9BN58.woff2", "assets/cormorant-garamond-latin-600-italic-Dp5kj7No.woff2", "assets/cormorant-garamond-latin-600-normal-COEbqmh1.woff2", "assets/cormorant-garamond-latin-ext-500-normal-CsR3HZSk.woff2", "assets/cormorant-garamond-latin-ext-600-italic-B6smNtjG.woff2", "assets/cormorant-garamond-latin-ext-600-normal-Dbp57tU8.woff2", "assets/cormorant-garamond-vietnamese-500-normal-CeEoJ1ZM.woff2", "assets/cormorant-garamond-vietnamese-600-italic-Dj0JzWsx.woff2", "assets/cormorant-garamond-vietnamese-600-normal-B9TkLiA1.woff2", "assets/figtree-latin-ext-wght-normal-Bvw4GXKz.woff2", "assets/figtree-latin-wght-normal-BotCrtXF.woff2", "assets/host-7jaa8Rnh.js", "assets/index-CQbOvdkw.js", "assets/index-Rh3BzK37.css", "bow.svg", "engine/app.zip", "engine/cpsat/cpsat.mjs", "engine/cpsat/cpsat.wasm", "engine/py-worker.js", "engine/pyodide/pyodide-lock.json", "engine/pyodide/pyodide.asm.mjs", "engine/pyodide/pyodide.asm.wasm", "engine/pyodide/pyodide.mjs", "engine/pyodide/python_stdlib.zip", "engine/solver-worker.js", "icon-192.png", "icon-512.png", "licenses.txt", "manifest.webmanifest"], CACHE = "rotamd-" + VERSION;

addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "no-cache" }))))));
addEventListener("activate", e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith("rotamd-") && k !== CACHE) await caches.delete(k);
  await clients.claim();
})()));
addEventListener("message", e => { if (e.data === "update") skipWaiting(); });
addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || !u.href.startsWith(registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    return (await c.match(e.request.mode === "navigate" ? "./" : e.request, { ignoreSearch: true })) || fetch(e.request);
  })());
});
