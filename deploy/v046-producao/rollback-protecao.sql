-- Retorno ao estado anterior. Usar somente após interromper a aplicação nova e restaurar as funções Edge anteriores.
BEGIN;
SET LOCAL lock_timeout='3s';
CREATE OR REPLACE FUNCTION private.dashboard_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.usuarios u
    WHERE u.id = (SELECT auth.uid()) AND u.ativo IS TRUE
      AND u.precisa_trocar_senha IS FALSE AND u.cargo = 'admin');
$function$;

CREATE OR REPLACE FUNCTION private.dashboard_status_leitura()
 RETURNS TABLE(id uuid, status text, criado_em timestamp with time zone, atualizado_em timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.usuarios u WHERE u.id=(SELECT auth.uid())
    AND u.ativo IS TRUE AND u.precisa_trocar_senha IS FALSE AND u.cargo IN ('admin','usuario')) THEN
    RAISE EXCEPTION 'Acesso não autorizado' USING ERRCODE='42501';
  END IF;
  RETURN QUERY SELECT c.id,c.status::text,c.criado_em::timestamptz,c.atualizado_em::timestamptz
    FROM public.chamados c ORDER BY COALESCE(c.atualizado_em,c.criado_em) DESC,c.id;
END;
$function$;

CREATE OR REPLACE FUNCTION private.eh_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select exists(select 1 from public.usuarios
 where id=(select auth.uid()) and ativo is true and cargo='admin' and precisa_trocar_senha is false);
$function$;

CREATE OR REPLACE FUNCTION private.usuario_ativo()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1
      FROM public.usuarios
     WHERE id = (SELECT auth.uid())
       AND ativo IS TRUE
       AND precisa_trocar_senha IS FALSE
  );
$function$;

CREATE OR REPLACE FUNCTION private.usuario_autenticado_ativo()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select exists(select 1 from public.usuarios
 where id=(select auth.uid()) and ativo is true and precisa_trocar_senha is false);
$function$;

CREATE OR REPLACE FUNCTION public.dashboard_status_leitura()
 RETURNS TABLE(id uuid, status text, criado_em timestamp with time zone, atualizado_em timestamp with time zone)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 SELECT * FROM private.dashboard_status_leitura();
$function$;
DROP TRIGGER IF EXISTS sp40_guard_employee_delete ON public.usuarios;
DROP FUNCTION IF EXISTS public.sp40_employee_delete_ready(uuid);
DROP FUNCTION IF EXISTS private.sp40_employee_delete_ready(uuid);
DROP FUNCTION IF EXISTS private.sp40_guard_employee_delete();
DROP FUNCTION IF EXISTS private.sp40_employee_has_links(uuid);
DROP FUNCTION IF EXISTS public.sp40_mfa_session_ok();
DROP FUNCTION IF EXISTS private.sp40_mfa_session_ok();
COMMIT;
