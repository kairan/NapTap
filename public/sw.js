// NapTap's service worker (ADR 0012). It shows the reminders the server pushes, and a tap opens
// the app. It caches nothing and has no fetch handler, so the app loads exactly as it would
// without it. Safari drops a subscription whose push does not show a notification, so every push
// shows one.
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  const title = typeof data.title === "string" && data.title ? data.title : "NapTap";
  const tag = typeof data.tag === "string" && data.tag ? data.tag : undefined;
  event.waitUntil(
    self.registration.showNotification(title, {
      body: typeof data.body === "string" ? data.body : "",
      tag,
      // A tag is one reminder (today's 20:00 medicine replaces yesterday's card), but without this
      // Chrome swaps the card in silence when yesterday's is still there, and the parent misses it.
      // It needs a tag, or showNotification throws.
      renotify: tag !== undefined,
      timestamp: typeof data.at === "number" ? data.at : Date.now(),
      icon: "/icon-192.png",
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = windows.find((client) => new URL(client.url).origin === self.location.origin);
      if (open) return open.focus();
      return self.clients.openWindow("/");
    })(),
  );
});
