-- v0.40-SEC: ensaio de estrutura e ACLs exclusivamente no DEV legado.
-- Nao contem registros nem credenciais. Nao inclui politicas, rotinas, views, cron ou triggers.
-- NAO remova o ROLLBACK. Nao e migracao definitiva.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='25s';
DO $$ BEGIN
 IF (SELECT count(*) FROM pg_tables WHERE schemaname='public') <> 7
 OR to_regclass('public.entradas_forms') IS NOT NULL THEN
 RAISE EXCEPTION 'Ambiente legado de desenvolvimento esperado';
 END IF;
END $$;
CREATE SCHEMA sp40_shape_check;
REVOKE ALL ON SCHEMA sp40_shape_check FROM PUBLIC,anon,authenticated,service_role;
SET LOCAL search_path TO sp40_shape_check,pg_catalog,extensions;
CREATE TABLE sp40_shape_check."anexos" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "chamado_id" uuid NOT NULL,
  "nome_arquivo" text NOT NULL,
  "caminho_arquivo" text NOT NULL,
  "tipo_arquivo" text,
  "criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE sp40_shape_check."anexos" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON sp40_shape_check."anexos" FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE sp40_shape_check."anexos_chamados" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "chamado_id" uuid NOT NULL,
  "tratativa_id" uuid,
  "nome_arquivo" text,
  "url_arquivo" text NOT NULL,
  "origem" text DEFAULT 'manual'::text NOT NULL,
  "criado_por" uuid,
  "criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE sp40_shape_check."anexos_chamados" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON sp40_shape_check."anexos_chamados" FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE sp40_shape_check."atividades" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "chamado_id" uuid NOT NULL,
  "usuario_id" uuid,
  "acao" text NOT NULL,
  "detalhes" text,
  "criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE sp40_shape_check."atividades" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON sp40_shape_check."atividades" FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE sp40_shape_check."categorias_amazon" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "nome" text NOT NULL,
  "parent_id" uuid,
  "ativo" boolean DEFAULT true NOT NULL,
  "ordem" integer DEFAULT 0 NOT NULL,
  "criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE sp40_shape_check."categorias_amazon" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON sp40_shape_check."categorias_amazon" FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE sp40_shape_check."chamados" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "seller_id" uuid,
  "loja_id" uuid,
  "titulo" text NOT NULL,
  "descricao_original" text,
  "descricao_formatada" text,
  "resumo" text,
  "categoria" text,
  "categoria_id" uuid,
  "status" text DEFAULT 'Aguardando Amazon'::text NOT NULL,
  "motivo_encerramento" text,
  "responsavel_id" uuid,
  "importante_reuniao" boolean DEFAULT false NOT NULL,
  "observacoes_internas" text,
  "criado_em" timestamp with time zone DEFAULT now() NOT NULL,
  "atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
  "finalizado_em" timestamp with time zone,
  "ids_chamados_seller_central" text,
  "sp34_reaberto_em" timestamp with time zone,
  "sp40_revisar_comunicacao" boolean DEFAULT false NOT NULL
);
ALTER TABLE sp40_shape_check."chamados" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON sp40_shape_check."chamados" FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE sp40_shape_check."entradas_forms" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "origem_id" text NOT NULL,
  "recebido_em" timestamp with time zone DEFAULT now() NOT NULL,
  "nome" text,
  "mcid" text,
  "resumo" text,
  "respostas" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "status" text DEFAULT 'pendente'::text NOT NULL,
  "chamado_id" uuid,
  "processado_em" timestamp with time zone,
  "origem_tipo" text DEFAULT 'novo'::text NOT NULL,
  "resposta_em" timestamp with time zone,
  "seller_id" uuid,
  "loja_id" uuid,
  "cadastro_status" text DEFAULT 'aguardando'::text NOT NULL,
  "cadastro_motivo" text,
  "cadastro_atualizado_em" timestamp with time zone
);
ALTER TABLE sp40_shape_check."entradas_forms" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON sp40_shape_check."entradas_forms" FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE sp40_shape_check."eventos_sistema" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "ocorrido_em" timestamp with time zone DEFAULT now() NOT NULL,
  "origem" text NOT NULL,
  "operacao" text NOT NULL,
  "nivel" text NOT NULL,
  "codigo" text NOT NULL,
  "duracao_ms" integer,
  "http_status" integer,
  "inseridos" integer,
  "existentes" integer,
  "correlacao" uuid DEFAULT gen_random_uuid() NOT NULL,
  "ator_id" uuid
);
ALTER TABLE sp40_shape_check."eventos_sistema" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON sp40_shape_check."eventos_sistema" FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE sp40_shape_check."formularios_recebidos" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "chave_origem" text NOT NULL,
  "origem" text DEFAULT 'google_forms'::text NOT NULL,
  "recebido_em" timestamp with time zone DEFAULT now() NOT NULL,
  "enviado_em" timestamp with time zone,
  "respostas" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "nome" text,
  "loja" text,
  "mcid" text,
  "cnpj" text,
  "email" text,
  "telefone" text,
  "resumo" text,
  "anexos_links" text,
  "status" text DEFAULT 'novo'::text NOT NULL,
  "chamado_id" uuid,
  "processado_por" uuid,
  "processado_em" timestamp with time zone
);
ALTER TABLE sp40_shape_check."formularios_recebidos" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON sp40_shape_check."formularios_recebidos" FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE sp40_shape_check."historico_chamados" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "chamado_id" uuid NOT NULL,
  "tipo_evento" text NOT NULL,
  "descricao" text,
  "ticket_zendesk_id" uuid,
  "responsavel_id" uuid,
  "criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE sp40_shape_check."historico_chamados" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON sp40_shape_check."historico_chamados" FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE sp40_shape_check."lojas_amazon" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "seller_id" uuid NOT NULL,
  "mcid" text,
  "nome_loja" text,
  "cnpj" text,
  "email_conta" text,
  "telefone_conta" text,
  "criado_em" timestamp with time zone DEFAULT now() NOT NULL,
  "atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
  "situacao_conta" text
);
ALTER TABLE sp40_shape_check."lojas_amazon" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON sp40_shape_check."lojas_amazon" FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE sp40_shape_check."mensagens" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "chamado_id" uuid NOT NULL,
  "ticket_zendesk_id" uuid,
  "origem" text NOT NULL,
  "conteudo" text,
  "data_mensagem" timestamp with time zone DEFAULT now() NOT NULL,
  "criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE sp40_shape_check."mensagens" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON sp40_shape_check."mensagens" FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE sp40_shape_check."registro_atividades" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "ocorrido_em" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
  "ator_id" uuid,
  "origem" text NOT NULL,
  "tabela" text NOT NULL,
  "registro_id" text,
  "acao" text NOT NULL,
  "campos" text[] DEFAULT ARRAY[]::text[] NOT NULL,
  "anterior" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "atual" jsonb DEFAULT '{}'::jsonb NOT NULL
);
ALTER TABLE sp40_shape_check."registro_atividades" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON sp40_shape_check."registro_atividades" FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE sp40_shape_check."sellers" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "nome" text NOT NULL,
  "nome_loja" text,
  "email" text,
  "telefone" text,
  "mcid" text,
  "cnpj" text,
  "criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE sp40_shape_check."sellers" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON sp40_shape_check."sellers" FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE sp40_shape_check."sp34_conferencias" (
  "chamado_id" uuid NOT NULL,
  "dia" date NOT NULL,
  "conferido_em" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
  "ator_id" uuid
);
ALTER TABLE sp40_shape_check."sp34_conferencias" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON sp40_shape_check."sp34_conferencias" FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE sp40_shape_check."sp34_feriados" (
  "dia" date NOT NULL,
  "descricao" text NOT NULL
);
ALTER TABLE sp40_shape_check."sp34_feriados" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON sp40_shape_check."sp34_feriados" FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE sp40_shape_check."sp34_leituras" (
  "usuario_id" uuid DEFAULT auth.uid() NOT NULL,
  "chave" text NOT NULL,
  "lido_em" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE sp40_shape_check."sp34_leituras" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON sp40_shape_check."sp34_leituras" FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE sp40_shape_check."sp35_alertas" (
  "chave" text NOT NULL,
  "tipo" text NOT NULL,
  "chamado_id" uuid,
  "detectado_em" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
  "ultimo_visto_em" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
  "encerrado_em" timestamp with time zone
);
ALTER TABLE sp40_shape_check."sp35_alertas" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON sp40_shape_check."sp35_alertas" FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE sp40_shape_check."sp35_execucoes" (
  "id" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  "iniciado_em" timestamp with time zone NOT NULL,
  "concluido_em" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
  "estado" text NOT NULL,
  "resumo_gerado" boolean DEFAULT false NOT NULL,
  "alertas_ativos" integer DEFAULT 0 NOT NULL,
  "novos_alertas" integer DEFAULT 0 NOT NULL,
  "codigo_erro" text
);
ALTER TABLE sp40_shape_check."sp35_execucoes" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON sp40_shape_check."sp35_execucoes" FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE sp40_shape_check."sp35_modelos" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "nome" text NOT NULL,
  "destino" text NOT NULL,
  "corpo" text NOT NULL,
  "ativo" boolean DEFAULT true NOT NULL,
  "criado_em" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
  "atualizado_em" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
  "atualizado_por" uuid
);
ALTER TABLE sp40_shape_check."sp35_modelos" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON sp40_shape_check."sp35_modelos" FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE sp40_shape_check."sp35_resumos" (
  "dia" date NOT NULL,
  "gerado_em" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
  "indicadores" jsonb NOT NULL
);
ALTER TABLE sp40_shape_check."sp35_resumos" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON sp40_shape_check."sp35_resumos" FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE sp40_shape_check."sp36_retrato_casos" (
  "dia" date NOT NULL,
  "chamado_id" uuid NOT NULL,
  "conferido" boolean NOT NULL,
  "cobranca" boolean NOT NULL
);
ALTER TABLE sp40_shape_check."sp36_retrato_casos" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON sp40_shape_check."sp36_retrato_casos" FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE sp40_shape_check."sp36_retrato_cobertura" (
  "dia" date NOT NULL
);
ALTER TABLE sp40_shape_check."sp36_retrato_cobertura" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON sp40_shape_check."sp36_retrato_cobertura" FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE sp40_shape_check."sp36_retratos_diarios" (
  "dia" date NOT NULL,
  "observado_em" timestamp with time zone NOT NULL,
  "dia_util" boolean NOT NULL,
  "ativos" integer NOT NULL,
  "conferidos" integer NOT NULL,
  "cobrancas" integer NOT NULL
);
ALTER TABLE sp40_shape_check."sp36_retratos_diarios" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON sp40_shape_check."sp36_retratos_diarios" FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE sp40_shape_check."sp37_reunioes" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "dia" date NOT NULL,
  "titulo" text NOT NULL,
  "pauta" jsonb NOT NULL,
  "notas" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "estado" text DEFAULT 'aberta'::text NOT NULL,
  "revisao" integer DEFAULT 1 NOT NULL,
  "criado_em" timestamp with time zone DEFAULT now() NOT NULL,
  "atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
  "criado_por" uuid,
  "atualizado_por" uuid
);
ALTER TABLE sp40_shape_check."sp37_reunioes" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON sp40_shape_check."sp37_reunioes" FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE sp40_shape_check."tickets_zendesk" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "chamado_id" uuid NOT NULL,
  "ticket_id" text NOT NULL,
  "ticket_anterior_id" uuid,
  "motivo_vinculo" text,
  "url_ticket" text,
  "status_zendesk" text,
  "ultima_resposta_amazon" timestamp with time zone,
  "ultima_cobranca" timestamp with time zone,
  "atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
  "criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE sp40_shape_check."tickets_zendesk" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON sp40_shape_check."tickets_zendesk" FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE sp40_shape_check."tratativas" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "chamado_id" uuid NOT NULL,
  "ticket_zendesk_id" uuid,
  "autor_tipo" text NOT NULL,
  "mensagem" text,
  "responsavel_id" uuid,
  "criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE sp40_shape_check."tratativas" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON sp40_shape_check."tratativas" FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE sp40_shape_check."usuarios" (
  "id" uuid NOT NULL,
  "nome" text NOT NULL,
  "email" text NOT NULL,
  "cargo" text DEFAULT 'usuario'::text NOT NULL,
  "ativo" boolean DEFAULT true NOT NULL,
  "precisa_trocar_senha" boolean DEFAULT true NOT NULL,
  "criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE sp40_shape_check."usuarios" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON sp40_shape_check."usuarios" FROM PUBLIC,anon,authenticated,service_role;

ALTER TABLE sp40_shape_check."anexos" ADD CONSTRAINT "anexos_pkey" PRIMARY KEY (id);
ALTER TABLE sp40_shape_check."anexos_chamados" ADD CONSTRAINT "anexos_chamados_pkey" PRIMARY KEY (id);
ALTER TABLE sp40_shape_check."atividades" ADD CONSTRAINT "atividades_pkey" PRIMARY KEY (id);
ALTER TABLE sp40_shape_check."categorias_amazon" ADD CONSTRAINT "categorias_amazon_pkey" PRIMARY KEY (id);
ALTER TABLE sp40_shape_check."chamados" ADD CONSTRAINT "chamado_requer_pessoa_ou_loja" CHECK (((seller_id IS NOT NULL) OR (loja_id IS NOT NULL)));
ALTER TABLE sp40_shape_check."chamados" ADD CONSTRAINT "chamados_pkey" PRIMARY KEY (id);
ALTER TABLE sp40_shape_check."chamados" ADD CONSTRAINT "chamados_status_check" CHECK ((status = ANY (ARRAY['Aguardando Amazon'::text, 'Pendente Seller'::text, 'Finalizado'::text, 'Desistência'::text])));
ALTER TABLE sp40_shape_check."entradas_forms" ADD CONSTRAINT "entradas_forms_cadastro_status_check" CHECK ((cadastro_status = ANY (ARRAY['aguardando'::text, 'automatico'::text, 'revisao'::text, 'manual'::text, 'nao_aplicavel'::text])));
ALTER TABLE sp40_shape_check."entradas_forms" ADD CONSTRAINT "entradas_forms_origem_id_key" UNIQUE (origem_id);
ALTER TABLE sp40_shape_check."entradas_forms" ADD CONSTRAINT "entradas_forms_origem_tipo_check" CHECK ((origem_tipo = ANY (ARRAY['historico'::text, 'novo'::text])));
ALTER TABLE sp40_shape_check."entradas_forms" ADD CONSTRAINT "entradas_forms_pkey" PRIMARY KEY (id);
ALTER TABLE sp40_shape_check."entradas_forms" ADD CONSTRAINT "entradas_forms_status_check" CHECK ((status = ANY (ARRAY['pendente'::text, 'processado'::text, 'arquivado'::text])));
ALTER TABLE sp40_shape_check."eventos_sistema" ADD CONSTRAINT "eventos_sistema_codigo_check" CHECK ((codigo = ANY (ARRAY['FORM_OK'::text, 'FORM_001'::text, 'FORM_003'::text, 'FORM_004'::text, 'FORM_005'::text, 'CAD_OK'::text, 'CAD_001'::text, 'CAD_002'::text, 'CAD_RETRY'::text, 'AUTH_OK'::text, 'AUTH_001'::text, 'SYS_001'::text, 'PING_OK'::text])));
ALTER TABLE sp40_shape_check."eventos_sistema" ADD CONSTRAINT "eventos_sistema_duracao_ms_check" CHECK (((duracao_ms >= 0) AND (duracao_ms <= 3600000)));
ALTER TABLE sp40_shape_check."eventos_sistema" ADD CONSTRAINT "eventos_sistema_existentes_check" CHECK (((existentes >= 0) AND (existentes <= 25)));
ALTER TABLE sp40_shape_check."eventos_sistema" ADD CONSTRAINT "eventos_sistema_http_status_check" CHECK (((http_status >= 100) AND (http_status <= 599)));
ALTER TABLE sp40_shape_check."eventos_sistema" ADD CONSTRAINT "eventos_sistema_inseridos_check" CHECK (((inseridos >= 0) AND (inseridos <= 25)));
ALTER TABLE sp40_shape_check."eventos_sistema" ADD CONSTRAINT "eventos_sistema_nivel_check" CHECK ((nivel = ANY (ARRAY['sucesso'::text, 'informacao'::text, 'alerta'::text, 'erro'::text])));
ALTER TABLE sp40_shape_check."eventos_sistema" ADD CONSTRAINT "eventos_sistema_operacao_check" CHECK ((operacao = ANY (ARRAY['recebimento'::text, 'solicitacao'::text, 'cadastro'::text, 'reprocessamento'::text, 'heartbeat'::text])));
ALTER TABLE sp40_shape_check."eventos_sistema" ADD CONSTRAINT "eventos_sistema_origem_check" CHECK ((origem = ANY (ARRAY['receber-formulario'::text, 'gerenciar-funcionarios'::text, 'criar-funcionario'::text, 'definir-senha'::text, 'cadastro_automatico'::text, 'apps_script'::text])));
ALTER TABLE sp40_shape_check."eventos_sistema" ADD CONSTRAINT "eventos_sistema_pkey" PRIMARY KEY (id);
ALTER TABLE sp40_shape_check."formularios_recebidos" ADD CONSTRAINT "formularios_recebidos_chave_origem_key" UNIQUE (chave_origem);
ALTER TABLE sp40_shape_check."formularios_recebidos" ADD CONSTRAINT "formularios_recebidos_pkey" PRIMARY KEY (id);
ALTER TABLE sp40_shape_check."formularios_recebidos" ADD CONSTRAINT "formularios_recebidos_status_check" CHECK ((status = ANY (ARRAY['novo'::text, 'em_analise'::text, 'aprovado'::text, 'descartado'::text])));
ALTER TABLE sp40_shape_check."historico_chamados" ADD CONSTRAINT "historico_chamados_pkey" PRIMARY KEY (id);
ALTER TABLE sp40_shape_check."lojas_amazon" ADD CONSTRAINT "lojas_amazon_pkey" PRIMARY KEY (id);
ALTER TABLE sp40_shape_check."lojas_amazon" ADD CONSTRAINT "lojas_amazon_situacao_conta_check" CHECK (((situacao_conta IS NULL) OR (situacao_conta = ANY (ARRAY['Conta não criada'::text, 'Criação em andamento'::text, 'Criação bloqueada'::text, 'Conta ativa'::text]))));
ALTER TABLE sp40_shape_check."mensagens" ADD CONSTRAINT "mensagens_origem_check" CHECK ((origem = ANY (ARRAY['Amazon'::text, 'Seller'::text, 'Seller Pro'::text])));
ALTER TABLE sp40_shape_check."mensagens" ADD CONSTRAINT "mensagens_pkey" PRIMARY KEY (id);
ALTER TABLE sp40_shape_check."registro_atividades" ADD CONSTRAINT "registro_atividades_acao_check" CHECK ((acao = ANY (ARRAY['INSERT'::text, 'UPDATE'::text, 'DELETE'::text])));
ALTER TABLE sp40_shape_check."registro_atividades" ADD CONSTRAINT "registro_atividades_origem_check" CHECK ((origem = ANY (ARRAY['usuario'::text, 'servico'::text, 'sql_ou_sistema'::text])));
ALTER TABLE sp40_shape_check."registro_atividades" ADD CONSTRAINT "registro_atividades_pkey" PRIMARY KEY (id);
ALTER TABLE sp40_shape_check."sellers" ADD CONSTRAINT "sellers_pkey" PRIMARY KEY (id);
ALTER TABLE sp40_shape_check."sp34_conferencias" ADD CONSTRAINT "sp34_conferencias_pkey" PRIMARY KEY (chamado_id, dia);
ALTER TABLE sp40_shape_check."sp34_feriados" ADD CONSTRAINT "sp34_feriados_descricao_check" CHECK (((length(btrim(descricao)) >= 1) AND (length(btrim(descricao)) <= 120)));
ALTER TABLE sp40_shape_check."sp34_feriados" ADD CONSTRAINT "sp34_feriados_pkey" PRIMARY KEY (dia);
ALTER TABLE sp40_shape_check."sp34_leituras" ADD CONSTRAINT "sp34_leituras_chave_check" CHECK (((length(chave) >= 1) AND (length(chave) <= 200)));
ALTER TABLE sp40_shape_check."sp34_leituras" ADD CONSTRAINT "sp34_leituras_pkey" PRIMARY KEY (usuario_id, chave);
ALTER TABLE sp40_shape_check."sp35_alertas" ADD CONSTRAINT "sp35_alertas_chave_check" CHECK (((length(chave) >= 1) AND (length(chave) <= 200)));
ALTER TABLE sp40_shape_check."sp35_alertas" ADD CONSTRAINT "sp35_alertas_pkey" PRIMARY KEY (chave);
ALTER TABLE sp40_shape_check."sp35_alertas" ADD CONSTRAINT "sp35_alertas_tipo_check" CHECK ((tipo = ANY (ARRAY['idade'::text, 'cobranca'::text, 'conferencia'::text])));
ALTER TABLE sp40_shape_check."sp35_execucoes" ADD CONSTRAINT "sp35_execucoes_codigo_erro_check" CHECK (((codigo_erro IS NULL) OR (codigo_erro ~ '^[A-Z0-9]{5}$'::text)));
ALTER TABLE sp40_shape_check."sp35_execucoes" ADD CONSTRAINT "sp35_execucoes_estado_check" CHECK ((estado = ANY (ARRAY['sucesso'::text, 'erro'::text, 'ignorado'::text])));
ALTER TABLE sp40_shape_check."sp35_execucoes" ADD CONSTRAINT "sp35_execucoes_pkey" PRIMARY KEY (id);
ALTER TABLE sp40_shape_check."sp35_modelos" ADD CONSTRAINT "sp35_modelos_corpo_check" CHECK (((length(btrim(corpo)) >= 1) AND (length(btrim(corpo)) <= 8000)));
ALTER TABLE sp40_shape_check."sp35_modelos" ADD CONSTRAINT "sp35_modelos_destino_check" CHECK ((destino = ANY (ARRAY['Amazon'::text, 'Seller'::text])));
ALTER TABLE sp40_shape_check."sp35_modelos" ADD CONSTRAINT "sp35_modelos_nome_check" CHECK (((length(btrim(nome)) >= 1) AND (length(btrim(nome)) <= 120)));
ALTER TABLE sp40_shape_check."sp35_modelos" ADD CONSTRAINT "sp35_modelos_pkey" PRIMARY KEY (id);
ALTER TABLE sp40_shape_check."sp35_resumos" ADD CONSTRAINT "sp35_resumos_indicadores_check" CHECK ((jsonb_typeof(indicadores) = 'object'::text));
ALTER TABLE sp40_shape_check."sp35_resumos" ADD CONSTRAINT "sp35_resumos_pkey" PRIMARY KEY (dia);
ALTER TABLE sp40_shape_check."sp36_retrato_casos" ADD CONSTRAINT "sp36_retrato_casos_pkey" PRIMARY KEY (dia, chamado_id);
ALTER TABLE sp40_shape_check."sp36_retrato_cobertura" ADD CONSTRAINT "sp36_retrato_cobertura_pkey" PRIMARY KEY (dia);
ALTER TABLE sp40_shape_check."sp36_retratos_diarios" ADD CONSTRAINT "sp36_retratos_diarios_ativos_check" CHECK ((ativos >= 0));
ALTER TABLE sp40_shape_check."sp36_retratos_diarios" ADD CONSTRAINT "sp36_retratos_diarios_check" CHECK (((conferidos >= 0) AND (conferidos <= ativos)));
ALTER TABLE sp40_shape_check."sp36_retratos_diarios" ADD CONSTRAINT "sp36_retratos_diarios_check1" CHECK (((cobrancas >= 0) AND (cobrancas <= ativos)));
ALTER TABLE sp40_shape_check."sp36_retratos_diarios" ADD CONSTRAINT "sp36_retratos_diarios_pkey" PRIMARY KEY (dia);
ALTER TABLE sp40_shape_check."sp37_reunioes" ADD CONSTRAINT "sp37_reunioes_estado_check" CHECK ((estado = ANY (ARRAY['aberta'::text, 'concluida'::text])));
ALTER TABLE sp40_shape_check."sp37_reunioes" ADD CONSTRAINT "sp37_reunioes_notas_check" CHECK ((jsonb_typeof(notas) = 'object'::text));
ALTER TABLE sp40_shape_check."sp37_reunioes" ADD CONSTRAINT "sp37_reunioes_pauta_check" CHECK (((jsonb_typeof(pauta) = 'array'::text) AND ((jsonb_array_length(pauta) >= 1) AND (jsonb_array_length(pauta) <= 500))));
ALTER TABLE sp40_shape_check."sp37_reunioes" ADD CONSTRAINT "sp37_reunioes_pkey" PRIMARY KEY (id);
ALTER TABLE sp40_shape_check."sp37_reunioes" ADD CONSTRAINT "sp37_reunioes_revisao_check" CHECK ((revisao > 0));
ALTER TABLE sp40_shape_check."sp37_reunioes" ADD CONSTRAINT "sp37_reunioes_titulo_check" CHECK (((length(btrim(titulo)) >= 1) AND (length(btrim(titulo)) <= 150)));
ALTER TABLE sp40_shape_check."tickets_zendesk" ADD CONSTRAINT "ticket_nao_se_vincula_a_si" CHECK (((ticket_anterior_id IS NULL) OR (ticket_anterior_id <> id)));
ALTER TABLE sp40_shape_check."tickets_zendesk" ADD CONSTRAINT "tickets_zendesk_pkey" PRIMARY KEY (id);
ALTER TABLE sp40_shape_check."tickets_zendesk" ADD CONSTRAINT "tickets_zendesk_ticket_id_key" UNIQUE (ticket_id);
ALTER TABLE sp40_shape_check."tratativas" ADD CONSTRAINT "tratativas_autor_tipo_check" CHECK ((autor_tipo = ANY (ARRAY['Amazon'::text, 'Seller Pro'::text])));
ALTER TABLE sp40_shape_check."tratativas" ADD CONSTRAINT "tratativas_pkey" PRIMARY KEY (id);
ALTER TABLE sp40_shape_check."usuarios" ADD CONSTRAINT "usuarios_cargo_check" CHECK ((cargo = ANY (ARRAY['admin'::text, 'usuario'::text])));
ALTER TABLE sp40_shape_check."usuarios" ADD CONSTRAINT "usuarios_pkey" PRIMARY KEY (id);
ALTER TABLE sp40_shape_check."anexos" ADD CONSTRAINT "anexos_chamado_id_fkey" FOREIGN KEY (chamado_id) REFERENCES chamados(id) ON DELETE RESTRICT;
ALTER TABLE sp40_shape_check."anexos_chamados" ADD CONSTRAINT "anexos_chamados_chamado_id_fkey" FOREIGN KEY (chamado_id) REFERENCES chamados(id) ON DELETE RESTRICT;
ALTER TABLE sp40_shape_check."anexos_chamados" ADD CONSTRAINT "anexos_chamados_criado_por_fkey" FOREIGN KEY (criado_por) REFERENCES usuarios(id) ON DELETE SET NULL;
ALTER TABLE sp40_shape_check."anexos_chamados" ADD CONSTRAINT "anexos_chamados_tratativa_id_fkey" FOREIGN KEY (tratativa_id) REFERENCES tratativas(id) ON DELETE SET NULL;
ALTER TABLE sp40_shape_check."atividades" ADD CONSTRAINT "atividades_chamado_id_fkey" FOREIGN KEY (chamado_id) REFERENCES chamados(id) ON DELETE RESTRICT;
ALTER TABLE sp40_shape_check."atividades" ADD CONSTRAINT "atividades_usuario_id_fkey" FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL;
ALTER TABLE sp40_shape_check."categorias_amazon" ADD CONSTRAINT "categorias_amazon_parent_id_fkey" FOREIGN KEY (parent_id) REFERENCES categorias_amazon(id) ON DELETE RESTRICT;
ALTER TABLE sp40_shape_check."chamados" ADD CONSTRAINT "chamados_categoria_id_fkey" FOREIGN KEY (categoria_id) REFERENCES categorias_amazon(id) ON DELETE SET NULL;
ALTER TABLE sp40_shape_check."chamados" ADD CONSTRAINT "chamados_loja_id_fkey" FOREIGN KEY (loja_id) REFERENCES lojas_amazon(id) ON DELETE RESTRICT;
ALTER TABLE sp40_shape_check."chamados" ADD CONSTRAINT "chamados_responsavel_id_fkey" FOREIGN KEY (responsavel_id) REFERENCES usuarios(id) ON DELETE SET NULL;
ALTER TABLE sp40_shape_check."chamados" ADD CONSTRAINT "chamados_seller_id_fkey" FOREIGN KEY (seller_id) REFERENCES sellers(id) ON DELETE RESTRICT;
ALTER TABLE sp40_shape_check."entradas_forms" ADD CONSTRAINT "entradas_forms_chamado_id_fkey" FOREIGN KEY (chamado_id) REFERENCES chamados(id);
ALTER TABLE sp40_shape_check."entradas_forms" ADD CONSTRAINT "entradas_forms_loja_id_fkey" FOREIGN KEY (loja_id) REFERENCES lojas_amazon(id) ON DELETE RESTRICT;
ALTER TABLE sp40_shape_check."entradas_forms" ADD CONSTRAINT "entradas_forms_seller_id_fkey" FOREIGN KEY (seller_id) REFERENCES sellers(id) ON DELETE RESTRICT;
ALTER TABLE sp40_shape_check."formularios_recebidos" ADD CONSTRAINT "formularios_recebidos_chamado_id_fkey" FOREIGN KEY (chamado_id) REFERENCES chamados(id) ON DELETE RESTRICT;
ALTER TABLE sp40_shape_check."formularios_recebidos" ADD CONSTRAINT "formularios_recebidos_processado_por_fkey" FOREIGN KEY (processado_por) REFERENCES usuarios(id) ON DELETE SET NULL;
ALTER TABLE sp40_shape_check."historico_chamados" ADD CONSTRAINT "historico_chamados_chamado_id_fkey" FOREIGN KEY (chamado_id) REFERENCES chamados(id) ON DELETE RESTRICT;
ALTER TABLE sp40_shape_check."historico_chamados" ADD CONSTRAINT "historico_chamados_responsavel_id_fkey" FOREIGN KEY (responsavel_id) REFERENCES usuarios(id) ON DELETE SET NULL;
ALTER TABLE sp40_shape_check."historico_chamados" ADD CONSTRAINT "historico_chamados_ticket_zendesk_id_fkey" FOREIGN KEY (ticket_zendesk_id) REFERENCES tickets_zendesk(id) ON DELETE SET NULL;
ALTER TABLE sp40_shape_check."lojas_amazon" ADD CONSTRAINT "lojas_amazon_seller_id_fkey" FOREIGN KEY (seller_id) REFERENCES sellers(id) ON DELETE RESTRICT;
ALTER TABLE sp40_shape_check."mensagens" ADD CONSTRAINT "mensagens_chamado_id_fkey" FOREIGN KEY (chamado_id) REFERENCES chamados(id) ON DELETE RESTRICT;
ALTER TABLE sp40_shape_check."mensagens" ADD CONSTRAINT "mensagens_ticket_zendesk_id_fkey" FOREIGN KEY (ticket_zendesk_id) REFERENCES tickets_zendesk(id) ON DELETE SET NULL;
ALTER TABLE sp40_shape_check."sp34_conferencias" ADD CONSTRAINT "sp34_conferencias_ator_id_fkey" FOREIGN KEY (ator_id) REFERENCES usuarios(id) ON DELETE SET NULL;
ALTER TABLE sp40_shape_check."sp34_conferencias" ADD CONSTRAINT "sp34_conferencias_chamado_id_fkey" FOREIGN KEY (chamado_id) REFERENCES chamados(id) ON DELETE CASCADE;
ALTER TABLE sp40_shape_check."sp34_leituras" ADD CONSTRAINT "sp34_leituras_usuario_id_fkey" FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE;
ALTER TABLE sp40_shape_check."sp35_alertas" ADD CONSTRAINT "sp35_alertas_chamado_id_fkey" FOREIGN KEY (chamado_id) REFERENCES chamados(id) ON DELETE SET NULL;
ALTER TABLE sp40_shape_check."sp35_modelos" ADD CONSTRAINT "sp35_modelos_atualizado_por_fkey" FOREIGN KEY (atualizado_por) REFERENCES usuarios(id) ON DELETE SET NULL;
ALTER TABLE sp40_shape_check."sp36_retrato_casos" ADD CONSTRAINT "sp36_retrato_casos_dia_fkey" FOREIGN KEY (dia) REFERENCES sp36_retratos_diarios(dia) ON DELETE CASCADE;
ALTER TABLE sp40_shape_check."sp36_retrato_cobertura" ADD CONSTRAINT "sp36_retrato_cobertura_dia_fkey" FOREIGN KEY (dia) REFERENCES sp36_retratos_diarios(dia) ON DELETE CASCADE;
ALTER TABLE sp40_shape_check."sp37_reunioes" ADD CONSTRAINT "sp37_reunioes_atualizado_por_fkey" FOREIGN KEY (atualizado_por) REFERENCES usuarios(id) ON DELETE SET NULL;
ALTER TABLE sp40_shape_check."sp37_reunioes" ADD CONSTRAINT "sp37_reunioes_criado_por_fkey" FOREIGN KEY (criado_por) REFERENCES usuarios(id) ON DELETE SET NULL;
ALTER TABLE sp40_shape_check."tickets_zendesk" ADD CONSTRAINT "tickets_zendesk_chamado_id_fkey" FOREIGN KEY (chamado_id) REFERENCES chamados(id) ON DELETE RESTRICT;
ALTER TABLE sp40_shape_check."tickets_zendesk" ADD CONSTRAINT "tickets_zendesk_ticket_anterior_id_fkey" FOREIGN KEY (ticket_anterior_id) REFERENCES tickets_zendesk(id) ON DELETE RESTRICT;
ALTER TABLE sp40_shape_check."tratativas" ADD CONSTRAINT "tratativas_chamado_id_fkey" FOREIGN KEY (chamado_id) REFERENCES chamados(id) ON DELETE RESTRICT;
ALTER TABLE sp40_shape_check."tratativas" ADD CONSTRAINT "tratativas_responsavel_id_fkey" FOREIGN KEY (responsavel_id) REFERENCES usuarios(id) ON DELETE SET NULL;
ALTER TABLE sp40_shape_check."tratativas" ADD CONSTRAINT "tratativas_ticket_zendesk_id_fkey" FOREIGN KEY (ticket_zendesk_id) REFERENCES tickets_zendesk(id) ON DELETE SET NULL;
ALTER TABLE sp40_shape_check."usuarios" ADD CONSTRAINT "usuarios_id_fkey" FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

CREATE INDEX anexos_chamado_idx ON sp40_shape_check.anexos_chamados USING btree (chamado_id);
CREATE UNIQUE INDEX categoria_nome_nivel_unico ON sp40_shape_check.categorias_amazon USING btree (COALESCE(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(nome));
CREATE INDEX categoria_parent_idx ON sp40_shape_check.categorias_amazon USING btree (parent_id, ordem);
CREATE INDEX chamados_status_idx ON sp40_shape_check.chamados USING btree (status);
CREATE INDEX chamados_seller_idx ON sp40_shape_check.chamados USING btree (seller_id);
CREATE INDEX chamados_loja_idx ON sp40_shape_check.chamados USING btree (loja_id);
CREATE INDEX chamados_atualizado_idx ON sp40_shape_check.chamados USING btree (atualizado_em DESC);
CREATE INDEX sp36_chamados_abertura ON sp40_shape_check.chamados USING btree (criado_em);
CREATE INDEX sp36_chamados_finalizacao ON sp40_shape_check.chamados USING btree (finalizado_em) WHERE (status = ANY (ARRAY['Finalizado'::text, 'Desistência'::text]));
CREATE INDEX entradas_forms_status_recebido_idx ON sp40_shape_check.entradas_forms USING btree (status, recebido_em DESC);
CREATE INDEX entradas_forms_tipo_status_idx ON sp40_shape_check.entradas_forms USING btree (origem_tipo, status, recebido_em DESC);
CREATE INDEX entradas_forms_seller_id_idx ON sp40_shape_check.entradas_forms USING btree (seller_id);
CREATE INDEX entradas_forms_loja_id_idx ON sp40_shape_check.entradas_forms USING btree (loja_id);
CREATE UNIQUE INDEX sp32_forms_origem_data_uidx ON sp40_shape_check.entradas_forms USING btree (split_part(origem_id, ':'::text, 2), split_part(origem_id, ':'::text, 3), resposta_em) WHERE ((origem_tipo = 'novo'::text) AND (resposta_em IS NOT NULL));
CREATE INDEX sp32_forms_data_idx ON sp40_shape_check.entradas_forms USING btree (resposta_em) WHERE (origem_tipo = 'novo'::text);
CREATE INDEX sp33_forms_pendentes ON sp40_shape_check.entradas_forms USING btree (cadastro_status, recebido_em DESC) WHERE ((origem_tipo = 'novo'::text) AND (status = 'pendente'::text));
CREATE INDEX sp33_eventos_data ON sp40_shape_check.eventos_sistema USING btree (ocorrido_em DESC, id DESC);
CREATE INDEX sp33_eventos_origem ON sp40_shape_check.eventos_sistema USING btree (origem, ocorrido_em DESC, id DESC);
CREATE INDEX sp33_eventos_nivel ON sp40_shape_check.eventos_sistema USING btree (nivel, ocorrido_em DESC, id DESC);
CREATE INDEX formularios_status_idx ON sp40_shape_check.formularios_recebidos USING btree (status, recebido_em DESC);
CREATE INDEX historico_chamado_idx ON sp40_shape_check.historico_chamados USING btree (chamado_id, criado_em DESC);
CREATE UNIQUE INDEX lojas_mcid_unico ON sp40_shape_check.lojas_amazon USING btree (upper(btrim(mcid))) WHERE ((mcid IS NOT NULL) AND (btrim(mcid) <> ''::text));
CREATE INDEX lojas_seller_idx ON sp40_shape_check.lojas_amazon USING btree (seller_id);
CREATE INDEX mensagens_chamado_idx ON sp40_shape_check.mensagens USING btree (chamado_id);
CREATE INDEX registro_atividades_data_idx ON sp40_shape_check.registro_atividades USING btree (ocorrido_em DESC, id DESC);
CREATE INDEX sellers_nome_idx ON sp40_shape_check.sellers USING btree (nome);
CREATE INDEX sp35_alertas_data ON sp40_shape_check.sp35_alertas USING btree (detectado_em DESC, chave);
CREATE INDEX sp35_execucoes_data ON sp40_shape_check.sp35_execucoes USING btree (iniciado_em DESC, id DESC);
CREATE UNIQUE INDEX sp35_modelos_nome ON sp40_shape_check.sp35_modelos USING btree (lower(btrim(nome)));
CREATE INDEX sp36_retrato_casos_chamado ON sp40_shape_check.sp36_retrato_casos USING btree (chamado_id, dia);
CREATE INDEX sp37_reunioes_data ON sp40_shape_check.sp37_reunioes USING btree (dia DESC, criado_em DESC, id);
CREATE INDEX tickets_chamado_idx ON sp40_shape_check.tickets_zendesk USING btree (chamado_id);
CREATE INDEX tickets_anterior_idx ON sp40_shape_check.tickets_zendesk USING btree (ticket_anterior_id);
CREATE INDEX sp34_tickets_caso ON sp40_shape_check.tickets_zendesk USING btree (chamado_id, criado_em DESC);
CREATE INDEX tratativas_chamado_idx ON sp40_shape_check.tratativas USING btree (chamado_id, criado_em DESC);
CREATE INDEX sp34_tratativas_caso_data ON sp40_shape_check.tratativas USING btree (chamado_id, criado_em DESC, id DESC);
CREATE INDEX sp34_tratativas_enviadas ON sp40_shape_check.tratativas USING btree (criado_em, responsavel_id) WHERE (autor_tipo = 'Seller Pro'::text);
CREATE INDEX sp36_tratativas_data ON sp40_shape_check.tratativas USING btree (criado_em) WHERE (autor_tipo = ANY (ARRAY['Seller Pro'::text, 'Amazon'::text]));
CREATE UNIQUE INDEX usuarios_email_unico ON sp40_shape_check.usuarios USING btree (lower(email));

GRANT INSERT ON sp40_shape_check."anexos" TO "authenticated";
GRANT SELECT ON sp40_shape_check."anexos" TO "authenticated";
GRANT UPDATE ON sp40_shape_check."anexos" TO "authenticated";
GRANT DELETE ON sp40_shape_check."anexos" TO "service_role";
GRANT INSERT ON sp40_shape_check."anexos" TO "service_role";
GRANT MAINTAIN ON sp40_shape_check."anexos" TO "service_role";
GRANT REFERENCES ON sp40_shape_check."anexos" TO "service_role";
GRANT SELECT ON sp40_shape_check."anexos" TO "service_role";
GRANT TRIGGER ON sp40_shape_check."anexos" TO "service_role";
GRANT TRUNCATE ON sp40_shape_check."anexos" TO "service_role";
GRANT UPDATE ON sp40_shape_check."anexos" TO "service_role";
GRANT INSERT ON sp40_shape_check."anexos_chamados" TO "authenticated";
GRANT SELECT ON sp40_shape_check."anexos_chamados" TO "authenticated";
GRANT UPDATE ON sp40_shape_check."anexos_chamados" TO "authenticated";
GRANT DELETE ON sp40_shape_check."anexos_chamados" TO "service_role";
GRANT INSERT ON sp40_shape_check."anexos_chamados" TO "service_role";
GRANT MAINTAIN ON sp40_shape_check."anexos_chamados" TO "service_role";
GRANT REFERENCES ON sp40_shape_check."anexos_chamados" TO "service_role";
GRANT SELECT ON sp40_shape_check."anexos_chamados" TO "service_role";
GRANT TRIGGER ON sp40_shape_check."anexos_chamados" TO "service_role";
GRANT TRUNCATE ON sp40_shape_check."anexos_chamados" TO "service_role";
GRANT UPDATE ON sp40_shape_check."anexos_chamados" TO "service_role";
GRANT INSERT ON sp40_shape_check."atividades" TO "authenticated";
GRANT SELECT ON sp40_shape_check."atividades" TO "authenticated";
GRANT DELETE ON sp40_shape_check."atividades" TO "service_role";
GRANT INSERT ON sp40_shape_check."atividades" TO "service_role";
GRANT MAINTAIN ON sp40_shape_check."atividades" TO "service_role";
GRANT REFERENCES ON sp40_shape_check."atividades" TO "service_role";
GRANT SELECT ON sp40_shape_check."atividades" TO "service_role";
GRANT TRIGGER ON sp40_shape_check."atividades" TO "service_role";
GRANT TRUNCATE ON sp40_shape_check."atividades" TO "service_role";
GRANT UPDATE ON sp40_shape_check."atividades" TO "service_role";
GRANT INSERT ON sp40_shape_check."categorias_amazon" TO "authenticated";
GRANT SELECT ON sp40_shape_check."categorias_amazon" TO "authenticated";
GRANT UPDATE ON sp40_shape_check."categorias_amazon" TO "authenticated";
GRANT DELETE ON sp40_shape_check."categorias_amazon" TO "service_role";
GRANT INSERT ON sp40_shape_check."categorias_amazon" TO "service_role";
GRANT MAINTAIN ON sp40_shape_check."categorias_amazon" TO "service_role";
GRANT REFERENCES ON sp40_shape_check."categorias_amazon" TO "service_role";
GRANT SELECT ON sp40_shape_check."categorias_amazon" TO "service_role";
GRANT TRIGGER ON sp40_shape_check."categorias_amazon" TO "service_role";
GRANT TRUNCATE ON sp40_shape_check."categorias_amazon" TO "service_role";
GRANT UPDATE ON sp40_shape_check."categorias_amazon" TO "service_role";
GRANT DELETE ON sp40_shape_check."chamados" TO "authenticated";
GRANT INSERT ON sp40_shape_check."chamados" TO "authenticated";
GRANT SELECT ON sp40_shape_check."chamados" TO "authenticated";
GRANT UPDATE ON sp40_shape_check."chamados" TO "authenticated";
GRANT DELETE ON sp40_shape_check."chamados" TO "service_role";
GRANT INSERT ON sp40_shape_check."chamados" TO "service_role";
GRANT MAINTAIN ON sp40_shape_check."chamados" TO "service_role";
GRANT REFERENCES ON sp40_shape_check."chamados" TO "service_role";
GRANT SELECT ON sp40_shape_check."chamados" TO "service_role";
GRANT TRIGGER ON sp40_shape_check."chamados" TO "service_role";
GRANT TRUNCATE ON sp40_shape_check."chamados" TO "service_role";
GRANT UPDATE ON sp40_shape_check."chamados" TO "service_role";
GRANT SELECT ON sp40_shape_check."entradas_forms" TO "authenticated";
GRANT DELETE ON sp40_shape_check."entradas_forms" TO "service_role";
GRANT INSERT ON sp40_shape_check."entradas_forms" TO "service_role";
GRANT MAINTAIN ON sp40_shape_check."entradas_forms" TO "service_role";
GRANT REFERENCES ON sp40_shape_check."entradas_forms" TO "service_role";
GRANT SELECT ON sp40_shape_check."entradas_forms" TO "service_role";
GRANT TRIGGER ON sp40_shape_check."entradas_forms" TO "service_role";
GRANT TRUNCATE ON sp40_shape_check."entradas_forms" TO "service_role";
GRANT UPDATE ON sp40_shape_check."entradas_forms" TO "service_role";
GRANT SELECT ON sp40_shape_check."eventos_sistema" TO "authenticated";
GRANT INSERT ON sp40_shape_check."eventos_sistema" TO "service_role";
GRANT SELECT ON sp40_shape_check."eventos_sistema" TO "service_role";
GRANT SELECT ON sp40_shape_check."formularios_recebidos" TO "authenticated";
GRANT DELETE ON sp40_shape_check."formularios_recebidos" TO "service_role";
GRANT INSERT ON sp40_shape_check."formularios_recebidos" TO "service_role";
GRANT MAINTAIN ON sp40_shape_check."formularios_recebidos" TO "service_role";
GRANT REFERENCES ON sp40_shape_check."formularios_recebidos" TO "service_role";
GRANT SELECT ON sp40_shape_check."formularios_recebidos" TO "service_role";
GRANT TRIGGER ON sp40_shape_check."formularios_recebidos" TO "service_role";
GRANT TRUNCATE ON sp40_shape_check."formularios_recebidos" TO "service_role";
GRANT UPDATE ON sp40_shape_check."formularios_recebidos" TO "service_role";
GRANT INSERT ON sp40_shape_check."historico_chamados" TO "authenticated";
GRANT SELECT ON sp40_shape_check."historico_chamados" TO "authenticated";
GRANT DELETE ON sp40_shape_check."historico_chamados" TO "service_role";
GRANT INSERT ON sp40_shape_check."historico_chamados" TO "service_role";
GRANT MAINTAIN ON sp40_shape_check."historico_chamados" TO "service_role";
GRANT REFERENCES ON sp40_shape_check."historico_chamados" TO "service_role";
GRANT SELECT ON sp40_shape_check."historico_chamados" TO "service_role";
GRANT TRIGGER ON sp40_shape_check."historico_chamados" TO "service_role";
GRANT TRUNCATE ON sp40_shape_check."historico_chamados" TO "service_role";
GRANT UPDATE ON sp40_shape_check."historico_chamados" TO "service_role";
GRANT DELETE ON sp40_shape_check."lojas_amazon" TO "authenticated";
GRANT INSERT ON sp40_shape_check."lojas_amazon" TO "authenticated";
GRANT SELECT ON sp40_shape_check."lojas_amazon" TO "authenticated";
GRANT UPDATE ON sp40_shape_check."lojas_amazon" TO "authenticated";
GRANT DELETE ON sp40_shape_check."lojas_amazon" TO "service_role";
GRANT INSERT ON sp40_shape_check."lojas_amazon" TO "service_role";
GRANT MAINTAIN ON sp40_shape_check."lojas_amazon" TO "service_role";
GRANT REFERENCES ON sp40_shape_check."lojas_amazon" TO "service_role";
GRANT SELECT ON sp40_shape_check."lojas_amazon" TO "service_role";
GRANT TRIGGER ON sp40_shape_check."lojas_amazon" TO "service_role";
GRANT TRUNCATE ON sp40_shape_check."lojas_amazon" TO "service_role";
GRANT UPDATE ON sp40_shape_check."lojas_amazon" TO "service_role";
GRANT INSERT ON sp40_shape_check."mensagens" TO "authenticated";
GRANT SELECT ON sp40_shape_check."mensagens" TO "authenticated";
GRANT UPDATE ON sp40_shape_check."mensagens" TO "authenticated";
GRANT DELETE ON sp40_shape_check."mensagens" TO "service_role";
GRANT INSERT ON sp40_shape_check."mensagens" TO "service_role";
GRANT MAINTAIN ON sp40_shape_check."mensagens" TO "service_role";
GRANT REFERENCES ON sp40_shape_check."mensagens" TO "service_role";
GRANT SELECT ON sp40_shape_check."mensagens" TO "service_role";
GRANT TRIGGER ON sp40_shape_check."mensagens" TO "service_role";
GRANT TRUNCATE ON sp40_shape_check."mensagens" TO "service_role";
GRANT UPDATE ON sp40_shape_check."mensagens" TO "service_role";
GRANT SELECT ON sp40_shape_check."registro_atividades" TO "authenticated";
GRANT DELETE ON sp40_shape_check."registro_atividades" TO "service_role";
GRANT INSERT ON sp40_shape_check."registro_atividades" TO "service_role";
GRANT MAINTAIN ON sp40_shape_check."registro_atividades" TO "service_role";
GRANT REFERENCES ON sp40_shape_check."registro_atividades" TO "service_role";
GRANT SELECT ON sp40_shape_check."registro_atividades" TO "service_role";
GRANT TRIGGER ON sp40_shape_check."registro_atividades" TO "service_role";
GRANT TRUNCATE ON sp40_shape_check."registro_atividades" TO "service_role";
GRANT UPDATE ON sp40_shape_check."registro_atividades" TO "service_role";
GRANT DELETE ON sp40_shape_check."sellers" TO "authenticated";
GRANT INSERT ON sp40_shape_check."sellers" TO "authenticated";
GRANT SELECT ON sp40_shape_check."sellers" TO "authenticated";
GRANT UPDATE ON sp40_shape_check."sellers" TO "authenticated";
GRANT DELETE ON sp40_shape_check."sellers" TO "service_role";
GRANT INSERT ON sp40_shape_check."sellers" TO "service_role";
GRANT MAINTAIN ON sp40_shape_check."sellers" TO "service_role";
GRANT REFERENCES ON sp40_shape_check."sellers" TO "service_role";
GRANT SELECT ON sp40_shape_check."sellers" TO "service_role";
GRANT TRIGGER ON sp40_shape_check."sellers" TO "service_role";
GRANT TRUNCATE ON sp40_shape_check."sellers" TO "service_role";
GRANT UPDATE ON sp40_shape_check."sellers" TO "service_role";
GRANT SELECT ON sp40_shape_check."sp34_conferencias" TO "authenticated";
GRANT DELETE ON sp40_shape_check."sp34_conferencias" TO "service_role";
GRANT INSERT ON sp40_shape_check."sp34_conferencias" TO "service_role";
GRANT MAINTAIN ON sp40_shape_check."sp34_conferencias" TO "service_role";
GRANT REFERENCES ON sp40_shape_check."sp34_conferencias" TO "service_role";
GRANT SELECT ON sp40_shape_check."sp34_conferencias" TO "service_role";
GRANT TRIGGER ON sp40_shape_check."sp34_conferencias" TO "service_role";
GRANT TRUNCATE ON sp40_shape_check."sp34_conferencias" TO "service_role";
GRANT UPDATE ON sp40_shape_check."sp34_conferencias" TO "service_role";
GRANT DELETE ON sp40_shape_check."sp34_feriados" TO "authenticated";
GRANT INSERT ON sp40_shape_check."sp34_feriados" TO "authenticated";
GRANT SELECT ON sp40_shape_check."sp34_feriados" TO "authenticated";
GRANT DELETE ON sp40_shape_check."sp34_feriados" TO "service_role";
GRANT INSERT ON sp40_shape_check."sp34_feriados" TO "service_role";
GRANT MAINTAIN ON sp40_shape_check."sp34_feriados" TO "service_role";
GRANT REFERENCES ON sp40_shape_check."sp34_feriados" TO "service_role";
GRANT SELECT ON sp40_shape_check."sp34_feriados" TO "service_role";
GRANT TRIGGER ON sp40_shape_check."sp34_feriados" TO "service_role";
GRANT TRUNCATE ON sp40_shape_check."sp34_feriados" TO "service_role";
GRANT UPDATE ON sp40_shape_check."sp34_feriados" TO "service_role";
GRANT SELECT ON sp40_shape_check."sp34_leituras" TO "authenticated";
GRANT DELETE ON sp40_shape_check."sp34_leituras" TO "service_role";
GRANT INSERT ON sp40_shape_check."sp34_leituras" TO "service_role";
GRANT MAINTAIN ON sp40_shape_check."sp34_leituras" TO "service_role";
GRANT REFERENCES ON sp40_shape_check."sp34_leituras" TO "service_role";
GRANT SELECT ON sp40_shape_check."sp34_leituras" TO "service_role";
GRANT TRIGGER ON sp40_shape_check."sp34_leituras" TO "service_role";
GRANT TRUNCATE ON sp40_shape_check."sp34_leituras" TO "service_role";
GRANT UPDATE ON sp40_shape_check."sp34_leituras" TO "service_role";
GRANT SELECT ON sp40_shape_check."sp35_alertas" TO "authenticated";
GRANT DELETE ON sp40_shape_check."sp35_alertas" TO "service_role";
GRANT INSERT ON sp40_shape_check."sp35_alertas" TO "service_role";
GRANT MAINTAIN ON sp40_shape_check."sp35_alertas" TO "service_role";
GRANT REFERENCES ON sp40_shape_check."sp35_alertas" TO "service_role";
GRANT SELECT ON sp40_shape_check."sp35_alertas" TO "service_role";
GRANT TRIGGER ON sp40_shape_check."sp35_alertas" TO "service_role";
GRANT TRUNCATE ON sp40_shape_check."sp35_alertas" TO "service_role";
GRANT UPDATE ON sp40_shape_check."sp35_alertas" TO "service_role";
GRANT SELECT ON sp40_shape_check."sp35_execucoes" TO "authenticated";
GRANT DELETE ON sp40_shape_check."sp35_execucoes" TO "service_role";
GRANT INSERT ON sp40_shape_check."sp35_execucoes" TO "service_role";
GRANT MAINTAIN ON sp40_shape_check."sp35_execucoes" TO "service_role";
GRANT REFERENCES ON sp40_shape_check."sp35_execucoes" TO "service_role";
GRANT SELECT ON sp40_shape_check."sp35_execucoes" TO "service_role";
GRANT TRIGGER ON sp40_shape_check."sp35_execucoes" TO "service_role";
GRANT TRUNCATE ON sp40_shape_check."sp35_execucoes" TO "service_role";
GRANT UPDATE ON sp40_shape_check."sp35_execucoes" TO "service_role";
GRANT SELECT ON sp40_shape_check."sp35_modelos" TO "authenticated";
GRANT DELETE ON sp40_shape_check."sp35_modelos" TO "service_role";
GRANT INSERT ON sp40_shape_check."sp35_modelos" TO "service_role";
GRANT MAINTAIN ON sp40_shape_check."sp35_modelos" TO "service_role";
GRANT REFERENCES ON sp40_shape_check."sp35_modelos" TO "service_role";
GRANT SELECT ON sp40_shape_check."sp35_modelos" TO "service_role";
GRANT TRIGGER ON sp40_shape_check."sp35_modelos" TO "service_role";
GRANT TRUNCATE ON sp40_shape_check."sp35_modelos" TO "service_role";
GRANT UPDATE ON sp40_shape_check."sp35_modelos" TO "service_role";
GRANT SELECT ON sp40_shape_check."sp35_resumos" TO "authenticated";
GRANT DELETE ON sp40_shape_check."sp35_resumos" TO "service_role";
GRANT INSERT ON sp40_shape_check."sp35_resumos" TO "service_role";
GRANT MAINTAIN ON sp40_shape_check."sp35_resumos" TO "service_role";
GRANT REFERENCES ON sp40_shape_check."sp35_resumos" TO "service_role";
GRANT SELECT ON sp40_shape_check."sp35_resumos" TO "service_role";
GRANT TRIGGER ON sp40_shape_check."sp35_resumos" TO "service_role";
GRANT TRUNCATE ON sp40_shape_check."sp35_resumos" TO "service_role";
GRANT UPDATE ON sp40_shape_check."sp35_resumos" TO "service_role";
GRANT SELECT ON sp40_shape_check."sp36_retrato_casos" TO "authenticated";
GRANT DELETE ON sp40_shape_check."sp36_retrato_casos" TO "service_role";
GRANT INSERT ON sp40_shape_check."sp36_retrato_casos" TO "service_role";
GRANT MAINTAIN ON sp40_shape_check."sp36_retrato_casos" TO "service_role";
GRANT REFERENCES ON sp40_shape_check."sp36_retrato_casos" TO "service_role";
GRANT SELECT ON sp40_shape_check."sp36_retrato_casos" TO "service_role";
GRANT TRIGGER ON sp40_shape_check."sp36_retrato_casos" TO "service_role";
GRANT TRUNCATE ON sp40_shape_check."sp36_retrato_casos" TO "service_role";
GRANT UPDATE ON sp40_shape_check."sp36_retrato_casos" TO "service_role";
GRANT SELECT ON sp40_shape_check."sp36_retrato_cobertura" TO "authenticated";
GRANT DELETE ON sp40_shape_check."sp36_retrato_cobertura" TO "service_role";
GRANT INSERT ON sp40_shape_check."sp36_retrato_cobertura" TO "service_role";
GRANT MAINTAIN ON sp40_shape_check."sp36_retrato_cobertura" TO "service_role";
GRANT REFERENCES ON sp40_shape_check."sp36_retrato_cobertura" TO "service_role";
GRANT SELECT ON sp40_shape_check."sp36_retrato_cobertura" TO "service_role";
GRANT TRIGGER ON sp40_shape_check."sp36_retrato_cobertura" TO "service_role";
GRANT TRUNCATE ON sp40_shape_check."sp36_retrato_cobertura" TO "service_role";
GRANT UPDATE ON sp40_shape_check."sp36_retrato_cobertura" TO "service_role";
GRANT SELECT ON sp40_shape_check."sp36_retratos_diarios" TO "authenticated";
GRANT DELETE ON sp40_shape_check."sp36_retratos_diarios" TO "service_role";
GRANT INSERT ON sp40_shape_check."sp36_retratos_diarios" TO "service_role";
GRANT MAINTAIN ON sp40_shape_check."sp36_retratos_diarios" TO "service_role";
GRANT REFERENCES ON sp40_shape_check."sp36_retratos_diarios" TO "service_role";
GRANT SELECT ON sp40_shape_check."sp36_retratos_diarios" TO "service_role";
GRANT TRIGGER ON sp40_shape_check."sp36_retratos_diarios" TO "service_role";
GRANT TRUNCATE ON sp40_shape_check."sp36_retratos_diarios" TO "service_role";
GRANT UPDATE ON sp40_shape_check."sp36_retratos_diarios" TO "service_role";
GRANT SELECT ON sp40_shape_check."sp37_reunioes" TO "authenticated";
GRANT DELETE ON sp40_shape_check."sp37_reunioes" TO "service_role";
GRANT INSERT ON sp40_shape_check."sp37_reunioes" TO "service_role";
GRANT MAINTAIN ON sp40_shape_check."sp37_reunioes" TO "service_role";
GRANT REFERENCES ON sp40_shape_check."sp37_reunioes" TO "service_role";
GRANT SELECT ON sp40_shape_check."sp37_reunioes" TO "service_role";
GRANT TRIGGER ON sp40_shape_check."sp37_reunioes" TO "service_role";
GRANT TRUNCATE ON sp40_shape_check."sp37_reunioes" TO "service_role";
GRANT UPDATE ON sp40_shape_check."sp37_reunioes" TO "service_role";
GRANT INSERT ON sp40_shape_check."tickets_zendesk" TO "authenticated";
GRANT SELECT ON sp40_shape_check."tickets_zendesk" TO "authenticated";
GRANT UPDATE ON sp40_shape_check."tickets_zendesk" TO "authenticated";
GRANT DELETE ON sp40_shape_check."tickets_zendesk" TO "service_role";
GRANT INSERT ON sp40_shape_check."tickets_zendesk" TO "service_role";
GRANT MAINTAIN ON sp40_shape_check."tickets_zendesk" TO "service_role";
GRANT REFERENCES ON sp40_shape_check."tickets_zendesk" TO "service_role";
GRANT SELECT ON sp40_shape_check."tickets_zendesk" TO "service_role";
GRANT TRIGGER ON sp40_shape_check."tickets_zendesk" TO "service_role";
GRANT TRUNCATE ON sp40_shape_check."tickets_zendesk" TO "service_role";
GRANT UPDATE ON sp40_shape_check."tickets_zendesk" TO "service_role";
GRANT INSERT ON sp40_shape_check."tratativas" TO "authenticated";
GRANT SELECT ON sp40_shape_check."tratativas" TO "authenticated";
GRANT UPDATE ON sp40_shape_check."tratativas" TO "authenticated";
GRANT DELETE ON sp40_shape_check."tratativas" TO "service_role";
GRANT INSERT ON sp40_shape_check."tratativas" TO "service_role";
GRANT MAINTAIN ON sp40_shape_check."tratativas" TO "service_role";
GRANT REFERENCES ON sp40_shape_check."tratativas" TO "service_role";
GRANT SELECT ON sp40_shape_check."tratativas" TO "service_role";
GRANT TRIGGER ON sp40_shape_check."tratativas" TO "service_role";
GRANT TRUNCATE ON sp40_shape_check."tratativas" TO "service_role";
GRANT UPDATE ON sp40_shape_check."tratativas" TO "service_role";
GRANT SELECT ON sp40_shape_check."usuarios" TO "authenticated";
GRANT DELETE ON sp40_shape_check."usuarios" TO "service_role";
GRANT INSERT ON sp40_shape_check."usuarios" TO "service_role";
GRANT MAINTAIN ON sp40_shape_check."usuarios" TO "service_role";
GRANT REFERENCES ON sp40_shape_check."usuarios" TO "service_role";
GRANT SELECT ON sp40_shape_check."usuarios" TO "service_role";
GRANT TRIGGER ON sp40_shape_check."usuarios" TO "service_role";
GRANT TRUNCATE ON sp40_shape_check."usuarios" TO "service_role";
GRANT UPDATE ON sp40_shape_check."usuarios" TO "service_role";

GRANT SELECT ("ids_chamados_seller_central") ON sp40_shape_check."chamados" TO "authenticated";
GRANT UPDATE ("ids_chamados_seller_central") ON sp40_shape_check."chamados" TO "authenticated";
GRANT UPDATE ("chamado_id") ON sp40_shape_check."entradas_forms" TO "authenticated";
GRANT UPDATE ("loja_id") ON sp40_shape_check."entradas_forms" TO "authenticated";
GRANT UPDATE ("processado_em") ON sp40_shape_check."entradas_forms" TO "authenticated";
GRANT UPDATE ("seller_id") ON sp40_shape_check."entradas_forms" TO "authenticated";
GRANT UPDATE ("status") ON sp40_shape_check."entradas_forms" TO "authenticated";
GRANT UPDATE ("chamado_id") ON sp40_shape_check."formularios_recebidos" TO "authenticated";
GRANT UPDATE ("processado_em") ON sp40_shape_check."formularios_recebidos" TO "authenticated";
GRANT UPDATE ("processado_por") ON sp40_shape_check."formularios_recebidos" TO "authenticated";
GRANT UPDATE ("status") ON sp40_shape_check."formularios_recebidos" TO "authenticated";
GRANT INSERT ("chave") ON sp40_shape_check."sp34_leituras" TO "authenticated";
GRANT INSERT ("ativo") ON sp40_shape_check."sp35_modelos" TO "authenticated";
GRANT UPDATE ("ativo") ON sp40_shape_check."sp35_modelos" TO "authenticated";
GRANT INSERT ("corpo") ON sp40_shape_check."sp35_modelos" TO "authenticated";
GRANT UPDATE ("corpo") ON sp40_shape_check."sp35_modelos" TO "authenticated";
GRANT INSERT ("destino") ON sp40_shape_check."sp35_modelos" TO "authenticated";
GRANT UPDATE ("destino") ON sp40_shape_check."sp35_modelos" TO "authenticated";
GRANT INSERT ("nome") ON sp40_shape_check."sp35_modelos" TO "authenticated";
GRANT UPDATE ("nome") ON sp40_shape_check."sp35_modelos" TO "authenticated";
GRANT UPDATE ("precisa_trocar_senha") ON sp40_shape_check."usuarios" TO "service_role";
DO $$ BEGIN
 IF (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='sp40_shape_check' AND c.relkind='r' AND c.relrowsecurity)<>27 THEN RAISE EXCEPTION 'Divergencia: tabelas/RLS'; END IF;
 IF (SELECT count(*) FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='sp40_shape_check' AND c.relkind='r' AND a.attnum>0 AND NOT a.attisdropped)<>216 THEN RAISE EXCEPTION 'Divergencia: colunas'; END IF;
 IF (SELECT count(*) FROM pg_constraint co JOIN pg_class c ON c.oid=co.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='sp40_shape_check')<>106 THEN RAISE EXCEPTION 'Divergencia: restricoes'; END IF;
 IF (SELECT count(*) FROM pg_index i JOIN pg_class t ON t.oid=i.indrelid JOIN pg_namespace n ON n.oid=t.relnamespace WHERE n.nspname='sp40_shape_check' AND NOT EXISTS(SELECT 1 FROM pg_constraint co WHERE co.conindid=i.indexrelid AND co.contype IN ('p','u','x')))<>39 THEN RAISE EXCEPTION 'Divergencia: indices'; END IF;
 IF (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) x LEFT JOIN pg_roles r ON r.oid=x.grantee WHERE n.nspname='sp40_shape_check' AND c.relkind='r' AND (r.rolname IN ('anon','authenticated','service_role') OR x.grantee=0))<>262 THEN RAISE EXCEPTION 'Divergencia: ACL tabelas'; END IF;
 IF (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped CROSS JOIN LATERAL aclexplode(a.attacl) x LEFT JOIN pg_roles r ON r.oid=x.grantee WHERE n.nspname='sp40_shape_check' AND (r.rolname IN ('anon','authenticated','service_role') OR x.grantee=0))<>21 THEN RAISE EXCEPTION 'Divergencia: ACL colunas'; END IF;
 IF has_schema_privilege('anon','sp40_shape_check','USAGE') OR has_schema_privilege('authenticated','sp40_shape_check','USAGE') THEN RAISE EXCEPTION 'Schema acessivel'; END IF;
END $$;
SELECT 'Estrutura e ACLs validadas; rollback a seguir' AS resultado;
ROLLBACK;
