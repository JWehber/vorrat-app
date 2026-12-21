const inbox = "vorrat-receipt-inbox";

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});
self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  const action = new URL("share-receipt", self.registration.scope);
  if (event.request.method === "POST" && event.request.url === action.href) {
    event.respondWith(receiveReceipt(event.request));
  }
});

async function receiveReceipt(request) {
  const app = new URL("./", self.registration.scope);
  let result = "error";
  try {
    if (Number(request.headers.get("content-length")) <= 25_000_000) {
      const files = (await request.formData()).getAll("receipt");
      const [file] = files;
      if (
        files.length === 1 &&
        file instanceof File &&
        (file.type.startsWith("image/") ||
          file.type === "application/pdf" ||
          /\.(?:pdf|jpe?g|png|webp|heic|heif)$/i.test(file.name)) &&
        file.size > 0 &&
        file.size <= 24_000_000
      ) {
        const cache = await caches.open(inbox);
        const now = Date.now();
        await Promise.all(
          (await cache.keys()).map((entry) => {
            const created = Number(
              new URL(entry.url).searchParams.get("created"),
            );
            if (created < now - 60 * 60 * 1000) return cache.delete(entry);
          }),
        );
        const id = now + "-" + crypto.randomUUID();
        const entry = new URL("shared-receipt-file", app);
        entry.searchParams.set("id", id);
        entry.searchParams.set("created", String(now));
        await cache.put(
          entry,
          new Response(file, {
            headers: {
              "content-type": file.type || "application/octet-stream",
              "x-vorrat-filename": encodeURIComponent(file.name),
            },
          }),
        );
        result = id;
      }
    }
  } catch {
    // The app opens the regular picker when the file could not be staged.
  }
  app.searchParams.set("shared-receipt", result);
  return Response.redirect(app, 303);
}
