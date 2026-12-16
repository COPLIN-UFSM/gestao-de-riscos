import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import FeedbackToast from './index';
import { useFeedback } from '../../context/FeedbackContext';

vi.mock('../../context/FeedbackContext', () => ({
  useFeedback: vi.fn(),
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe('FeedbackToast', () => {
  it('não renderiza nada sem mensagem', () => {
    useFeedback.mockReturnValue({ feedback: null, hideFeedback: vi.fn() });
    const { container } = render(<FeedbackToast />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renderiza título, mensagem e permite fechar', () => {
    const hideFeedback = vi.fn();
    useFeedback.mockReturnValue({
      feedback: {
        type: 'success',
        title: 'Operação concluída',
        message: 'Plano salvo com sucesso.',
      },
      hideFeedback,
    });
    render(<FeedbackToast />);

    expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByText('Operação concluída')).toBeInTheDocument();
    expect(screen.getByText('Plano salvo com sucesso.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Fechar mensagem' }));
    expect(hideFeedback).toHaveBeenCalledOnce();
  });

  it('usa título padrão para feedback desconhecido', () => {
    useFeedback.mockReturnValue({
      feedback: { type: 'desconhecido', message: 'Mensagem informativa.' },
      hideFeedback: vi.fn(),
    });
    render(<FeedbackToast />);
    expect(screen.getByText('Aviso')).toBeInTheDocument();
  });
});
