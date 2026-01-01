class CalendarioApp {
  constructor() {
    this.eventos = {};
    this.config = {
      enableBackendSync: true,
      autoBackup: true,
      theme: 'dark',
      language: 'pt-BR'
    };

    this.notificationManager = null;
    this.systemState = {
      a: 12.5, // Tempo qualificado acumulado
      delta: 0.9, // Eficiência
      lastDecision: 'consolidation',
      progressReal: 5.2
    };

    this.inicializar();
  }

  async inicializar() {
    console.log('📅 Inicializando CalendarioApp...');

    // Carregar dados salvos
    this.carregarDados();

    // Inicializar notification manager
    if (window.notificationManager) {
      this.notificationManager = window.notificationManager;
    }

    // Configurar interface
    this.configurarInterface();

    // Configurar sincronização
    this.configurarSincronizacao();

    // Renderizar calendário inicial
    this.renderizarCalendario();

    // Renderizar eventos
    this.renderizarEventos();

    // Atualizar estatísticas
    this.atualizarEstatisticas();

    console.log('✅ CalendarioApp inicializado');
  }

  configurarInterface() {
    // Configurar botões principais
    this.configurarBotoes();

    // Configurar formulários
    this.configurarFormularios();

    // Configurar tema
    this.aplicarTema();

    // Configurar navegação do calendário
    this.configurarNavegacao();
  }

  configurarBotoes() {
    // Botão adicionar evento
    const btnAdicionar = document.getElementById('btn-adicionar-evento');
    if (btnAdicionar) {
      btnAdicionar.addEventListener('click', () => this.mostrarFormularioEvento());
    }

    // Botão salvar evento
    const btnSalvar = document.getElementById('btn-salvar-evento');
    if (btnSalvar) {
      btnSalvar.addEventListener('click', () => this.salvarEvento());
    }

    // Botão cancelar
    const btnCancelar = document.getElementById('btn-cancelar-evento');
    if (btnCancelar) {
      btnCancelar.addEventListener('click', () => this.ocultarFormularioEvento());
    }

    // Botão limpar formulário
    const btnLimpar = document.getElementById('btn-limpar-formulario');
    if (btnLimpar) {
      btnLimpar.addEventListener('click', () => this.limparFormulario());
    }

    // Botão exportar dados
    const btnExportar = document.getElementById('btn-exportar-dados');
    if (btnExportar) {
      btnExportar.addEventListener('click', () => this.exportarDados());
    }

    // Botão importar dados
    const btnImportar = document.getElementById('btn-importar-dados');
    if (btnImportar) {
      btnImportar.addEventListener('change', (e) => this.importarDados(e.target.files[0]));
    }
  }

  configurarFormularios() {
    // Formulário de evento
    const formEvento = document.getElementById('form-evento');
    if (formEvento) {
      formEvento.addEventListener('submit', (e) => {
        e.preventDefault();
        this.salvarEvento();
      });
    }

    // Atualizar impacto em tempo real
    const sliderImpacto = document.getElementById('impacto-slider');
    if (sliderImpacto) {
      sliderImpacto.addEventListener('input', () => this.atualizarImpactoDisplay());
    }

    // Atualizar descrição do tipo
    const selectTipo = document.getElementById('tipo-evento');
    if (selectTipo) {
      selectTipo.addEventListener('change', () => this.atualizarDescricaoTipo());
    }
  }

  configurarNavegacao() {
    const btnAnterior = document.getElementById('btn-mes-anterior');
    const btnProximo = document.getElementById('btn-mes-proximo');

    if (btnAnterior) {
      btnAnterior.addEventListener('click', () => this.navegarMes(-1));
    }

    if (btnProximo) {
      btnProximo.addEventListener('click', () => this.navegarMes(1));
    }
  }

  configurarSincronizacao() {
    // Sincronização com backend
    if (this.config.enableBackendSync) {
      this.iniciarSincronizacaoBackend();
    }

    // Sincronização entre abas
    this.configurarBroadcastChannel();
  }

  configurarBroadcastChannel() {
    this.broadcastChannel = new BroadcastChannel('calendario-sync');

    this.broadcastChannel.onmessage = (event) => {
      const { type, data } = event.data;

      switch (type) {
        case 'evento-adicionado':
          this.eventos[data.id] = data;
          this.renderizarCalendario();
          this.renderizarEventos();
          break;

        case 'evento-atualizado':
          this.eventos[data.id] = data;
          this.renderizarCalendario();
          this.renderizarEventos();
          break;

        case 'evento-removido':
          delete this.eventos[data.id];
          this.renderizarCalendario();
          this.renderizarEventos();
          break;

        case 'system-state-atualizado':
          this.systemState = { ...this.systemState, ...data };
          this.atualizarInterfaceSistema();
          break;
      }
    };
  }

  async iniciarSincronizacaoBackend() {
    try {
      // Buscar eventos do backend
      const response = await fetch('/api/eventos', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token') || ''}`
        }
      });

      if (response.ok) {
        const eventosBackend = await response.json();
        this.sincronizarEventosBackend(eventosBackend);
      }
    } catch (error) {
      console.warn('Erro na sincronização com backend:', error);
    }

    // Sincronizar a cada 5 minutos
    setInterval(() => this.sincronizarComBackend(), 5 * 60 * 1000);
  }

  sincronizarEventosBackend(eventosBackend) {
    // Mesclar eventos locais com do backend
    eventosBackend.forEach(evento => {
      if (!this.eventos[evento.id] || this.eventos[evento.id].updatedAt < evento.updatedAt) {
        this.eventos[evento.id] = evento;
      }
    });

    this.salvarDados();
    this.renderizarCalendario();
    this.renderizarEventos();
  }

  async sincronizarComBackend() {
    if (!this.config.enableBackendSync) return;

    try {
      // Enviar eventos locais não sincronizados
      const eventosNaoSincronizados = Object.values(this.eventos).filter(e => !e.sync);

      for (const evento of eventosNaoSincronizados) {
        const response = await fetch('/api/eventos', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('token') || ''}`
          },
          body: JSON.stringify(evento)
        });

        if (response.ok) {
          evento.sync = true;
          evento.updatedAt = new Date().toISOString();
        }
      }

      this.salvarDados();
    } catch (error) {
      console.warn('Erro na sincronização:', error);
    }
  }

  renderizarCalendario() {
    const calendarioGrid = document.getElementById('calendario-grid');
    if (!calendarioGrid) return;

    const hoje = new Date();
    const mesAtual = hoje.getMonth();
    const anoAtual = hoje.getFullYear();

    // Limpar grid
    calendarioGrid.innerHTML = '';

    // Cabeçalhos dos dias
    const diasSemana = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    diasSemana.forEach(dia => {
      const header = document.createElement('div');
      header.className = 'dia-header';
      header.textContent = dia;
      calendarioGrid.appendChild(header);
    });

    // Calcular primeiro dia do mês
    const primeiroDia = new Date(anoAtual, mesAtual, 1);
    const ultimoDia = new Date(anoAtual, mesAtual + 1, 0);

    // Dias vazios no início
    for (let i = 0; i < primeiroDia.getDay(); i++) {
      const diaVazio = document.createElement('div');
      diaVazio.className = 'dia-vazio';
      calendarioGrid.appendChild(diaVazio);
    }

    // Dias do mês
    for (let dia = 1; dia <= ultimoDia.getDate(); dia++) {
      const diaElement = document.createElement('div');
      diaElement.className = 'dia-calendario';

      // Verificar se é hoje
      if (dia === hoje.getDate() && mesAtual === hoje.getMonth() && anoAtual === hoje.getFullYear()) {
        diaElement.classList.add('dia-hoje');
      }

      diaElement.innerHTML = `
        <div class="dia-numero">${dia}</div>
        <div class="eventos-dia" id="eventos-${anoAtual}-${String(mesAtual + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}"></div>
      `;

      diaElement.addEventListener('click', () => this.mostrarDia(dia));

      calendarioGrid.appendChild(diaElement);
    }

    // Renderizar eventos nos dias
    this.renderizarEventosNosDias();
  }

  renderizarEventosNosDias() {
    // Limpar eventos anteriores
    document.querySelectorAll('.evento-item').forEach(el => el.remove());

    Object.values(this.eventos).forEach(evento => {
      const dataEvento = new Date(evento.date);
      const diaId = `eventos-${dataEvento.getFullYear()}-${String(dataEvento.getMonth() + 1).padStart(2, '0')}-${String(dataEvento.getDate()).padStart(2, '0')}`;

      const containerDia = document.getElementById(diaId);
      if (containerDia) {
        const eventoElement = document.createElement('div');
        eventoElement.className = `evento-item evento-${evento.type}`;
        eventoElement.textContent = evento.title.substring(0, 10) + (evento.title.length > 10 ? '...' : '');
        eventoElement.addEventListener('click', (e) => {
          e.stopPropagation();
          this.mostrarDetalhesEvento(evento);
        });

        containerDia.appendChild(eventoElement);
      }
    });
  }

  renderizarEventos() {
    const listaEventos = document.getElementById('lista-eventos');
    if (!listaEventos) return;

    listaEventos.innerHTML = '';

    if (Object.keys(this.eventos).length === 0) {
      listaEventos.innerHTML = `
        <div class="sem-eventos">
          <div class="icone-sem-eventos">📅</div>
          <p>Nenhum evento cadastrado</p>
          <button onclick="calendarioApp.mostrarFormularioEvento()" class="btn-adicionar-primeiro">
            Adicionar primeiro evento
          </button>
        </div>
      `;
      return;
    }

    // Ordenar eventos por data
    const eventosOrdenados = Object.values(this.eventos).sort((a, b) =>
      new Date(a.date) - new Date(b.date)
    );

    eventosOrdenados.forEach(evento => {
      const eventoElement = document.createElement('div');
      eventoElement.className = `evento-lista-item evento-${evento.type}`;

      const dataFormatada = new Date(evento.date).toLocaleDateString('pt-BR');

      eventoElement.innerHTML = `
        <div class="evento-info">
          <div class="evento-titulo">${evento.title}</div>
          <div class="evento-data">${dataFormatada}</div>
          <div class="evento-tipo">${this.getNomeTipo(evento.type)}</div>
        </div>
        <div class="evento-acoes">
          <button onclick="calendarioApp.editarEvento('${evento.id}')" class="btn-editar">✏️</button>
          <button onclick="calendarioApp.removerEvento('${evento.id}')" class="btn-remover">🗑️</button>
        </div>
      `;

      eventoElement.addEventListener('click', () => this.mostrarDetalhesEvento(evento));

      listaEventos.appendChild(eventoElement);
    });
  }

  getNomeTipo(tipo) {
    const tipos = {
      expansion: '🚀 Expansão',
      consolidation: '🔄 Consolidação',
      neutral: '⚖️ Neutro'
    };
    return tipos[tipo] || tipo;
  }

  mostrarFormularioEvento(eventoExistente = null) {
    const modal = document.getElementById('modal-evento');
    if (!modal) return;

    const form = document.getElementById('form-evento');
    if (!form) return;

    // Preencher formulário se editando
    if (eventoExistente) {
      document.getElementById('titulo-evento').value = eventoExistente.title;
      document.getElementById('data-evento').value = eventoExistente.date.split('T')[0];
      document.getElementById('hora-evento').value = eventoExistente.date.split('T')[1] || '09:00';
      document.getElementById('tipo-evento').value = eventoExistente.type;
      document.getElementById('duracao-evento').value = eventoExistente.duration || 60;
      document.getElementById('impacto-slider').value = eventoExistente.impact || 0;
      document.getElementById('descricao-evento').value = eventoExistente.description || '';

      this.eventoEditando = eventoExistente;
    } else {
      this.limparFormulario();
      this.eventoEditando = null;
    }

    this.atualizarImpactoDisplay();
    this.atualizarDescricaoTipo();

    modal.style.display = 'flex';
  }

  ocultarFormularioEvento() {
    const modal = document.getElementById('modal-evento');
    if (modal) {
      modal.style.display = 'none';
    }
    this.eventoEditando = null;
  }

  limparFormulario() {
    const form = document.getElementById('form-evento');
    if (form) {
      form.reset();
    }

    // Definir data padrão para hoje
    const hoje = new Date().toISOString().split('T')[0];
    const inputData = document.getElementById('data-evento');
    if (inputData) {
      inputData.value = hoje;
    }

    this.atualizarImpactoDisplay();
    this.atualizarDescricaoTipo();
  }

  atualizarImpactoDisplay() {
    const slider = document.getElementById('impacto-slider');
    const display = document.getElementById('impacto-display');

    if (slider && display) {
      const valor = parseFloat(slider.value);
      display.textContent = valor.toFixed(1);

      // Mudar cor baseado no valor
      if (valor > 0) {
        display.style.color = '#10b981';
      } else if (valor < 0) {
        display.style.color = '#ef4444';
      } else {
        display.style.color = '#6b7280';
      }
    }
  }

  atualizarDescricaoTipo() {
    const select = document.getElementById('tipo-evento');
    const descricao = document.getElementById('tipo-descricao');

    if (select && descricao) {
      const tipo = select.value;
      const descricoes = {
        expansion: 'Eventos que aumentam suas habilidades e conhecimentos',
        consolidation: 'Eventos que consolidam e integram conhecimentos existentes',
        neutral: 'Eventos de manutenção ou equilíbrio'
      };

      descricao.textContent = descricoes[tipo] || '';
    }
  }

  salvarEvento() {
    const titulo = document.getElementById('titulo-evento').value.trim();
    const data = document.getElementById('data-evento').value;
    const hora = document.getElementById('hora-evento').value;
    const tipo = document.getElementById('tipo-evento').value;
    const duracao = parseInt(document.getElementById('duracao-evento').value) || 60;
    const impacto = parseFloat(document.getElementById('impacto-slider').value) || 0;
    const descricao = document.getElementById('descricao-evento').value.trim();

    if (!titulo || !data) {
      alert('Preencha pelo menos título e data do evento');
      return;
    }

    const dataHora = `${data}T${hora || '09:00'}`;

    const evento = {
      id: this.eventoEditando ? this.eventoEditando.id : 'evt_' + Date.now(),
      title: titulo,
      date: dataHora,
      type: tipo,
      duration: duracao,
      impact: impacto,
      description: descricao,
      createdAt: this.eventoEditando ? this.eventoEditando.createdAt : new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      sync: false
    };

    // Salvar evento
    this.eventos[evento.id] = evento;

    // Agendar notificação
    if (this.notificationManager) {
      this.notificationManager.agendarNotificacaoEvento(evento);
    }

    // Sincronizar com outras abas
    this.broadcastChannel.postMessage({
      type: this.eventoEditando ? 'evento-atualizado' : 'evento-adicionado',
      data: evento
    });

    // Salvar dados
    this.salvarDados();

    // Atualizar interface
    this.renderizarCalendario();
    this.renderizarEventos();
    this.atualizarEstatisticas();

    // Fechar modal
    this.ocultarFormularioEvento();

    console.log(`✅ Evento ${this.eventoEditando ? 'atualizado' : 'criado'}:`, evento.title);
  }

  editarEvento(eventoId) {
    const evento = this.eventos[eventoId];
    if (evento) {
      this.mostrarFormularioEvento(evento);
    }
  }

  removerEvento(eventoId) {
    if (confirm('Tem certeza que deseja remover este evento?')) {
      // Cancelar notificação
      if (this.notificationManager) {
        this.notificationManager.cancelarNotificacaoEvento(eventoId);
      }

      // Remover evento
      delete this.eventos[eventoId];

      // Sincronizar com outras abas
      this.broadcastChannel.postMessage({
        type: 'evento-removido',
        data: { id: eventoId }
      });

      // Salvar dados
      this.salvarDados();

      // Atualizar interface
      this.renderizarCalendario();
      this.renderizarEventos();
      this.atualizarEstatisticas();

      console.log('🗑️ Evento removido:', eventoId);
    }
  }

  mostrarDetalhesEvento(evento) {
    // Implementar modal de detalhes
    console.log('📋 Mostrando detalhes do evento:', evento);
  }

  navegarMes(direcao) {
    // Implementar navegação entre meses
    console.log('📅 Navegando mês:', direcao);
  }

  mostrarDia(dia) {
    // Implementar visualização do dia
    console.log('📆 Mostrando dia:', dia);
  }

  atualizarEstatisticas() {
    const stats = this.calcularEstatisticas();

    // Atualizar elementos da interface
    const elementos = {
      'total-eventos': stats.totalEventos,
      'eventos-expansion': stats.expansion,
      'eventos-consolidation': stats.consolidation,
      'eventos-neutral': stats.neutral,
      'proximo-evento': stats.proximoEvento
    };

    Object.entries(elementos).forEach(([id, valor]) => {
      const elemento = document.getElementById(id);
      if (elemento) {
        elemento.textContent = valor;
      }
    });
  }

  calcularEstatisticas() {
    const eventos = Object.values(this.eventos);
    const agora = new Date();

    const stats = {
      totalEventos: eventos.length,
      expansion: eventos.filter(e => e.type === 'expansion').length,
      consolidation: eventos.filter(e => e.type === 'consolidation').length,
      neutral: eventos.filter(e => e.type === 'neutral').length,
      proximoEvento: 'Nenhum'
    };

    // Encontrar próximo evento
    const eventosFuturos = eventos
      .filter(e => new Date(e.date) > agora)
      .sort((a, b) => new Date(a.date) - new Date(b.date));

    if (eventosFuturos.length > 0) {
      const proximo = eventosFuturos[0];
      const dataFormatada = new Date(proximo.date).toLocaleDateString('pt-BR');
      stats.proximoEvento = `${proximo.title} (${dataFormatada})`;
    }

    return stats;
  }

  obterEstatisticas() {
    return {
      ...this.calcularEstatisticas(),
      systemState: this.systemState,
      config: this.config
    };
  }

  aplicarTema() {
    const body = document.body;
    body.className = `tema-${this.config.theme}`;
  }

  exportarDados() {
    const dados = {
      eventos: this.eventos,
      systemState: this.systemState,
      config: this.config,
      exportadoEm: new Date().toISOString()
    };

    const blob = new Blob([JSON.stringify(dados, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = `calendario-backup-${new Date().toISOString().split('T')[0]}.json`;
    a.click();

    URL.revokeObjectURL(url);

    console.log('📤 Dados exportados');
  }

  importarDados(arquivo) {
    if (!arquivo) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const dados = JSON.parse(e.target.result);

        if (confirm('Isso substituirá todos os dados atuais. Continuar?')) {
          this.eventos = dados.eventos || {};
          this.systemState = { ...this.systemState, ...dados.systemState };
          this.config = { ...this.config, ...dados.config };

          this.salvarDados();
          this.renderizarCalendario();
          this.renderizarEventos();
          this.atualizarEstatisticas();

          console.log('📥 Dados importados');
        }
      } catch (error) {
        alert('Erro ao importar arquivo: ' + error.message);
      }
    };

    reader.readAsText(arquivo);
  }

  carregarDados() {
    try {
      const eventosSalvos = localStorage.getItem('calendario-eventos');
      const configSalva = localStorage.getItem('calendario-config');
      const systemStateSalvo = localStorage.getItem('calendario-system-state');

      if (eventosSalvos) {
        this.eventos = JSON.parse(eventosSalvos);
      }

      if (configSalva) {
        this.config = { ...this.config, ...JSON.parse(configSalva) };
      }

      if (systemStateSalvo) {
        this.systemState = { ...this.systemState, ...JSON.parse(systemStateSalvo) };
      }

      console.log('💾 Dados carregados:', Object.keys(this.eventos).length, 'eventos');
    } catch (error) {
      console.error('Erro ao carregar dados:', error);
    }
  }

  salvarDados() {
    try {
      localStorage.setItem('calendario-eventos', JSON.stringify(this.eventos));
      localStorage.setItem('calendario-config', JSON.stringify(this.config));
      localStorage.setItem('calendario-system-state', JSON.stringify(this.systemState));
    } catch (error) {
      console.error('Erro ao salvar dados:', error);
    }
  }

  atualizarInterfaceSistema() {
    // Atualizar elementos do sistema na interface
    const elementos = {
      'system-a': this.systemState.a.toFixed(2),
      'system-delta': this.systemState.delta.toFixed(2),
      'system-decision': this.systemState.lastDecision,
      'system-progress': this.systemState.progressReal.toFixed(2)
    };

    Object.entries(elementos).forEach(([id, valor]) => {
      const elemento = document.getElementById(id);
      if (elemento) {
        elemento.textContent = valor;
      }
    });
  }
}

// Inicializar quando DOM estiver pronto
document.addEventListener('DOMContentLoaded', () => {
  window.calendarioApp = new CalendarioApp();
});

// Exportar para uso em outros módulos
if (typeof module !== 'undefined' && module.exports) {
  module.exports = CalendarioApp;
}
