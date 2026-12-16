import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import Sidebar from '../../components/Sidebar';
import ThemeToggle from '../../components/ThemeToggle';
import { useAuth } from '../../context/AuthContext';
import { useFeedback } from '../../context/FeedbackContext';
import api from '../../services/api';
import { downloadBlob } from '../../utils/downloadFile';
import { getApiErrorMessage } from '../../utils/getApiErrorMessage';
import { getSetorLabel } from '../../utils/unidades';
import './styles.css';

const VisualizarPlano = () => {
  const { uuid } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [plano, setPlano] = useState(null);
  const [planoAcao, setPlanoAcao] = useState(null);
  const [monitoramentos, setMonitoramentos] = useState([]);
  const [historico, setHistorico] = useState([]);
  const [comentariosPlano, setComentariosPlano] = useState([]);
  const [novoComentarioPlano, setNovoComentarioPlano] = useState('');
  const [editandoComentarioPlanoId, setEditandoComentarioPlanoId] = useState(null);
  const [textoEdicaoPlano, setTextoEdicaoPlano] = useState('');
  const [comentariosMonitoramento, setComentariosMonitoramento] = useState({});
  const [novoComentarioMonitoramento, setNovoComentarioMonitoramento] = useState({});
  const [editandoComentarioMonitoramento, setEditandoComentarioMonitoramento] = useState(null);
  const [textoEdicaoMonitoramento, setTextoEdicaoMonitoramento] = useState('');
  const [usuariosSetor, setUsuariosSetor] = useState([]);
  const [consultaMencaoPlano, setConsultaMencaoPlano] = useState('');
  const [mencionadosPlano, setMencionadosPlano] = useState([]);
  const [consultaMencaoEdicaoPlano, setConsultaMencaoEdicaoPlano] = useState('');
  const [mencionadosEdicaoPlano, setMencionadosEdicaoPlano] = useState([]);
  const [consultasMencaoMonitoramento, setConsultasMencaoMonitoramento] = useState({});
  const [mencionadosMonitoramento, setMencionadosMonitoramento] = useState({});
  const [consultaMencaoEdicaoMonitoramento, setConsultaMencaoEdicaoMonitoramento] = useState('');
  const [mencionadosEdicaoMonitoramento, setMencionadosEdicaoMonitoramento] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState('');
  const [showMonitoramentoForm, setShowMonitoramentoForm] = useState(false);
  const [savingMonitoramento, setSavingMonitoramento] = useState(false);
  const [editingMonitoramentoId, setEditingMonitoramentoId] = useState(null);
  const [monitoramentoErrors, setMonitoramentoErrors] = useState({});
  const [monitoramentoForm, setMonitoramentoForm] = useState({
    resultados: '',
    acoes_futuras: '',
    analise_critica: '',
    avancou_tratamento: false,
  });
  const { showFeedback } = useFeedback();

  const { user } = useAuth();
  const safeUser = user || {};
  const userSetoresIds = safeUser.setores?.map(s => s.id) || [];

  useEffect(() => {
    async function loadData() {
      try {
        const [planoRes, acoesRes, monitoramentosRes, historicoRes] = await Promise.all([
          api.get(`/riscos/planos/${uuid}/`),
          api.get(`/riscos/acoes/?risco=${uuid}`),
          api.get(`/riscos/monitoramentos/?risco=${uuid}`),
          api.get(`/riscos/planos/${uuid}/historico/`),
        ]);

        setPlano(planoRes.data);
        const acoes = acoesRes.data.results || acoesRes.data;
        if (acoes.length > 0) setPlanoAcao(acoes[0]);
        const monitoramentosCarregados = monitoramentosRes.data.results || monitoramentosRes.data;
        setMonitoramentos(monitoramentosCarregados);
        setHistorico(historicoRes.data);
      } catch (err) {
        console.error('Erro ao carregar plano:', err);
        setError('Não foi possível carregar as informações do plano de risco.');
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [uuid]);

  useEffect(() => {
    async function carregarComentariosPlano() {
      try {
        const res = await api.get(`/riscos/comentarios-plano/?plano=${uuid}`);
        setComentariosPlano(res.data.results || res.data);
      } catch (err) {
        console.error('Erro ao carregar comentários do plano:', err);
        setComentariosPlano([]);
      }
    }
    if (uuid) carregarComentariosPlano();
  }, [uuid]);

  useEffect(() => {
    if (!plano?.setor) return;
    api.get(`/usuarios/gestores/do-setor/?setor=${plano.setor}`)
      .then((res) => setUsuariosSetor(res.data))
      .catch((err) => console.error('Erro ao carregar usuários para menções:', err));
  }, [plano?.setor]);

  useEffect(() => {
    async function carregarComentariosMonitoramentos() {
      if (!monitoramentos.length) {
        setComentariosMonitoramento({});
        return;
      }
      const resultados = await Promise.all(
        monitoramentos.map(m => api.get(`/riscos/comentarios-monitoramento/?monitoramento=${m.id}`))
      );
      setComentariosMonitoramento(Object.fromEntries(
        monitoramentos.map((m, index) => [m.id, resultados[index].data.results || resultados[index].data])
      ));
    }
    carregarComentariosMonitoramentos().catch((err) => {
      console.error('Erro ao carregar comentários dos monitoramentos:', err);
    });
  }, [monitoramentos]);

  useEffect(() => {
    if (!loading && ['#monitoramento', '#comentarios'].includes(location.hash)) {
      document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [loading, location.hash]);

  const canEdit = plano && userSetoresIds.includes(plano.setor);
  const canComment = Boolean(canEdit || safeUser.is_superuser);

  const getRiskColorClass = (nivel) => {
    if (nivel >= 20) return 'risk-extremo';
    if (nivel >= 12) return 'risk-alto';
    if (nivel >= 4) return 'risk-moderado';
    return 'risk-baixo';
  };

  const getRiskLabel = (nivel) => {
    if (nivel >= 20) return 'EXTREMO';
    if (nivel >= 12) return 'ALTO';
    if (nivel >= 4) return 'MODERADO';
    return 'BAIXO';
  };

  const getStatusClass = (s) => {
    const n = (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, '-');
    if (n === 'concluida') return 'concluida';
    if (n === 'em-andamento') return 'em-andamento';
    if (n === 'nao-iniciada') return 'nao-iniciada';
    if (n === 'atrasada') return 'atrasada';
    return 'status-default';
  };

  const formatarDataMonitoramento = (data) => (
    data ? new Date(`${data}T00:00:00`).toLocaleDateString('pt-BR') : 'Data indisponível'
  );

  const formatarDataHora = (data) => (
    data ? new Date(data).toLocaleString('pt-BR') : 'Data indisponível'
  );

  const getIniciais = (nome) => {
    if (!nome) return 'GU';
    const partes = String(nome).trim().split(/\s+/).filter(Boolean);
    if (partes.length >= 2) return `${partes[0][0]}${partes[partes.length - 1][0]}`.toUpperCase();
    return nome[0].toUpperCase();
  };

  const atualizarConsultaMencao = (texto, definirConsulta) => {
    const indice = texto.lastIndexOf('@');
    if (indice === -1) {
      definirConsulta('');
      return;
    }
    definirConsulta(texto.slice(indice + 1).trim());
  };

  const usuariosSugeridos = (consulta) => {
    const normalizada = consulta.toLowerCase();
    if (!normalizada) return usuariosSetor.slice(0, 8);
    return usuariosSetor
      .filter(usuario => usuario.nome.toLowerCase().includes(normalizada))
      .slice(0, 8);
  };

  const selecionarUsuarioPlano = (usuario) => {
    setNovoComentarioPlano((texto) => {
      const indice = texto.lastIndexOf('@');
      return indice >= 0 ? `${texto.slice(0, indice)}@${usuario.nome} ` : texto;
    });
    setMencionadosPlano((ids) => ids.includes(usuario.id) ? ids : [...ids, usuario.id]);
    setConsultaMencaoPlano('');
  };

  const selecionarUsuarioEdicaoPlano = (usuario) => {
    setTextoEdicaoPlano((texto) => {
      const indice = texto.lastIndexOf('@');
      return indice >= 0 ? `${texto.slice(0, indice)}@${usuario.nome} ` : texto;
    });
    setMencionadosEdicaoPlano((ids) => ids.includes(usuario.id) ? ids : [...ids, usuario.id]);
    setConsultaMencaoEdicaoPlano('');
  };

  const selecionarUsuarioMonitoramento = (monitoramentoId, usuario) => {
    setNovoComentarioMonitoramento((state) => {
      const texto = state[monitoramentoId] || '';
      const indice = texto.lastIndexOf('@');
      return {
        ...state,
        [monitoramentoId]: indice >= 0 ? `${texto.slice(0, indice)}@${usuario.nome} ` : texto,
      };
    });
    setMencionadosMonitoramento((state) => ({
      ...state,
      [monitoramentoId]: (state[monitoramentoId] || []).includes(usuario.id)
        ? state[monitoramentoId]
        : [...(state[monitoramentoId] || []), usuario.id],
    }));
    setConsultasMencaoMonitoramento((state) => ({ ...state, [monitoramentoId]: '' }));
  };

  const selecionarUsuarioEdicaoMonitoramento = (usuario) => {
    setTextoEdicaoMonitoramento((texto) => {
      const indice = texto.lastIndexOf('@');
      return indice >= 0 ? `${texto.slice(0, indice)}@${usuario.nome} ` : texto;
    });
    setMencionadosEdicaoMonitoramento((ids) => ids.includes(usuario.id) ? ids : [...ids, usuario.id]);
    setConsultaMencaoEdicaoMonitoramento('');
  };

  async function baixarArquivo(tipo) {
    setExporting(tipo);
    try {
      const extension = tipo === 'pdf' ? 'pdf' : 'xlsx';
      const response = await api.get(`/riscos/planos/${uuid}/exportar-${tipo}/`, { responseType: 'blob' });
      downloadBlob(response.data, `plano-risco-${uuid}.${extension}`);
      showFeedback({ type: 'success', title: 'Arquivo gerado', message: `O arquivo em ${tipo.toUpperCase()} foi preparado.` });
    } catch (err) {
      console.error(`Erro ao exportar ${tipo}:`, err);
      showFeedback({ type: 'error', title: 'Download não concluído', message: getApiErrorMessage(err, 'exportacao') });
    } finally {
      setExporting('');
    }
  }

  async function salvarMonitoramento(e) {
    e.preventDefault();
    const novosErros = {};
    if (!String(monitoramentoForm.resultados).trim()) {
      novosErros.resultados = 'Descreva os resultados observados.';
    }
    if (!String(monitoramentoForm.acoes_futuras).trim()) {
      novosErros.acoes_futuras = 'Descreva as ações futuras.';
    }
    if (!String(monitoramentoForm.analise_critica).trim()) {
      novosErros.analise_critica = 'Preencha a análise crítica.';
    }
    setMonitoramentoErrors(novosErros);
    const mensagens = Object.values(novosErros);
    if (mensagens.length) {
      showFeedback({
        type: 'warning',
        title: 'Preencha os campos obrigatórios',
        message: mensagens.join(' '),
      });
      return;
    }

    setSavingMonitoramento(true);
    try {
      const res = editingMonitoramentoId
        ? await api.patch(`/riscos/monitoramentos/${editingMonitoramentoId}/`, monitoramentoForm)
        : await api.post('/riscos/monitoramentos/', {
          ...monitoramentoForm,
          risco: plano.uuid,
        });
      if (editingMonitoramentoId) {
        setMonitoramentos(prev => prev.map(item => item.id === res.data.id ? res.data : item));
      } else {
        setMonitoramentos(prev => [res.data, ...prev]);
      }
      setMonitoramentoForm({
        resultados: '',
        acoes_futuras: '',
        analise_critica: '',
        avancou_tratamento: false,
      });
      setMonitoramentoErrors({});
      setEditingMonitoramentoId(null);
      setShowMonitoramentoForm(false);
      showFeedback({
        type: 'success',
        title: editingMonitoramentoId ? 'Monitoramento atualizado' : 'Monitoramento registrado',
        message: editingMonitoramentoId
          ? 'As alterações no acompanhamento foram salvas.'
          : 'O acompanhamento foi salvo com sucesso.',
      });
    } catch (err) {
      showFeedback({ type: 'error', title: 'Erro ao salvar', message: getApiErrorMessage(err, 'monitoramento') });
    } finally {
      setSavingMonitoramento(false);
    }
  }

  function iniciarEdicaoMonitoramento(monitoramento) {
    setMonitoramentoForm({
      resultados: monitoramento.resultados,
      acoes_futuras: monitoramento.acoes_futuras,
      analise_critica: monitoramento.analise_critica,
      avancou_tratamento: monitoramento.avancou_tratamento,
    });
    setMonitoramentoErrors({});
    setEditingMonitoramentoId(monitoramento.id);
    setShowMonitoramentoForm(true);
  }

  function cancelarEdicaoMonitoramento() {
    setShowMonitoramentoForm(false);
    setEditingMonitoramentoId(null);
    setMonitoramentoErrors({});
    setMonitoramentoForm({
      resultados: '',
      acoes_futuras: '',
      analise_critica: '',
      avancou_tratamento: false,
    });
  }

  async function adicionarComentarioPlano(e) {
    e.preventDefault();
    const texto = novoComentarioPlano.trim();
    if (!texto) return;
    try {
      const res = await api.post('/riscos/comentarios-plano/', {
        plano: plano.uuid,
        comentario: texto,
        mencionados: mencionadosPlano,
      });
      setComentariosPlano(prev => [...prev, res.data]);
      setNovoComentarioPlano('');
      setMencionadosPlano([]);
      showFeedback({ type: 'success', title: 'Comentário publicado', message: 'Seu comentário foi adicionado ao plano.' });
    } catch (err) {
      showFeedback({ type: 'error', title: 'Não foi possível comentar', message: getApiErrorMessage(err, 'comentario') });
    }
  }

  async function salvarEdicaoComentarioPlano(e) {
    e.preventDefault();
    const texto = textoEdicaoPlano.trim();
    if (!texto) return;
    const mencionadosDoTexto = usuariosSetor
      .filter((usuario) => texto.includes(`@${usuario.nome}`))
      .map((usuario) => usuario.id);
    try {
      const res = await api.patch(`/riscos/comentarios-plano/${editandoComentarioPlanoId}/`, {
        comentario: texto,
        mencionados: mencionadosDoTexto,
      });
      setComentariosPlano(prev => prev.map(item => item.id === res.data.id ? res.data : item));
      setEditandoComentarioPlanoId(null);
      setTextoEdicaoPlano('');
      setConsultaMencaoEdicaoPlano('');
      setMencionadosEdicaoPlano([]);
    } catch (err) {
      showFeedback({ type: 'error', title: 'Não foi possível editar', message: getApiErrorMessage(err, 'comentario') });
    }
  }

  async function adicionarComentarioMonitoramento(e, monitoramentoId) {
    e.preventDefault();
    const texto = String(novoComentarioMonitoramento[monitoramentoId] || '').trim();
    if (!texto) return;
    try {
      const res = await api.post('/riscos/comentarios-monitoramento/', {
        monitoramento: monitoramentoId,
        comentario: texto,
        mencionados: mencionadosMonitoramento[monitoramentoId] || [],
      });
      setComentariosMonitoramento(prev => ({
        ...prev,
        [monitoramentoId]: [...(prev[monitoramentoId] || []), res.data],
      }));
      setNovoComentarioMonitoramento(prev => ({ ...prev, [monitoramentoId]: '' }));
      setMencionadosMonitoramento(prev => ({ ...prev, [monitoramentoId]: [] }));
    } catch (err) {
      showFeedback({ type: 'error', title: 'Não foi possível comentar', message: getApiErrorMessage(err, 'comentario') });
    }
  }

  async function salvarEdicaoComentarioMonitoramento(e) {
    e.preventDefault();
    const texto = textoEdicaoMonitoramento.trim();
    if (!texto || !editandoComentarioMonitoramento) return;
    const mencionadosDoTexto = usuariosSetor
      .filter((usuario) => texto.includes(`@${usuario.nome}`))
      .map((usuario) => usuario.id);
    try {
      const res = await api.patch(
        `/riscos/comentarios-monitoramento/${editandoComentarioMonitoramento.id}/`,
        {
          comentario: texto,
          mencionados: mencionadosDoTexto,
        }
      );
      setComentariosMonitoramento(prev => ({
        ...prev,
        [editandoComentarioMonitoramento.monitoramento]: (prev[editandoComentarioMonitoramento.monitoramento] || [])
          .map(item => item.id === res.data.id ? res.data : item),
      }));
      setEditandoComentarioMonitoramento(null);
      setTextoEdicaoMonitoramento('');
      setConsultaMencaoEdicaoMonitoramento('');
      setMencionadosEdicaoMonitoramento([]);
    } catch (err) {
      showFeedback({ type: 'error', title: 'Não foi possível editar', message: getApiErrorMessage(err, 'comentario') });
    }
  }

  if (loading) {
    return (
      <div className="dashboard-container">
        <Sidebar />
        <main className="dashboard-main">
          <div className="loading-state">Carregando detalhes do plano...</div>
        </main>
      </div>
    );
  }

  if (error || !plano) {
    return (
      <div className="dashboard-container">
        <Sidebar />
        <main className="dashboard-main">
          <div className="error-container">
            <h2>Ops!</h2>
            <p>{error || 'Plano não encontrado.'}</p>
            <button className="btn-primary" onClick={() => navigate('/planos')}>Voltar para Listagem</button>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="dashboard-container">
      <Sidebar />

      <main className="dashboard-main">
        <header className="dashboard-header view-header">
          <div className="header-title">
            <div className="title-line"></div>
            <h1>Plano de Risco</h1>
            <span className="setor-tag">{getSetorLabel(plano.setor_detalhes)}</span>
          </div>

          <div className="header-actions">
            <ThemeToggle compact />
            <button className="btn-export-file pdf" onClick={() => baixarArquivo('pdf')} disabled={exporting === 'pdf'}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>
              {exporting === 'pdf' ? 'Gerando...' : 'PDF'}

            </button>
            <button className="btn-export-file excel" onClick={() => baixarArquivo('excel')} disabled={exporting === 'excel'}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><line x1="3" y1="9" x2="21" y2="9"></line><line x1="9" y1="21" x2="9" y2="9"></line></svg>
              {exporting === 'excel' ? 'Gerando...' : 'Excel'}
            </button>
            <button className="btn-back-outline" onClick={() => navigate('/planos')}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>
              Voltar
            </button>
            {canEdit && (
              <button className="btn-edit-main" onClick={() => navigate(`/editar-plano/${uuid}`)}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
                Editar Plano
              </button>
            )}
          </div>
        </header>

        <div className="view-content">
          {/* Seção 1: Identificação */}
          <section className="view-section">
            <div className="section-header">
              <span className="section-number">01</span>
              <h3>Identificação e Análise</h3>
            </div>
            <div className="info-grid">
              <div className="info-item">
                <label>CATEGORIA</label>
                <span>{plano.categoria}</span>
              </div>
              <div className="info-item full">
                <label>DESAFIO ESTRATÉGICO</label>
                <span>{`Desafio ${plano.objetivo_detalhes?.desafio_detalhes?.numero} - ${plano.objetivo_detalhes?.desafio_detalhes?.descricao}`}</span>
              </div>
              <div className="info-item full">
                <label>OBJETIVO ESTRATÉGICO (PDI)</label>
                <span>{plano.objetivo_detalhes?.codigo} - {plano.objetivo_detalhes?.descricao}</span>
              </div>
              <div className="info-item full">
                <label>MACROPROCESSO</label>
                <span>{plano.macroprocesso_detalhes?.nome}</span>
              </div>
              <div className="info-item full">
                <label>PROCESSO</label>
                <span>
                  {plano.processo_detalhes
                    ? `${plano.processo_detalhes.nome} · ${plano.processo_detalhes.categoria}`
                    : 'Não informado (registro legado)'}
                </span>
              </div>
              <div className="info-item full">
                <label>EVENTO DE RISCO</label>
                <div className="text-box">{plano.evento}</div>
              </div>
              <div className="info-item half">
                <label>CAUSA</label>
                <div className="text-box">{plano.causa}</div>
              </div>
              <div className="info-item half">
                <label>CONSEQUÊNCIA</label>
                <div className="text-box">{plano.consequencia}</div>
              </div>
            </div>
          </section>

          {/* Seção 2: Avaliação */}
          <section className="view-section">
            <div className="section-header">
              <span className="section-number">02</span>
              <h3>Avaliação e Controles</h3>
            </div>
            <div className="evaluation-summary">
              <div className="risk-score-card">
                <div className="score-header">RISCO INERENTE</div>
                <div className={`score-badge ${getRiskColorClass(plano.nivel_risco)}`}>
                  <span className="score-num">{plano.nivel_risco}</span>
                  <span className="score-label">{getRiskLabel(plano.nivel_risco)}</span>
                </div>
                <div className="score-details">Probabilidade: {plano.probabilidade} | Impacto: {plano.impacto}</div>
              </div>
              <div className="eficacia-display">
                <label>EFICÁCIA DOS CONTROLES</label>
                <div className="eficacia-tag">{plano.eficacia_controle}</div>
                <p className="controles-texto">{plano.controles_atuais}</p>
              </div>
              <div className="risk-score-card">
                <div className="score-header">RISCO RESIDUAL</div>
                <div className={`score-badge ${getRiskColorClass(plano.nivel_residual)}`}>
                  <span className="score-num">{plano.nivel_residual}</span>
                  <span className="score-label">{getRiskLabel(plano.nivel_residual)}</span>
                </div>
                <div className="score-details">Probabilidade: {plano.prob_residual} | Impacto: {plano.imp_residual}</div>
              </div>
            </div>
          </section>

          {/* Seção 3: Tratamento */}
          <section className="view-section">
            <div className="section-header">
              <span className="section-number">03</span>
              <h3>Plano de Ação (Tratamento)</h3>
            </div>
            {planoAcao ? (
              <div className="plano-acao-details">
                <div className="info-grid">
                  <div className="info-item">
                    <label>TIPO DE RESPOSTA</label>
                    <span className="tag-resposta">{planoAcao.tipo_resposta}</span>
                  </div>
                  <div className="info-item">
                    <label>STATUS</label>
                    <span className={`tag-status ${getStatusClass(planoAcao.status)}`}>{planoAcao.status}</span>
                  </div>
                  <div className="info-item">
                    <label>RESPONSÁVEL</label>
                    <span>{planoAcao.responsavel}</span>
                  </div>
                  <div className="info-item">
                    <label>PROGRESSO</label>
                    <div className="progresso-wrapper">
                      <div className="progresso-bar">
                        <div className="progresso-fill" style={{ width: `${planoAcao.progresso ?? 0}%` }} />
                      </div>
                      <span className="progresso-texto">{planoAcao.progresso ?? 0}%</span>
                    </div>
                  </div>
                  <div className="info-item full">
                    <label>DESCRIÇÃO DA AÇÃO</label>
                    <div className="text-box highlight">{planoAcao.descricao_acao}</div>
                  </div>
                  <div className="info-item half">
                    <label>PARCEIROS/APOIO</label>
                    <span>{planoAcao.parceiros || 'Não informado'}</span>
                  </div>
                  <div className="info-item half">
                    <label>PERÍODO</label>
                    <span>{new Date(planoAcao.data_inicio).toLocaleDateString()} até {new Date(planoAcao.data_fim).toLocaleDateString()}</span>
                  </div>
                  <div className="info-item full item-audit">
                    <label>REGISTRO E EDIÇÕES</label>
                    <span>
                      Criado por {planoAcao.criado_por_nome || 'não identificado'}
                      {planoAcao.criado_em && ` em ${formatarDataHora(planoAcao.criado_em)}`}
                    </span>
                    {planoAcao.atualizado_por_nome && (
                      <span>
                        Última edição por {planoAcao.atualizado_por_nome}
                        {planoAcao.atualizado_em && ` em ${formatarDataHora(planoAcao.atualizado_em)}`}
                      </span>
                    )}
                  </div>
                  {planoAcao.observacoes && (
                    <div className="info-item full">
                      <label>OBSERVAÇÕES</label>
                      <p className="obs-text">{planoAcao.observacoes}</p>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="empty-action-plan">
                <p>Nenhum plano de ação registrado para este risco.</p>
                {canEdit && (
                  <button className="btn-add-action" onClick={() => navigate(`/editar-plano/${uuid}?step=3`)}>
                    Criar Plano de Ação
                  </button>
                )}
              </div>
            )}
          </section>

          {/* Seção 4: Comentários do Plano */}
          <section id="comentarios" className="view-section">
            <div className="section-header">
              <span className="section-number">04</span>
              <h3>Comentários do Plano</h3>
            </div>
            <div className="comentarios-lista">
              {comentariosPlano.length === 0 && (
                <div className="comentarios-vazio">Nenhum comentário publicado neste plano.</div>
              )}
              {comentariosPlano.map((comentario) => {
                const autor = comentario.usuario === safeUser.id;
                const editando = editandoComentarioPlanoId === comentario.id;
                return (
                  <div key={comentario.id} className="comentario-item">
                    <div className="comentario-cabecalho">
                      <div className="comentario-autor">
                        <span className="comentario-avatar" aria-hidden="true">
                          {getIniciais(comentario.usuario_nome)}
                        </span>
                        <strong>{comentario.usuario_nome}</strong>
                      </div>
                      <time>{formatarDataHora(comentario.data_hora)}</time>
                    </div>
                    {editando ? (
                      <form className="comentario-edicao" onSubmit={salvarEdicaoComentarioPlano}>
                        <textarea
                          rows={3}
                          value={textoEdicaoPlano}
                          onChange={(e) => {
                            setTextoEdicaoPlano(e.target.value);
                            atualizarConsultaMencao(e.target.value, setConsultaMencaoEdicaoPlano);
                          }}
                        />
                        {consultaMencaoEdicaoPlano !== '' &&
                          usuariosSugeridos(consultaMencaoEdicaoPlano).length > 0 && (
                            <div className="mencoes-sugestoes" role="listbox" aria-label="Usuários do setor">
                              {usuariosSugeridos(consultaMencaoEdicaoPlano).map((usuario) => (
                                <button
                                  type="button"
                                  key={usuario.id}
                                  onClick={() => selecionarUsuarioEdicaoPlano(usuario)}
                                >
                                  <span className="mencao-avatar">{getIniciais(usuario.nome)}</span>
                                  <span>
                                    <strong>{usuario.nome}</strong>
                                    <small>SIAPE {usuario.siape}</small>
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        <div className="comentario-acoes">
                          <button type="button" onClick={() => {
                            setEditandoComentarioPlanoId(null);
                            setConsultaMencaoEdicaoPlano('');
                            setMencionadosEdicaoPlano([]);
                          }}>Cancelar</button>
                          <button type="submit" className="comentario-salvar">Salvar</button>
                        </div>
                      </form>
                    ) : (
                      <p className="comentario-texto">{comentario.comentario}</p>
                    )}
                    {comentario.editado_por_nome && (
                      <div className="comentario-editado">
                        Editado por {comentario.editado_por_nome}
                        {comentario.editado_em && ` em ${formatarDataHora(comentario.editado_em)}`}
                      </div>
                    )}
                    {autor && !editando && (
                      <button
                        type="button"
                        className="comentario-editar"
                        onClick={() => {
                          setEditandoComentarioPlanoId(comentario.id);
                          setTextoEdicaoPlano(comentario.comentario);
                          setConsultaMencaoEdicaoPlano('');
                          setMencionadosEdicaoPlano(
                            usuariosSetor
                              .filter((usuario) => comentario.comentario.includes(`@${usuario.nome}`))
                              .map((usuario) => usuario.id)
                          );
                        }}
                      >
                        Editar comentário
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            {canComment ? (
              <form className="comentario-form" onSubmit={adicionarComentarioPlano}>
                <textarea
                  rows={3}
                  value={novoComentarioPlano}
                  onChange={(e) => {
                    setNovoComentarioPlano(e.target.value);
                    atualizarConsultaMencao(e.target.value, setConsultaMencaoPlano);
                  }}
                  placeholder="Escreva um comentário sobre este plano..."
                />
                {consultaMencaoPlano !== '' && usuariosSugeridos(consultaMencaoPlano).length > 0 && (
                  <div className="mencoes-sugestoes" role="listbox" aria-label="Usuários do setor">
                    {usuariosSugeridos(consultaMencaoPlano).map((usuario) => (
                      <button
                        type="button"
                        key={usuario.id}
                        onClick={() => selecionarUsuarioPlano(usuario)}
                      >
                        <span className="mencao-avatar">{getIniciais(usuario.nome)}</span>
                        <span>
                          <strong>{usuario.nome}</strong>
                          <small>SIAPE {usuario.siape}</small>
                        </span>
                      </button>
                    ))}
                  </div>
                )}
                <button type="submit" className="comentario-salvar" disabled={!novoComentarioPlano.trim()}>
                  Publicar comentário
                </button>
              </form>
            ) : (
              <p className="comentarios-restricao">Somente usuários vinculados ao setor deste plano podem comentar.</p>
            )}
          </section>

          {/* Seção 5: Monitoramento */}
          <section id="monitoramento" className="view-section">
            <div className="section-header">
              <span className="section-number">05</span>
              <h3>Acompanhamento (Monitoramento)</h3>
              {canEdit && (
                <button
                  className="btn-add-monitoramento"
                  onClick={() => {
                    if (showMonitoramentoForm) {
                      cancelarEdicaoMonitoramento();
                    } else {
                      setMonitoramentoForm({
                        resultados: '',
                        acoes_futuras: '',
                        analise_critica: '',
                        avancou_tratamento: false,
                      });
                      setEditingMonitoramentoId(null);
                      setMonitoramentoErrors({});
                      setShowMonitoramentoForm(true);
                    }
                  }}
                >
                  {showMonitoramentoForm ? 'Cancelar' : '+ Registrar'}
                </button>
              )}
            </div>

            {showMonitoramentoForm && (
              <form className="monitoramento-form" onSubmit={salvarMonitoramento} noValidate>
                {editingMonitoramentoId && (
                  <p className="monitor-edit-notice">
                    Editando monitoramento de {formatarDataMonitoramento(
                      monitoramentos.find(item => item.id === editingMonitoramentoId)?.data_verificacao
                    )}. A data original será mantida.
                  </p>
                )}
                <div className="monitor-field">
                  <label>Resultados observados <span className="required">*</span></label>
                  <textarea
                    rows={3}
                    value={monitoramentoForm.resultados}
                    aria-invalid={Boolean(monitoramentoErrors.resultados)}
                    onChange={e => {
                      const { value } = e.target;
                      setMonitoramentoForm(p => ({ ...p, resultados: value }));
                      setMonitoramentoErrors(p => ({ ...p, resultados: value.trim() ? '' : p.resultados }));
                    }}
                    placeholder="Descreva os resultados verificados até agora..."
                  />
                  {monitoramentoErrors.resultados && <span className="field-error">{monitoramentoErrors.resultados}</span>}
                </div>
                <div className="monitor-field">
                  <label>Ações futuras <span className="required">*</span></label>
                  <textarea
                    rows={3}
                    value={monitoramentoForm.acoes_futuras}
                    aria-invalid={Boolean(monitoramentoErrors.acoes_futuras)}
                    onChange={e => {
                      const { value } = e.target;
                      setMonitoramentoForm(p => ({ ...p, acoes_futuras: value }));
                      setMonitoramentoErrors(p => ({ ...p, acoes_futuras: value.trim() ? '' : p.acoes_futuras }));
                    }}
                    placeholder="O que ainda precisa ser feito..."
                  />
                  {monitoramentoErrors.acoes_futuras && <span className="field-error">{monitoramentoErrors.acoes_futuras}</span>}
                </div>
                <div className="monitor-field">
                  <label>Análise crítica <span className="required">*</span></label>
                  <textarea
                    rows={3}
                    value={monitoramentoForm.analise_critica}
                    aria-invalid={Boolean(monitoramentoErrors.analise_critica)}
                    onChange={e => {
                      const { value } = e.target;
                      setMonitoramentoForm(p => ({ ...p, analise_critica: value }));
                      setMonitoramentoErrors(p => ({ ...p, analise_critica: value.trim() ? '' : p.analise_critica }));
                    }}
                    placeholder="Avaliação do andamento do tratamento..."
                  />
                  {monitoramentoErrors.analise_critica && <span className="field-error">{monitoramentoErrors.analise_critica}</span>}
                </div>
                <label className="treatment-progress-checkbox">
                  <input
                    type="checkbox"
                    checked={monitoramentoForm.avancou_tratamento}
                    onChange={(event) => setMonitoramentoForm((atual) => ({
                      ...atual,
                      avancou_tratamento: event.target.checked,
                    }))}
                  />
                  <span>Este monitoramento indica avanço no tratamento</span>
                </label>
                <div className="monitoramento-form-actions">
                  <button type="button" className="btn-cancel-monitoramento" onClick={cancelarEdicaoMonitoramento}>
                    Cancelar
                  </button>
                  <button type="submit" className="btn-edit-main" disabled={savingMonitoramento}>
                    {savingMonitoramento
                      ? 'Salvando...'
                      : editingMonitoramentoId ? 'Salvar alterações' : 'Salvar monitoramento'}
                  </button>
                </div>
              </form>
            )}

            {monitoramentos.length === 0 && !showMonitoramentoForm ? (
              <div className="empty-action-plan">
                <p>Nenhum monitoramento registrado para este risco.</p>
              </div>
            ) : (
              <div className="monitoramento-lista">
                {monitoramentos.map((m) => (
                  <div key={m.id} className="monitoramento-item">
                    <div className="monitor-data">{formatarDataMonitoramento(m.data_verificacao)}</div>
                    <div className="monitor-campos">
                      <div className="monitor-audit">
                        Registrado por {m.criado_por_nome || 'não identificado'}
                        {m.criado_em && ` em ${formatarDataHora(m.criado_em)}`}
                        {m.atualizado_por_nome && (
                          <span>
                            Última edição por {m.atualizado_por_nome}
                            {m.atualizado_em && ` em ${formatarDataHora(m.atualizado_em)}`}
                          </span>
                        )}
                      </div>
                      {canEdit && (
                        <button
                          type="button"
                          className="btn-edit-monitoramento"
                          onClick={() => iniciarEdicaoMonitoramento(m)}
                          disabled={savingMonitoramento}
                        >
                          Editar monitoramento
                        </button>
                      )}
                      {m.avancou_tratamento && (
                        <span className="treatment-progress-badge">Avanço no tratamento</span>
                      )}
                      <div className="monitor-campo">
                        <strong>Resultados</strong>
                        <p>{m.resultados}</p>
                      </div>
                      <div className="monitor-campo">
                        <strong>Ações futuras</strong>
                        <p>{m.acoes_futuras}</p>
                      </div>
                      <div className="monitor-campo">
                        <strong>Análise crítica</strong>
                        <p>{m.analise_critica}</p>
                      </div>
                      <div className="monitor-comentarios">
                        <strong className="monitor-comentarios-titulo">Comentários do monitoramento</strong>
                        {(comentariosMonitoramento[m.id] || []).map((comentario) => {
                          const autor = comentario.usuario === safeUser.id;
                          const editando = editandoComentarioMonitoramento?.id === comentario.id;
                          return (
                            <div key={comentario.id} className="comentario-item">
                              <div className="comentario-cabecalho">
                                <div className="comentario-autor">
                                  <span className="comentario-avatar" aria-hidden="true">
                                    {getIniciais(comentario.usuario_nome)}
                                  </span>
                                  <strong>{comentario.usuario_nome}</strong>
                                </div>
                                <time>{formatarDataHora(comentario.data_hora)}</time>
                              </div>
                              {editando ? (
                                <form className="comentario-edicao" onSubmit={salvarEdicaoComentarioMonitoramento}>
                                  <textarea
                                    rows={3}
                                    value={textoEdicaoMonitoramento}
                                    onChange={(e) => {
                                      setTextoEdicaoMonitoramento(e.target.value);
                                      atualizarConsultaMencao(
                                        e.target.value,
                                        setConsultaMencaoEdicaoMonitoramento
                                      );
                                    }}
                                  />
                                  {consultaMencaoEdicaoMonitoramento !== '' &&
                                    usuariosSugeridos(consultaMencaoEdicaoMonitoramento).length > 0 && (
                                      <div className="mencoes-sugestoes" role="listbox" aria-label="Usuários do setor">
                                        {usuariosSugeridos(consultaMencaoEdicaoMonitoramento).map((usuario) => (
                                          <button
                                            type="button"
                                            key={usuario.id}
                                            onClick={() => selecionarUsuarioEdicaoMonitoramento(usuario)}
                                          >
                                            <span className="mencao-avatar">{getIniciais(usuario.nome)}</span>
                                            <span>
                                              <strong>{usuario.nome}</strong>
                                              <small>SIAPE {usuario.siape}</small>
                                            </span>
                                          </button>
                                        ))}
                                      </div>
                                    )}
                                  <div className="comentario-acoes">
                                    <button type="button" onClick={() => {
                                      setEditandoComentarioMonitoramento(null);
                                      setConsultaMencaoEdicaoMonitoramento('');
                                      setMencionadosEdicaoMonitoramento([]);
                                    }}>Cancelar</button>
                                    <button type="submit" className="comentario-salvar">Salvar</button>
                                  </div>
                                </form>
                              ) : (
                                <p className="comentario-texto">{comentario.comentario}</p>
                              )}
                              {comentario.editado_por_nome && (
                                <div className="comentario-editado">
                                  Editado por {comentario.editado_por_nome}
                                  {comentario.editado_em && ` em ${formatarDataHora(comentario.editado_em)}`}
                                </div>
                              )}
                              {autor && !editando && (
                                <button
                                  type="button"
                                  className="comentario-editar"
                                  onClick={() => {
                                    setEditandoComentarioMonitoramento({
                                      id: comentario.id,
                                      monitoramento: m.id,
                                    });
                                    setTextoEdicaoMonitoramento(comentario.comentario);
                                    setConsultaMencaoEdicaoMonitoramento('');
                                    setMencionadosEdicaoMonitoramento(
                                      usuariosSetor
                                        .filter((usuario) => comentario.comentario.includes(`@${usuario.nome}`))
                                        .map((usuario) => usuario.id)
                                    );
                                  }}
                                >
                                  Editar comentário
                                </button>
                              )}
                            </div>
                          );
                        })}
                        {canComment ? (
                          <form
                            className="comentario-form monitor-comentario-form"
                            onSubmit={(e) => adicionarComentarioMonitoramento(e, m.id)}
                          >
                            <textarea
                              rows={2}
                              value={novoComentarioMonitoramento[m.id] || ''}
                              onChange={(e) => {
                                setNovoComentarioMonitoramento(prev => ({
                                  ...prev,
                                  [m.id]: e.target.value,
                                }));
                                atualizarConsultaMencao(
                                  e.target.value,
                                  (consulta) => setConsultasMencaoMonitoramento(prev => ({
                                    ...prev,
                                    [m.id]: consulta,
                                  }))
                                );
                              }}
                              placeholder="Comentar neste monitoramento..."
                            />
                            {consultasMencaoMonitoramento[m.id] !== '' &&
                              consultasMencaoMonitoramento[m.id] !== undefined &&
                              usuariosSugeridos(consultasMencaoMonitoramento[m.id]).length > 0 && (
                              <div className="mencoes-sugestoes" role="listbox" aria-label="Usuários do setor">
                                {usuariosSugeridos(consultasMencaoMonitoramento[m.id]).map((usuario) => (
                                  <button
                                    type="button"
                                    key={usuario.id}
                                    onClick={() => selecionarUsuarioMonitoramento(m.id, usuario)}
                                  >
                                    <span className="mencao-avatar">{getIniciais(usuario.nome)}</span>
                                    <span>
                                      <strong>{usuario.nome}</strong>
                                      <small>SIAPE {usuario.siape}</small>
                                    </span>
                                  </button>
                                ))}
                              </div>
                            )}
                            <button
                              type="submit"
                              className="comentario-salvar"
                              disabled={!String(novoComentarioMonitoramento[m.id] || '').trim()}
                            >
                              Comentar
                            </button>
                          </form>
                        ) : (
                          <p className="comentarios-restricao">Somente usuários vinculados ao setor podem comentar.</p>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Seção 5: Histórico */}
          {historico.length > 0 && (
            <section className="view-section">
              <div className="section-header">
                <span className="section-number">06</span>
                <h3>Histórico de Alterações</h3>
              </div>
              <div className="historico-lista">
                {historico.map((h) => (
                  <div key={h.id} className="historico-item">
                    <div className="historico-dot" />
                    <div className="historico-info">
                      <span className="historico-descricao">{h.descricao}</span>
                      <span className="historico-meta">
                        {h.usuario_nome} · {new Date(h.data_hora).toLocaleString('pt-BR')}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  );
};

export default VisualizarPlano;
