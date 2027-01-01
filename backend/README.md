# InNovaERP API

Backend Django REST Framework para a evolução SaaS do InNovaERP. Este serviço é adicionado em paralelo ao frontend Vite; a branch `main` e a persistência local existente permanecem intactas.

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
python manage.py makemigrations core
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver
```

SQLite é usado somente como fallback local quando DATABASE_URL não é fornecida. Em staging/produção, configure DATABASE_URL do Neon com SSL e nunca versione credenciais.

## API inicial
- `GET /api/v1/health/` — health check e conectividade DB
- `POST /api/v1/auth/token/` — JWT
- `POST /api/v1/auth/token/refresh/` — renovação JWT
- `GET|POST /api/v1/products/`
- `GET|POST /api/v1/customers/`
- `GET /api/v1/sales/`
- `POST /api/v1/sales/checkout/`
- `GET /api/v1/finance/`

Rotas de negócio exigem JWT e o cabeçalho `X-Company-ID` de uma empresa na qual o usuário tenha membership ativo. Isso aplica isolamento de tenant na camada da API.

## Checkout
O endpoint de checkout recebe `items: [{product, quantity}]`, `discount`, `payment_method` e opcionalmente `customer`. A operação usa transação atômica e bloqueio de linha para validar estoque, criar venda/itens, registrar movimentação e gerar entrada financeira.

## Testes
```bash
pip install -r requirements.txt
pytest
python manage.py check --deploy
```

## Deploy staging (Render + Neon)
1. Crie um banco Neon separado para staging e copie a connection string pooled ou direct com `sslmode=require`.
2. Crie Web Service apontando para este repositório e branch `feature/innovaerp-backend-postgresql`.
3. Root Directory: `backend`; Build: `pip install -r requirements.txt && python manage.py collectstatic --noinput && python manage.py migrate`; Start: `gunicorn config.wsgi:application --bind 0.0.0.0:$PORT --workers 2 --threads 4`.
4. Defina `DJANGO_SECRET_KEY`, `DJANGO_DEBUG=0`, `DJANGO_ALLOWED_HOSTS`, `DATABASE_URL`, `CORS_ALLOWED_ORIGINS` e `CSRF_TRUSTED_ORIGINS`.
5. Valide `/api/v1/health/`, login JWT, isolamento entre empresas, checkout e estorno antes de qualquer produção.

Nenhum deploy é disparado automaticamente por este commit. O banco Neon e os segredos precisam ser provisionados no ambiente de staging.
