const CACHE_NAME = 'url-scheduler-v2';
const urlsToCache = [
    '.',
    'index.html',
    'style.css',
    'app.js',
    'manifest.json',
    'images/icon-192x192.svg',
    'images/icon-512x512.svg'
];

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => {
                console.log('Cache abierto');
                return cache.addAll(urlsToCache);
            })
    );
});

self.addEventListener('fetch', event => {
    event.respondWith(
        caches.match(event.request)
            .then(response => {
                if (response) {
                    return response;
                }
                return fetch(event.request).then(
                    (response) => {
                        if (!response || response.status !== 200 || response.type !== 'basic') {
                            return response;
                        }
                        const responseToCache = response.clone();
                        caches.open(CACHE_NAME)
                            .then(cache => {
                                cache.put(event.request, responseToCache);
                            });
                        return response;
                    }
                );
            })
    );
});

self.addEventListener('activate', event => {
    const cacheWhitelist = [CACHE_NAME];
    event.waitUntil(
        caches.keys().then(cacheNames => {
            return Promise.all(
                cacheNames.map(cacheName => {
                    if (cacheWhitelist.indexOf(cacheName) === -1) {
                        return caches.delete(cacheName);
                    }
                })
            );
        })
    );
});

const getNextTimestampForSW = (schedule) => {
    const now = new Date();
    const [hour, minute] = schedule.time.split(':').map(Number);
    for (let i = 0; i < 14; i++) {
        const potentialDate = new Date();
        potentialDate.setDate(now.getDate() + i);
        potentialDate.setHours(hour, minute, 0, 0);
        const dayOfWeek = potentialDate.getDay();
        if (schedule.days.includes(dayOfWeek) && potentialDate > now) {
            return potentialDate.getTime();
        }
    }
    return null;
};

const rescheduleNotification = (schedule) => {
    if (!self.registration.showNotification || !self.TimestampTrigger) {
        return;
    }
    const nextTimestamp = getNextTimestampForSW(schedule);
    if (nextTimestamp) {
        self.registration.showNotification('URL Programada', {
            body: `Es hora de abrir: ${schedule.url}`,
            icon: 'images/icon-192x192.svg',
            tag: 'schedule-' + schedule.id,
            requireInteraction: true,
            data: { url: schedule.url, schedule: schedule },
            showTrigger: new self.TimestampTrigger(nextTimestamp)
        }).catch(e => console.error('Error al reprogramar la notificación:', e));
    }
};

self.addEventListener('notificationclick', event => {
    const urlToOpen = event.notification.data.url;
    const schedule = event.notification.data.schedule;
    event.notification.close();

    if (schedule) {
        rescheduleNotification(schedule);
    }

    event.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clientList => {
            for (const client of clientList) {
                if (client.url === urlToOpen && 'focus' in client) {
                    return client.focus();
                }
            }
            if (clients.openWindow) {
                return clients.openWindow(urlToOpen);
            }
        })
    );
});

self.addEventListener('notificationclose', event => {
    const schedule = event.notification.data.schedule;
    if (schedule) {
        rescheduleNotification(schedule);
    }
});