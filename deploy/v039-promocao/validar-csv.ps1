param([Parameter(Mandatory=$true)][string]$Caminho)
$ErrorActionPreference = 'Stop'
$linhas = @(Import-Csv -LiteralPath $Caminho -Encoding UTF8)
$esperadas = @('anexos','anexos_chamados','atividades','categorias_amazon','chamados','entradas_forms','eventos_sistema','formularios_recebidos','historico_chamados','lojas_amazon','mensagens','registro_atividades','sellers','sp34_conferencias','sp34_feriados','sp34_leituras','sp35_alertas','sp35_execucoes','sp35_modelos','sp35_resumos','sp36_retrato_casos','sp36_retrato_cobertura','sp36_retratos_diarios','sp37_reunioes','tickets_zendesk','tratativas','usuarios')
if ($linhas.Count -ne 27 -or @($linhas.tabela | Sort-Object -Unique).Count -ne 27 -or @(Compare-Object ($esperadas | Sort-Object) ($linhas.tabela | Sort-Object)).Count -ne 0) { throw 'Tabelas ausentes, extras ou duplicadas.' }
$total = 0
$sha = [System.Security.Cryptography.SHA256]::Create()
try {
  foreach ($r in $linhas) {
    $json = [string]$r.registros
    $hash = ([BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($json)))).Replace('-','').ToLowerInvariant()
    if ($hash -ne $r.sha256) { throw "Hash divergente: $($r.tabela)" }
    if (-not $json.StartsWith('[') -or -not $json.EndsWith(']')) { throw "JSON inválido: $($r.tabela)" }
    $qtd = @(ConvertFrom-Json -InputObject $json | Where-Object { $null -ne $_ }).Count
    if ($qtd -ne [long]$r.quantidade) { throw "Contagem divergente: $($r.tabela)" }
    $total += $qtd
  }
} finally { $sha.Dispose() }
Write-Output "BACKUP VALIDADO: 27 tabelas, $total registros, 27 hashes conferidos."
