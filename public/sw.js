// Shows "How do you feel?" notifications and opens the check-in when one is tapped. It doesn't touch page loading.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch {
    // Not ours to read; the plain message below still shows.
  }
  event.waitUntil(
    self.registration.showNotification(message.title || "Quick check-in", {
      body: message.body || "",
      icon: "/app-icon-192.png",
      tag: message.tag,
      data: { url: message.url || "/journal" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // Always a new window, so a tap never takes over a page someone is using, like a live sesh.
  event.waitUntil(self.clients.openWindow(new URL(event.notification.data.url, self.location.origin).href));
});
