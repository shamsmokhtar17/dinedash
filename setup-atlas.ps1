# DineDash - one-shot .env setup for MongoDB Atlas
# Run from the project root:
#   powershell -ExecutionPolicy Bypass -File .\setup-atlas.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

function New-Secret([int]$len) {
  $chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  $sb = New-Object System.Text.StringBuilder
  for ($i = 0; $i -lt $len; $i++) { [void]$sb.Append($chars[(Get-Random -Maximum $chars.Length)]) }
  return $sb.ToString()
}

Write-Host ''
Write-Host 'Paste the Atlas connection string exactly as Atlas shows it' -ForegroundColor Cyan
Write-Host '(with <db_username> and <db_password> still in it is fine).' -ForegroundColor DarkGray
$raw = (Read-Host 'Connection string').Trim()
if ([string]::IsNullOrWhiteSpace($raw)) { throw 'No connection string given.' }
if (-not $raw.StartsWith('mongodb')) { throw 'That does not look like a MongoDB connection string.' }

if ($raw.Contains('<db_username>') -or $raw.Contains('<db_password>')) {
  $user = (Read-Host 'Atlas database username (Enter for dinedash)').Trim()
  if (-not $user) { $user = 'dinedash' }
  $pass = (Read-Host 'Atlas database password').Trim()
  if (-not $pass) { throw 'A password is needed.' }
  $raw = $raw.Replace('<db_username>', $user).Replace('<db_password>', $pass)
  Write-Host 'Filled the username and password into the connection string.' -ForegroundColor Green
}

# --- normalise the connection string -------------------------------------
# Node on Windows often cannot do SRV lookups (querySrv ECONNREFUSED), so a
# mongodb+srv:// string is converted into the equivalent three-host mongodb://
# string using Windows' own DNS resolver.
$creds = ''
$hostList = ''
$isSrv = $raw.StartsWith('mongodb+srv://')

$body = $raw.Substring($raw.IndexOf('://') + 3)
$qIndex = $body.IndexOf('?')
if ($qIndex -ge 0) { $body = $body.Substring(0, $qIndex) }
$body = $body.TrimEnd('/')
$atIdx = $body.LastIndexOf('@')
if ($atIdx -ge 0) {
  $creds = $body.Substring(0, $atIdx + 1)
  $hostList = $body.Substring($atIdx + 1)
} else {
  $hostList = $body
}
$hostList = ($hostList -split '/')[0]

if ($isSrv) {
  Write-Host "Resolving SRV records for $hostList ..." -ForegroundColor DarkGray
  $srv = @()
  try {
    $srv = Resolve-DnsName -Type SRV "_mongodb._tcp.$hostList" -ErrorAction Stop |
           Where-Object { $_.Type -eq 'SRV' -and $_.NameTarget }
  } catch {
    throw "Could not resolve the SRV records for $hostList. Check your internet connection."
  }
  if (-not $srv -or $srv.Count -eq 0) { throw "No SRV records found for $hostList." }
  $hosts = ($srv | ForEach-Object { "$($_.NameTarget.TrimEnd('.')):27017" }) -join ','
} else {
  $hosts = $hostList
}

$base = "mongodb://$creds$hosts"
$query = '?ssl=true&authSource=admin&retryWrites=true&w=majority'
Write-Host "Hosts: $hosts" -ForegroundColor DarkGray

Write-Host ''
$adminEmail = (Read-Host 'Admin email for the first admin account (press Enter to skip)').Trim()
$adminPassword = ''
if ($adminEmail) {
  $adminPassword = (Read-Host 'Admin password (8+ characters)').Trim()
}

$jwt = New-Secret 64
$svc = New-Secret 48
$wh  = New-Secret 48

$targets = @(
  @{ dir = 'auth-service';                 db = 'AuthDB';          key = 'MONGODB_URI' },
  @{ dir = 'services/restaurant-service';  db = 'RestaurantsDB';   key = 'MONGO_URI'   },
  @{ dir = 'services/menu-service';        db = 'MenuDB';          key = 'MONGO_URI'   },
  @{ dir = 'services/cart-service';        db = 'CartDB';          key = 'MONGO_URI'   },
  @{ dir = 'services/order-service';       db = 'OrdersDB';        key = 'MONGO_URI'   },
  @{ dir = 'services/reservation-service'; db = 'reservations_db'; key = 'MONGODB_URI' },
  @{ dir = 'services/table-service';       db = 'tables_db';       key = 'MONGODB_URI' },
  @{ dir = 'services/delivery-service';    db = 'DeliveriesDB';    key = 'MONGODB_URI' },
  @{ dir = 'services/driver-service';      db = 'DriversDB';       key = 'MONGODB_URI' },
  @{ dir = 'services/review-service';      db = 'ReviewsDB';       key = 'MONGODB_URI' },
  @{ dir = 'services/promotion-service';   db = 'PromotionsDB';    key = 'MONGODB_URI' }
)

foreach ($t in $targets) {
  $dir = Join-Path $root $t.dir
  $example = Join-Path $dir '.env.example'
  if (!(Test-Path $example)) { Write-Host "SKIP (no .env.example): $($t.dir)" -ForegroundColor Yellow; continue }
  $uri = "$base/$($t.db)$query"
  $lines = Get-Content $example
  $out = foreach ($line in $lines) {
    if ($line -match '^(MONGO_URI|MONGODB_URI)=')   { "$($t.key)=$uri" }
    elseif ($line -match '^JWT_SECRET=')            { "JWT_SECRET=$jwt" }
    elseif ($line -match '^SERVICE_API_KEY=')       { "SERVICE_API_KEY=$svc" }
    elseif ($line -match '^WEBHOOK_SECRET=')        { "WEBHOOK_SECRET=$wh" }
    elseif ($line -match '^ADMIN_EMAIL=')           { "ADMIN_EMAIL=$adminEmail" }
    elseif ($line -match '^ADMIN_PASSWORD=')        { "ADMIN_PASSWORD=$adminPassword" }
    else                                            { $line }
  }
  Set-Content -Path (Join-Path $dir '.env') -Value $out -Encoding ascii
  Write-Host "wrote $($t.dir)/.env  ->  $($t.db)"
}

foreach ($plain in @('api-gateway', 'frontend')) {
  $example = Join-Path $root "$plain\.env.example"
  $target = Join-Path $root "$plain\.env"
  if (Test-Path $example) {
    Copy-Item $example $target -Force
    Write-Host "wrote $plain/.env"
  }
}

Write-Host ''
Write-Host 'Done. Every service now points at Atlas with one shared JWT_SECRET.' -ForegroundColor Green
Write-Host 'Next: .\install-all.bat  then  .\start-all.ps1' -ForegroundColor Green
Write-Host 'SERVICE_TOKEN in services/reservation-service/.env is still a placeholder - it gets filled after the auth service is running.' -ForegroundColor DarkGray
