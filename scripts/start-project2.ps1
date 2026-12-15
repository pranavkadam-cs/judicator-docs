# Vigil.OS academic demo launcher for Supabase Project 2.
# This script writes credentials ONLY to the local .env (ignored by Git).
$ErrorActionPreference = "Stop"
$root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
Set-Location $root
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw "Node.js 22+ is required. Install Node.js and re-run this script."
}
if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
  throw "npm is required. Install Node.js and re-run this script."
}
$version = (& node --version).Trim()
Write-Host "Using Node.js $version"
if ([int]($version.TrimStart("v").Split(".")[0]) -lt 22) {
  throw "Node.js 22 or later is required."
}
$envFile = Join-Path $root ".env"
$tpl = Join-Path $root ".env.project2.example"
if (-not (Test-Path $envFile)) {
  Copy-Item $tpl $envFile
  Write-Host "Created private .env from Project 2 template."
}
$existing = [IO.File]::ReadAllText($envFile)
$expected = "https://ilkmkypizmvuxsivzada.supabase.co"
if ($existing -notmatch '(?m)^[ \t]*SUPABASE_URL=') {
  $existing += "`nSUPABASE_URL=$expected`n"
}
if ($existing -notmatch '(?m)^[ \t]*SUPABASE_PUBLISHABLE_KEY=') {
  $existing += "`nSUPABASE_PUBLISHABLE_KEY=sb_publishable_WDLWsHTX1rGSoi-QlTHFVQ_58TT6sD3`n"
}
if ($existing -notmatch '(?m)^[ \t]*SUPABASE_STORAGE_BUCKET=') {
  $existing += "`nSUPABASE_STORAGE_BUCKET=evidence-vault`n"
}
if ($existing -notmatch '(?m)^[ \t]*VIGIL_SEED_CLOUD_FROM_LOCAL=') {
  $existing += "`nVIGIL_SEED_CLOUD_FROM_LOCAL=0`n"
}
$urlMatch = [regex]::Match($existing, '(?m)^[ \t]*SUPABASE_URL=(.+)$')
if ($urlMatch.Groups[1].Value.Trim().TrimEnd("/") -ne $expected) {
  throw "Existing .env points to another Supabase project. Correct SUPABASE_URL and its matching credentials privately."
}
foreach ($setting in @("VIGIL_REQUIRE_CLOUD=1", "VIGIL_SEED_CLOUD_FROM_LOCAL=0", "SUPABASE_STORAGE_BUCKET=evidence-vault")) {
  $key = $setting.Split("=")[0]
  $pattern = "(?m)^[ \t]*" + [regex]::Escape($key) + "=.*$"
  if ($existing -match $pattern) { $existing = [regex]::Replace($existing, $pattern, $setting) }
  else { $existing += "`n$setting`n" }
}
$haveSecret = [regex]::Match($existing, '(?m)^[ \t]*SUPABASE_SECRET_KEY=(.+)$')
if (-not $haveSecret.Success -or
    $haveSecret.Groups[1].Value.Trim() -eq "" -or
    $haveSecret.Groups[1].Value.Contains("REPLACE_")) {
  Write-Host "Obtain Project 2 SECRET key from the Supabase API Keys settings." -ForegroundColor Yellow
  Write-Host "Do not paste your secret key into ChatGPT or GitHub." -ForegroundColor Yellow
  $secure = Read-Host "Enter Project 2 server SECRET key (input hidden)" -AsSecureString
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { $secret = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
  if ([string]::IsNullOrWhiteSpace($secret) -or -not $secret.StartsWith("sb_secret_")) {
    throw "Expected a Supabase server secret key starting with sb_secret_."
  }
  if ($existing -match '(?m)^[ \t]*SUPABASE_SECRET_KEY=') {
    $existing = [regex]::Replace($existing, '(?m)^[ \t]*SUPABASE_SECRET_KEY=.*$', {
      param($m) "SUPABASE_SECRET_KEY=$secret"
    })
  } else {
    $existing += "`nSUPABASE_SECRET_KEY=$secret`n"
  }
  $secret = $null
}
[IO.File]::WriteAllText($envFile, $existing, (New-Object System.Text.UTF8Encoding($false)))
Write-Host "Local environment configured. Secrets were not uploaded to GitHub."
if (-not (Test-Path (Join-Path $root "node_modules/vite/bin/vite.js")) -or
    -not (Test-Path (Join-Path $root "node_modules/ethers/package.json"))) {
  Write-Host "Installing project dependencies..."
  & npm.cmd ci --no-audit --no-fund
  if ($LASTEXITCODE -ne 0) { throw "Dependency installation failed." }
}
& node scripts/doctor-local-env.mjs --config-only
if ($LASTEXITCODE -ne 0) { throw "Correct the local configuration errors above and restart." }
Write-Host "Starting Vigil.OS at http://localhost:8080/login"
Write-Host "For live Supabase and Sepolia diagnostics, run npm run doctor:env."
& npm.cmd run dev -- --host localhost --port 8080 --strictPort
exit $LASTEXITCODE
