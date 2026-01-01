class NotificationManager {
  constructor() {
    this.permissoes = {
      notificacoes: false,
      serviceWorker: false
    };

    this.config = {
      minutosAntes: 30, // Notificar 30 minutos antes
      horarioSilencioso: {
        inicio: '22:00',
        fim: '08:00'
      },
      tiposNotificacao: {
        lembrete: true,
        confirmacao: true,
        atraso: true
      }
    };

    this.eventosAgendados = new Map();
    this.inicializar();
  }

  async inicializar() {
    console.log('🔔 Inicializando NotificationManager...');

    // Verificar suporte
    this.verificarSuporte();

    // Solicitar permissões
    await this.solicitarPermissoes();

    // Carregar configurações salvas
    this.carregarConfiguracoes();

    // Configurar listeners
    this.configurarListeners();

    console.log('✅ NotificationManager inicializado');
  }

  verificarSuporte() {
    this.permissoes.serviceWorker = 'serviceWorker' in navigator;
    this.permissoes.notificacoes = 'Notification' in window;

    console.log('📱 Suporte detectado:', this.permissoes);

    if (!this.permissoes.notificacoes) {
      console.warn('⚠️ Este navegador não suporta notificações');
    }

    if (!this.permissoes.serviceWorker) {
      console.warn('⚠️ Este navegador não suporta Service Workers');
    }
  }

  async solicitarPermissoes() {
    if (!this.permissoes.notificacoes) return;

    try {
      const permissao = await Notification.requestPermission();

      if (permissao === 'granted') {
        console.log('✅ Permissão de notificações concedida');
        this.mostrarNotificacaoTeste();
      } else {
        console.log('❌ Permissão de notificações negada');
        this.mostrarBannerPermissao();
      }
    } catch (error) {
      console.error('Erro ao solicitar permissões:', error);
    }
  }

  mostrarBannerPermissao() {
    // Criar banner se não existir
    if (document.getElementById('notification-banner')) return;

    const banner = document.createElement('div');
    banner.id = 'notification-banner';
    banner.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background: #1f2937;
      color: white;
      padding: 15px 20px;
      border-radius: 8px;
      box-shadow: 0 4px 12px rgba(0,0,0,0.3);
      z-index: 1000;
      max-width: 300px;
      font-family: -apple-system, BlinkMacSystemFont, sans-serif;
    `;

    banner.innerHTML = `
      <div style="display: flex; align-items: start; gap: 10px;">
        <div style="font-size: 1.5rem;">🔔</div>
        <div style="flex: 1;">
          <div style="font-weight: bold; margin-bottom: 5px;">Ativar Notificações</div>
          <div style="font-size: 0.9rem; opacity: 0.9; margin-bottom: 10px;">
            Receba lembretes dos seus eventos importantes
          </div>
          <div style="display: flex; gap: 8px;">
            <button id="btn-ativar-notificacoes" style="
              background: #3b82f6;
              color: white;
              border: none;
              padding: 6px 12px;
              border-radius: 4px;
              cursor: pointer;
              font-size: 0.9rem;
            ">Ativar</button>
            <button id="btn-fechar-banner" style="
              background: transparent;
              color: #9ca3af;
              border: 1px solid #374151;
              padding: 6px 12px;
              border-radius: 4px;
              cursor: pointer;
              font-size: 0.9rem;
            ">Agora não</button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(banner);

    // Event listeners
    document.getElementById('btn-ativar-notificacoes').onclick = async () => {
      const permissao = await Notification.requestPermission();
      if (permissao === 'granted') {
        banner.remove();
        this.mostrarNotificacaoTeste();
      }
    };

    document.getElementById('btn-fechar-banner').onclick = () => {
      banner.remove();
    };

    // Auto-remover após 10 segundos
    setTimeout(() => {
      if (banner.parentNode) {
        banner.remove();
      }
    }, 10000);
  }

  async mostrarNotificacaoTeste() {
    try {
      const notificacao = new Notification('🔔 Calendário Ativado!', {
        body: 'Você receberá notificações dos seus eventos',
        icon: '/assets/icon-192.png',
        badge: '/assets/badge-72.png',
        tag: 'teste-notificacao',
        requireInteraction: false
      });

      // Auto-fechar após 3 segundos
      setTimeout(() => notificacao.close(), 3000);

    } catch (error) {
      console.error('Erro ao mostrar notificação teste:', error);
    }
  }

  agendarNotificacaoEvento(evento) {
    if (!this.permissoes.notificacoes || Notification.permission !== 'granted') {
      console.log('⏭️ Pulando agendamento - permissões insuficientes');
      return;
    }

    const agora = new Date();
    const dataEvento = new Date(evento.date);
    const minutosAntes = this.config.minutosAntes;

    // Calcular quando notificar
    const tempoNotificacao = new Date(dataEvento.getTime() - (minutosAntes * 60 * 1000));

    // Não agendar se já passou
    if (tempoNotificacao <= agora) {
      console.log('⏭️ Pulando agendamento - evento já passou ou muito próximo');
      return;
    }

    // Verificar horário silencioso
    if (this.ehHorarioSilencioso(tempoNotificacao)) {
      console.log('⏭️ Pulando agendamento - horário silencioso');
      return;
    }

    const delay = tempoNotificacao.getTime() - agora.getTime();
    const eventoId = `notif-${evento.id}`;

    // Cancelar agendamento anterior se existir
    if (this.eventosAgendados.has(eventoId)) {
      clearTimeout(this.eventosAgendados.get(eventoId));
    }

    // Agendar nova notificação
    const timeoutId = setTimeout(() => {
      this.enviarNotificacaoEvento(evento);
    }, delay);

    this.eventosAgendados.set(eventoId, timeoutId);

    console.log(`📅 Notificação agendada para ${evento.title} em ${tempoNotificacao.toLocaleString('pt-BR')}`);
  }

  ehHorarioSilencioso(data) {
    const hora = data.getHours();
    const minuto = data.getMinutes();
    const horaAtual = hora * 60 + minuto;

    const [horaInicio, minInicio] = this.config.horarioSilencioso.inicio.split(':').map(Number);
    const [horaFim, minFim] = this.config.horarioSilencioso.fim.split(':').map(Number);

    const inicioSilencio = horaInicio * 60 + minInicio;
    const fimSilencio = horaFim * 60 + minFim;

    if (inicioSilencio < fimSilencio) {
      // Mesmo dia
      return horaAtual >= inicioSilencio && horaAtual <= fimSilencio;
    } else {
      // Cruza meia-noite
      return horaAtual >= inicioSilencio || horaAtual <= fimSilencio;
    }
  }

  async enviarNotificacaoEvento(evento) {
    try {
      const dataFormatada = new Date(evento.date).toLocaleString('pt-BR', {
        weekday: 'long',
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit'
      });

      const notificacao = new Notification(`📅 ${evento.title}`, {
        body: `${dataFormatada}\n${evento.description || 'Sem descrição'}`,
        icon: '/assets/icon-192.png',
        badge: '/assets/badge-72.png',
        tag: `evento-${evento.id}`,
        requireInteraction: true,
        silent: false,
        data: {
          eventoId: evento.id,
          url: '/calendario.html'
        }
      });

      // Registrar no backend se disponível
      this.registrarNotificacaoEnviada(evento.id, 'enviada');

      // Auto-fechar após 30 segundos se não interagirem
      setTimeout(() => {
        if (!notificacao.closed) {
          notificacao.close();
        }
      }, 30000);

      // Event listener para cliques
      notificacao.onclick = () => {
        window.focus();
        window.location.href = '/calendario.html';
        notificacao.close();
      };

      console.log(`🔔 Notificação enviada para: ${evento.title}`);

    } catch (error) {
      console.error('Erro ao enviar notificação:', error);
    }
  }

  async registrarNotificacaoEnviada(eventoId, tipo) {
    try {
      const response = await fetch('/api/notificacoes/registrar', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token') || ''}`
        },
        body: JSON.stringify({
          evento_id: eventoId,
          tipo: tipo,
          timestamp: new Date().toISOString()
        })
      });

      if (!response.ok) {
        console.warn('Não foi possível registrar notificação no backend');
      }
    } catch (error) {
      // Silenciar erro - funcionalidade não crítica
      console.debug('Erro ao registrar notificação:', error);
    }
  }

  cancelarNotificacaoEvento(eventoId) {
    const timeoutId = this.eventosAgendados.get(`notif-${eventoId}`);
    if (timeoutId) {
      clearTimeout(timeoutId);
      this.eventosAgendados.delete(`notif-${eventoId}`);
      console.log(`❌ Notificação cancelada para evento: ${eventoId}`);
    }
  }

  atualizarPreferencia(chave, valor) {
    if (chave in this.config) {
      this.config[chave] = valor;
      this.salvarConfiguracoes();

      // Re-agendar todas as notificações se mudou configuração crítica
      if (chave === 'minutosAntes' || chave === 'horarioSilencioso') {
        this.reagendarTodasNotificacoes();
      }

      console.log(`⚙️ Preferência atualizada: ${chave} =`, valor);
    }
  }

  reagendarTodasNotificacoes() {
    // Cancelar todas as notificações atuais
    this.eventosAgendados.forEach((timeoutId, eventoId) => {
      clearTimeout(timeoutId);
    });
    this.eventosAgendados.clear();

    // Re-agendar baseado nos eventos atuais
    // Isso precisa ser chamado pelo calendário principal
    if (window.calendarioApp && window.calendarioApp.eventos) {
      Object.values(window.calendarioApp.eventos).forEach(evento => {
        this.agendarNotificacaoEvento(evento);
      });
    }
  }

  testarNotificacao() {
    const eventoTeste = {
      id: 'teste-' + Date.now(),
      title: 'Teste de Notificação',
      description: 'Esta é uma notificação de teste',
      date: new Date(Date.now() + 5000).toISOString() // 5 segundos
    };

    this.agendarNotificacaoEvento(eventoTeste);
    console.log('🧪 Notificação de teste agendada para 5 segundos');
  }

  configurarListeners() {
    // Escutar mudanças de foco/visibilidade
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        console.log('👁️ Página voltou ao foco');
        // Poderia verificar notificações perdidas aqui
      }
    });

    // Escutar mensagens do Service Worker
    if (this.permissoes.serviceWorker && navigator.serviceWorker) {
      navigator.serviceWorker.addEventListener('message', event => {
        console.log('📨 Mensagem do SW:', event.data);
      });
    }
  }

  carregarConfiguracoes() {
    try {
      const saved = localStorage.getItem('notification-config');
      if (saved) {
        const configSalva = JSON.parse(saved);
        this.config = { ...this.config, ...configSalva };
        console.log('⚙️ Configurações carregadas:', this.config);
      }
    } catch (error) {
      console.error('Erro ao carregar configurações:', error);
    }
  }

  salvarConfiguracoes() {
    try {
      localStorage.setItem('notification-config', JSON.stringify(this.config));
    } catch (error) {
      console.error('Erro ao salvar configurações:', error);
    }
  }

  obterStatus() {
    return {
      permissoes: this.permissoes,
      config: this.config,
      notificacoesAgendadas: this.eventosAgendados.size,
      status: Notification.permission
    };
  }
}

// Inicializar quando DOM estiver pronto
document.addEventListener('DOMContentLoaded', () => {
  window.notificationManager = new NotificationManager();
});

// Exportar para uso em outros módulos
if (typeof module !== 'undefined' && module.exports) {
  module.exports = NotificationManager;
}
