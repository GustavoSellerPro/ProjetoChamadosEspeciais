ALTER POLICY entradas_forms_atualizar ON public.entradas_forms USING ((SELECT private.dashboard_admin())) WITH CHECK ((SELECT private.dashboard_admin()));
ALTER POLICY entradas_forms_ler ON public.entradas_forms USING ((SELECT private.dashboard_admin()));
DROP POLICY sp28_proprio_perfil ON public.usuarios;
ALTER POLICY usuarios_leitura ON public.usuarios USING (id=(SELECT auth.uid()) OR (SELECT private.dashboard_admin()));
NOTIFY pgrst,'reload schema';