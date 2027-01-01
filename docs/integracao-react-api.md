# Integração React ↔ Django API

## Objetivo desta etapa
Esta entrega adiciona o cliente HTTP do frontend, configuração da API na tela Configurações e um fluxo de pré-validação que testa conectividade, autenticação JWT e leitura dos quatro recursos disponíveis. O modo local continua sendo o padrão e os dados do localStorage não são modificados.

## Configuração
1. Publique a API Django em um ambiente de staging com HTTPS.
2. Cadastre a empresa e o membership do usuário no Django Admin.
3. Copie o UUID da empresa (Company) e use-o em Configurações → Conexão com API Django.
4. Informe URL base, UUID, usuário e senha e clique em **Testar API e autenticação**.
5. A tela verifica `GET /api/v1/health/`, obtém JWT em `POST /api/v1/auth/token/` e consulta produtos, clientes, vendas e financeiro.

O token de acesso fica apenas em `sessionStorage` na aba atual. A senha não é persistida. O token é apagado pelo navegador ao encerrar a sessão/aba, conforme o comportamento de sessionStorage.

## Contrato de rede
- Todas as chamadas autenticadas enviam `Authorization: Bearer <access>`.
- Todas as chamadas de negócio enviam `X-Company-ID: <uuid>`.
- O cliente suporta respostas DRF paginadas (`results`) e listas simples.
- Erros HTTP preservam status e mensagem para diagnóstico.
- URL base deve apontar para a raiz do serviço Django, sem o sufixo `/api/v1`.

## Limites explícitos
Esta é uma etapa de conexão e pré-validação, não a ativação do modo SaaS completo. A interface ainda opera os cadastros e o PDV pelo armazenamento local; não sincroniza nem migra automaticamente dados. Escritas de produto/cliente, checkout, ajuste de estoque, cancelamento e financeiro serão conectadas em etapa posterior, após validar staging e o mapeamento de IDs UUID do backend. Não habilite operação híbrida de escrita até essa etapa.

## Testes
```bash
npm ci
npm test
npm run build
```

O workflow `.github/workflows/frontend-ci.yml` executa esses três comandos em push e pull request.


## Segunda fase — contratos de domínio e adaptadores

A camada `src/lib/api.js` agora expõe operações REST para CRUD de produtos/clientes, ajuste de estoque, checkout, cancelamento e despesas. Os adaptadores mantêm IDs UUID como strings e convertem explicitamente os nomes dos campos entre a interface e o DRF.

- O frontend trabalha com desconto percentual; o backend recebe valor monetário. O adaptador converte o percentual para valor com base no subtotal.
- O backend grava valores de desconto em moeda, e a leitura calcula o percentual equivalente para os relatórios existentes.
- A interface usa `dinheiro/cartao/pix`; o contrato da API usa `cash/card/pix`.
- O ajuste de estoque é uma operação separada; o CRUD de produto não envia saldo.
- Esta fase prepara e testa os contratos, mas ainda não troca automaticamente o estado local nem executa mutações remotas na interface. Isso será ativado em uma fase seguinte, após configuração e validação de staging.
