import { withMonitor } from './monitor.ts';
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const url = Deno.env.get("SUPABASE_URL")!;
const publishableKey = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")!)["default"];
const secretKey = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")!)["default"];
const admin = createClient(url, secretKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const environment = Deno.env.get('SELLERPRO_ENVIRONMENT');
const expectedProject = environment==='TESTES' ? 'https://sshhyqywxwpijsosxdvz.supabase.co' : environment==='PRODUCAO' ? 'https://qpczaqrnxjncetotuhwl.supabase.co' : '';
const siteOrigin = Deno.env.get('SELLERPRO_SITE_ORIGIN') || '';
const peerOrigin = Deno.env.get('SELLERPRO_PEER_ORIGIN') || '';
const originPattern = /^https:\/\/[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/i;
if(!expectedProject || url!==expectedProject || Deno.env.get('SELLERPRO_DEPLOYMENT_ENABLED')!=='SIM' || !originPattern.test(siteOrigin) || !originPattern.test(peerOrigin) || siteOrigin===peerOrigin || [siteOrigin,peerOrigin].some(x=>x==='https://gustavosellerpro.github.io'||x.endsWith('.supabase.co')))throw Error('Configuração de ambiente incompatível');
const allowedOrigins = new Set([siteOrigin]);

function cors(origin: string | null): Record<string, string> {
  const local = environment==='TESTES' && Deno.env.get('SELLERPRO_ALLOW_LOCALHOST')==='SIM' && origin !== null && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin);
  const allowed = origin !== null && (local || allowedOrigins.has(origin));
  return {
    "Access-Control-Allow-Origin": allowed ? origin! : "",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json; charset=utf-8",
    "Vary": "Origin",
    "Cache-Control": "no-store",
  };
}

serve(withMonitor('definir-senha',async (req,markVerified) => {
  const origin = req.headers.get("Origin");
  const headers = cors(origin);
  const respond = (body: object, status = 200) =>
    new Response(JSON.stringify(body), { status, headers });

  // Bloqueia origens não autorizadas, mas não considera CORS como autenticação.
  if (origin && !headers["Access-Control-Allow-Origin"]) {
    return respond({ erro: "Origem não autorizada" }, 403);
  }
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers });
  }
  if (req.method !== "POST") return respond({ erro: "Método não permitido" }, 405);

  try {
    const bearer = req.headers.get("Authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!bearer) return respond({ erro: "Faça login primeiro" }, 401);

    const auth = createClient(url, publishableKey, {
      global: { headers: { Authorization: `Bearer ${bearer}` } },
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: { user }, error: identityError } = await auth.auth.getUser(bearer);
    if (identityError || !user) return respond({ erro: "Sessão inválida" }, 401);

    const gate = await auth.rpc('sp40_mfa_session_ok');
    if (gate.error || gate.data !== true) return respond({ erro: 'Verificação de segurança necessária' }, 403);
    const { data: perfil, error: perfilError } = await admin.from("usuarios")
      .select("ativo,precisa_trocar_senha")
      .eq("id", user.id)
      .single();
    if (perfilError) {
      console.error("Falha ao consultar perfil:", perfilError.code);
      return respond({ erro: "Não foi possível verificar o perfil" }, 500);
    }
    if (!perfil?.ativo) return respond({ erro: "Conta inativa" }, 403);
    markVerified();
    if (perfil.precisa_trocar_senha !== true) {
      return respond({ erro: "A senha inicial já foi definida" }, 409);
    }

    const input = await req.json().catch(() => null);
    const senha = input?.novaSenha;
    if (typeof senha !== "string" || senha.length < 12 || senha.length > 128 ||
        !/[a-zA-Z]/.test(senha) || !/[0-9]/.test(senha)) {
      return respond({ erro: "Use de 12 a 128 caracteres, incluindo letras e números" }, 400);
    }

    // A identidade vem EXCLUSIVAMENTE do token autenticado, nunca do corpo da requisição.
    const { error: changeError } = await admin.auth.admin.updateUserById(user.id, {
      password: senha,
    });
    if (changeError) {
      console.error("Falha ao trocar senha:", changeError.code ?? "AUTH_ERROR");
      return respond({ erro: "Não foi possível alterar a senha" }, 500);
    }

    const { data: atualizado, error: flagError } = await admin.from("usuarios")
      .update({ precisa_trocar_senha: false })
      .eq("id", user.id)
      .eq("ativo", true)
      .select("id")
      .single();
    if (flagError || !atualizado) {
      console.error("Senha alterada, mas falha ao liberar perfil:", flagError?.code ?? "NO_ROW");
      return respond({ erro: "Senha alterada, mas liberação pendente. Contate o ADM." }, 500);
    }

    return respond({ sucesso: true, mensagem: "Senha pessoal definida" });
  } catch (err) {
    console.error("Erro inesperado em definir-senha:", err instanceof Error ? err.name : "UNKNOWN");
    return respond({ erro: "Erro interno ao definir senha" }, 500);
  }
}));
