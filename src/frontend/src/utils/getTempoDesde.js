const unidadesTempo = [
  { unidade: 'year', segundos: 31536000 },
  { unidade: 'month', segundos: 2592000 },
  { unidade: 'week', segundos: 604800 },
  { unidade: 'day', segundos: 86400 },
  { unidade: 'hour', segundos: 3600 },
  { unidade: 'minute', segundos: 60 },
];

export function getTempoDesde(data, agora = new Date()) {
  const timestamp = new Date(data).getTime();
  if (!Number.isFinite(timestamp) || !Number.isFinite(agora.getTime())) {
    return 'Data indisponível';
  }

  const segundosDecorridos = Math.max(0, Math.floor((agora.getTime() - timestamp) / 1000));
  if (segundosDecorridos < 60) return 'há menos de um minuto';

  const { unidade, segundos } = unidadesTempo.find(({ segundos: unidadeSegundos }) => (
    segundosDecorridos >= unidadeSegundos
  ));
  const quantidade = Math.floor(segundosDecorridos / segundos);
  return new Intl.RelativeTimeFormat('pt-BR', { numeric: 'always' }).format(-quantidade, unidade);
}
