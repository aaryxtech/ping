/* eslint-disable no-undef */
importScripts('https://www.gstatic.com/firebasejs/13.5.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/13.5.1/firebase-messaging-compat.js');

function readFirebaseConfigFromUrl() {
  try {
    const params = new URL(self.location.href).searchParams;
    const apiKey = params.get('apiKey') || '';
    const authDomain = params.get('authDomain') || '';
    const projectId = params.get('projectId') || '';
    const messagingSenderId = params.get('messagingSenderId') || '';
    const appId = params.get('appId') || '';
    if (!apiKey || !projectId || !messagingSenderId || !appId) {
      return null;
    }
    return { apiKey, authDomain, projectId, messagingSenderId, appId };
  } catch {
    return null;
  }
}

function normalizeChatPath(rawUrl, rawConvId) {
  if (typeof rawUrl === 'string' && /^\/chat\/[a-zA-Z0-9_-]{3,257}$/.test(rawUrl)) {
    return rawUrl;
  }
  if (typeof rawConvId === 'string' && /^[a-zA-Z0-9_-]{3,257}$/.test(rawConvId)) {
    return `/chat/${rawConvId}`;
  }
  return '/chats';
}

const firebaseConfig = readFirebaseConfigFromUrl();

if (firebaseConfig && !firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
  const messaging = firebase.messaging();

  messaging.onBackgroundMessage(async (payload) => {
    // If FCM already carried a notification block, avoid rendering a duplicate notification.
    if (payload && payload.notification) {
      return;
    }

    const data = (payload && payload.data) || {};
    const conversationId = typeof data.conversationId === 'string' ? data.conversationId : '';
    const messageId = typeof data.messageId === 'string' ? data.messageId : '';
    const targetPath = normalizeChatPath(data.url, conversationId);
    const title = typeof data.title === 'string' && data.title.trim() ? data.title.trim() : 'PING · New message';
    const body = typeof data.body === 'string' && data.body.trim() ? data.body.trim() : 'You have a new message';

    // Suppress notification if the user is actively viewing this exact conversation.
    const windowClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windowClients) {
      try {
        const clientUrl = new URL(client.url);
        if (
          client.focused &&
          client.visibilityState === 'visible' &&
          clientUrl.origin === self.location.origin &&
          clientUrl.pathname === targetPath
        ) {
          return;
        }
      } catch {
        // Ignore malformed client URLs
      }
    }

    await self.registration.showNotification(title, {
      body,
      tag: conversationId ? `ping-${conversationId}` : 'ping-message',
      renotify: true,
      data: {
        url: targetPath,
        conversationId,
        messageId,
      },
    });
  });
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const data = (event.notification && event.notification.data) || {};
  const targetPath = normalizeChatPath(data.url, data.conversationId);
  const targetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    (async () => {
      const windowClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windowClients) {
        try {
          const clientUrl = new URL(client.url);
          if (clientUrl.origin === self.location.origin && 'focus' in client) {
            await client.focus();
            if ('navigate' in client && clientUrl.pathname !== targetPath) {
              await client.navigate(targetUrl);
            }
            return;
          }
        } catch {
          // Ignore invalid client URL and continue scanning
        }
      }
      if (self.clients.openWindow) {
        await self.clients.openWindow(targetUrl);
      }
    })(),
  );
});
