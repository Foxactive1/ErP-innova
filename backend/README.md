# InNovaERP API

Backend Django REST Framework para a evolução SaaS do InNovaERP. O backend funciona em paralelo ao frontend React/Vite e não altera a persistência local já existente.

## Stack
- Python 3.12+
- Django 5.2 / Django REST Framework
- PostgreSQL Neon via `DATABASE_URL`
- JWT, CORS, filtros e paginação

## Desenvolvimento
```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python manage.py check
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver
```

SQLite é usado somente como fallback local quando `DATABASE_URL` não é fornecida. Em staging/produção, configure uma connection string Neon com SSL e nunca versione credenciais.

## API
- `GET /api/v1/health/` — health check e conectividade DB
- `POST /api/v1/auth/token/` — JWT
- `POST /api/v1/auth/token/refresh/` — renovação JWT
- `GET|POST /api/v1/products/`
- `POST /api/v1/products/{id}/stock-adjustment/` — ajuste positivo ou negativo de estoque
- `GET|POST /api/v1/customers/`
- `GET /api/v1/sales/`
- `POST /api/v1/sales/checkout/`
- `POST /api/v1/sales/{id}/cancel/` — cancelamento e reversão
- `GET|POST /api/v1/finance/` — consulta e criação de despesas

Rotas de negócio exigem JWT e o cabeçalho `X-Company-ID` de uma empresa na qual o usuário tenha membership ativo. Isso aplica isolamento de tenant na camada da API.

## Estoque
O estoque não pode ser alterado pelo CRUD de produtos. Use `stock-adjustment` com `quantity_delta` inteiro diferente de zero e `reason` obrigatório. A API bloqueia saldo negativo e grava saldo final, delta, autor e motivo em StockMovement.

## Vendas e estorno
O checkout usa transação atômica, bloqueio de linha, validação de estoque e cria venda, itens, movimentos e receita. O cancelamento aceita apenas vendas concluídas, restaura as quantidades e gera movimentos de reversão. A receita original é preservada no razão financeiro e uma despesa compensatória de estorno é criada; cancelamentos repetidos são rejeitados.

## Financeiro
O endpoint financeiro permite criar somente despesas com valor positivo. Receitas de vendas são geradas pelo checkout e não podem ser criadas manualmente por essa API. Lançamentos existentes são imutáveis pela API (sem PUT/PATCH/DELETE), preservando o histórico.

## Testes
```bash
pip install -r requirements.txt
pytest
python manage.py check
python manage.py makemigrations --check --dry-run
```

## Deploy staging (Render + Neon)
1. Crie um banco Neon separado para staging.
2. Configure o serviço Render com Root Directory `backend`.
3. Build: `pip install -r requirements.txt && python manage.py collectstatic --noinput && python manage.py migrate`.
4. Start: `gunicorn config.wsgi:application --bind 0.0.0.0:$PORT --workers 2 --threads 4`.
5. Defina `DJANGO_SECRET_KEY`, `DJANGO_DEBUG=0`, `DJANGO_ALLOWED_HOSTS`, `DATABASE_URL`, `CORS_ALLOWED_ORIGINS` e `CSRF_TRUSTED_ORIGINS` como variáveis/segredos no Render.
6. Valide health check, JWT, isolamento, checkout, ajuste de estoque, despesa e cancelamento no staging.

Não realizar deploy de produção nem migrar dados do localStorage sem validação e aceite explícito.
