import { corsHeaders, rejectOrigin } from './cors.mjs';
import { withMonitor } from './monitor.ts';
// Edge Function: gerenciar-funcionarios
// Publicar SOMENTE no Supabase de testes até validar as permissões.
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient } from 'npm:@supabase/supabase-js@2.119.0';

const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const publishableKey = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') || '{}').default;
const secretKey = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default;
if (!supabaseUrl || !publishableKey || !secretKey) throw Error('Variáveis de ambiente Supabase ausentes');

const admin = createClient(supabaseUrl, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
if (supabaseUrl !== 'https://sshhyqywxwpijsosxdvz.supabase.co') throw Error('Somente DEV');
// O candidato hospedado possui origens fixas, sem habilitar flags compartilhadas de Forms.
serve(withMonitor('gerenciar-funcionarios',async (req,markVerified) => {
  const headers = corsHeaders(req.headers.get('origin'));
  if (!headers) return rejectOrigin();
  const json = (payload: object, status = 200) => new Response(JSON.stringify(payload), {status,headers});
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (req.method !== 'POST') return json({ erro: 'Método não permitido' }, 405);
  try {
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) return json({ erro: 'Sessão necessária' }, 401);
    const authClient = createClient(supabaseUrl, publishableKey, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false, autoRefreshToken: false } });
    const { data: identity, error: identityError } = await authClient.auth.getUser(token);
    if (identityError || !identity.user) return json({ erro: 'Sessão inválida' }, 401);
    const gate = await authClient.rpc('sp40_mfa_session_ok');
    if (gate.error || gate.data !== true) return json({ erro: 'Verificação de segurança necessária' }, 403);
    const { data: adminProfile, error: profileError } = await admin.from('usuarios')
      .select('id,cargo,ativo,precisa_trocar_senha')
      .eq('id', identity.user.id).single();
    if (profileError) return json({ erro: 'Não foi possível confirmar permissões' }, 500);
    if (!adminProfile?.ativo || adminProfile.cargo !== 'admin' || adminProfile.precisa_trocar_senha)
      return json({ erro: 'Acesso administrativo negado' }, 403);
    markVerified();
    const payload = await req.json().catch(() => ({}));
    if (payload.action === 'listar') {
      const { data, error } = await admin.from('usuarios')
        .select('id,nome,email,cargo,ativo,precisa_trocar_senha')
        .order('nome', { ascending: true }).limit(1000);
      if (error) return json({ erro: 'Não foi possível listar os funcionários' }, 500);
      return json({ usuarios: data || [] });
    }
    if (payload.action === 'desativar' || payload.action === 'excluir') {
      const id = String(payload.user_id || '');
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return json({ erro: 'Funcionário inválido' }, 400);
      if (id === identity.user.id || payload.confirmar !== true) return json({ erro: 'Operação não autorizada ou sem confirmação' }, 403);
      const {data: target,error: targetError}=await admin.from('usuarios').select('id,cargo,ativo').eq('id',id).single();
      if(targetError||!target)return json({erro:'Funcionário não encontrado'},404);
      if(target.cargo!=='usuario')return json({erro:'Contas administrativas são protegidas'},403);
      if(payload.action==='desativar'){
        if(!target.ativo)return json({sucesso:true,desativado:true});
        const {data: changed,error}=await admin.from('usuarios').update({ativo:false}).eq('id',id).eq('cargo','usuario').eq('ativo',true).select('id').single();
        if(error||!changed)return json({erro:'Não foi possível desativar o funcionário'},409);
        return json({sucesso:true,desativado:true});
      }
      if(target.ativo!==false)return json({erro:'Desative o acesso antes de excluir definitivamente'},409);
      const guard=await admin.rpc('sp40_employee_delete_ready',{p_id:id});
      if(guard.error)return json({erro:'Proteção de exclusão indisponível. Nenhum dado foi excluído.'},503);
      if(guard.data!==true)return json({erro:'Exclusão bloqueada: há vínculos, histórico ou proteção indisponível. Mantenha a conta desativada.'},409);
      const {error: deleteError}=await admin.auth.admin.deleteUser(id);
      if(deleteError)return json({erro:'Exclusão não concluída. Confira o histórico e mantenha a conta desativada.'},409);
      const {data: remaining,error: checkError}=await admin.from('usuarios').select('id').eq('id',id).maybeSingle();
      if(checkError||remaining)return json({erro:'Não foi possível confirmar a remoção do perfil. Atualize a lista antes de repetir.'},500);
      return json({sucesso:true,excluido:true});
    }
    if (payload.action === 'resetar') {
      const id = String(payload.user_id || '');
      const senha = String(payload.nova_senha || '');
      if (!/^[0-9a-f-]{36}$/i.test(id) || senha.length < 12 || senha.length > 128)
        return json({ erro: 'Dados inválidos. Senha temporária deve ter entre 12 e 128 caracteres.' }, 400);
      if (id === identity.user.id) return json({ erro: 'Não é permitido redefinir a própria senha por esta tela' }, 403);
      const { data: employee, error: employeeError } = await admin.from('usuarios')
        .select('id,ativo,precisa_trocar_senha').eq('id', id).single();
      if (employeeError || !employee?.ativo) return json({ erro: 'Funcionário inexistente ou inativo' }, 404);
      // Bloquear acesso aos dados internos antes de alterar a senha.
      const { error: flagError } = await admin.from('usuarios')
        .update({ precisa_trocar_senha: true }).eq('id', id);
      if (flagError) return json({ erro: 'Não foi possível bloquear o primeiro acesso' }, 500);
      const { error: passwordError } = await admin.auth.admin.updateUserById(id, { password: senha });
      if (passwordError) {
        // Restaura a marcação anterior se o Auth falhar.
        await admin.from('usuarios')
          .update({ precisa_trocar_senha: employee.precisa_trocar_senha }).eq('id', id);
        return json({ erro: 'Não foi possível redefinir a senha; tente novamente' }, 500);
      }
      return json({ sucesso: true });
    }
    return json({ erro: 'Ação inválida' }, 400);
  } catch (e) {
    console.error('Erro administrativo:', e instanceof Error ? e.name : 'desconhecido');
    return json({ erro: 'Erro interno na função' }, 500);
  }
}));
