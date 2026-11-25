// octopus service worker：
// FR-25 推送链（push → 系统通知 → 点击深链）+ epic-13 PWA 缓存面。
// 缓存纪律：/_next/static 缓存优先（版本戳轮换）；导航网络优先回退缓存骨架；
// /api 永不缓存（数据主权与实时性）；跨域跳过。改静态资源必 bump SW_VERSION。
const SW_VERSION = "epic13-v1";
const CACHE = `octopus-${SW_VERSION}`;
const PRECACHE = ["/", "/icons/icon-192.png", "/icons/icon-512.png"];

// —— FR-25：推送（epic-5 原样保留）——
self.addEventListener("push", (event) => {
  let data = { title: "高优情报", body: "", url: "/" };
  try {
    data = event.data.json();
  } catch {}
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      data: { url: data.url },
      tag: "octopus-high",
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(clients.openWindow(url));
});

// —— epic-13：PWA 安装与缓存面 ——
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return; // 跨域/非 GET 跳过
  if (url.pathname.startsWith("/api/")) return; // API 永不缓存

  // 静态资源：缓存优先（内容哈希文件名天然可轮换）
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.match(event.request).then(
        (hit) =>
          hit ??
          fetch(event.request).then((res) => {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(event.request, copy));
            return res;
          }),
      ),
    );
    return;
  }

  // 导航：网络优先，失败回缓存骨架（离线可开壳）
  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put("/", copy)); // 骨架落缓存
          return res;
        })
        .catch(() => caches.match("/")),
    );
  }
});
