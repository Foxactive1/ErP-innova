# Evolução backend — InNovaERP

## Decisões
- O frontend React/Vite existente permanece preservado.
- O backend nasce em `backend/`, sem substituir os dados locais atuais.
- PostgreSQL Neon é o banco de staging/produção; SQLite é apenas fallback de desenvolvimento.
- Isolamento multiempresa é aplicado por membership ativo e `X-Company-ID`.
- Valores monetários usam Decimal; checkout usa `transaction.atomic` e `select_for_update`.
- JWT é usado para autenticação da API.

## Modelo inicial
Company → Membership / Product / Customer / Sale / StockMovement / FinancialEntry.
Sale → SaleItem. Registros financeiros e movimentos de estoque ficam vinculados à empresa.

## Migração
A estratégia selecionada é banco novo. Não importar automaticamente dados do localStorage nem sobrescrever os dados existentes. A aplicação atual continua disponível e seu backup JSON permanece utilizável. Uma futura ferramenta de importação deverá validar o formato e oferecer prévia, mapeamento de campos e relatório de rejeições.

## Limitações conhecidas do primeiro incremento
- Gestão de empresas e memberships ainda deve ser provisionada pelo Django Admin.
- CRUD e checkout estão cobertos pelo esqueleto de API; cancelamento/estorno, compras, fornecedores, contas a pagar, filiais, auditoria detalhada e assinatura SaaS serão entregues em incrementos subsequentes.
- O frontend ainda não foi conectado à API.
- Não há credenciais Neon nem serviço de staging provisionados neste repositório.

## Critérios para liberar produção
CI verde; migrations revisadas; backup e restore ensaiados; teste de isolamento multi-tenant; teste de concorrência de estoque; JWT/CORS/hosts configurados; smoke test em staging; revisão do fluxo financeiro e aceite explícito.
