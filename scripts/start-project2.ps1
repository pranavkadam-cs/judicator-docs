# Vigil.OS academic demo launcher for Supabase Project 2.
# This script writes credentials ONLY to the local .env (ignored by Git).
$ErrorActionPreference = "Stop"
$root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
Set-Location $root
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw "Node.js 22+ is required. Install Node.js and re-run this script."
}
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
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
if ($existing -notmatch '(?m)^SUPABASE_URL=') {
  $existing += "`nSUPABASE_URL=$expected`n"
}
if ($existing -notmatch '(?m)^SUPABASE_PUBLISHABLE_KEY=') {
  $existing += "`nSUPABASE_PUBLISHABLE_KEY=sb_publishable_WDLWsHTX1rGSoi-QlTHFVQ_58TT6sD3`n"
}
if ($existing -notmatch '(?m)^SUPABASE_STORAGE_BUCKET=') {
  $existing += "`nSUPABASE_STORAGE_BUCKET=evidence-vault`n"
}
if ($existing -notmatch '(?m)^VIGIL_SEED_CLOUD_FROM_LOCAL=') {
  $existing += "`nVIGIL_SEED_CLOUD_FROM_LOCAL=0`n"
}
# Project 2 must not silently select another project or fall back to local-only uploads.
$urlMatch = [regex]::Match($existing, '(?m)^SUPABASE_URL=(.+)
$haveSecret = [regex]::Match($existing, '(?m)^SUPABASE_SECRET_KEY=(.+)$')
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
  if ($existing -match '(?m)^SUPABASE_SECRET_KEY=') {
    $existing = [regex]::Replace($existing, '(?m)^SUPABASE_SECRET_KEY=.*$', {
      param($m) "SUPABASE_SECRET_KEY=$secret"
    })
  } else {
    $existing += "`nSUPABASE_SECRET_KEY=$secret`n"
  }
  $secret = $null
}
[IO.File]::WriteAllText($envFile, $existing, (New-Object System.Text.UTF8Encoding($false)))
Write-Host "Local environment configured. Secrets were not uploaded to GitHub."
Write-Host "Installing dependencies..."
& npm install --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { throw "npm install failed." }
Write-Host "Checking local environment without displaying secrets..."
& npm run doctor:env
if ($LASTEXITCODE -ne 0) {
  throw "Environment check failed. Correct your private .env and rerun. Never share the values of secret variables."
}
Write-Host "Cloud registry verified. Unit tests are intentionally not run against this live cloud environment."
Write-Host "Starting Vigil.OS on http://localhost:8080/login (Supabase uploads required)"
& npm run dev
)
if ($urlMatch.Groups[1].Value.Trim().TrimEnd("/") -ne $expected) {
  throw "Existing .env points to another Supabase project. Correct SUPABASE_URL and its matching credentials privately."
}
foreach ($setting in @("VIGIL_REQUIRE_CLOUD=1", "VIGIL_SEED_CLOUD_FROM_LOCAL=0", "SUPABASE_STORAGE_BUCKET=evidence-vault")) {
  $key = $setting.Split("=")[0]
  $pattern = "(?m)^" + [regex]::Escape($key) + "=.*$"
  if ($existing -match $pattern) { $existing = [regex]::Replace($existing, $pattern, $setting) }
  else { $existing += "`n$setting`n" }
}
# Never upload historical local files silently.
$haveSecret = [regex]::Match($existing, '(?m)^SUPABASE_SECRET_KEY=(.+)$')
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
  if ($existing -match '(?m)^SUPABASE_SECRET_KEY=') {
    $existing = [regex]::Replace($existing, '(?m)^SUPABASE_SECRET_KEY=.*$', {
      param($m) "SUPABASE_SECRET_KEY=$secret"
    })
  } else {
    $existing += "`nSUPABASE_SECRET_KEY=$secret`n"
  }
  $secret = $null
}
[IO.File]::WriteAllText($envFile, $existing, (New-Object System.Text.UTF8Encoding($false)))
Write-Host "Local environment configured. Secrets were not uploaded to GitHub."
Write-Host "Installing dependencies..."
& npm install --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { throw "npm install failed." }
Write-Host "Checking local environment without displaying secrets..."
& npm run doctor:env
if ($LASTEXITCODE -ne 0) {
  throw "Environment check failed. Correct your private .env and rerun. Never share the values of secret variables."
}
Write-Host "Running OCR/integrity unit tests..."
& npm test
if ($LASTEXITCODE -ne 0) { throw "Existing tests failed." }
Write-Host "Running document intelligence tests..."
& npx tsx --test tests/document-intelligence.test.ts
if ($LASTEXITCODE -ne 0) { throw "Intelligence tests failed." }
Write-Host "Starting Vigil.OS on http://localhost:8080/login"
Write-Host "Set VIGIL_SEED_CLOUD_FROM_LOCAL=1 ONLY when consciously importing synthetic demo files into Supabase."
& npm run dev
