-- Ensaio executado em 04/12/2026. Temporário, não altera public/auth.
BEGIN ISOLATION LEVEL REPEATABLE READ;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
CREATE TEMP TABLE sp39_validacao(tabela text, quantidade bigint, hash_ok boolean) ON COMMIT DROP;
DO $sp39$
DECLARE
 t text; j jsonb; j_rest jsonb; k record; qtd bigint; n_fk integer:=0;
BEGIN
 FOREACH t IN ARRAY ARRAY['anexos','anexos_chamados','atividades','categorias_amazon','chamados','entradas_forms','eventos_sistema','formularios_recebidos','historico_chamados','lojas_amazon','mensagens','registro_atividades','sellers','sp34_conferencias','sp34_feriados','sp34_leituras','sp35_alertas','sp35_execucoes','sp35_modelos','sp35_resumos','sp36_retrato_casos','sp36_retrato_cobertura','sp36_retratos_diarios','sp37_reunioes','tickets_zendesk','tratativas','usuarios'] LOOP
   EXECUTE format('CREATE TEMP TABLE %I (LIKE public.%I INCLUDING ALL) ON COMMIT DROP','sp39_'||t,t);
   EXECUTE format('SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY to_jsonb(r)::text),''[]''::jsonb) FROM public.%I r%s',t,CASE WHEN t='entradas_forms' THEN ' WHERE r.origem_tipo IS DISTINCT FROM ''historico'' OR r.chamado_id IS NOT NULL OR r.seller_id IS NOT NULL OR r.loja_id IS NOT NULL' ELSE '' END) INTO j;
   EXECUTE format('INSERT INTO pg_temp.%I OVERRIDING SYSTEM VALUE SELECT * FROM jsonb_populate_recordset(NULL::public.%I,$1)','sp39_'||t,t) USING j;
   EXECUTE format('SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY to_jsonb(r)::text),''[]''::jsonb),count(*) FROM pg_temp.%I r','sp39_'||t) INTO j_rest,qtd;
   IF j IS DISTINCT FROM j_rest OR qtd<>jsonb_array_length(j) THEN RAISE EXCEPTION 'Restauro divergente: %',t; END IF;
   INSERT INTO pg_temp.sp39_validacao VALUES(t,qtd,sha256(convert_to(j::text,'UTF8'))=sha256(convert_to(j_rest::text,'UTF8')));
 END LOOP;
 FOR k IN SELECT c.relname child, parent.relname parent, con.conname,pg_get_constraintdef(con.oid) def FROM pg_constraint con JOIN pg_class c ON c.oid=con.conrelid JOIN pg_class parent ON parent.oid=con.confrelid WHERE con.contype='f' AND c.relnamespace='public'::regnamespace AND parent.relnamespace='public'::regnamespace LOOP
   EXECUTE format('ALTER TABLE pg_temp.%I ADD CONSTRAINT %I %s','sp39_'||k.child,k.conname,regexp_replace(k.def,'REFERENCES [^ (]+','REFERENCES pg_temp.'||quote_ident('sp39_'||k.parent)));
   n_fk:=n_fk+1;
 END LOOP;
 IF EXISTS(SELECT 1 FROM pg_temp.sp39_usuarios u LEFT JOIN auth.users a ON a.id=u.id WHERE a.id IS NULL) THEN RAISE EXCEPTION 'Perfil restaurado sem Auth'; END IF;
 IF n_fk<>(SELECT count(*) FROM pg_constraint con JOIN pg_class c ON c.oid=con.conrelid JOIN pg_class parent ON parent.oid=con.confrelid WHERE con.contype='f' AND c.relnamespace='public'::regnamespace AND parent.relnamespace='public'::regnamespace) THEN RAISE EXCEPTION 'FKs incompletas'; END IF;
 INSERT INTO pg_temp.sp39_validacao VALUES('__fks_publicas',n_fk,true);
 INSERT INTO pg_temp.sp39_validacao VALUES('__auth_perfis', (SELECT count(*) FROM pg_temp.sp39_usuarios),true);
END $sp39$;
SELECT * FROM pg_temp.sp39_validacao ORDER BY tabela;
COMMIT;
