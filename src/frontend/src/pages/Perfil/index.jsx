import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from '../../components/Sidebar';
import ThemeToggle from '../../components/ThemeToggle';
import { useAuth } from '../../context/AuthContext';
import { useFeedback } from '../../context/FeedbackContext';
import api from '../../services/api';
import { getApiErrorMessage } from '../../utils/getApiErrorMessage';
import { getSetorLabel } from '../../utils/unidades';
import { useTour } from '../../context/TourContext';
import './styles.css';

const Perfil = () => {
  const DEFAULT_PLAN_COLUMNS = {
    numero: true,
    criado_ha: true,
    unidade: true,
    dias_sem_avanco_tratamento: true,
  };
  const navigate = useNavigate();
  const dropdownRef = useRef(null);

  const { user, updateUser, rememberMe, setRememberMe } = useAuth();
  const { startTour } = useTour();
  const safeUser = user || {};

  const [rememberMeForm, setRememberMeForm] = useState(rememberMe);
  const [activeTab, setActiveTab] = useState('informacoes');
  const [riscosFavoritos, setRiscosFavoritos] = useState([]);
  const [riscosFavoritosSelecionados, setRiscosFavoritosSelecionados] = useState([]);
  const [colunasPlanos, setColunasPlanos] = useState({
    ...DEFAULT_PLAN_COLUMNS,
    ...(safeUser.preferencias?.colunas_planos || {}),
  });
  const [favoritosNoTopo, setFavoritosNoTopo] = useState(
    safeUser.preferencias?.favoritos_no_topo ?? true
  );
  const [setoresDisponiveis, setSetoresDisponiveis] = useState([]);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [buscaSetor, setBuscaSetor] = useState('');

  const [formData, setFormData] = useState({
    email: safeUser.email || '',
    id_setores: Array.isArray(safeUser.setores) ? safeUser.setores.map(s => s.id) : [],
    senha_atual: '',
    nova_senha: '',
    confirmacao_senha: ''
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { showFeedback } = useFeedback();

  useEffect(() => {
    async function loadInitialData() {
      try {
        const [setoresRes, profileRes, favoritosRes] = await Promise.all([
          api.get('/usuarios/setores/'),
          api.get('/usuarios/me/'),
          api.get('/riscos/planos/favoritos/')
        ]);
        
        const userData = profileRes.data;
        // Ajuste para lidar com paginação do DRF
        const setoresData = setoresRes.data.results || setoresRes.data;
        setSetoresDisponiveis(Array.isArray(setoresData) ? setoresData : []);
        setRiscosFavoritos(Array.isArray(favoritosRes.data) ? favoritosRes.data : []);
        setRiscosFavoritosSelecionados(
          Array.isArray(favoritosRes.data) ? favoritosRes.data.map((risco) => risco.uuid) : []
        );
        updateUser(userData);
        setColunasPlanos({
          ...DEFAULT_PLAN_COLUMNS,
          ...(userData.preferencias?.colunas_planos || {}),
        });
        setFavoritosNoTopo(userData.preferencias?.favoritos_no_topo ?? true);
        
        setFormData(prev => ({
          ...prev,
          email: userData.email || '',
          id_setores: Array.isArray(userData.setores) ? userData.setores.map(s => s.id) : []
        }));
      } catch (err) {
        console.error('Erro ao carregar dados:', err);
        showFeedback({
          type: 'error',
          title: 'Perfil indisponível',
          message: 'Não foi possível carregar seus dados agora. Atualize a página para tentar novamente.',
        });
      }
    }
    loadInitialData();

    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
        setBuscaSetor('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleChange = (e) => {
    const { id, value } = e.target;
    setFormData(prev => ({ ...prev, [id]: value }));
  };

  const toggleSetor = (setorId) => {
    setFormData(prev => {
      const currentIds = Array.isArray(prev.id_setores) ? prev.id_setores : [];
      const jaSelecionado = currentIds.includes(setorId);
      if (jaSelecionado) {
        return { ...prev, id_setores: currentIds.filter(id => id !== setorId) };
      } else {
        return { ...prev, id_setores: [...currentIds, setorId] };
      }
    });
  };

  const getSetoresSelecionadosTexto = () => {
    const currentIds = Array.isArray(formData.id_setores) ? formData.id_setores : [];
    if (currentIds.length === 0) return 'Selecione seus setores';
    if (!Array.isArray(setoresDisponiveis) || setoresDisponiveis.length === 0) return 'Carregando setores...';

    const selecionados = setoresDisponiveis
      .filter(s => currentIds.includes(s.id))
      .map(s => getSetorLabel(s));
      
    return selecionados.length > 0 ? selecionados.join(', ') : 'Selecione seus setores';
  };

  const setoresFiltrados = setoresDisponiveis.filter((setor) => {
    const termo = buscaSetor.trim().toLowerCase();
    if (!termo) return true;

    const label = getSetorLabel(setor, { completo: safeUser.is_superuser }).toLowerCase();
    return (
      label.includes(termo) ||
      (setor.sigla_centro || '').toLowerCase().includes(termo) ||
      (setor.nome || '').toLowerCase().includes(termo) ||
      (setor.nome_centro || '').toLowerCase().includes(termo) ||
      (setor.tipo_unidade || '').toLowerCase().includes(termo)
    );
  });

  const toggleDropdown = () => {
    setIsDropdownOpen((prev) => {
      const nextValue = !prev;
      if (!nextValue) {
        setBuscaSetor('');
      }
      return nextValue;
    });
  };

  const handleSalvar = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    if (activeTab === 'favoritos') {
      try {
        const [favoritosResponse, perfilResponse] = await Promise.all([
          api.put('/riscos/planos/favoritos/', {
            riscos: riscosFavoritosSelecionados,
          }),
          api.patch('/usuarios/me/', {
            preferencias: {
              ...(safeUser.preferencias || {}),
              colunas_planos: colunasPlanos,
              favoritos_no_topo: favoritosNoTopo,
            },
          }),
        ]);
        if (favoritosResponse.status !== 200 || perfilResponse.status !== 200) {
          throw new Error('Não foi possível salvar todas as preferências.');
        }
        updateUser(perfilResponse.data.usuario);
        setRiscosFavoritos((atuais) =>
          atuais.filter((risco) => riscosFavoritosSelecionados.includes(risco.uuid))
        );
        showFeedback({
          type: 'success',
          title: 'Preferências atualizadas',
          message: 'Suas preferências e sua lista de riscos favoritos foram salvas.',
        });
      } catch (err) {
        const msg = err.response?.data?.erro ||
                    Object.values(err.response?.data || {})[0] ||
                    getApiErrorMessage(err, 'perfil');
        setError(typeof msg === 'string' ? msg : JSON.stringify(msg));
      } finally {
        setLoading(false);
      }
      return;
    }

    const payload = { email: formData.email };
    if (safeUser.is_superuser) {
      payload.id_setores = formData.id_setores;
    }

    if (formData.senha_atual) {
      payload.senha_atual = formData.senha_atual;
      payload.nova_senha = formData.nova_senha;
      payload.confirmacao_senha = formData.confirmacao_senha;
    }

    try {
      const response = await api.patch('/usuarios/me/', payload);
      setRememberMe(rememberMeForm);
      showFeedback({
        type: 'success',
        title: 'Perfil atualizado',
        message: 'Suas informações foram salvas com sucesso.',
      });
      updateUser(response.data.usuario);
      
      // Limpa campos de senha
      setFormData(prev => ({
        ...prev,
        senha_atual: '',
        nova_senha: '',
        confirmacao_senha: ''
      }));
    } catch (err) {
      const msg = err.response?.data?.erro ||
                  Object.values(err.response?.data || {})[0] ||
                  getApiErrorMessage(err, 'perfil');
      setError(typeof msg === 'string' ? msg : JSON.stringify(msg));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="perfil-container">
      <Sidebar />
      <main className="perfil-main">
        <header className="perfil-header">
          <div className="perfil-header-top">
            <h1>Editar Perfil</h1>
            <div className="header-actions">
              <button type="button" className="tour-restart-button" onClick={startTour}>
                Refazer tour
              </button>
              <ThemeToggle compact />
            </div>
          </div>
          <p>Gerencie suas informações pessoais e preferências de uso do sistema.</p>
        </header>

        <div className="perfil-card">
          <div className="perfil-tabs">
            <button
              type="button"
              className={`tab-item ${activeTab === 'informacoes' ? 'active' : ''}`}
              onClick={() => { setActiveTab('informacoes'); setError(''); }}
            >
              Informações Pessoais
            </button>
            <button
              type="button"
              className={`tab-item ${activeTab === 'favoritos' ? 'active' : ''}`}
              onClick={() => { setActiveTab('favoritos'); setError(''); }}
            >
              Preferências
            </button>
          </div>

          <form className="perfil-content" onSubmit={handleSalvar}>
            {error && <div className="error-message-perfil">{error}</div>}

            {activeTab === 'informacoes' ? (
              <>
            <div className="perfil-section-title">
              Informações Pessoais
            </div>

            <div className="form-grid personal-info-grid">
              <div className="form-group">
                <label>Nome completo</label>
                <input type="text" value={safeUser.nome || ''} disabled />
                <span className="input-caption">O nome deve ser alterado via RH central.</span>
              </div>

              <div className="form-group">
                <label>SIAPE</label>
                <input type="text" value={safeUser.siape || ''} disabled />
              </div>

              <div className="form-group">
                <label htmlFor="email">E-mail Corporativo</label>
                <input 
                  type="email" 
                  id="email" 
                  value={formData.email} 
                  onChange={handleChange}
                  required 
                />
              </div>

              {safeUser.is_superuser ? (
                <div className="form-group" ref={dropdownRef}>
                  <label>Departamento/Setor</label>
                  <div
                    className={`custom-select-trigger ${isDropdownOpen ? 'open' : ''}`}
                    onClick={toggleDropdown}
                    style={{ cursor: 'pointer' }}
                  >
                    <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'block', width: '100%' }}>
                      {getSetoresSelecionadosTexto()}
                    </span>
                  </div>
                  {isDropdownOpen && (
                    <div className="custom-select-options" style={{ borderTop: '1.5px solid #003470' }}>
                      <div className="custom-select-search">
                        <input
                          type="text"
                          value={buscaSetor}
                          onChange={(e) => setBuscaSetor(e.target.value)}
                          placeholder="Buscar unidade por sigla, nome ou centro"
                          onClick={(e) => e.stopPropagation()}
                        />
                      </div>
                      <div className="custom-select-list">
                        {setoresFiltrados.map(setor => (
                          <div
                            key={setor.id}
                            className={`custom-option ${formData.id_setores.includes(setor.id) ? 'selected' : ''}`}
                            onClick={() => toggleSetor(setor.id)}
                          >
                            <input type="checkbox" checked={formData.id_setores.includes(setor.id)} readOnly />
                            <span>{getSetorLabel(setor, { completo: true })}</span>
                          </div>
                        ))}
                        {setoresFiltrados.length === 0 && (
                          <div className="custom-option-loading">Nenhuma unidade encontrada.</div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="form-group">
                  <label>Departamento/Setor</label>
                  <input type="text" value={getSetoresSelecionadosTexto()} disabled />
                  <span className="input-caption input-caption-lock">
                    Para alterar seu departamento, solicite ao administrador do sistema.
                  </span>
                </div>
              )}
            </div>

            <div className="perfil-section-title mt">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{marginRight: '8px'}}><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
              Segurança e Senha
            </div>

            <div className="remember-session">
              <label htmlFor="rememberMe">
                <input
                  id="rememberMe"
                  type="checkbox"
                  checked={rememberMeForm}
                  onChange={(event) => setRememberMeForm(event.target.checked)}
                />
                <span>Manter conectado neste dispositivo</span>
              </label>
              <span className="input-caption">
                Quando desativado, sua sessão será encerrada ao fechar esta aba. Sua senha não é armazenada.
              </span>
            </div>

            <div className="form-grid">
              <div className="form-group full-width">
                <label htmlFor="senha_atual">Senha atual</label>
                <input 
                  type="password" 
                  id="senha_atual" 
                  value={formData.senha_atual}
                  onChange={handleChange}
                  placeholder="••••••••" 
                />
              </div>

              <div className="form-group">
                <label htmlFor="nova_senha">Nova senha</label>
                <input 
                  type="password" 
                  id="nova_senha" 
                  value={formData.nova_senha}
                  onChange={handleChange}
                  placeholder="Mínimo 8 caracteres" 
                />
              </div>

              <div className="form-group">
                <label htmlFor="confirmacao_senha">Confirmar nova senha</label>
                <input 
                  type="password" 
                  id="confirmacao_senha" 
                  value={formData.confirmacao_senha}
                  onChange={handleChange}
                  placeholder="Mínimo 8 caracteres" 
                />
              </div>
            </div>
              </>
            ) : (
              <section className="favorite-profile-section">
                <div className="perfil-section-title">Colunas da tabela de Planos de Risco</div>
                <p className="favorite-profile-help">
                  Desmarque as colunas que deseja ocultar na tabela. O tempo sem avanço é contado desde o último monitoramento marcado como avanço; se não houver nenhum, desde a criação do risco.
                </p>
                <div className="column-preferences-list">
                  {[
                    ['numero', '#'],
                    ['criado_ha', 'Criado há'],
                    ['unidade', 'Unidade'],
                    ['dias_sem_avanco_tratamento', 'Tempo sem avanço no tratamento'],
                  ].map(([key, label]) => (
                    <label key={key} className="column-preference-item">
                      <input
                        type="checkbox"
                        checked={Boolean(colunasPlanos[key])}
                        onChange={(event) => setColunasPlanos((atuais) => ({
                          ...atuais,
                          [key]: event.target.checked,
                        }))}
                      />
                      <span>Mostrar coluna “{label}”</span>
                    </label>
                  ))}
                </div>

                <div className="perfil-section-title favorite-list-title">Ordenação de favoritos</div>
                <p className="favorite-profile-help">
                  Escolha se os riscos favoritados devem ficar sempre no topo da tabela.
                </p>
                <div className="column-preferences-list">
                  <label className="column-preference-item">
                    <input
                      type="checkbox"
                      checked={favoritosNoTopo}
                      onChange={(event) => setFavoritosNoTopo(event.target.checked)}
                    />
                    <span>Manter riscos favoritos no topo da tabela</span>
                  </label>
                </div>

                <div className="perfil-section-title favorite-list-title">Riscos Favoritos</div>
                <p className="favorite-profile-help">
                  Para adicionar ou remover um risco dos favoritos, use o ícone de estrela na tabela de Planos de Risco.
                </p>
                {riscosFavoritos.length > 0 ? (
                  <div className="favorite-profile-list">
                    {riscosFavoritos.map((risco) => (
                      <label key={risco.uuid} className="favorite-profile-item">
                        <input
                          type="checkbox"
                          checked={riscosFavoritosSelecionados.includes(risco.uuid)}
                          onChange={(event) => setRiscosFavoritosSelecionados((atuais) =>
                            event.target.checked
                              ? [...atuais, risco.uuid]
                              : atuais.filter((uuid) => uuid !== risco.uuid)
                          )}
                        />
                        <span className="favorite-profile-event">{risco.evento}</span>
                        <span className="favorite-profile-meta">{risco.categoria} · {risco.setor}</span>
                      </label>
                    ))}
                  </div>
                ) : (
                  <p className="favorite-profile-empty">Você ainda não favoritou nenhum risco.</p>
                )}
              </section>
            )}

            <div className="perfil-actions">
              <button type="button" className="btn-cancelar" onClick={() => navigate('/dashboard')}>Cancelar</button>
              <button type="submit" className="btn-salvar" disabled={loading}>
                {loading ? 'Salvando...' : activeTab === 'favoritos' ? 'Salvar Preferências' : 'Salvar Alterações'}
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
};

export default Perfil;
