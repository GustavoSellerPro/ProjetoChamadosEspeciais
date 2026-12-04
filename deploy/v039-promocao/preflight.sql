-- Somente leitura. Conferir antes de preparar a janela de limpeza.
SELECT origem_tipo,status,count(*) AS total,count(chamado_id) AS vinculados_chamado,count(seller_id) AS vinculados_pessoa,count(loja_id) AS vinculados_loja FROM public.entradas_forms GROUP BY 1,2 ORDER BY 1,2;
SELECT count(*) AS perfis, count(*) FILTER (WHERE u.cargo='admin' AND u.ativo AND NOT u.precisa_trocar_senha AND a.id IS NOT NULL) AS admins_validos FROM public.usuarios u LEFT JOIN auth.users a ON a.id=u.id;
SELECT count(*) AS auth_sem_perfil FROM auth.users a LEFT JOIN public.usuarios u ON u.id=a.id WHERE u.id IS NULL;
SELECT jobname,active,schedule FROM cron.job ORDER BY jobname;
SELECT count(*) AS objetos_storage FROM storage.objects;
