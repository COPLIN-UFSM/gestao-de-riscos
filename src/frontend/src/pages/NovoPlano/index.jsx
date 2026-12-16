import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from '../../components/Sidebar';
import ThemeToggle from '../../components/ThemeToggle';
import { useAuth } from '../../context/AuthContext';
import { useFeedback } from '../../context/FeedbackContext';
import api from '../../services/api';
import { getApiErrorMessage } from '../../utils/getApiErrorMessage';
import { getSetorLabel } from '../../utils/unidades';
import './styles.css';

const NovoPlano = () => {
  const navigate = useNavigate();
  const { user, updateUser } = useAuth();
  const safeUser = user || {};
  const [etapa, setEtapa] = useState(1);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const { showFeedback } = useFeedback();
  
  // Dados auxiliares
  const [desafios, setDesafios] = useState([]);
  const [objetivos, setObjetivos] = useState([]);
  const [macroprocessos, setMacroprocessos] = useState([]);
  const [processos, setProcessos] = useState([]);
  const [desafioSelecionado, setDesafioSelecionado] = useState('');
  
  // Step 1 & 2: Risco
  const [riscoData, setRiscoData] = useState({
    setor: safeUser.setores?.[0]?.id || '',
    objetivo: '',
    macroprocesso: '',
    processo: '',
    categoria: 'Operacional',
    evento: '',
    causa: '',
    consequencia: '',
    controles_atuais: '',
    eficacia_controle: 'Inexistente',
    probabilidade: 3,
    impacto: 3,
    prob_residual: 3,
    imp_residual: 3
  });

  // Step 3: Plano de Ação
  const [planoAcaoData, setPlanoAcaoData] = useState({
    tipo_resposta: 'Mitigar',
    descricao_acao: '',
    responsavel: safeUser.nome || '',
    parceiros: '',
    data_inicio: new Date().toISOString().split('T')[0],
    data_fim: '',
    status: 'Não iniciada',
    observacoes: ''
  });

  const [riscoCriadoUuid, setRiscoCriadoUuid] = useState(null);

  useEffect(() => {
    let active = true;

    async function refreshUser() {
      try {
        const response = await api.get('/usuarios/me/');
        if (!active) return;

        const userData = response.data;
        updateUser(userData);
        setRiscoData(prev => {
          const setores = userData.setores || [];
          const setorAtualDisponivel = setores.some(
            setor => String(setor.id) === String(prev.setor),
          );
          return {
            ...prev,
            setor: setorAtualDisponivel ? prev.setor : (setores[0]?.id || ''),
          };
        });
      } catch (err) {
        if (!active) return;
        console.error('Erro ao atualizar dados do usuário:', err);
        showFeedback({
          type: 'warning',
          title: 'Unidades podem estar desatualizadas',
          message: getApiErrorMessage(err, 'perfil'),
        });
      }
    }

    refreshUser();
    return () => {
      active = false;
    };
  }, [showFeedback, updateUser]);

  useEffect(() => {
    async function loadData() {
      try {
        const [desafiosRes, objRes, macroRes] = await Promise.all([
          api.get('/riscos/desafios/'),
          api.get('/riscos/objetivos/'),
          api.get('/riscos/macroprocessos/')
        ]);
        setDesafios(desafiosRes.data.results || desafiosRes.data);
        setObjetivos(objRes.data.results || objRes.data);
        setMacroprocessos(macroRes.data.results || macroRes.data);
      } catch (err) {
        console.error('Erro ao carregar dados auxiliares:', err);
        showFeedback({
          type: 'warning',
          title: 'Dados auxiliares indisponíveis',
          message: 'Não foi possível carregar os desafios, objetivos e macroprocessos agora. Atualize a página para tentar novamente.',
        });
      }
    }
    loadData();
  }, [showFeedback]);

  useEffect(() => {
    if (!riscoData.setor) {
      setProcessos([]);
      return;
    }

    let active = true;
    api.get('/riscos/processos/', { params: { unidade: riscoData.setor } })
      .then(response => {
        if (active) setProcessos(response.data.results || response.data);
      })
      .catch(err => {
        if (!active) return;
        console.error('Erro ao carregar processos da unidade:', err);
        showFeedback({
          type: 'warning',
          title: 'Processos indisponíveis',
          message: getApiErrorMessage(err, 'processos'),
        });
      });
    return () => {
      active = false;
    };
  }, [riscoData.setor, showFeedback]);

  const handleRiscoChange = (e) => {
    const { name, value } = e.target;
    setErrors(prev => ({ ...prev, [name]: '' }));
    if (name === 'desafio') {
      setDesafioSelecionado(value);
      setRiscoData(prev => ({ ...prev, objetivo: '' }));
      return;
    }
    if (name === 'setor') {
      setRiscoData(prev => ({ ...prev, setor: value, processo: '' }));
      return;
    }
    if (name === 'processo') {
      const processo = processos.find(item => String(item.id) === value);
      setRiscoData(prev => ({
        ...prev,
        processo: value,
        ...(processo ? { macroprocesso: String(processo.macroprocesso) } : {}),
      }));
      return;
    }
    setRiscoData(prev => ({ ...prev, [name]: value }));
  };

  const handlePlanoAcaoChange = (e) => {
    const { name, value } = e.target;
    setErrors(prev => ({ ...prev, [name]: '' }));
    setPlanoAcaoData(prev => ({ ...prev, [name]: value }));
  };

  const getRiskColorClass = (nivel) => {
    if (nivel >= 20) return 'risk-extremo';
    if (nivel >= 12) return 'risk-alto';
    if (nivel >= 4) return 'risk-moderado';
    return 'risk-baixo';
  };

  const getRiskLabel = (nivel) => {
    if (nivel >= 20) return 'RISCO EXTREMO';
    if (nivel >= 12) return 'RISCO ALTO';
    if (nivel >= 4) return 'RISCO MODERADO';
    return 'RISCO BAIXO';
  };

  // Cálculo automático do Risco Residual
  useEffect(() => {
    let prob_res = parseInt(riscoData.probabilidade);
    let imp_res = parseInt(riscoData.impacto);

    switch (riscoData.eficacia_controle) {
      case 'Forte':
        prob_res = Math.max(1, prob_res - 3);
        imp_res = Math.max(1, imp_res - 2);
        break;
      case 'Satisfatório':
        prob_res = Math.max(1, prob_res - 2);
        imp_res = Math.max(1, imp_res - 1);
        break;
      case 'Fraco':
        prob_res = Math.max(1, prob_res - 1);
        break;
      default: // Inexistente
        break;
    }

    setRiscoData(prev => ({
      ...prev,
      prob_residual: prob_res,
      imp_residual: imp_res
    }));
  }, [riscoData.probabilidade, riscoData.impacto, riscoData.eficacia_controle]);

  const validateIdentificacao = () => {
    const novosErros = {};
    if (!riscoData.setor) {
      novosErros.setor = 'Selecione uma unidade ou departamento.';
    }
    if (!desafioSelecionado) {
      novosErros.desafio = 'Selecione um desafio estratégico.';
    }
    if (!riscoData.objetivo) {
      novosErros.objetivo = 'Selecione um objetivo estratégico.';
    }
    if (!riscoData.processo && !riscoData.macroprocesso) {
      novosErros.macroprocesso = 'Selecione um processo ou um macroprocesso.';
    }
    if (!String(riscoData.evento).trim()) {
      novosErros.evento = 'Descreva o evento de risco.';
    }
    if (!String(riscoData.categoria).trim()) {
      novosErros.categoria = 'Selecione uma categoria do risco.';
    }
    if (!String(riscoData.causa).trim()) {
      novosErros.causa = 'Descreva a causa do risco.';
    }
    if (!String(riscoData.consequencia).trim()) {
      novosErros.consequencia = 'Descreva a consequência do risco.';
    }
    setErrors(novosErros);
    const mensagens = Object.values(novosErros);
    if (mensagens.length) {
      showFeedback({
        type: 'warning',
        title: 'Preencha os campos obrigatórios',
        message: mensagens.join(' '),
      });
      return false;
    }
    return true;
  };

  const validateAvaliacao = () => {
    const novosErros = {};
    if (!String(riscoData.controles_atuais).trim()) {
      novosErros.controles_atuais = 'Descreva os controles atuais.';
    }
    if (!riscoData.eficacia_controle) {
      novosErros.eficacia_controle = 'Selecione a eficácia dos controles internos.';
    }
    setErrors(novosErros);
    const mensagens = Object.values(novosErros);
    if (mensagens.length) {
      showFeedback({
        type: 'warning',
        title: 'Preencha os campos obrigatórios',
        message: mensagens.join(' '),
      });
      return false;
    }
    return true;
  };

  const handleNext = () => {
    if (etapa < 3 && validateIdentificacao()) setEtapa(etapa + 1);
  };

  const handleBack = () => {
    if (etapa > 1) setEtapa(etapa - 1);
  };

  const handleSubmitRisco = async () => {
    if (!validateAvaliacao()) return;
    setLoading(true);
    try {
      const response = await api.post('/riscos/planos/', {
        ...riscoData,
        processo: riscoData.processo || null,
      });
      setRiscoCriadoUuid(response.data.uuid);
      showFeedback({
        type: 'success',
        title: 'Análise registrada',
        message: 'A identificação e a avaliação do risco foram salvas. Agora você já pode definir o tratamento.',
      });
      setEtapa(3);
    } catch (err) {
      showFeedback({
        type: 'error',
        title: 'Não foi possível salvar o risco',
        message: getApiErrorMessage(err, 'novo_plano'),
      });
    } finally {
      setLoading(false);
    }
  };

  const validateTratamento = () => {
    const novosErros = {};
    if (!String(planoAcaoData.tipo_resposta).trim()) {
      novosErros.tipo_resposta = 'Selecione o tipo de resposta.';
    }
    if (!String(planoAcaoData.responsavel).trim()) {
      novosErros.responsavel = 'Informe o responsável pela ação.';
    }
    if (!String(planoAcaoData.descricao_acao).trim()) {
      novosErros.descricao_acao = 'Descreva a ação de tratamento.';
    }
    if (!String(planoAcaoData.data_inicio).trim()) {
      novosErros.data_inicio = 'Informe a data de início.';
    }
    if (!String(planoAcaoData.data_fim).trim()) {
      novosErros.data_fim = 'Informe a data prevista de fim.';
    } else if (planoAcaoData.data_inicio && planoAcaoData.data_fim < planoAcaoData.data_inicio) {
      novosErros.data_fim = 'A data fim não pode ser anterior à data início.';
    }
    setErrors(novosErros);
    const mensagens = Object.values(novosErros);
    if (mensagens.length) {
      showFeedback({
        type: 'warning',
        title: 'Preencha os campos obrigatórios',
        message: mensagens.join(' '),
      });
      return false;
    }
    return true;
  };

  const handleSubmitFinal = async (e) => {
    e.preventDefault();
    if (!validateTratamento()) return;
    setLoading(true);
    try {
      await api.post('/riscos/acoes/', {
        ...planoAcaoData,
        risco: riscoCriadoUuid
      });
      showFeedback({
        type: 'success',
        title: 'Plano concluído',
        message: 'O plano de risco foi salvo com sucesso. Você será redirecionado para a lista de planos.',
      });
      navigate('/planos');
    } catch (err) {
      showFeedback({
        type: 'error',
        title: 'Tratamento não concluído',
        message: getApiErrorMessage(err, 'tratamento'),
      });
    } finally {
      setLoading(false);
    }
  };

  const objetivosFiltrados = desafioSelecionado
    ? objetivos.filter(obj => String(obj.desafio) === String(desafioSelecionado))
    : [];

  return (
    <div className="dashboard-container">
      <Sidebar />
      
      <main className="dashboard-main">
        <header className="dashboard-header">
          <div className="header-title">
            <div className="title-line"></div>
            <h1>Novo Plano de Risco</h1>
          </div>
          <div className="header-actions">
            <ThemeToggle compact />
          </div>
        </header>

        <section className="stepper-container">
          <div className={`step-item ${etapa >= 1 ? 'active' : ''} ${etapa > 1 ? 'completed' : ''}`}>
            <div className="step-number">1</div>
            <span className="step-label">Identificação e Análise</span>
          </div>
          <div className="step-divider"></div>
          <div className={`step-item ${etapa >= 2 ? 'active' : ''} ${etapa > 2 ? 'completed' : ''}`}>
            <div className="step-number">2</div>
            <span className="step-label">Avaliação</span>
          </div>
          <div className="step-divider"></div>
          <div className={`step-item ${etapa >= 3 ? 'active' : ''}`}>
            <div className="step-number">3</div>
            <span className="step-label">Tratamento</span>
          </div>
        </section>

        <div className="form-container">
          {etapa === 1 && (
            <div className="step-content">
              <p className="form-legend"><span className="required">*</span> Campos obrigatórios</p>
              <div className="input-row">
                <div className="form-group">
                  <label>Unidade/Departamento: <span className="required">*</span></label>
                  <select name="setor" value={riscoData.setor} onChange={handleRiscoChange}>
                    <option value="">Selecione uma unidade...</option>
                    {safeUser.setores?.map(s => (
                      <option key={s.id} value={s.id}>{getSetorLabel(s)}</option>
                    ))}
                  </select>
                  {errors.setor && <span className="field-error">{errors.setor}</span>}
                </div>
                <div className="form-group">
                  <label>Categoria do risco: <span className="required">*</span></label>
                  <select name="categoria" value={riscoData.categoria} onChange={handleRiscoChange}>
                    <option value="Operacional">Operacional</option>
                    <option value="Estratégico">Estratégico</option>
                    <option value="Integridade">Integridade</option>
                    <option value="Imagem">Imagem</option>
                    <option value="Financeiro">Financeiro</option>
                  </select>
                  {errors.categoria && <span className="field-error">{errors.categoria}</span>}
                </div>
              </div>

              <div className="form-group">
                <label>Desafio Estratégico: <span className="required">*</span></label>
                <select name="desafio" value={desafioSelecionado} onChange={handleRiscoChange}>
                  <option value="">Selecione um desafio...</option>
                  {desafios.map(desafio => (
                    <option key={desafio.id} value={desafio.id}>
                      {`Desafio ${desafio.numero} - ${desafio.descricao}`}
                    </option>
                  ))}
                </select>
                {errors.desafio && <span className="field-error">{errors.desafio}</span>}
              </div>

              <div className="form-group">
                <label>Objetivo Estratégico (PDI): <span className="required">*</span></label>
                <select
                  name="objetivo"
                  value={riscoData.objetivo}
                  onChange={handleRiscoChange}
                  disabled={!desafioSelecionado}
                >
                  <option value="">
                    {desafioSelecionado ? 'Selecione um objetivo...' : 'Selecione primeiro um desafio...'}
                  </option>
                  {objetivosFiltrados.map(obj => (
                    <option key={obj.id} value={obj.id}>{obj.codigo} - {obj.descricao}</option>
                  ))}
                </select>
                {errors.objetivo && <span className="field-error">{errors.objetivo}</span>}
              </div>

              <div className="form-group">
                <label>Processo:</label>
                <select name="processo" value={riscoData.processo} onChange={handleRiscoChange}>
                  <option value="">Selecione um processo (opcional)...</option>
                  {processos.map(processo => (
                    <option key={processo.id} value={processo.id}>{processo.nome}</option>
                  ))}
                </select>
                <button className="btn-cancel" type="button" onClick={() => navigate('/processos')}>
                  Cadastrar processo
                </button>
              </div>

              <div className="form-group">
                <label>Macroprocesso: <span className="required">*</span></label>
                <select
                  name="macroprocesso"
                  value={riscoData.macroprocesso}
                  onChange={handleRiscoChange}
                  disabled={Boolean(riscoData.processo)}
                >
                  <option value="">Selecione um macroprocesso...</option>
                  {macroprocessos.map(m => (
                    <option key={m.id} value={m.id}>{m.nome}</option>
                  ))}
                </select>
                {errors.macroprocesso && <span className="field-error">{errors.macroprocesso}</span>}
                {riscoData.processo && <small>Preenchido pelo processo selecionado.</small>}
              </div>

              <div className="form-group">
                <label>Evento de Risco (O que pode acontecer?): <span className="required">*</span></label>
                <textarea name="evento" value={riscoData.evento} onChange={handleRiscoChange} placeholder="Descreva o evento..."></textarea>
                {errors.evento && <span className="field-error">{errors.evento}</span>}
              </div>

              <div className="input-row">
                <div className="form-group">
                  <label>Causa: <span className="required">*</span></label>
                  <textarea name="causa" value={riscoData.causa} onChange={handleRiscoChange} placeholder="Por que pode acontecer?"></textarea>
                  {errors.causa && <span className="field-error">{errors.causa}</span>}
                </div>
                <div className="form-group">
                  <label>Consequência: <span className="required">*</span></label>
                  <textarea name="consequencia" value={riscoData.consequencia} onChange={handleRiscoChange} placeholder="Impacto do evento..."></textarea>
                  {errors.consequencia && <span className="field-error">{errors.consequencia}</span>}
                </div>
              </div>

              <div className="form-actions">
                <button className="btn-cancel" onClick={() => navigate('/planos')}>Cancelar</button>
                <button className="btn-primary" onClick={handleNext}>Próximo: Avaliação</button>
              </div>
            </div>
          )}

          {etapa === 2 && (
            <div className="step-content">
              <div className="evaluation-header">
                <div className="step-title-row">
                  <div className="step-number-small">2</div>
                  <h3>Avaliação</h3>
                  <p className="form-legend"><span className="required">*</span>Campos obrigatórios</p>
                </div>
              </div>

              <div className="evaluation-grid">
                <div className="sliders-column">
                  <div className="form-group">
                    <div className="label-row">
                      <label>Probabilidade (1-5)<span className="required">*</span></label>
                      <select
                        className="value-display value-selector"
                        aria-label="Probabilidade"
                        name="probabilidade"
                        value={riscoData.probabilidade}
                        onChange={handleRiscoChange}
                      >
                        {[1, 2, 3, 4, 5].map(valor => <option key={valor} value={valor}>{valor}</option>)}
                      </select>
                    </div>
                    <input 
                      type="range" min="1" max="5" step="1"
                      name="probabilidade" 
                      value={riscoData.probabilidade} 
                      onChange={handleRiscoChange} 
                      className={`slider-input slider-level-${riscoData.probabilidade}`}
                    />
                    <div className="slider-labels">
                      <span>MUITO BAIXA</span>
                      <span>MUITO ALTA</span>
                    </div>
                  </div>

                  <div className="form-group">
                    <div className="label-row">
                      <label>Impacto (1-5)<span className="required">*</span></label>
                      <select
                        className="value-display value-selector"
                        aria-label="Impacto"
                        name="impacto"
                        value={riscoData.impacto}
                        onChange={handleRiscoChange}
                      >
                        {[1, 2, 3, 4, 5].map(valor => <option key={valor} value={valor}>{valor}</option>)}
                      </select>
                    </div>
                    <input 
                      type="range" min="1" max="5" step="1"
                      name="impacto" 
                      value={riscoData.impacto} 
                      onChange={handleRiscoChange} 
                      className={`slider-input slider-level-${riscoData.impacto}`}
                    />
                    <div className="slider-labels">
                      <span>MUITO BAIXO</span>
                      <span>MUITO ALTO</span>
                    </div>
                  </div>
                </div>

                <div className="preview-column">
                  <div className="risk-preview-card">
                    <span className="preview-label">NÍVEL DE RISCO INERENTE</span>
                    <span className="preview-value">{riscoData.probabilidade * riscoData.impacto}</span>
                    <span className={`risk-badge-large ${getRiskColorClass(riscoData.probabilidade * riscoData.impacto)}`}>
                      {getRiskLabel(riscoData.probabilidade * riscoData.impacto)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="controls-section">
                <div className="form-group">
                  <label>CONTROLES ATUAIS: <span className="required">*</span></label>
                  <textarea 
                    name="controles_atuais" 
                    value={riscoData.controles_atuais} 
                    onChange={handleRiscoChange}
                    placeholder="Descreva os controles existentes..."
                  ></textarea>
                  {errors.controles_atuais && <span className="field-error">{errors.controles_atuais}</span>}
                </div>

                <div className="form-group">
                  <label>EFICÁCIA DOS CONTROLES INTERNOS <span className="required">*</span></label>
                  <p className="sub-label">Como os controles atuais mitigam este risco?</p>
                  <div className="efficacy-buttons">
                    {['Inexistente', 'Fraco', 'Satisfatório', 'Forte'].map(option => (
                      <button
                        key={option}
                        type="button"
                        className={`efficacy-btn ${riscoData.eficacia_controle === option ? 'active' : ''}`}
                        onClick={() => setRiscoData(prev => ({ ...prev, eficacia_controle: option }))}
                      >
                        {option}
                      </button>
                    ))}
                  </div>
                  {errors.eficacia_controle && <span className="field-error">{errors.eficacia_controle}</span>}
                </div>
              </div>

              <div className="residual-section">
                <div className="residual-info">
                  <h4>Risco Residual (Após Controles)</h4>
                  <p>Este é o risco real que precisa ser tratado.</p>
                </div>
                <div className="residual-result">
                  <div className={`residual-badge ${getRiskColorClass(riscoData.prob_residual * riscoData.imp_residual)}`}>
                    <span className="residual-value">{riscoData.prob_residual * riscoData.imp_residual}</span>
                    <span className="residual-label">{getRiskLabel(riscoData.prob_residual * riscoData.imp_residual)}</span>
                  </div>
                </div>
              </div>

              <div className="form-actions">
                <button className="btn-back" onClick={handleBack}>Voltar</button>
                <button className="btn-primary" onClick={handleSubmitRisco} disabled={loading}>
                  {loading ? 'Salvando...' : 'Salvar e Ir para Tratamento'}
                </button>
              </div>
            </div>
          )}

          {etapa === 3 && (
            <div className="step-content">
              <h3>Plano de Ação</h3>
              <p className="step-desc">Defina as ações de mitigação para o risco identificado.</p>
              <p className="form-legend"><span className="required">*</span> Campos obrigatórios</p>

              <form onSubmit={handleSubmitFinal} noValidate>
                <div className="input-row">
                  <div className="form-group">
                    <label>Tipo de Resposta: <span className="required">*</span></label>
                    <select name="tipo_resposta" value={planoAcaoData.tipo_resposta} onChange={handlePlanoAcaoChange}>
                      <option value="Mitigar">Mitigar</option>
                      <option value="Evitar">Evitar</option>
                      <option value="Transferir">Transferir</option>
                      <option value="Aceitar">Aceitar</option>
                    </select>
                      {errors.tipo_resposta && <span className="field-error">{errors.tipo_resposta}</span>}
                  </div>
                  <div className="form-group">
                    <label>Responsável: <span className="required">*</span></label>
                    <input type="text" name="responsavel" value={planoAcaoData.responsavel} onChange={handlePlanoAcaoChange} />
                    {errors.responsavel && <span className="field-error">{errors.responsavel}</span>}
                  </div>
                </div>

                <div className="form-group">
                  <label>Descrição da Ação: <span className="required">*</span></label>
                  <textarea name="descricao_acao" value={planoAcaoData.descricao_acao} onChange={handlePlanoAcaoChange}></textarea>
                  {errors.descricao_acao && <span className="field-error">{errors.descricao_acao}</span>}
                </div>

                <div className="form-group">
                  <label>Parceiros/Apoio:</label>
                  <input type="text" name="parceiros" value={planoAcaoData.parceiros} onChange={handlePlanoAcaoChange} />
                </div>

                <div className="form-group">
                  <label>Observações:</label>
                  <textarea name="observacoes" value={planoAcaoData.observacoes} onChange={handlePlanoAcaoChange} placeholder="Alguma observação relevante?"></textarea>
                </div>

                <div className="input-row">
                  <div className="form-group">
                    <label>Data Início: <span className="required">*</span></label>
                    <input type="date" name="data_inicio" value={planoAcaoData.data_inicio} onChange={handlePlanoAcaoChange} />
                    {errors.data_inicio && <span className="field-error">{errors.data_inicio}</span>}
                  </div>
                  <div className="form-group">
                    <label>Data Fim (Previsão): <span className="required">*</span></label>
                    <input type="date" name="data_fim" value={planoAcaoData.data_fim} onChange={handlePlanoAcaoChange} />
                    {errors.data_fim && <span className="field-error">{errors.data_fim}</span>}
                  </div>
                </div>

                <div className="form-actions">
                  <button
                    type="button"
                    className="btn-back"
                    onClick={() => navigate(`/editar-plano/${riscoCriadoUuid}?step=2`)}
                  >
                    Voltar
                  </button>
                  <button type="button" className="btn-back" onClick={() => navigate('/planos')}>Pular Tratamento</button>
                  <button type="submit" className="btn-primary" disabled={loading}>
                    {loading ? 'Finalizando...' : 'Finalizar Plano de Risco'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default NovoPlano;
