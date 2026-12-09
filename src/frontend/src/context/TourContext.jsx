import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './AuthContext';
import './tour.css';

const TourContext = createContext(null);

const TOUR_STEPS = [
  {
    title: 'Bem-vindo ao SIGR',
    description: 'Este tour rápido mostra onde encontrar os principais recursos de Gestão de Riscos. Você pode avançar ou pular quando quiser.',
    route: '/dashboard',
  },
  {
    title: 'Criar um plano de risco',
    description: 'Use “Novo Plano” para cadastrar um risco e preencher sua identificação, avaliação e tratamento.',
    route: '/dashboard',
    selector: '[data-tour="create-plan"]',
    fallback: '[data-tour="nav-create-plan"]',
  },
  {
    title: 'Mapa de riscos',
    description: 'No Mapa de Riscos você consulta a distribuição e a prioridade dos riscos cadastrados.',
    route: '/dashboard',
    selector: '[data-tour="nav-map"]',
  },
  {
    title: 'Planos de toda a equipe',
    description: 'Em Planos de Risco você consulta os planos disponíveis para suas unidades, inclusive os criados por outros membros da equipe.',
    route: '/dashboard',
    selector: '[data-tour="nav-plans"]',
  },
  {
    title: 'Favoritos',
    description: 'Na lista de planos, marque riscos com a estrela e use este filtro para exibir somente os favoritos.',
    route: '/planos',
    selector: ['[data-tour="favorites-filter"]', '[data-tour="favorite-star"]'],
  },
  {
    title: 'Monitoramento',
    description: 'Abra um plano para ver seu monitoramento. Na tabela, o atalho de monitoramento leva diretamente a essa seção.',
    route: '/planos',
    selector: '[data-tour="monitor-shortcut"]',
    fallback: '[data-tour="nav-plans"]',
  },
  {
    title: 'Informações pessoais e preferências',
    description: 'Em Editar Perfil você atualiza suas informações pessoais e, na aba Preferências, ajusta colunas e opções da tabela.',
    route: '/dashboard',
    selector: '[data-tour="nav-profile"]',
  },
  {
    title: 'Sua equipe',
    description: 'Acesse Minha Equipe para consultar as pessoas vinculadas às suas unidades.',
    route: '/dashboard',
    selector: '[data-tour="nav-team"]',
  },
  {
    title: 'Pronto para começar',
    description: 'Você pode refazer este tour a qualquer momento pelo Dashboard ou pelo Editar Perfil.',
    route: '/dashboard',
  },
];

function getStorageKey(user) {
  const identifier = user?.uuid || user?.id || user?.siape;
  return identifier ? `sigr:tour-completed:${identifier}` : null;
}

function findTourElements(selectors) {
  if (!selectors) return [];
  const selectorList = Array.isArray(selectors) ? selectors : [selectors];
  return selectorList.flatMap((selector) => [...document.querySelectorAll(selector)]).filter((element) => {
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  });
}

function findVisibleTargets(selectors) {
  return findTourElements(selectors).filter((element) => {
    const rect = element.getBoundingClientRect();
    return rect.right > 0 && rect.bottom > 0
      && rect.left < window.innerWidth && rect.top < window.innerHeight;
  });
}

function getTargetRects(elements) {
  return elements.map((element) => {
    const rect = element.getBoundingClientRect();
    return {
      top: rect.top,
      left: rect.left,
      width: rect.width,
      height: rect.height,
    };
  });
}

function TourOverlay({ stepIndex, onNext, onConfirmSkip }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [targetRects, setTargetRects] = useState([]);
  const [skipConfirmation, setSkipConfirmation] = useState(false);
  const currentStep = TOUR_STEPS[stepIndex];

  useEffect(() => {
    setTargetRects([]);
    if (location.pathname !== currentStep.route) {
      navigate(currentStep.route);
      return undefined;
    }

    let attempts = 0;
    const scrolledTargets = new Set();
    const timer = window.setInterval(() => {
      attempts += 1;
      const visibleTargets = findVisibleTargets(currentStep.selector);
      const targets = visibleTargets.length > 0
        ? visibleTargets
        : findVisibleTargets(currentStep.fallback);

      setTargetRects(getTargetRects(targets));
      const hiddenTarget = findTourElements(currentStep.selector)
        .find((element) => !targets.includes(element) && !element.closest('.sidebar'));
      const hiddenRect = hiddenTarget?.getBoundingClientRect();
      if (
        hiddenTarget
        && !scrolledTargets.has(hiddenTarget)
        && hiddenRect
        && (hiddenRect.top < 0 || hiddenRect.bottom > window.innerHeight)
      ) {
        scrolledTargets.add(hiddenTarget);
        hiddenTarget.scrollIntoView({
            behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
            block: 'center',
          });
      }
      if (attempts >= 15) window.clearInterval(timer);
    }, 100);

    return () => window.clearInterval(timer);
  }, [currentStep, location.pathname, navigate]);

  useEffect(() => {
    const handleViewportChange = () => {
      const targets = findVisibleTargets(currentStep.selector);
      setTargetRects(getTargetRects(
        targets.length > 0 ? targets : findVisibleTargets(currentStep.fallback)
      ));
    };
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);
    return () => {
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [currentStep]);

  function confirmSkip() {
    onConfirmSkip();
    setSkipConfirmation(false);
  }

  return (
    <div className={`tour-backdrop${skipConfirmation ? ' tour-backdrop-warning' : ''}`} role="presentation">
      {!skipConfirmation && (
        <svg
          className="tour-shade"
          viewBox={`0 0 ${window.innerWidth} ${window.innerHeight}`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <mask id={`tour-spotlight-mask-${stepIndex}`} maskUnits="userSpaceOnUse">
              <rect width={window.innerWidth} height={window.innerHeight} fill="white" />
              {targetRects.map((rect, index) => (
                <rect
                  key={index}
                  x={rect.left - 6}
                  y={rect.top - 6}
                  width={rect.width + 12}
                  height={rect.height + 12}
                  rx="12"
                  fill="black"
                />
              ))}
            </mask>
          </defs>
          <rect
            width={window.innerWidth}
            height={window.innerHeight}
            fill="#111827"
            fillOpacity="0.62"
            mask={`url(#tour-spotlight-mask-${stepIndex})`}
          />
        </svg>
      )}
      {!skipConfirmation && targetRects.map((targetRect, index) => (
        <div
          key={`${stepIndex}-${index}`}
          className="tour-spotlight"
          style={{
            top: targetRect.top - 6,
            left: targetRect.left - 6,
            width: targetRect.width + 12,
            height: targetRect.height + 12,
          }}
          aria-hidden="true"
        />
      ))}
      <section
        className={`tour-dialog${skipConfirmation ? ' tour-dialog-warning' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-dialog-title"
      >
        {skipConfirmation ? (
          <>
            <div className="tour-warning-icon" aria-hidden="true">
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
                <path d="M12 9v4m0 4h.01" />
              </svg>
            </div>
            <h2 id="tour-dialog-title">Tem certeza que deseja pular?</h2>
            <p>Você pode refazer o tour pelo Dashboard ou pelo Editar Perfil quando quiser.</p>
            <div className="tour-dialog-actions">
              <button type="button" className="tour-button secondary" onClick={() => {
                setSkipConfirmation(false);
              }}>
                Continuar tour
              </button>
              <button type="button" className="tour-button danger" onClick={confirmSkip}>
                Sim, pular
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="tour-progress">
              <span>Tour pelo sistema</span>
              <span>{stepIndex + 1} de {TOUR_STEPS.length}</span>
            </div>
            <h2 id="tour-dialog-title">{currentStep.title}</h2>
            <p>{currentStep.description}</p>
            <div className="tour-progress-track" aria-hidden="true">
              <span style={{ width: `${((stepIndex + 1) / TOUR_STEPS.length) * 100}%` }} />
            </div>
            <div className="tour-dialog-actions">
              {stepIndex < TOUR_STEPS.length - 1 ? (
                <button type="button" className="tour-button text" onClick={() => {
                  setSkipConfirmation(true);
                }}>
                  Pular tutorial
                </button>
              ) : <span />}
              <button type="button" className="tour-button primary" onClick={onNext}>
                {stepIndex === TOUR_STEPS.length - 1 ? 'Concluir' : 'Próximo'}
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

export function TourProvider({ children }) {
  const { user } = useAuth();
  const location = useLocation();
  const [stepIndex, setStepIndex] = useState(0);
  const [isTourActive, setIsTourActive] = useState(false);
  const storageKey = getStorageKey(user);

  const startTour = useCallback(() => {
    setStepIndex(0);
    setIsTourActive(true);
  }, []);

  const finishTour = useCallback(() => {
    if (storageKey) window.localStorage.setItem(storageKey, 'true');
    setIsTourActive(false);
  }, [storageKey]);

  useEffect(() => {
    if (
      user
      && storageKey
      && location.pathname === '/dashboard'
      && !window.localStorage.getItem(storageKey)
      && !isTourActive
    ) {
      setStepIndex(0);
      setIsTourActive(true);
    }
  }, [user, storageKey, location.pathname, isTourActive]);

  const value = useMemo(() => ({ startTour, isTourActive }), [startTour, isTourActive]);

  function advanceTour() {
    if (stepIndex === TOUR_STEPS.length - 1) {
      finishTour();
    } else {
      setStepIndex((index) => index + 1);
    }
  }

  return (
    <TourContext.Provider value={value}>
      {children}
      {isTourActive && (
        <TourOverlay
          stepIndex={stepIndex}
          onNext={advanceTour}
          onConfirmSkip={finishTour}
        />
      )}
    </TourContext.Provider>
  );
}

export function useTour() {
  const context = useContext(TourContext);
  if (!context) throw new Error('useTour deve ser usado dentro de TourProvider');
  return context;
}
