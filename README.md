![Preview do Sistema](images/preview.gif)

![Arquitetura do sistema](docs/images/generated/architecture.svg)

# Gestão de Risco UFSM - Mirai Tech

Sistema web para gestão e monitoramento de riscos institucionais da UFSM, com backend em Django REST Framework e frontend em React. O desenvolvimento e os testes usam SQLite; a produção conecta-se ao DB2 institucional.

## Sumário

* [Pré-requisitos](#pré-requisitos)
* [Instalação](#instalação)
* [Instruções de uso](#instruções-de-uso)
* [Contato](#contato)
* [Bibliografia](#bibliografia)

## Pré-requisitos

Para executar o projeto localmente, é necessário ter:

- Python 3.11 ou 3.12;
- Node.js 18 ou superior;
- Docker com suporte a Compose;
- Git;
- acesso à internet para instalar dependências.

O projeto pode ser executado tanto em **Windows 11** quanto em **Ubuntu/Linux**, com backend rodando localmente e banco SQLite em arquivo. O Docker Compose é destinado à aplicação em produção e não cria um container de banco.

| Configuração        | Valor                                     |
|---------------------|-------------------------------------------|
| Sistema operacional | Windows 11 ou Ubuntu 22.04+               |
| Processador         | Intel Core i5 / Ryzen 5 ou equivalente    |
| Memória RAM         | 8 GB ou mais                              |
| Python              | 3.11 ou 3.12                              |
| Node.js             | 18+ recomendado                           |
| Docker              | Docker Desktop ou Docker Engine + Compose |

## Instalação

### 1. Clonar o repositório

```bash
git clone <url-do-repositorio>
cd software-formularios-mirai-tech
```

### 2. Criar o ambiente virtual

```bash
python -m venv .venv
```

### 3. Ativar o ambiente virtual

No **Windows 11**:

```powershell
.\.venv\Scripts\Activate.ps1
```

No **Ubuntu/Linux**:

```bash
source .venv/bin/activate
```

### 4. Instalar dependências do backend

```bash
pip install -r requirements.txt
```

### 5. Criar o arquivo de ambiente

No **Windows 11**:

```powershell
Copy-Item .env.example .env
```

No **Ubuntu/Linux**:

```bash
cp .env.example .env
```

O perfil local usa SQLite e não precisa de configuração de banco; se `SECRET_KEY` ficar vazia, o perfil de desenvolvimento usa uma chave local padrão. O `.env.example` contém campos de conexão DB2, usados somente em produção. Preencha `SECRET_KEY`, `ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS` e `DB_*` com os valores fornecidos pelos administradores antes de implantar.

### 6. Preparar o banco local

```bash
python manage.py migrate
```

O comando cria as tabelas a partir das migrations versionadas. As migrations também inserem dados de referência do PDI e das unidades da UFSM. `makemigrations` só deve ser executado ao alterar modelos.

### 7. Popular dados de apresentação (opcional)

```bash
python manage.py seed_apresentacao
```

Esse comando apaga dados de usuários e riscos antes de criar registros de demonstração; use-o apenas em um banco local descartável.

Para produção, configure o `.env` no servidor e execute `docker compose up -d`. O serviço conecta-se ao DB2 externo configurado em `DB_*`; o Compose não cria o banco de dados.

Acesso do administrador:

```text
SIAPE: 202512603
Senha: 12345678
```

Senha padrão dos gestores:

```text
Sigr@2025
```

### 9. Instalar dependências do frontend

```bash
cd src/frontend
npm install
cd ../..
```

## Instruções de uso

Depois da instalação, utilize três terminais.

### Terminal 1 - backend

No **Windows 11**:

```powershell
.\.venv\Scripts\Activate.ps1
python manage.py runserver
```

No **Ubuntu/Linux**:

```bash
source .venv/bin/activate
python manage.py runserver
```

### Terminal 2 - frontend

```bash
cd src/frontend
npm run dev
```

### Terminal 3 - testes

No **Windows 11**:

```powershell
.\.venv\Scripts\Activate.ps1
python -m pytest
```

No **Ubuntu/Linux**:

```bash
source .venv/bin/activate
python -m pytest
```

### Validação de qualidade

Lint do backend:

```bash
python -m ruff check .
```

Lint do frontend:

```bash
cd src/frontend
npm run lint
```

Build do frontend:

```bash
cd src/frontend
npm run build
```

## Fluxo esperado

1. O backend ficará disponível em `http://localhost:8000/`.
2. O frontend ficará disponível em `http://localhost:5173/`.
3. O backend local usa o arquivo `dev.sqlite3`; testes usam SQLite em memória.
4. O cadastro de usuários consumirá as unidades/departamentos disponíveis pelo endpoint público `/api/usuarios/setores/`.
5. As principais rotas de autenticação e gestão de riscos ficarão expostas sob `/api/usuarios/` e `/api/riscos/`.

## Contato

O repositório foi originalmente desenvolvido por <br>
- [Enzo Miguel]()
- [Isaac Silva]()
- [Matheus Gabriel]()
- [Joloano]()
- [Pablo]()

## Bibliografia

* [Documentação Django](https://docs.djangoproject.com/)
* [Documentação Django REST Framework](https://www.django-rest-framework.org/)
* [Documentação React](https://react.dev/)
* [Documentação Vite](https://vite.dev/)
* [Documentação SQLite](https://www.sqlite.org/docs.html)
* [Documentação IBM Db2](https://www.ibm.com/docs/en/db2)
* [Documentação Docker Compose](https://docs.docker.com/compose/)
