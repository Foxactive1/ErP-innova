# InNovaERP

Aplicação demonstrativa de gestão comercial feita com React e Vite. Reúne dashboard, ponto de venda, clientes, produtos, estoque, relatórios e fluxo financeiro em uma interface responsiva.

**Demo publicada:** https://er-p-innova.vercel.app

![Dashboard do InNovaERP](docs/dashboard.png)

## Requisitos

- Node.js 18 ou superior
- npm

## Executar localmente

```bash
npm install
npm run dev
```

O Vite informa a URL local no terminal. Para validar a versão de produção:

```bash
npm run build
npm run preview
```

## Funcionalidades

- Cadastro, edição e consulta de produtos e clientes
- Entrada de estoque, manutenção com controle deslizante, histórico de movimentações e alertas de nível baixo
- Carrinho de PDV com desconto, cliente e forma de pagamento
- Registro de vendas com cancelamento e estorno de estoque/financeiro, e lançamentos financeiros
- Relatório de vendas com exportação CSV, incluindo itens vendidos por produto
- Dashboard com receita real dos últimos 7 dias e condição atual do estoque
- Configurações personalizadas persistidas: empresa, tema, cor de destaque, densidade, pagamento e estoque mínimo padrão, backup em JSON
- Tema claro ou escuro
- Persistência local no navegador via `localStorage`

> Os dados são armazenados no navegador e servem para demonstração. O projeto ainda não possui API ou banco de dados compartilhado entre dispositivos.

## Testes

As regras de venda, datas, relatórios e validações ficam em `src/lib/erp.js`
e têm testes automatizados:

```bash
npm test
```

## Publicação

O projeto pode ser publicado no Vercel como aplicação Vite. Use `npm run build` como comando de build e `dist` como diretório de saída. O passo a passo de CI, deploy e vitrine está em [docs/publicacao.md](docs/publicacao.md).
