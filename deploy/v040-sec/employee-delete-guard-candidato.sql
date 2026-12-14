-- Candidato DEV. Instala somente proteções, não exclui ou desativa contas.
-- O DELETE em Auth continua exclusivamente pela API oficial no servidor.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='30s';
CREATE OR REPLACE FUNCTION private.sp40_employee_has_links(p_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
 SELECT EXISTS(SELECT 1 FROM public.anexos_chamados WHERE criado_por=p_id)
 OR EXISTS(SELECT 1 FROM public.atividades WHERE usuario_id=p_id)
 OR EXISTS(SELECT 1 FROM public.chamados WHERE responsavel_id=p_id)
 OR EXISTS(SELECT 1 FROM public.formularios_recebidos WHERE processado_por=p_id)
 OR EXISTS(SELECT 1 FROM public.historico_chamados WHERE responsavel_id=p_id)
 OR EXISTS(SELECT 1 FROM public.sp34_conferencias WHERE ator_id=p_id)
 OR EXISTS(SELECT 1 FROM public.sp34_leituras WHERE usuario_id=p_id)
 OR EXISTS(SELECT 1 FROM public.sp35_modelos WHERE atualizado_por=p_id)
 OR EXISTS(SELECT 1 FROM public.sp37_reunioes WHERE atualizado_por=p_id OR criado_por=p_id)
 OR EXISTS(SELECT 1 FROM public.tratativas WHERE responsavel_id=p_id)
 OR EXISTS(SELECT 1 FROM public.registro_atividades WHERE ator_id=p_id)
 OR EXISTS(SELECT 1 FROM public.eventos_sistema WHERE ator_id=p_id)
 OR EXISTS(SELECT 1 FROM storage.objects WHERE owner=p_id OR owner_id=p_id::text)
 OR EXISTS(SELECT 1 FROM storage.buckets WHERE owner=p_id OR owner_id=p_id::text);
$$;
REVOKE ALL ON FUNCTION private.sp40_employee_has_links(uuid) FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION private.sp40_guard_employee_delete()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $$
BEGIN
 IF OLD.cargo IS DISTINCT FROM 'usuario' OR OLD.ativo IS DISTINCT FROM false THEN
   RAISE EXCEPTION 'Somente conta comum previamente desativada pode ser excluída' USING ERRCODE='23503';
 END IF;
 IF private.sp40_employee_has_links(OLD.id) THEN
   RAISE EXCEPTION 'Conta com histórico vinculado: mantenha desativada' USING ERRCODE='23503';
 END IF;
 RETURN OLD;
END;
$$;
REVOKE ALL ON FUNCTION private.sp40_guard_employee_delete() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER sp40_guard_employee_delete BEFORE DELETE ON public.usuarios
FOR EACH ROW EXECUTE FUNCTION private.sp40_guard_employee_delete();
CREATE OR REPLACE FUNCTION private.sp40_employee_delete_ready(p_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
 SELECT EXISTS(SELECT 1 FROM pg_catalog.pg_trigger WHERE tgrelid='public.usuarios'::regclass AND tgname='sp40_guard_employee_delete' AND tgenabled IN ('O','A') AND tgfoid='private.sp40_guard_employee_delete()'::regprocedure)
 AND EXISTS(SELECT 1 FROM public.usuarios WHERE id=p_id AND cargo='usuario' AND ativo IS FALSE)
 AND NOT private.sp40_employee_has_links(p_id);
$$;
REVOKE ALL ON FUNCTION private.sp40_employee_delete_ready(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.sp40_employee_delete_ready(uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.sp40_employee_delete_ready(p_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO ''
AS $ SELECT private.sp40_employee_delete_ready(p_id); $;
REVOKE ALL ON FUNCTION public.sp40_employee_delete_ready(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sp40_employee_delete_ready(uuid) TO service_role;
COMMIT;
