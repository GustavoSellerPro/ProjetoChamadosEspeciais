# Cloudflare Pages — preparação segura

O diretório `deploy/cloudflare-holding` contém exclusivamente uma página neutra e cabeçalhos. Pode ser publicado sem Supabase, login, dados, scripts ou credenciais. Não é a aplicação.

Para a aplicação, o build deve gerar exclusivamente `dist` com `node scripts/build-static-sec.cjs`, após configurar e homologar a origem, chave publicável do ambiente e flags. A configuração padrão continua inerte. Não publicar a raiz do repositório. Desativar deploys automáticos até aprovação. O arquivo `_headers` do build aplica proteções básicas e uma CSP adicional em modo report-only para verificar compatibilidade antes de restringir scripts e conexões por ambiente. Noindex não é controle de acesso. Não considerar a página de espera ou testes sintéticos prova de isolamento do backend, recuperação de acesso ou conformidade LGPD.

## Revisão adicional
O empacotador aplica `connect-src` em modo obrigatório com apenas o Supabase do ambiente selecionado (HTTPS e WSS), além da CSP mais abrangente em modo de avaliação. Isso é defesa de navegador, não substitui autenticação ou RLS. O pacote textual passa pela inspeção de possíveis dados privados antes da geração do dist; imagens binárias exigem revisão separada. O workflow inspeciona o checkout e o histórico alcançável sem imprimir valores nem nomes de arquivos. Alertas históricos exigem análise antes da privatização e eventual rotação autorizada.
