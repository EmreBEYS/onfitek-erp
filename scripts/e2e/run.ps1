# Gerçek Electron penceresinde uçtan uca akış testi (geçici veri klasörüyle).
# Önce `npm run build` çalıştırılmış olmalıdır.   Kullanım: powershell -File scripts/e2e/run.ps1
$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$data = Join-Path $env:TEMP 'onfitek-e2e-data'
$out = Join-Path $env:TEMP 'onfitek-e2e-out'
foreach ($p in $data, $out) { if (Test-Path $p) { Remove-Item $p -Recurse -Force } }
$env:ONFITEK_DATA_DIR = $data
$env:ONFITEK_SCREENSHOTS = $out
$failed = 0
foreach ($script in 'first-demo.js', 'workflow.js', 'sales.js') {
  $env:ONFITEK_E2E_SCRIPT = Join-Path $PSScriptRoot $script
  Push-Location $root
  & npx electron . | Out-Null   # her çalıştırma uygulamayı kapatıp yeniden açar (kalıcılık testi)
  Pop-Location
  $res = Get-Content (Join-Path $out 'e2e-result.json') -Raw -Encoding UTF8 | ConvertFrom-Json
  Write-Host "== $script"
  foreach ($r in $res) {
    if ($r.error) { Write-Host "  HATA  $($r.error)"; $failed++ }
    elseif ($r.pass) { Write-Host "  GECTI $($r.name)" }
    else { Write-Host "  KALDI $($r.name)"; $failed++ }
  }
}
Remove-Item Env:ONFITEK_E2E_SCRIPT, Env:ONFITEK_SCREENSHOTS, Env:ONFITEK_DATA_DIR
if ($failed) { Write-Host "$failed adım başarısız"; exit 1 } else { Write-Host 'Tüm adımlar geçti' }
