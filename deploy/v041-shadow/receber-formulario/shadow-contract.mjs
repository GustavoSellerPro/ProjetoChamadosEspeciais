const SHADOW_SCHEMAS = Object.freeze({
  "historico": [
    "Carimbo de data/hora",
    "Endereço de e-mail",
    "Seu nome inteiro",
    "Nome da Loja",
    "Número do CNPJ",
    "E-mail atual da conta",
    "E-mail de uma conta antiga(se aplicável)",
    "MCID(Código do Vendedor)/ Se não possuir conta ativa, colocar como não aplicável.",
    "Telefone cadastrado na sua conta Amazon (Seller Central)",
    "ID do último chamado aberto",
    "É aluno do treinamento Seller Pro? Se sim, qual a data de início?",
    "Você está cadastrado no gerenciamento de contas na Seller Central?",
    "Resumo do caso (ao menos 3 linhas)",
    "Prints/Documento",
    "Número de telefone que entrou em contato com o suporte dos Chamados Especiais.",
    "O CNPJ é MEI?",
    "Se seu caso for sobre FBA, coloque o ID da remessa aqui",
    "Informe o nome do suporte, mentor ou consultor que o direcionou para o chamado especial",
    "Comentarios (Seller Pro)"
  ],
  "novo": [
    "Carimbo de data/hora",
    "Nome Completo",
    "Telefone de Contato (Para Conseguirmos te Enviar Atualizações Sobre seu Caso)",
    "Número CNPJ (Sem Símbolos ou Pontuações)",
    "Seu CNPJ é MEI?",
    "Endereço de Email da sua Conta Amazon",
    "Email de uma Conta Antiga (Se Aplicável)",
    "Nome da sua Loja Amazon",
    "MCID (Código do Vendedor)",
    "Telefone Cadastrado na Amazon",
    "ID de Todos Seus Chamados Referente a Esse Caso (Separar eles com: / )",
    "É aluno da Seller Pro? Se sim, Qual sua Data de Inicio e seu Email Cadastrado no Treinamento?",
    "Descrição do Caso (Mínimo de 3 Linhas)",
    "Prints e Documentos que Agreguem no caso (Se for Sobre Remessa Não Esquecer a Nota Fiscal de Compra e a Ordem de Coleta)",
    "Se seu caso for sobre FBA, Coloque o ID e a Data de Criação da Remessa Aqui",
    "Informe o Nome do Suporte, Mentor ou Consultor que o Direcionou Para os Chamados Especiais"
  ]
});
const SHADOW_PINS = Object.freeze({
 historico:{source:'0aebb80796200132faf55feb7e652e5daaa062562e6dcda3545b365e591b8b38',target:'138524cf4c192a53374ff3d9d3952788be47dd0e003c83b92f15878d1c532a45',sourceTab:304393104,targetTab:41001},
 novo:{source:'89bff6df389ea5361b4c469be8a5e998af2db7a4435c334fdf151e82bc08aaeb',target:'14817b56c41cc2f23f9049f92fec87e91a98505274abeecae74ff60a5704f51c',sourceTab:173145746,targetTab:41002}
});

const SHADOW_LIMIT=500;
function shadowFail_(code){throw Error(code);}
function shadowFixture_(kind,seq){
 if(!Object.hasOwn(SHADOW_SCHEMAS,kind)||!Number.isInteger(seq)||seq<1||seq>SHADOW_LIMIT)shadowFail_('FIXTURE_INVALIDA');
 const persona=Math.floor((seq-1)/2)+1,pad=n=>String(n).padStart(5,'0'),p=pad(persona),s=pad(seq);
 const nome='Seller Teste '+p,email='seller'+p+'@'+'example.invalid',loja='Loja Teste '+s,mcid=seq%5===0?'NAO POSSUI':'SYNTHETIC'+s;
 // Nenhum valor, data, identificador ou texto de respostas oficiais participa desta função.
 const dt=new Date(Date.UTC(2026,0,1,0,seq));
 const desc=seq%5===4?'':'Caso sintético: teste de catálogo.\nSegunda linha fictícia.\nTerceira linha fictícia.';
 const answers=kind==='historico'
  ?[dt,email,nome,loja,'',email,'',mcid,'','TESTE'+s,'Não','Não',desc,'','','Não','','Equipe Teste','']
  :[dt,nome,'','','Não',email,'',loja,mcid,'','TESTE'+s,'Não',desc,'','','Equipe Teste'];
 if(answers.length!==SHADOW_SCHEMAS[kind].length)shadowFail_('FIXTURE_SCHEMA');
 return answers;
}
function shadowPayload_(kind,id,tab,start,rows){
 return {entradas:rows.map((row,i)=>{
   const respostas={};SHADOW_SCHEMAS[kind].forEach((h,j)=>{respostas[h]=j===0?row[j].toISOString():String(row[j]);});
   return {origem_id:'gsheet:'+id+':'+tab+':'+(start+i),enviado_em:row[0].toISOString(),respostas};
 })};
}

export async function pinnedTargets(historico,novo){
 const digest=async id=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(id)))).map(b=>b.toString(16).padStart(2,'0')).join('');
 return typeof historico==='string'&&typeof novo==='string'&&historico!==novo&&await digest(historico)===SHADOW_PINS.historico.target&&await digest(novo)===SHADOW_PINS.novo.target;
}
const exactKeys=(v,keys)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&JSON.stringify(Object.keys(v).sort())===JSON.stringify(keys.slice().sort());
export function isSyntheticEntry(entry,historico,novo){
 if(!exactKeys(entry,['origem_id','enviado_em','respostas'])||typeof entry.origem_id!=='string')return false;
 const m=/^gsheet:([A-Za-z0-9_-]{12,}):([0-9]+):([1-9][0-9]*)$/.exec(entry.origem_id);if(!m)return false;
 const kind=m[1]===historico?'historico':m[1]===novo?'novo':null;
 const row=Number(m[3]);if(!kind||m[2]!==String(SHADOW_PINS[kind].targetTab)||!Number.isSafeInteger(row)||row<2||row>SHADOW_LIMIT+1)return false;
 const expected=shadowPayload_(kind,m[1],Number(m[2]),row,[shadowFixture_(kind,row-1)]).entradas[0];
 return entry.enviado_em===expected.enviado_em&&exactKeys(entry.respostas,Object.keys(expected.respostas))&&Object.keys(expected.respostas).every(k=>entry.respostas[k]===expected.respostas[k]);
}
export function isSyntheticBatch(input,historico,novo){
 return exactKeys(input,['entradas'])&&Array.isArray(input.entradas)&&input.entradas.length>=1&&input.entradas.length<=5&&input.entradas.every(e=>isSyntheticEntry(e,historico,novo))&&new Set(input.entradas.map(e=>e.origem_id)).size===input.entradas.length;
}
