# Publicação e vitrine

Passos manuais do dono do repositório, nesta ordem:

1. **CI**: criar `.github/workflows/ci.yml` pela web do GitHub com o conteúdo
   preparado no pacote (a integração não tem permissão de workflows). O
   primeiro push dispara testes e build.
2. **Deploy**: feito. Produção pública em https://er-p-innova.vercel.app,
   conferida em 2027-01-01 com o build atual. Falta só colar essa URL no
   campo Website do repositório.
3. **Descrição do repositório**: `InNovaERP — demo de gestão comercial em
   React + Vite: PDV, clientes, produtos, estoque, financeiro e relatórios,
   com persistência local.`
4. **Screenshot**: capturado (desktop e celular, tema escuro) e entregue
   em pacote ao dono; a integração não publica arquivo binário. Subir
   `dashboard.png` para `docs/` pela web do GitHub e referenciar no README
   com `![Dashboard do InNovaERP](docs/dashboard.png)`.
