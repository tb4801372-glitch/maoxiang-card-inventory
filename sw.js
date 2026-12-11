"use strict";
/* 猫享卡库存 Service Worker
   只缓存应用外壳（页面、清单、图标），不缓存、不上传任何库存数据。
   库存数据保存在 localStorage，更新缓存不会清除库存。 */
var CACHE_NAME = "maoxiang-shell-v24";
var APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function (cache) {
        /* 安装新版时绕过 HTTP 缓存，确保外壳真的是新文件 */
        var requests = APP_SHELL.map(function (url) {
          return new Request(url, { cache: "no-store" });
        });
        return cache.addAll(requests).catch(function () { return cache.addAll(APP_SHELL); });
      })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        return key === CACHE_NAME ? null : caches.delete(key);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  var request = event.request;
  if (request.method !== "GET") return;
  var url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    /* 页面导航：绕过 HTTP 缓存优先网络拿新版（GitHub Pages 有约 10 分钟缓存），断网时用缓存外壳 */
    event.respondWith(
      fetch(request.url, { cache: "no-store", credentials: "same-origin" })
        .then(function (response) {
          var copy = response.clone();
          caches.open(CACHE_NAME).then(function (cache) { cache.put("./index.html", copy); });
          return response;
        })
        .catch(function () {
          return caches.match("./index.html").then(function (cached) {
            return cached || caches.match("./");
          });
        })
    );
    return;
  }

  /* 静态资源：缓存优先，缺失时走网络并补缓存 */
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then(function (cached) {
      if (cached) return cached;
      return fetch(request).then(function (response) {
        if (response && response.ok) {
          var copy = response.clone();
          caches.open(CACHE_NAME).then(function (cache) { cache.put(request, copy); });
        }
        return response;
      });
    })
  );
});

self.addEventListener("message", function (event) {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});
