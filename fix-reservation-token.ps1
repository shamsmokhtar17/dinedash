$ErrorActionPreference = "Stop"
$proj = "E:\Downloads\DineDash-clean\DineDash-clean\DineDash-Integrated"
$dir  = Join-Path $proj "services\reservation-service"
Set-Location $dir

$envPath = ".env"
if (-not (Test-Path $envPath)) { Copy-Item ".env.example" $envPath }

$lines = Get-Content $envPath
$secretLine = $lines | Where-Object { $_ -match '^JWT_SECRET=' } | Select-Object -First 1
if (-not $secretLine) { throw "JWT_SECRET not found in reservation-service\.env" }
$secret = $secretLine.Substring("JWT_SECRET=".Length).Trim()

$js = "const jwt=require('jsonwebtoken');console.log(jwt.sign({sub:'reservation-service',email:'service@dinedash.local',role:'admin'},process.argv[1],{expiresIn:'365d'}))"
$token = (& node -e $js $secret).Trim()
if (-not $token) { throw "Could not generate the token - is jsonwebtoken installed?" }

$found = $false
$new = foreach ($l in $lines) {
  if ($l -match '^SERVICE_TOKEN=') { $found = $true; "SERVICE_TOKEN=$token" } else { $l }
}
if (-not $found) { $new = @($new) + "SERVICE_TOKEN=$token" }
$new | Set-Content -Encoding ASCII $envPath
Write-Host ""
Write-Host "OK - SERVICE_TOKEN is now set in reservation-service\.env" -ForegroundColor Green
Write-Host "Next: restart the services (kill node, then .\start-all.ps1)" -ForegroundColor Yellow
