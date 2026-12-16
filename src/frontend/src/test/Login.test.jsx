import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Login from '../pages/Login';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useFeedback } from '../context/FeedbackContext';

const navigateMock = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return { ...actual, useNavigate: () => navigateMock };
});

vi.mock('../services/api', () => ({
  default: { post: vi.fn() },
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: vi.fn(),
}));

vi.mock('../context/FeedbackContext', () => ({
  useFeedback: vi.fn(),
}));

vi.mock('../components/ThemeToggle', () => ({
  default: () => <button type="button">Tema</button>,
}));

beforeEach(() => {
  vi.clearAllMocks();
  useAuth.mockReturnValue({
    updateUser: vi.fn(),
    setToken: vi.fn(),
  });
  useFeedback.mockReturnValue({ showFeedback: vi.fn() });
});

function renderLogin() {
  return render(
    <MemoryRouter>
      <Login />
    </MemoryRouter>
  );
}

describe('Login', () => {
  it('exibe os campos e o link de recuperação', () => {
    renderLogin();

    expect(screen.getByLabelText('SIAPE')).toBeInTheDocument();
    expect(screen.getByLabelText('Senha')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Esqueceu a senha?' })).toHaveAttribute(
      'href',
      '/recuperar-senha'
    );
  });

  it('envia credenciais, salva a sessão e navega ao dashboard', async () => {
    const usuario = { id: 7, nome: 'Ana Silva', siape: '1234567' };
    const setToken = vi.fn();
    const updateUser = vi.fn();
    const showFeedback = vi.fn();
    useAuth.mockReturnValue({ setToken, updateUser });
    useFeedback.mockReturnValue({ showFeedback });
    api.post.mockResolvedValue({ data: { token: 'token-teste', usuario } });
    renderLogin();

    fireEvent.change(screen.getByLabelText('SIAPE'), { target: { value: '1234567' } });
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'senha-secreta' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar no Sistema' }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/usuarios/login/', {
        siape: '1234567',
        senha: 'senha-secreta',
      });
    });
    expect(setToken).toHaveBeenCalledWith('token-teste');
    expect(updateUser).toHaveBeenCalledWith(usuario);
    expect(showFeedback).toHaveBeenCalledWith(expect.objectContaining({
      type: 'success',
      title: 'Acesso liberado',
    }));
    expect(navigateMock).toHaveBeenCalledWith('/dashboard');
  });

  it('exibe uma mensagem de erro sem navegar quando o login falha', async () => {
    const showFeedback = vi.fn();
    useFeedback.mockReturnValue({ showFeedback });
    api.post.mockRejectedValue({
      response: { data: { detail: 'Credenciais inválidas' } },
    });
    renderLogin();

    fireEvent.change(screen.getByLabelText('SIAPE'), { target: { value: '0000000' } });
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'incorreta' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar no Sistema' }));

    await waitFor(() => {
      expect(showFeedback).toHaveBeenCalledWith(expect.objectContaining({
        type: 'error',
        title: 'Falha no login',
      }));
    });
    expect(navigateMock).not.toHaveBeenCalled();
  });
});
