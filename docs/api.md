# API

## Visao geral

O backend expoe uma API REST organizada em dois grandes grupos:

- `/api/usuarios/`
- `/api/riscos/`

O projeto utiliza **Token Authentication** com Django REST Framework. Rotas publicas sao apenas login, recuperacao de senha e listagem simples de unidades. Todas as demais exigem token valido no header `Authorization: Token <token>`.

Uma coleção Postman com todos os endpoints esta disponivel na raiz do repositorio:

```text
postman/Gestao_Risco_UFSM.postman_collection.json
```

Importe-a diretamente no Postman para testar a API com exemplos prontos de corpo e headers.

A especificação OpenAPI, gerada a partir das rotas e serializers do Django REST Framework, está disponível em
[openapi.yaml](openapi.yaml). O workflow documental valida e atualiza esse arquivo; as descrições de negócio desta
página e os exemplos da coleção Postman continuam sujeitos a revisão.

---

## Rotas de usuarios

### Autenticacao

- `POST /api/usuarios/login/`
  - autentica um usuario com `siape` e `senha`;
  - retorna o token de acesso e os dados do usuario.

- `GET /api/usuarios/me/`
  - retorna os dados do usuario autenticado: `uuid`, `siape`, `nome`, `email`, `setores`, `cargo`, `ativo`, `is_superuser` e `sem_equipe_desde`.

- `PATCH /api/usuarios/me/`
  - atualiza e-mail e senha do usuario autenticado;
  - o campo `id_setores` (unidade/departamento) so pode ser alterado pelo superusuario; gestores comuns nao podem trocar o proprio setor via este endpoint.

---

### Cadastro de gestores (restrito a superusuario)

- `POST /api/usuarios/registro/`
  - cria um novo gestor no sistema;
  - **requer autenticacao e perfil superusuario**;
  - payload: `siape`, `nome`, `email`, `senha`, `id_setores`, `cargo`;
  - campo `cargo`: `"gestor"` (padrao) ou `"gestor_adm"`;
  - retorna os dados do usuario criado (sem token).

---

### Gestao administrativa de usuarios (superusuario only)

- `GET /api/usuarios/gestores/`
  - lista todos os usuarios cadastrados (ativos e inativos);
  - suporta busca por `search` (nome, SIAPE ou e-mail) e paginacao.

- `DELETE /api/usuarios/gestores/{uuid}/`
  - **soft delete**: desativa o usuario (ativo=False) sem remover do banco;
  - nao e permitido desativar superusuarios ou a propria conta.

- `POST /api/usuarios/gestores/{uuid}/reativar/`
  - reativa um usuario previamente desativado.

---

### Unidades e equipe

- `GET /api/usuarios/setores/`
  - lista as unidades/departamentos disponiveis;
  - endpoint publico, nao exige autenticacao.

- `GET /api/usuarios/setores/admin/`
  - listagem administrativa completa com busca, filtros e paginacao;
  - requer superusuario.

#### Parametros de filtro — `GET /api/usuarios/setores/admin/`

| Parametro   | Tipo   | Descricao                                 |
|-------------|--------|-------------------------------------------|
| `search`    | string | Busca por nome, sigla ou label da unidade |
| `centro`    | string | Filtra pelo campo `sigla_centro`          |
| `tipo`      | string | Filtra pelo campo `tipo_unidade`          |
| `page`      | int    | Numero da pagina (default: 1)             |
| `page_size` | int    | Itens por pagina (default: 20)            |

- `GET /api/usuarios/setores/{id}/membros/`
  - lista os membros vinculados ao setor.

- `POST /api/usuarios/setores/{id}/adicionar_membro/`
  - adiciona um usuario ao setor pelo `siape`;
  - **requer cargo `gestor_adm` ou superusuario**;
  - ao adicionar, limpa o campo `sem_equipe_desde` do usuario adicionado.

- `POST /api/usuarios/setores/{id}/remover_membro/`
  - remove um usuario do setor;
  - **requer cargo `gestor_adm` ou superusuario**;
  - se o usuario ficar sem nenhum setor, registra `sem_equipe_desde` com a data/hora atual; apos 7 dias sem setor, o acesso e bloqueado automaticamente.

---

### Recuperacao de senha

- `POST /api/usuarios/recuperar-senha/enviar/`
  - solicita um link temporario de redefinicao; por seguranca, a resposta não informa se o e-mail existe;
  - o link é enviado apenas quando o endereço corresponde a uma conta.

- `POST /api/usuarios/recuperar-senha/redefinir/`
  - recebe `uid`, `token`, `nova_senha` e `confirmacao_senha`;
  - redefine a senha se o token assinado ainda for válido, por até uma hora;
  - invalida o token usado e revoga os tokens de autenticação existentes.

---

## Rotas de riscos

### Estrutura estrategica (PDI)

- `GET /api/riscos/desafios/`
  - lista os desafios do PDI.

- `GET /api/riscos/objetivos/`
  - lista os objetivos do PDI; filtrados por desafio no frontend.

- `GET /api/riscos/macroprocessos/`
  - lista os macroprocessos vinculaveis a um risco.

- `GET|POST /api/riscos/processos/`
  - lista e cadastra processos; um processo exige categoria, macroprocesso e pelo menos uma unidade;
  - aceita `?unidade=<id>` para listar somente processos compartilhados com a unidade.

- `GET|PATCH|DELETE /api/riscos/processos/{id}/`
  - detalha, atualiza ou desativa um processo.

---

### Planos de risco (CRUD principal)

- `GET /api/riscos/planos/`
  - lista os planos de risco ativos com suporte a filtros, busca e paginacao;
  - superusuarios podem incluir registros desativados com `?incluir_inativos=true`.

- `POST /api/riscos/planos/`
  - cria um novo plano de risco (apenas para setores do usuario).

- `GET /api/riscos/planos/{uuid}/`
  - retorna um plano especifico com todos os detalhes.

- `PATCH /api/riscos/planos/{uuid}/`
  - atualiza campos de um plano existente (apenas do setor do usuario).

- `DELETE /api/riscos/planos/{uuid}/`
  - **soft delete**: desativa o plano (ativo=False) e propaga a desativacao para PlanoAcao e Monitoramento vinculados;
  - o registro permanece no banco e pode ser consultado por superusuarios.

- `POST /api/riscos/planos/{uuid}/duplicar/`
  - cria uma copia do plano de risco, incluindo os planos de acao vinculados;
  - retorna o novo plano com seu proprio UUID.

- `GET /api/riscos/planos/{uuid}/historico/`
  - retorna o historico de alteracoes do plano em ordem cronologica decrescente;
  - cada entrada contem `usuario_nome`, `data_hora` e `descricao` da acao realizada.

#### Parametros de filtro — `GET /api/riscos/planos/`

| Parametro          | Tipo    | Descricao                                                                  |
|--------------------|---------|----------------------------------------------------------------------------|
| `search`           | string  | Busca por evento, causa, consequencia, macroprocesso, objetivo e responsavel |
| `setor`            | int     | Filtra pelo ID da unidade/setor                                            |
| `categoria`        | string  | Filtra pela categoria do risco                                             |
| `data_inicio`      | date    | Filtra planos com data de inicio >= valor (ISO)                            |
| `data_fim`         | date    | Filtra planos com data de fim <= valor (ISO)                               |
| `ordenacao`        | string  | `asc`, `desc`, `nivel_asc`, `nivel_desc`, `prazo_asc` ou `prazo_desc`     |
| `page`             | int     | Numero da pagina                                                           |
| `incluir_inativos` | boolean | `true` para incluir desativados (somente superusuario)                     |

---

### Dashboard gerencial

- `GET /api/riscos/planos/dashboard/`
  - retorna dados consolidados do sistema para exibicao na dashboard.

#### Parametros de filtro — `GET /api/riscos/planos/dashboard/`

| Parametro     | Tipo   | Descricao                          |
|---------------|--------|------------------------------------|
| `setor`       | int    | Filtra dados pelo ID da unidade    |
| `data_inicio` | date   | Filtra planos a partir dessa data  |
| `data_fim`    | date   | Filtra planos ate essa data        |
| `search`      | string | Busca textual sobre os planos      |

---

### Mapa de riscos (analytics)

- `GET /api/riscos/planos/mapa-analytics/`
  - retorna dados analiticos para o mapa de riscos.

#### Parametros de filtro — `GET /api/riscos/planos/mapa-analytics/`

| Parametro   | Tipo   | Descricao                      |
|-------------|--------|--------------------------------|
| `setor`     | int    | Filtra pelo ID da unidade      |
| `categoria` | string | Filtra pela categoria do risco |

---

### Estatisticas resumidas

- `GET /api/riscos/planos/estatisticas/`
  - retorna contagens rapidas de riscos por nivel.

---

### Exportacoes

- `GET /api/riscos/planos/exportar-excel/`
  - exporta a lista filtrada de planos em formato Excel (`.xlsx`); aceita os mesmos parametros de filtro da listagem.

- `GET /api/riscos/planos/exportar-relatorio/`
  - exporta um relatorio gerencial consolidado em formato PDF, com distribuicao por categoria, unidade e nivel de risco.

- `GET /api/riscos/planos/{uuid}/exportar-excel/`
  - exporta o plano individual em formato Excel.

- `GET /api/riscos/planos/{uuid}/exportar-pdf/`
  - exporta o plano individual em formato PDF.

---

### Planos de acao e monitoramentos

- `GET|POST /api/riscos/acoes/`
  - lista e cria planos de acao vinculados a um risco;
  - suporta filtro `?risco=<uuid>` para retornar apenas as acoes de um plano especifico;
  - no payload de criacao, o campo `risco` aceita o UUID do risco (nao o ID interno);
  - campo `progresso` (0–100): calculado automaticamente com base no status da acao, mas pode ser sobrescrito manualmente.

- `GET|PATCH|DELETE /api/riscos/acoes/{id}/`
  - detalha, atualiza ou desativa (soft delete) um plano de acao.

- `GET|POST /api/riscos/monitoramentos/`
  - lista e cria registros de monitoramento;
  - suporta filtro `?risco=<uuid>` para retornar apenas os monitoramentos de um plano especifico;
  - no payload de criacao, o campo `risco` aceita o UUID do risco (nao o ID interno).
  - aceita `avancou_tratamento` (booleano), que identifica um registro como avanço no tratamento;
  - a listagem de planos inclui `dias_sem_avanco_tratamento`, calculado desde o último monitoramento marcado como avanço ou, na ausência dele, desde a criação do risco.

- `GET|PATCH|DELETE /api/riscos/monitoramentos/{id}/`
  - detalha, atualiza ou desativa (soft delete) um monitoramento.

- `GET|POST /api/riscos/comentarios-monitoramento/`
  - lista e cria comentários vinculados a um monitoramento;
  - aceita `?monitoramento=<id>` e registra automaticamente o usuário autenticado como autor.

- `GET|PATCH|DELETE /api/riscos/comentarios-monitoramento/{id}/`
  - permite consultar comentários; somente o autor pode editar ou excluir.

---

## Observacoes importantes

- a listagem de unidades (`/api/usuarios/setores/`) e publica e nao exige autenticacao;
- o cadastro de novos usuarios (`/api/usuarios/registro/`) exige superusuario — nao ha auto-cadastro publico;
- adicionar e remover membros de equipe exige `cargo = gestor_adm` ou superusuario;
- operacoes `DELETE` nos recursos de riscos sao **soft delete**: os dados permanecem no banco marcados como `ativo=False`;
- campos `nivel_risco` e `nivel_residual` sao calculados automaticamente pelo backend no `save()` do model;
- ao associar um processo ao risco, o macroprocesso do processo é aplicado automaticamente; durante a transição, riscos sem processo ainda exigem macroprocesso;
- identificadores publicos (URLs, respostas da API) usam sempre `uuid` — IDs internos sequenciais nunca sao expostos ao cliente;
- a edicao de riscos respeita o vinculo do usuario com a unidade correspondente (permissao `PertenceAoSetorDoRisco`);
- gestores sem setor ha mais de 7 dias tem o acesso bloqueado automaticamente; o campo `sem_equipe_desde` na resposta de `/api/usuarios/me/` indica quando o bloqueio comecara.
