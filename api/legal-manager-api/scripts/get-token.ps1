# Faz login no Supabase e copia o token (JWT) para a área de transferência,
# pronto para colar no botão "Authorize" do Swagger (http://localhost:8787/docs).
# Uso:  .\scripts\get-token.ps1 -Email seu@email.com
# A senha é pedida no terminal (não aparece na tela nem fica no histórico).
param([Parameter(Mandatory = $true)][string]$Email)

$devVars = Join-Path $PSScriptRoot '..\.dev.vars'
$vars = @{}
Get-Content $devVars | ForEach-Object { if ($_ -match '^\s*([A-Z_]+)\s*=\s*(.*)$') { $vars[$Matches[1]] = $Matches[2].Trim() } }

$senha = Read-Host 'Senha' -MaskInput
$body = @{ email = $Email; password = $senha } | ConvertTo-Json

try {
  $r = Invoke-RestMethod -Method Post -Uri "$($vars['SUPABASE_URL'])/auth/v1/token?grant_type=password" `
    -Headers @{ apikey = $vars['SUPABASE_ANON_KEY'] } -ContentType 'application/json' -Body $body
} catch {
  Write-Host 'Falha no login: e-mail ou senha incorretos.' -ForegroundColor Red
  exit 1
}

Set-Clipboard -Value $r.access_token
Write-Host "Token copiado para a área de transferência (válido por $([int]($r.expires_in / 60)) min)." -ForegroundColor Green
