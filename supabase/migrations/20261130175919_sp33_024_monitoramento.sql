SET LOCAL lock_timeout='5s';
CREATE TABLE public.eventos_sistema (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 ocorrido_em timestamptz NOT NULL DEFAULT now(),
 origem text NOT NULL CHECK(origem IN ('receber-formulario','gerenciar-funcionarios','criar-funcionario','definir-senha','cadastro_automatico','apps_script')),
 operacao text NOT NULL CHECK(operacao IN ('recebimento','solicitacao','cadastro','reprocessamento','heartbeat')),
 nivel text NOT NULL CHECK(nivel IN ('sucesso','informacao','alerta','erro')),
 codigo text NOT NULL CHECK(codigo IN ('FORM_OK','FORM_001','FORM_003','FORM_004','FORM_005','CAD_OK','CAD_001','CAD_002','CAD_RETRY','AUTH_OK','AUTH_001','SYS_001','PING_OK')),
 duracao_ms integer CHECK(duracao_ms BETWEEN 0 AND 3600000),
 http_status integer CHECK(http_status BETWEEN 100 AND 599),
 inseridos integer CHECK(inseridos BETWEEN 0 AND 25),
 existentes integer CHECK(existentes BETWEEN 0 AND 25),
 correlacao uuid NOT NULL DEFAULT gen_random_uuid(),
 ator_id uuid
);
ALTER TABLE public.eventos_sistema ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.eventos_sistema FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.eventos_sistema TO authenticated;
GRANT INSERT,SELECT ON public.eventos_sistema TO service_role;
CREATE POLICY sp33_eventos_admin ON public.eventos_sistema FOR SELECT TO authenticated USING ((SELECT private.dashboard_admin()));
CREATE INDEX sp33_eventos_data ON public.eventos_sistema(ocorrido_em DESC,id DESC);
CREATE INDEX sp33_eventos_origem ON public.eventos_sistema(origem,ocorrido_em DESC,id DESC);
CREATE INDEX sp33_eventos_nivel ON public.eventos_sistema(nivel,ocorrido_em DESC,id DESC);
CREATE INDEX sp33_forms_pendentes ON public.entradas_forms(cadastro_status,recebido_em DESC) WHERE origem_tipo='novo' AND status='pendente';
-- Estado derivado de eventos: evita duplicar gravações e inconsistência entre duas tabelas.
CREATE FUNCTION private.sp33_cadastro_evento() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.origem_tipo<>'novo' OR NEW.cadastro_status NOT IN ('automatico','revisao') THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' AND OLD.cadastro_status IS NOT DISTINCT FROM NEW.cadastro_status AND OLD.cadastro_motivo IS NOT DISTINCT FROM NEW.cadastro_motivo THEN RETURN NEW; END IF;
 BEGIN
 INSERT INTO public.eventos_sistema(origem,operacao,nivel,codigo,ator_id)
 VALUES('cadastro_automatico','cadastro',
 CASE WHEN NEW.cadastro_status='automatico' THEN 'sucesso' WHEN NEW.cadastro_motivo='Falha interna de cadastro automático; consulte os logs do banco' THEN 'erro' ELSE 'alerta' END,
 CASE WHEN NEW.cadastro_status='automatico' THEN 'CAD_OK' WHEN NEW.cadastro_motivo='Falha interna de cadastro automático; consulte os logs do banco' THEN 'CAD_001' ELSE 'CAD_002' END,auth.uid());
 EXCEPTION WHEN OTHERS THEN RAISE LOG 'SP33: falha ao registrar evento de cadastro (SQLSTATE %)',SQLSTATE; END;
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.sp33_cadastro_evento() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER sp33_cadastro_evento AFTER INSERT OR UPDATE OF cadastro_status,cadastro_motivo ON public.entradas_forms FOR EACH ROW EXECUTE FUNCTION private.sp33_cadastro_evento();
NOTIFY pgrst,'reload schema';