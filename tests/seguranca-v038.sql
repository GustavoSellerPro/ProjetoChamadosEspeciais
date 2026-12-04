-- SOMENTE TESTES: não executar em produção. Leitura das tabelas e RPCs com papéis simulados.
DO $t$
DECLARE a uuid;u uuid;n bigint;cnt bigint;t text;blocked boolean;r jsonb:='{}';d date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
 SELECT id INTO a FROM public.usuarios WHERE cargo='admin' AND ativo AND NOT precisa_trocar_senha LIMIT 1;
 SELECT id INTO u FROM public.usuarios WHERE cargo='usuario' AND ativo AND NOT precisa_trocar_senha LIMIT 1;
 IF a IS NULL OR u IS NULL THEN RAISE EXCEPTION 'Perfis de teste ausentes';END IF;
 PERFORM set_config('request.jwt.claim.sub',a::text,true);PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
 FOR t IN SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename NOT IN ('usuarios','sp34_leituras') LOOP
 EXECUTE format('select count(*) from public.%I',t) INTO cnt;SET LOCAL ROLE authenticated;EXECUTE format('select count(*) from public.%I',t) INTO n;RESET ROLE;
 IF n<>cnt THEN RAISE EXCEPTION 'Leitura admin divergente: %',t;END IF;END LOOP;
 SET LOCAL ROLE authenticated;PERFORM public.sp33_saude();PERFORM public.sp34_painel();PERFORM public.sp35_painel();PERFORM public.sp35_notificacoes(0,0,true);PERFORM public.sp36_relatorio_v2(d-29,d);PERFORM public.sp37_acompanhamento();RESET ROLE;
 PERFORM set_config('request.jwt.claim.sub',u::text,true);PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);SET LOCAL ROLE authenticated;
 FOR t IN SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename<>'usuarios' LOOP EXECUTE format('select count(*) from public.%I',t) INTO n;IF n<>0 THEN RAISE EXCEPTION 'Acesso usuário indevido: %',t;END IF;END LOOP;
 IF (SELECT count(*) FROM public.usuarios)<>1 THEN RAISE EXCEPTION 'Perfil indevido';END IF;
 PERFORM public.dashboard_status_leitura();
 FOREACH t IN ARRAY ARRAY['sp33_saude()','sp34_painel()','sp35_painel()','sp35_notificacoes(0,0,true)','sp36_relatorio_v2(current_date-30,current_date-1)','sp37_pauta()','sp37_acompanhamento()'] LOOP blocked:=false;BEGIN EXECUTE 'SELECT public.'||t;EXCEPTION WHEN insufficient_privilege THEN blocked:=true;END;IF NOT blocked THEN RAISE EXCEPTION 'RPC indevida: %',t;END IF;END LOOP;RESET ROLE;
 SET LOCAL ROLE anon;
 FOR t IN SELECT tablename FROM pg_tables WHERE schemaname='public' LOOP blocked:=false;BEGIN EXECUTE format('select count(*) from public.%I',t) INTO n;EXCEPTION WHEN insufficient_privilege THEN blocked:=true;END;IF NOT blocked THEN RAISE EXCEPTION 'Acesso anon indevido: %',t;END IF;END LOOP;RESET ROLE;
 RAISE NOTICE 'Verificações de acesso passaram';
END $t$;
