const CACHE_NAME = 'calendario-v1.0.0';
const urlsToCache = [
  '/',
  '/index.html',
  '/calendario.html',
  '/landinpage.html',
  '/manifest.json',
  '/js/notification-manager.js',
  '/js/calendario-app.js',
  '/assets/css/landing.css',
  'https://cdn.tailwindcss.com',
  'https://cdn.jsdelivr.net/npm/chart.js'
];

// Instalação do Service Worker
self.addEventListener('install', event => {
  console.log('Service Worker: Instalando...');
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => {
        console.log('Service Worker: Cacheando arquivos...');
        return cache.addAll(urlsToCache);
      })
      .then(() => self.skipWaiting())
  );
});

// Ativação do Service Worker
self.addEventListener('activate', event => {
  console.log('Service Worker: Ativando...');
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames.map(cacheName => {
          if (cacheName !== CACHE_NAME) {
            console.log('Service Worker: Removendo cache antigo:', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Interceptação de requisições (Cache First)
self.addEventListener('fetch', event => {
  event.respondWith(
    caches.match(event.request)
      .then(response => {
        // Retorna do cache se existir
        if (response) {
          return response;
        }

        // Busca na rede se não estiver em cache
        return fetch(event.request).then(response => {
          // Não cacheia respostas não válidas ou de API
          if (!response || response.status !== 200 || response.type !== 'basic' ||
              event.request.url.includes('/api/')) {
            return response;
          }

          // Cacheia a resposta
          const responseToCache = response.clone();
          caches.open(CACHE_NAME)
            .then(cache => {
              cache.put(event.request, responseToCache);
            });

          return response;
        });
      })
      .catch(() => {
        // Fallback para página offline se for navegação
        if (event.request.mode === 'navigate') {
          return caches.match('/index.html');
        }
      })
  );
});

// Notificações push (se implementado futuramente)
self.addEventListener('push', event => {
  console.log('Push recebido:', event);

  const options = {
    body: event.data ? event.data.text() : 'Nova notificação!',
    icon: '/assets/icon-192.png',
    badge: '/assets/badge-72.png',
    vibrate: [100, 50, 100],
    data: {
      dateOfArrival: Date.now(),
      primaryKey: 1
    },
    actions: [
      {
        action: 'explore',
        title: 'Ver evento',
        icon: '/assets/icon-192.png'
      },
      {
        action: 'close',
        title: 'Fechar'
      }
    ]
  };

  event.waitUntil(
    self.registration.showNotification('Calendário de Transformação', options)
  );
});

// Cliques em notificações
self.addEventListener('notificationclick', event => {
  console.log('Notificação clicada:', event);

  event.notification.close();

  if (event.action === 'explore') {
    // Abrir a página do calendário
    event.waitUntil(
      clients.openWindow('/calendario.html')
    );
  } else {
    // Abrir página principal
    event.waitUntil(
      clients.openWindow('/index.html')
    );
  }
});

// Sincronização em background (para eventos offline)
self.addEventListener('sync', event => {
  console.log('Sincronização em background:', event.tag);

  if (event.tag === 'sync-eventos') {
    event.waitUntil(syncEventosPendentes());
  }
});

// Função para sincronizar eventos pendentes
async function syncEventosPendentes() {
  try {
    // Buscar eventos não sincronizados do IndexedDB ou localStorage
    const eventosPendentes = await obterEventosPendentes();

    for (const evento of eventosPendentes) {
      try {
        const response = await fetch('/api/eventos', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('token')}`
          },
          body: JSON.stringify(evento)
        });

        if (response.ok) {
          // Marcar como sincronizado
          await marcarEventoSincronizado(evento.id);
          console.log('Evento sincronizado:', evento.id);
        } else {
          console.error('Erro ao sincronizar evento:', evento.id, response.status);
        }
      } catch (error) {
        console.error('Erro na sincronização:', error);
      }
    }
  } catch (error) {
    console.error('Erro na sincronização em background:', error);
  }
}

// Funções auxiliares para IndexedDB/localStorage
async function obterEventosPendentes() {
  // Implementar busca de eventos pendentes
  // Por enquanto, retorna array vazio
  return [];
}

async function marcarEventoSincronizado(eventoId) {
  // Implementar marcação de sincronização
  console.log('Marcando evento como sincronizado:', eventoId);
}

// Mensagens do frontend
self.addEventListener('message', event => {
  console.log('Mensagem recebida no SW:', event.data);

  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }

  if (event.data && event.data.type === 'GET_VERSION') {
    event.ports[0].postMessage({ version: '1.0.0' });
  }
});
