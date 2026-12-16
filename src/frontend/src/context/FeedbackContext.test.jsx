import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FeedbackProvider, useFeedback } from './FeedbackContext';

const wrapper = ({ children }) => <FeedbackProvider>{children}</FeedbackProvider>;

afterEach(() => {
  vi.useRealTimers();
});

describe('FeedbackContext', () => {
  it('armazena e fecha uma mensagem', () => {
    const { result } = renderHook(() => useFeedback(), { wrapper });

    act(() => {
      result.current.showFeedback({
        type: 'success',
        title: 'Salvo',
        message: 'Dados persistidos.',
        persistent: true,
      });
    });

    expect(result.current.feedback).toEqual(expect.objectContaining({
      type: 'success',
      title: 'Salvo',
      message: 'Dados persistidos.',
      persistent: true,
    }));

    act(() => result.current.hideFeedback());
    expect(result.current.feedback).toBeNull();
  });

  it('remove automaticamente uma mensagem temporária', () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useFeedback(), { wrapper });

    act(() => {
      result.current.showFeedback({ type: 'success', message: 'Concluído.' });
    });
    expect(result.current.feedback).not.toBeNull();

    act(() => vi.advanceTimersByTime(3200));
    expect(result.current.feedback).toBeNull();
  });

  it('lança erro fora do FeedbackProvider', () => {
    expect(() => renderHook(() => useFeedback())).toThrow(
      'useFeedback must be used within FeedbackProvider'
    );
  });
});
