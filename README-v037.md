# v0.37 — Usabilidade e reuniões (TESTES)

Escopo reduzido aprovado. Sem assistente virtual, IA, base de conhecimento ou novos módulos de mensagens.

- Classificação Amazon: busca por caminho e termos sem acentos, escolha explícita, níveis existentes preservados; cadastro, edição e triagem usam o mesmo componente. Valores existentes inativos/sem caminho são preservados ao abrir o formulário. Relatórios: pesquisa de opções sem modificar filtros até selecionar.
- Menu: mesmas duas pastas e páginas; indicação de página atual acessível e títulos nos itens, sem novos menus.
- Reuniões: seleção compartilhada atual preservada (inclusive exportação TXT), indicadores, tickets clicáveis, categoria, idade dos ativos, última comunicação. Registro da pauta com data/título, histórico paginado, notas por caso, pendências e estado da reunião. Pauta imutável, anotações editáveis com controle de revisão, auditoria sem conteúdo das notas. Não desmarca casos nem registra tratativas ou muda cobrança. Até 500 casos por reunião, sem truncamento silencioso. Pautas salvas preservam seus dados mesmo quando a seleção muda ou um caso é excluído; administradores somente. Exportações XLSX e PDF via impressão, pauta atual ou registro salvo; nenhuma integração externa. Migração 20261203150127 apenas em testes.
- 23 asserções SQL transacionais aprovadas, sem dados de teste remanescentes. Homologação visual autenticada pendente.

## Revisão v0.37-r2

Menu em acordeão: abrir Conferência recolhe Administração e vice-versa; clicar novamente na pasta aberta recolhe seus itens. Navegação direta também abre somente a pasta da página escolhida. Permissões e ordem dos itens preservadas. Sem alterações no banco.

## Revisão v0.37-r3

Acordeão com transição suave de altura natural (340 ms), opacidade e rotação da seta. As duas pastas animam simultaneamente, sem temporizadores JS, permitindo inverter a animação com cliques rápidos. Itens recolhidos ficam inertes e ocultos para tecnologia assistiva; preferência de movimento reduzido respeitada. Sem alteração de permissões ou banco.
