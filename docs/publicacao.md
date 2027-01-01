# Publicação e vitrine

Passos manuais do dono do repositório, nesta ordem:

1. **CI**: criar `.github/workflows/ci.yml` pela web do GitHub com o conteúdo
   preparado no pacote (a integração não tem permissão de workflows). O
   primeiro push dispara testes e build.
2. **Deploy**: importar o repositório na Vercel como aplicação Vite
   (build `npm run build`, saída `dist`). Depois do deploy, colar a URL no
   topo do README e no campo Website do repositório.
3. **Descrição do repositório**: `InNovaERP — demo de gestão comercial em
   React + Vite: PDV, clientes, produtos, estoque, financeiro e relatórios,
   com persistência local.`
4. **Screenshot**: abrir a demo publicada, capturar o dashboard em tema
   escuro, salvar como `docs/dashboard.png` e referenciar no README.
