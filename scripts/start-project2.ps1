param([switch]$ResetCloudKey)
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
function Read-EnvValue($text, $key) {
  $match = [regex]::Match($text, "(?m)^[ \t]*" + [regex]::Escape($key) + "[ \t]*=(.*)$")
  if ($match.Success) { return $match.Groups[1].Value.Trim().Trim('"').Trim("'") }
  return ""
}
function Remove-EnvValue($text, $key) {
  return [regex]::Replace($text, "(?m)^[ \t]*" + [regex]::Escape($key) + "[ \t]*=.*(?:\r?\n|$)", "")
}
function Set-EnvValue($text, $key, $value) {
  $text = Remove-EnvValue $text $key
  return $text.TrimEnd() + "`n$key=$value`n"
}
$oldUrl = (Read-EnvValue $existing "SUPABASE_URL").TrimEnd("/")
$modernKey = Read-EnvValue $existing "SUPABASE_SECRET_KEY"
$legacyKey = Read-EnvValue $existing "SUPABASE_SERVICE_ROLE_KEY"
$secret = ""
$canReuse = -not $ResetCloudKey -and $oldUrl -eq $expected
if ($oldUrl -and $oldUrl -ne $expected -and $oldUrl -notmatch "(?i)your-project|replace|example") {
  Write-Host "This .env targets another Supabase project." -ForegroundColor Yellow
  if ((Read-Host "Switch this application to Project 2? Enter YES") -ne "YES") {
    throw "No changes made. Project 2 cloud startup cancelled."
  }
}
if ($canReuse) {
  if ($modernKey -and $legacyKey -and $modernKey -ne $legacyKey) {
    Write-Host "Conflicting server key aliases detected. Enter the correct Project 2 key." -ForegroundColor Yellow
  } elseif ($modernKey -and $modernKey -notmatch "^REPLACE_|^YOUR_") {
    $secret = $modernKey
  } elseif ($legacyKey -and $legacyKey -notmatch "^REPLACE_|^YOUR_") {
    $secret = $legacyKey
  }
}
if (-not $secret -or ($secret -notmatch "^sb_secret_" -and $secret -notmatch "^eyJ")) {
  Write-Host "Get the Project 2 server secret key from https://supabase.com/dashboard/project/ilkmkypizmvuxsivzada/settings/api-keys" -ForegroundColor Yellow
  Write-Host "Enter it only here on your PC. Never share it in chat or GitHub." -ForegroundColor Yellow
  $secure = Read-Host "Enter Project 2 server secret key (input hidden)" -AsSecureString
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { $secret = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr).Trim() }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
  if (-not $secret -or ($secret -notmatch "^sb_secret_" -and $secret -notmatch "^eyJ")) {
    throw "Use a Supabase server secret key, not the publishable or S3 access key."
  }
}
$existing = Remove-EnvValue $existing "SUPABASE_ANON_KEY"
$existing = Remove-EnvValue $existing "SUPABASE_SERVICE_ROLE_KEY"
$existing = Set-EnvValue $existing "SUPABASE_URL" $expected
$existing = Set-EnvValue $existing "SUPABASE_PUBLISHABLE_KEY" "sb_publishable_WDLWsHTX1rGSoi-QlTHFVQ_58TT6sD3"
$existing = Set-EnvValue $existing "SUPABASE_SECRET_KEY" $secret
$existing = Set-EnvValue $existing "SUPABASE_STORAGE_BUCKET" "evidence-vault"
$existing = Set-EnvValue $existing "VIGIL_REQUIRE_CLOUD" "1"
$existing = Set-EnvValue $existing "VIGIL_SEED_CLOUD_FROM_LOCAL" "0"
$existing = Set-EnvValue $existing "VIGIL_DEMO_MODE" "0"
$secret = $null
[IO.File]::WriteAllText($envFile, $existing, (New-Object System.Text.UTF8Encoding($false)))
Write-Host "Local environment configured. Secrets were not uploaded to GitHub."
if (-not (Test-Path (Join-Path $root "node_modules/vite/bin/vite.js")) -or
    -not (Test-Path (Join-Path $root "node_modules/ethers/package.json"))) {
  Write-Host "Installing project dependencies..."
  & npm.cmd ci --no-audit --no-fund
  if ($LASTEXITCODE -ne 0) { throw "Dependency installation failed." }
}
& node scripts/start-dev.mjs --check
if ($LASTEXITCODE -ne 0) { throw "Cloud connection failed. Correct the private .env or run scripts/start-project2.ps1 -ResetCloudKey to enter a new secret." }
Write-Host "Starting Vigil.OS at http://localhost:8080/login"
Write-Host "For live Supabase and Sepolia diagnostics, run npm run doctor:env."
& npm.cmd run dev -- --host localhost --port 8080 --strictPort
exit $LASTEXITCODE
