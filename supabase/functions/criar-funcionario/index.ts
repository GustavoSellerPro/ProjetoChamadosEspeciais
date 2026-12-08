import { withMonitor } from './monitor.ts';

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const url = Deno.env.get("SUPABASE_URL")!;

const publicKey = JSON.parse(
  Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")!
).default;

const secretKey = JSON.parse(
  Deno.env.get("SUPABASE_SECRET_KEYS")!
).default;

const admin = createClient(url, secretKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

const environment = Deno.env.get('SELLERPRO_ENVIRONMENT');
const expectedProject = environment==='TESTES' ? 'https://sshhyqywxwpijsosxdvz.supabase.co' : environment==='PRODUCAO' ? 'https://qpczaqrnxjncetotuhwl.supabase.co' : '';
const siteOrigin = Deno.env.get('SELLERPRO_SITE_ORIGIN') || '';
const peerOrigin = Deno.env.get('SELLERPRO_PEER_ORIGIN') || '';
const originPattern = /^https:\/\/[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/i;
if(!expectedProject || url!==expectedProject || Deno.env.get('SELLERPRO_DEPLOYMENT_ENABLED')!=='SIM' || !originPattern.test(siteOrigin) || !originPattern.test(peerOrigin) || siteOrigin===peerOrigin || [siteOrigin,peerOrigin].some(x=>x==='https://gustavosellerpro.github.io'||x.endsWith('.supabase.co')))throw Error('Configuração de ambiente incompatível');
const allowedOrigins = new Set([siteOrigin]);

function cors(origin: string | null) {
  const local = environment==='TESTES' && Deno.env.get('SELLERPRO_ALLOW_LOCALHOST')==='SIM' && origin && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin);

  const permitido = origin &&
    (allowedOrigins.has(origin) || local);

  return {
    "Access-Control-Allow-Origin": permitido ? origin : "",
    "Access-Control-Allow-Headers":
      "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
    "Cache-Control": "no-store",
    "Content-Type": "application/json"
  };
}

serve(withMonitor('criar-funcionario',async (req,markVerified) => {
  const headers = cors(req.headers.get("Origin"));

  function respond(body: object, status = 200) {
    return new Response(JSON.stringify(body), {
      status,
      headers
    });
  }

  const origin = req.headers.get("Origin");

  if (
    origin &&
    !headers["Access-Control-Allow-Origin"]
  ) {
    return respond({ erro: "Origem nao autorizada" }, 403);
  }

  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers });
  }

  if (req.method !== "POST") {
    return respond({ erro: "Metodo nao permitido" }, 405);
  }

  try {
    // Validar a sessao do usuario solicitante
    const authorization = req.headers.get("Authorization");
    const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];

    if (!token) {
      return respond({ erro: "Login necessario" }, 401);
    }

    const authClient = createClient(url, publicKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    });

    const { data: authData, error: authError } =
      await authClient.auth.getUser(token);

    if (authError || !authData.user) {
      return respond({ erro: "Sessao invalida" }, 401);
    }

    const gate = await authClient.rpc('sp40_mfa_session_ok');
    if (gate.error || gate.data !== true) return respond({ erro: 'Verificação de segurança necessária' }, 403);
    // Conferir o perfil diretamente no banco
    const { data: perfil, error: perfilErro } =
      await admin
        .from("usuarios")
        .select("id, cargo, ativo, precisa_trocar_senha")
        .eq("id", authData.user.id)
        .single();

    if (perfilErro) {
      console.error(
        "Erro ao consultar administrador:",
        perfilErro.code
      );
      return respond(
        { erro: "Falha na verificacao de permissoes" },
        500
      );
    }

    if (
      !perfil?.ativo ||
      perfil.cargo !== "admin" ||
      perfil.precisa_trocar_senha === true
    ) {
      return respond(
        { erro: "Acesso administrativo negado" },
        403
      );
    }
    markVerified();

    // Dados enviados pelo formulario do site
    const input = await req.json();

    const nome = String(input.nome ?? "").trim();
    const email = String(input.email ?? "")
      .trim()
      .toLowerCase();

    const senha = String(input.senha ?? "");
    const cargo = String(input.cargo ?? "");

    if (
      nome.length < 2 ||
      nome.length > 150 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !["admin", "usuario"].includes(cargo) ||
      senha.length < 12 ||
      senha.length > 128
    ) {
      return respond({
        erro: "Dados invalidos. A senha deve conter entre 12 e 128 caracteres."
      }, 400);
    }

    // Criar usuario no Supabase Auth
    const { data: novo, error: criarErro } =
      await admin.auth.admin.createUser({
        email,
        password: senha,
        email_confirm: true
      });

    if (criarErro || !novo.user) {
      return respond({
        erro: "Nao foi possivel criar a conta. Verifique se o email ja existe."
      }, 400);
    }

    // Criar perfil do funcionario
    const { error: salvarErro } = await admin
      .from("usuarios")
      .insert({
        id: novo.user.id,
        nome,
        email,
        cargo,
        ativo: true,
        precisa_trocar_senha: true
      });

    if (salvarErro) {
      console.error(
        "Erro ao salvar perfil:",
        salvarErro.code
      );

      // Desfazer a conta caso o perfil falhe
      const { error: rollbackErro } =
        await admin.auth.admin.deleteUser(novo.user.id);

      if (rollbackErro) {
        console.error(
          "Falha ao reverter cadastro:",
          rollbackErro.code ?? "AUTH_ERROR"
        );
      }

      return respond({
        erro: "Falha ao cadastrar perfil. Verifique os logs."
      }, 500);
    }

    return respond({
      sucesso: true,
      mensagem: "Funcionario criado com sucesso",
      usuario: {
        id: novo.user.id,
        nome,
        email,
        cargo
      }
    }, 201);

  } catch (error) {
    console.error("Erro interno:", error instanceof Error ? error.name : "UNKNOWN");
    return respond({ erro: "Erro interno do servidor" }, 500);
  }
}));
