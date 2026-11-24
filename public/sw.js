// octopus service worker（FR-25）：push 到达 → 系统通知；点击 → 深链落战区（deck 定位高亮）。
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
