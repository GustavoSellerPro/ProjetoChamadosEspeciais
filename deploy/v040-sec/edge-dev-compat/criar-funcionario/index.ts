
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.119.0";

const url = Deno.env.get("SUPABASE_URL")!;
if (url !== 'https://sshhyqywxwpijsosxdvz.supabase.co') throw Error('Somente DEV');
const publicKey = JSON.parse(
  Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")!
)["default"];

const secretKey = JSON.parse(
  Deno.env.get("SUPABASE_SECRET_KEYS")!
)["default"];

const admin = createClient(url, secretKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

const localMode=Deno.env.get('SELLERPRO_DEV_LOCAL_ONLY')==='SIM';
const localOrigin='http://127.0.0.1:8765';
const headers = {
  "Access-Control-Allow-Origin": localMode ? localOrigin : '*',
  "Access-Control-Allow-Headers":
    "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  'Cache-Control': 'no-store'
};

function responder(dados: unknown, status = 200) {
  return new Response(JSON.stringify(dados), {
    status,
    headers
  });
}

serve(async (req) => {
  if (localMode && req.headers.get('Origin')!==localOrigin) return responder({erro:'Origem local não autorizada'},403);
  if (req.method === "OPTIONS") {
    return new Response(null, { headers });
  }

  if (req.method !== "POST") {
    return responder({ erro: "Metodo nao permitido" }, 405);
  }

  try {
    // Confirmar identidade do solicitante
    const token = req.headers
      .get("Authorization")
      ?.replace(/^Bearer\s+/i, "");

    if (!token) {
      return responder({ erro: "Login necessario" }, 401);
    }

    const authClient = createClient(url, publicKey, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false, autoRefreshToken: false } });

    const { data: autenticacao, error: authError } =
      await authClient.auth.getUser(token);

    if (authError || !autenticacao.user) {
      return responder({ erro: "Sessao invalida" }, 401);
    }

    const gate = await authClient.rpc('sp40_mfa_session_ok');
    if (gate.error || gate.data !== true) return responder({ erro: 'Verificação de segurança necessária' }, 403);

    // Verificar cargo no banco, nunca no navegador
    const { data: solicitante, error: perfilErro } =
      await admin
        .from("usuarios")
        .select("id, cargo, ativo, precisa_trocar_senha")
        .eq("id", autenticacao.user.id)
        .single();
    

    if (
      perfilErro ||
      !solicitante?.ativo ||
      solicitante.cargo !== "admin" ||
      solicitante.precisa_trocar_senha
    ) {
      return responder(
        { erro: "Acesso administrativo negado" },
        403
      );
    }

    const dados = await req.json();
    const nome = String(dados.nome ?? "").trim();
    const email = String(dados.email ?? "")
      .trim().toLowerCase();
    const senha = String(dados.senha ?? "");
    const cargo = dados.cargo;

    if (
      nome.length < 2 ||
      nome.length > 150 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !["admin", "usuario"].includes(cargo) ||
      senha.length < 12 ||
      senha.length > 128
    ) {
      return responder(
        { erro: "Dados invalidos. A senha deve ter de 12 a 128 caracteres." },
        400
      );
    }

    // Criar conta de autenticacao
    const { data: novo, error: criarErro } =
      await admin.auth.admin.createUser({
        email,
        password: senha,
        email_confirm: true
      });

    if (criarErro || !novo.user) {
      return responder(
        { erro: "Nao foi possivel criar o usuario. Verifique o email." },
        400
      );
    }

    // Criar perfil e exigir troca da senha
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
      // Desfazer a conta para evitar cadastro incompleto
      const { error: rollbackErro } =
        await admin.auth.admin.deleteUser(novo.user.id);

      if (rollbackErro) {
        console.error(
          "Falha ao reverter criacao:",
          rollbackErro.code ?? 'AUTH_ERROR'
        );
      }

      return responder(
        { erro: "Falha ao salvar perfil do funcionario" },
        500
      );
    }

    return responder({
      sucesso: true,
      mensagem: "Funcionario criado com sucesso",
      usuario: {
        id: novo.user.id,
        nome,
        email,
        cargo
      }
    }, 201);

  } catch (erro) {
    console.error("Erro na funcao:", erro instanceof Error ? erro.name : "UNKNOWN");
    return responder(
      { erro: "Erro interno ao processar solicitacao" },
      500
    );
  }
});
