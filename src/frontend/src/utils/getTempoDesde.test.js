import { describe, expect, it } from 'vitest';
import { getTempoDesde } from './getTempoDesde';

describe('getTempoDesde', () => {
  const agora = new Date('2026-12-08T12:00:00Z');

  it('informa o tempo decorrido em português', () => {
    expect(getTempoDesde('2026-12-05T12:00:00Z', agora)).toBe('há 3 dias');
  });

  it('informa quando o registro acabou de ser criado', () => {
    expect(getTempoDesde('2026-12-08T11:59:30Z', agora)).toBe('há menos de um minuto');
  });

  it('trata uma data inválida', () => {
    expect(getTempoDesde('data inválida', agora)).toBe('Data indisponível');
  });
});
