# Homologação hospedada DEV — 14/12/2026

## Evidência do responsável
Ambiente DEV no Cloudflare Pages, commit homologado `13e687a2353cf7d346e04e42b71157092d80f422`, implantação `638d1ada-3922-435a-ba88-146c1621030a`. O responsável informou aprovação de 13/13 itens: tela de login, identificação TESTES, login administrativo, MFA, indicadores, pessoas e lojas fictícias, chamados e tickets, botões de atualização, relatórios, exportações, listagem de funcionários, ausência de NetworkError e logout/novo login. Sem observações. Evidência declarada pelo responsável; não equivale a teste independente de todos os fluxos.

## Evidência técnica anterior
GitHub Actions 49296937247 aprovado, 246 verificações sintéticas contabilizadas. Edge DEV: criar-funcionario v6, definir-senha v5, gerenciar-funcionarios v2, receber-formulario v1 preservada. Arquivos comparados com o candidato; cópias cors.mjs duplicadas e idênticas dentro de cada função. Logs de criar-funcionario confirmaram OPTIONS 200 e 403; demais fluxos dependem da homologação. Deploy automático e previews desativados.

## Pendências obrigatórias antes do corte
- Recuperação por e-mail e contingência MFA de conta descartável, sem alterar senhas ou fatores dos administradores existentes. Confirmar autorização e restrições de usuário comum, CRUD administrativo em dados fictícios, primeira senha e reset de funcionário descartável.
- Forms DEV exclusivamente sintético, sem alterar gatilhos reais. Confirmar jobs, roteamento e integrações.
- Backup lógico criptografado de produção e ensaio de restauração local autorizado, inventário de schema/ACL e plano de rollback; não copiar dados reais para DEV.
- Revisão de privacidade de binários, permissões de planilhas, retenção e fornecedores; auditoria textual não constitui certificação LGPD.
- Avaliar custo/impacto da privatização do GitHub e do GitHub Pages legado; preservar acesso até corte autorizado. Preparar código/infra de produção sem ativar. Aprovação explícita antes de alteração que possa interromper acesso, revogar credenciais ou realizar migração definitiva.

Nenhuma senha, segredo, registro real ou dado pessoal deve constar neste documento.
