-- CANDIDATO. Não aplicar em produção; ensaiar somente após reconstrução do esquema DEV.
-- Opcional para quem não possui fator verificado; obrigatório AAL2 após adesão.
BEGIN;
CREATE OR REPLACE FUNCTION private.sp40_mfa_session_ok()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
 SELECT (SELECT auth.uid()) IS NOT NULL
   AND (coalesce((SELECT auth.jwt())->>'aal','')='aal2'
     OR (coalesce((SELECT auth.jwt())->>'aal','')='aal1'
        AND NOT EXISTS (SELECT 1 FROM auth.mfa_factors f
          WHERE f.user_id=(SELECT auth.uid()) AND f.status='verified')));
$$;
REVOKE ALL ON FUNCTION private.sp40_mfa_session_ok() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.sp40_mfa_session_ok() TO authenticated;
CREATE OR REPLACE FUNCTION public.sp40_mfa_session_ok()
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO ''
AS $$ SELECT private.sp40_mfa_session_ok(); $$;
REVOKE ALL ON FUNCTION public.sp40_mfa_session_ok() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sp40_mfa_session_ok() TO authenticated;
CREATE OR REPLACE FUNCTION private.usuario_autenticado_ativo()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $$ SELECT private.sp40_mfa_session_ok() AND EXISTS(SELECT 1 FROM public.usuarios WHERE id=(SELECT auth.uid()) AND ativo IS TRUE AND precisa_trocar_senha IS FALSE); $$;
CREATE OR REPLACE FUNCTION private.usuario_ativo()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $$ SELECT private.usuario_autenticado_ativo(); $$;
CREATE OR REPLACE FUNCTION private.dashboard_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $$ SELECT private.usuario_autenticado_ativo() AND EXISTS(SELECT 1 FROM public.usuarios WHERE id=(SELECT auth.uid()) AND cargo='admin'); $$;
CREATE OR REPLACE FUNCTION private.eh_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $$ SELECT private.dashboard_admin(); $$;
-- Verificar todos os RPCs privados, RLS, sessões antigas, redefinição, enrolamento e remoção de fator antes do COMMIT real.
ROLLBACK;
