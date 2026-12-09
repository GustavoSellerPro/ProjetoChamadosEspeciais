# Homologação local v0.40-SEC — DEV somente
Estado em 09/12/2026: SQL instalado no DEV legado, quatro Edge Functions implantadas, dados exclusivamente sintéticos nos cadastros operacionais. Dois administradores existentes preservados. Produção não foi alterada.
## Interface sem hospedagem
Não publicar esta branch nem utilizar GitHub Pages. Baixar o ZIP da branch sec/v040-isolamento-mfa e extrair em uma pasta local. Usar Node.js já instalado ou versão LTS, sem dependências npm adicionais. No PowerShell aberto na pasta extraída:
```powershell
node --version
node scripts/serve-dev-local.cjs --self-test
node tests/security-v040.cjs
```
Os testes devem mostrar 15 verificações locais e 49 asserções sintéticas de ambiente/MFA. O ensaio anterior em memória não substitui esses testes Node e o teste do navegador.
Obter no Dashboard do projeto DEV (sshhyqywxwpijsosxdvz) exclusivamente a Publishable key (sb_publishable_...). Não copiar a secret key, service_role, senha de banco ou token. Informar somente na sessão local:
```powershell
$env:SELLERPRO_DEV_PUBLISHABLE_KEY = Read-Host "Cole somente a Publishable key do DEV"
node scripts/serve-dev-local.cjs
```
Abrir http://127.0.0.1:8765/ no mesmo computador. O servidor liga apenas nessa interface, verifica Host, serve somente arquivos estáticos permitidos e gera config.js em memória. Não executa upload. A chave publicável é acessível ao navegador por definição; autorização real depende de RLS, Auth e funções. Não enviar chaves, capturas de tokens ou arquivos do backup.
Encerrar com Ctrl+C e `Remove-Item Env:\SELLERPRO_DEV_PUBLISHABLE_KEY -ErrorAction SilentlyContinue`.
## Primeiro teste
Somente login e consultas com um administrador DEV existente: confirmar ambiente DEV, pessoas fictícias, quatro chamados e quatro tickets; testar filtros, atualizações e painel. Não ativar MFA em um administrador existente antes de aprovar recuperação de acesso e validar uma conta de teste. Não redefinir senhas existentes, não acionar links externos reais ou integrações.
## Funções e limites
Implantações iniciais confirmadas: criar-funcionario v5, definir-senha v4, gerenciar-funcionarios v1, receber-formulario v1. As duas primeiras têm gate MFA e mantêm temporariamente o CORS legado por compatibilidade. A terceira permanece condicionada à configuração de ambiente/origens; a quarta bloqueada por flag adicional SELLERPRO_DEV_FORMS_ENABLED e fontes privadas vazias. Não configurar webhooks reais.
Uma nova revisão do código de criar-funcionario (commit c1080f8a3fdee1f6ae44104fd35886cbd83fe573) preparou restrição local opcional, mas a ferramenta bloqueou a implantação. O código registrado não corresponde à revisão publicada v5 após este commit. Não tentar contornar o bloqueio; não ativar flags novas ainda. Completar e homologar a restrição de origem das três funções administrativas, configuração local e recuperação do MFA em etapa separada. Não é necessária migração para Cloudflare para testar consultas locais.
