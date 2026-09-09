const CACHE_NAME = 'fitness-os-v2';
let configuredApiUrl = null;

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SET_API_URL') {
    configuredApiUrl = event.data.apiUrl;
  }
});

function isApiRequest(url) {
  if (configuredApiUrl) {
    try {
      const apiOrigin = new URL(configuredApiUrl).origin;
      if (url.origin === apiOrigin) return true;
    } catch {
      // invalid URL string fallback
    }
  }
  // Heuristic fallbacks for local and standard API paths
  return (
    url.port === '8000' ||
    url.pathname.startsWith('/api') ||
    url.pathname.includes('/v1/')
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll([
        '/today',
        '/workout',
        '/nutrition',
        '/progress',
        '/recovery',
        '/settings',
      ]).catch(() => {
        // Failing to cache route shells during install is acceptable
      });
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // API mutations are NEVER cached
  if (isApiRequest(url) && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(event.request.method)) {
    return; // Pass through natively to network
  }

  // API GET requests: Network-First, fallback to Cache
  if (isApiRequest(url) && event.request.method === 'GET') {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response && response.status === 200) {
            const responseClone = response.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, responseClone);
            });
          }
          return response;
        })
        .catch(async () => {
          const cachedResponse = await caches.match(event.request);
          if (cachedResponse) return cachedResponse;
          return new Response(JSON.stringify({ error: "Offline" }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' }
          });
        })
    );
    return;
  }

  // HTML page navigations: Network-First (to prevent stale UI), fallback to Cache
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response && response.status === 200) {
            const responseClone = response.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, responseClone);
            });
          }
          return response;
        })
        .catch(async () => {
          const cachedResponse = await caches.match(event.request);
          if (cachedResponse) return cachedResponse;
          return caches.match('/today');
        })
    );
    return;
  }

  // Static assets (JS, CSS, images): Cache-First
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }
      return fetch(event.request).then((response) => {
        if (!response || response.status !== 200 || response.type !== 'basic') {
          return response;
        }
        const responseClone = response.clone();
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(event.request, responseClone);
        });
        return response;
      });
    })
  );
});

