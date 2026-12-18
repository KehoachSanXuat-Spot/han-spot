/* Service worker bản WEB/PWA "Hàn Spot".
 * - CHỈ xử lý request CÙNG ORIGIN (app shell + tài sản tĩnh). Gọi API sang backend
 *   (khác origin) KHÔNG đụng tới → luôn lấy dữ liệu mới, không cache nhầm quyền/kế hoạch.
 * - Điều hướng: network-first, rớt mạng mới trả index đã cache (mở được offline).
 * - Tài sản tĩnh cùng origin: stale-while-revalidate.
 */
const CACHE = "hanspot-web-v1";
const SHELL = "./index.html";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add(SHELL)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // Khác origin (API backend, ảnh ngoài...) → để trình duyệt tự xử lý.
  if (url.origin !== self.location.origin) return;

  // Trang Đo kiểm 3D (/do-kiem/*) là app tĩnh riêng, nhúng trong iframe. KHÔNG đụng tới,
  // tránh làm hỏng cache shell index.html của app chính (nhánh "navigate" ghi đè SHELL).
  if (url.pathname.includes("/do-kiem/")) return;

  // Điều hướng (mở app) → network-first, offline thì trả index.
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((res) => {
          caches.open(CACHE).then((c) => c.put(SHELL, res.clone())).catch(() => {});
          return res;
        })
        .catch(() => caches.match(SHELL))
    );
    return;
  }

  // Tài sản tĩnh cùng origin → stale-while-revalidate.
  e.respondWith(
    caches.open(CACHE).then(async (c) => {
      const cached = await c.match(req);
      const network = fetch(req)
        .then((res) => {
          if (res && res.status === 200) c.put(req, res.clone());
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
