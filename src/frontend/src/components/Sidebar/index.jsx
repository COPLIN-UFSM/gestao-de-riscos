import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import './styles.css';

const obterIdNotificacao = (grupo) =>
  `${grupo.plano_uuid}-${grupo.mencionado_por}-${grupo.ids.join('-')}`;

const NotificacaoToast = ({ grupo, onOpen, onExpire }) => {
  const [hovered, setHovered] = useState(false);
  const [saindo, setSaindo] = useState(false);
  const timeoutPrincipal = useRef(null);
  const timeoutFade = useRef(null);
  const onExpireRef = useRef(onExpire);

  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  useEffect(() => {
    if (hovered) {
      if (timeoutPrincipal.current) clearTimeout(timeoutPrincipal.current);
      if (timeoutFade.current) clearTimeout(timeoutFade.current);
      return undefined;
    }

    timeoutPrincipal.current = setTimeout(() => {
      setSaindo(true);
      timeoutFade.current = setTimeout(() => onExpireRef.current(), 450);
    }, 10000);

    return () => {
      if (timeoutPrincipal.current) clearTimeout(timeoutPrincipal.current);
      if (timeoutFade.current) clearTimeout(timeoutFade.current);
    };
  }, [hovered]);

  return (
    <button
      type="button"
      className={`notificacao-toast${saindo ? ' saindo' : ''}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      onClick={() => onOpen(grupo)}
    >
      <span className="notificacao-contador">{grupo.quantidade}</span>
      <span className="notificacao-texto">
        comentário{grupo.quantidade === 1 ? '' : 's'} no plano
        {' '}
        <strong>{grupo.plano_evento}</strong>
        {' '}por {grupo.mencionado_por}
      </span>
    </button>
  );
};

const Sidebar = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  const safeUser = user || {};
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [notificacoes, setNotificacoes] = useState({ quantidade: 0, grupos: [] });
  const [notificacoesVisiveis, setNotificacoesVisiveis] = useState([]);

  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth > 1200) {
        setIsMobileMenuOpen(false);
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    document.body.style.overflow = isMobileMenuOpen ? 'hidden' : '';

    return () => {
      document.body.style.overflow = '';
    };
  }, [isMobileMenuOpen]);

  useEffect(() => {
    if (!safeUser.id) return;
    api.get('/riscos/notificacoes/')
      .then((res) => {
        setNotificacoes(res.data);
        setNotificacoesVisiveis(
          res.data.grupos.map((grupo) => `${grupo.plano_uuid}-${grupo.mencionado_por}-${grupo.ids.join('-')}`)
        );
      })
      .catch((err) => console.error('Erro ao carregar notificações:', err));
  }, [safeUser.id]);

  const getInitials = (name) => {
    if (!name) return 'GU';
    const parts = name.split(' ');
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name[0].toUpperCase();
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const handleNavigate = (path) => {
    navigate(path);
    setIsMobileMenuOpen(false);
  };

  const abrirNotificacao = async (grupo) => {
    try {
      await api.post('/riscos/notificacoes/marcar-lidas/', { ids: grupo.ids });
      setNotificacoes((atual) => ({
        quantidade: Math.max(0, atual.quantidade - grupo.quantidade),
        grupos: atual.grupos.filter((item) => item !== grupo),
      }));
      setNotificacoesVisiveis((atuais) =>
        atuais.filter((id) => id !== obterIdNotificacao(grupo))
      );
    } catch (err) {
      console.error('Erro ao marcar notificação como lida:', err);
    }
    navigate(`/planos/${grupo.plano_uuid}#comentarios`);
  };

  const semEquipe = !safeUser.is_superuser && Array.isArray(safeUser.setores) && safeUser.setores.length === 0;

  const diasRestantes = () => {
    if (!safeUser.sem_equipe_desde) return 7;
    const desde = new Date(safeUser.sem_equipe_desde);
    const passados = Math.floor((Date.now() - desde.getTime()) / 86400000);
    return Math.max(0, 7 - passados);
  };

  const navItems = [
    {
      label: 'Dashboard',
      path: '/dashboard',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="7" height="7"></rect>
          <rect x="14" y="3" width="7" height="7"></rect>
          <rect x="14" y="14" width="7" height="7"></rect>
          <rect x="3" y="14" width="7" height="7"></rect>
        </svg>
      ),
    },
    {
      label: 'Planos de Risco',
      path: '/planos',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
          <polyline points="14 2 14 8 20 8"></polyline>
          <line x1="16" y1="13" x2="8" y2="13"></line>
          <line x1="16" y1="17" x2="8" y2="17"></line>
          <polyline points="10 9 9 9 8 9"></polyline>
        </svg>
      ),
    },
    {
      label: 'Novo Plano',
      path: '/novo-plano',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
          <line x1="12" y1="8" x2="12" y2="16"></line>
          <line x1="8" y1="12" x2="16" y2="12"></line>
        </svg>
      ),
    },
    {
      label: 'Mapa de Riscos',
      path: '/mapa',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="7" height="7"></rect>
          <rect x="14" y="3" width="7" height="7"></rect>
          <rect x="14" y="14" width="7" height="7"></rect>
          <rect x="3" y="14" width="7" height="7"></rect>
          <path d="M7 10v4M17 10v4M10 7h4M10 17h4"></path>
        </svg>
      ),
    },
    {
      label: 'Minha Equipe',
      path: '/equipe',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
          <circle cx="9" cy="7" r="4"></circle>
          <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
          <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
        </svg>
      ),
    },
  ];

  if (safeUser.is_superuser) {
    navItems.push({
      label: 'Gestão de Usuários',
      path: '/usuarios',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
          <circle cx="9" cy="7" r="4"></circle>
          <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
          <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
          <line x1="19" y1="8" x2="23" y2="8"></line>
          <line x1="21" y1="6" x2="21" y2="10"></line>
        </svg>
      ),
    });
    navItems.push({
      label: 'Unidades UFSM',
      path: '/unidades',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 21h18"></path>
          <path d="M5 21V7l8-4v18"></path>
          <path d="M19 21V11l-6-4"></path>
          <path d="M9 9v.01"></path>
          <path d="M9 13v.01"></path>
          <path d="M9 17v.01"></path>
        </svg>
      ),
    });
  }

  return (
    <>
      {notificacoesVisiveis.length > 0 && (
        <div className="notificacoes-toast-container" aria-live="polite" aria-label="Notificações de menções">
          {notificacoes.grupos
            .filter((grupo) => notificacoesVisiveis.includes(obterIdNotificacao(grupo)))
            .map((grupo) => (
              <NotificacaoToast
                key={obterIdNotificacao(grupo)}
                grupo={grupo}
                onOpen={abrirNotificacao}
                onExpire={() => setNotificacoesVisiveis((atuais) =>
                  atuais.filter((id) => id !== obterIdNotificacao(grupo))
                )}
              />
            ))}
        </div>
      )}
      <button
        type="button"
        className={`mobile-nav-toggle ${isMobileMenuOpen ? 'open' : ''}`}
        onClick={() => setIsMobileMenuOpen((prev) => !prev)}
        aria-label={isMobileMenuOpen ? 'Fechar navegação' : 'Abrir navegação'}
      >
        {isMobileMenuOpen ? (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        ) : (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <line x1="4" y1="7" x2="20" y2="7"></line>
            <line x1="4" y1="12" x2="20" y2="12"></line>
            <line x1="4" y1="17" x2="20" y2="17"></line>
          </svg>
        )}
      </button>

      <div
        className={`sidebar-overlay ${isMobileMenuOpen ? 'visible' : ''}`}
        onClick={() => setIsMobileMenuOpen(false)}
      ></div>

      {semEquipe && (
        <div className="sem-equipe-banner">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
            <line x1="12" y1="9" x2="12" y2="13"></line>
            <line x1="12" y1="17" x2="12.01" y2="17"></line>
          </svg>
          <span>
            Você está sem departamento.{' '}
            <strong>Solicite sua realocação ao administrador.</strong>{' '}
            {diasRestantes() > 0
              ? `Seu acesso será bloqueado em ${diasRestantes()} dia${diasRestantes() !== 1 ? 's' : ''}.`
              : 'Seu acesso será bloqueado em breve.'}
          </span>
        </div>
      )}

      <aside className={`sidebar ${isMobileMenuOpen ? 'mobile-open' : ''}`}>
        <div className="sidebar-logo">
          {/* <div className="logo-icon">
            <img src="/logo.png" alt="Logo Gestão de Riscos" />
          </div> */}
          <div className="logo-text">
            <h2>Gestão de Riscos</h2>
            <p>MIRAI TECH</p>
          </div>
        </div>

        <nav className="sidebar-nav">
          {navItems.map((item) => (
            <div
              key={item.path}
              className={`nav-item ${location.pathname === item.path ? 'active' : ''}`}
              data-tour={{
                '/planos': 'nav-plans',
                '/novo-plano': 'nav-create-plan',
                '/mapa': 'nav-map',
                '/equipe': 'nav-team',
              }[item.path]}
              onClick={() => handleNavigate(item.path)}
            >
              {item.icon}
              <span>{item.label}</span>
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="user-info">
            <div className="user-avatar">{getInitials(safeUser.nome)}</div>
            <div className="user-details">
              <p className="user-name" title={safeUser.nome}>{safeUser.nome || 'Gestor'}</p>
              <p className="user-siape">SIAPE: {safeUser.siape || '-------'}</p>
            </div>
          </div>

          <div className="user-options">
            <div className="option-link" data-tour="nav-profile" onClick={() => handleNavigate('/perfil')}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
              </svg>
              Editar Perfil
            </div>
            <div className="option-link logout" onClick={handleLogout}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
                <polyline points="16 17 21 12 16 7"></polyline>
                <line x1="21" y1="12" x2="9" y2="12"></line>
              </svg>
              Sair do Sistema
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
