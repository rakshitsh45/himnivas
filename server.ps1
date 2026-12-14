$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$dataDir = Join-Path $root 'data'
$uploadsDir = Join-Path $dataDir 'uploads'
$dbPath = Join-Path $dataDir 'db.json'

New-Item -ItemType Directory -Force -Path $dataDir | Out-Null
New-Item -ItemType Directory -Force -Path $uploadsDir | Out-Null

function Get-DefaultDb {
  return @{
    launchMode   = 'pass'
    userListings = @()
    passes       = @{}
  }
}

function Read-Db {
  if (-not (Test-Path $dbPath)) {
    $def = Get-DefaultDb
    $def | ConvertTo-Json -Depth 10 | Set-Content -Path $dbPath -Encoding UTF8
    return $def
  }
  try {
    $raw = Get-Content -Path $dbPath -Raw -Encoding UTF8
    if ([string]::IsNullOrWhiteSpace($raw)) { return Get-DefaultDb }
    $obj = $raw | ConvertFrom-Json
    $ht = @{
      launchMode   = if ($obj.launchMode) { [string]$obj.launchMode } else { 'pass' }
      userListings = @($obj.userListings | Where-Object { $_ -ne $null })
      passes       = @{}
    }
    if ($obj.passes) {
      foreach ($prop in $obj.passes.PSObject.Properties) {
        $ht.passes[$prop.Name] = @{
          freeUnlocksUsed = [int]$prop.Value.freeUnlocksUsed
          unlockedIds     = @($prop.Value.unlockedIds | Where-Object { $_ -ne $null })
          passActive      = [bool]$prop.Value.passActive
          passExpiresAt   = $prop.Value.passExpiresAt
        }
      }
    }
    return $ht
  } catch {
    return Get-DefaultDb
  }
}

function Save-Db($db) {
  $db | ConvertTo-Json -Depth 10 | Set-Content -Path $dbPath -Encoding UTF8
}

function Send-Json($ctx, $statusCode, $payload) {
  $json = $payload | ConvertTo-Json -Depth 10 -Compress
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
  $ctx.Response.StatusCode = $statusCode
  $ctx.Response.ContentType = 'application/json; charset=utf-8'
  $ctx.Response.ContentLength64 = $bytes.Length
  $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
}

function Read-JsonBody($ctx) {
  $reader = New-Object System.IO.StreamReader($ctx.Request.InputStream, [System.Text.Encoding]::UTF8)
  $body = $reader.ReadToEnd()
  $reader.Close()
  if ([string]::IsNullOrWhiteSpace($body)) { return $null }
  return $body | ConvertFrom-Json
}

$pendingOtps = @{}

$port = 8765
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$port/")
$listener.Start()

Write-Host "RoomSaathi self-hosted server running at http://localhost:$port/"

$mime = @{
  '.html' = 'text/html; charset=utf-8'
  '.css'  = 'text/css; charset=utf-8'
  '.js'   = 'application/javascript; charset=utf-8'
  '.json' = 'application/json; charset=utf-8'
  '.svg'  = 'image/svg+xml'
  '.jpg'  = 'image/jpeg'
  '.jpeg' = 'image/jpeg'
  '.png'  = 'image/png'
  '.webp' = 'image/webp'
}

while ($listener.IsListening) {
  try {
    $ctx = $listener.GetContext()
    $path = $ctx.Request.Url.AbsolutePath
    $method = $ctx.Request.HttpMethod.ToUpper()

    # CORS / Cache headers for local API
    $ctx.Response.AddHeader('Cache-Control', 'no-store')

    if ($path -eq '/api/health') {
      Send-Json $ctx 200 @{ ok = $true; engine = 'RoomSaathi-Local-Server' }
      $ctx.Response.OutputStream.Close()
      continue
    }

    # --- Auth OTP Endpoints ---
    if ($path -eq '/api/auth/send-otp' -and $method -eq 'POST') {
      $body = Read-JsonBody $ctx
      $phone = ([string]$body.phone) -replace '\D', ''
      $name = ([string]$body.name).Trim()
      if ($name.Length -lt 2 -or $phone.Length -ne 10) {
        Send-Json $ctx 400 @{ error = 'Valid name and 10-digit mobile required.' }
      } else {
        $otp = [string](Get-Random -Minimum 1000 -Maximum 9999)
        $pendingOtps[$phone] = @{ otp = $otp; name = $name; expires = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() + 300000 }
        Send-Json $ctx 200 @{ sent = $true; localOtp = $otp }
      }
      $ctx.Response.OutputStream.Close()
      continue
    }

    if ($path -eq '/api/auth/verify-otp' -and $method -eq 'POST') {
      $body = Read-JsonBody $ctx
      $phone = ([string]$body.phone) -replace '\D', ''
      $otp = ([string]$body.otp) -replace '\D', ''
      $entry = $pendingOtps[$phone]
      if ($null -eq $entry -or $entry.otp -ne $otp) {
        Send-Json $ctx 401 @{ error = 'Incorrect OTP.' }
      } else {
        $pendingOtps.Remove($phone)
        Send-Json $ctx 200 @{ verified = $true; user = @{ name = $entry.name; phone = $phone; verifiedAt = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() } }
      }
      $ctx.Response.OutputStream.Close()
      continue
    }

    # --- State & Listings Endpoints ---
    if ($path -eq '/api/state' -and $method -eq 'GET') {
      $phone = ($ctx.Request.QueryString['phone']) -replace '\D', ''
      if ([string]::IsNullOrEmpty($phone)) { $phone = 'guest' }
      $db = Read-Db
      $passState = if ($db.passes.ContainsKey($phone)) {
        $db.passes[$phone]
      } else {
        @{ freeUnlocksUsed = 0; unlockedIds = @(); passActive = $false; passExpiresAt = $null }
      }
      Send-Json $ctx 200 @{
        launchMode   = $db.launchMode
        userListings = $db.userListings
        passState    = $passState
      }
      $ctx.Response.OutputStream.Close()
      continue
    }

    if ($path -eq '/api/listings' -and $method -eq 'POST') {
      $item = Read-JsonBody $ctx
      $db = Read-Db

      # Save uploaded base64 photos to real image files in data/uploads/
      $savedPhotos = @()
      if ($item.photos) {
        $idx = 0
        foreach ($p in $item.photos) {
          $str = [string]$p
          if ($str -match '^data:image/(png|jpeg|jpg|webp);base64,(.+)$') {
            $ext = if ($matches[1] -eq 'jpeg') { 'jpg' } else { $matches[1] }
            $bytes = [Convert]::FromBase64String($matches[2])
            $fileName = "$($item.id)-$idx.$ext"
            $outPath = Join-Path $uploadsDir $fileName
            [System.IO.File]::WriteAllBytes($outPath, $bytes)
            $savedPhotos += "/uploads/$fileName"
            $idx++
          } elseif ($str.StartsWith('/uploads/')) {
            $savedPhotos += $str
          }
        }
      }

      $record = @{
        id                  = $item.id
        propertyCode        = $item.propertyCode
        propertyCategory    = $item.propertyCategory
        title               = $item.title
        description         = $item.description
        district            = $item.district
        city                = $item.city
        locality            = $item.locality
        nearbyLandmark      = $item.nearbyLandmark
        nearbyCollege       = $item.nearbyCollege
        isDemo              = $false
        isOffMaps           = [bool]$item.isOffMaps
        isFeatured          = [bool]$item.isFeatured
        verifiedVacantToday = [bool]$item.verifiedVacantToday
        lastVerifiedText    = $item.lastVerifiedText
        area                = $item.area
        nearestLandmarkId   = $item.nearestLandmarkId
        lat                 = [double]$item.lat
        lng                 = [double]$item.lng
        gender              = $item.gender
        roomType            = $item.roomType
        rent                = [int]$item.rent
        priceUnit           = $item.priceUnit
        deposit             = [int]$item.deposit
        totalUnits          = [int]$item.totalUnits
        vacantBeds          = [int]$item.vacantBeds
        availableFrom       = $item.availableFrom
        availabilityStatus  = $item.availabilityStatus
        minStay             = $item.minStay
        electricity         = $item.electricity
        gateRule            = $item.gateRule
        amenities           = $item.amenities
        categoryDetails     = $item.categoryDetails
        ownerName           = $item.ownerName
        ownerPhone          = $item.ownerPhone
        whatsappNumber      = $item.whatsappNumber
        ownerType           = $item.ownerType
        photos              = $savedPhotos
        note                = $item.note
      }

      $db.userListings = @($record) + @($db.userListings)
      Save-Db $db
      Send-Json $ctx 201 $record
      $ctx.Response.OutputStream.Close()
      continue
    }

    if ($path -eq '/api/listings' -and $method -eq 'DELETE') {
      $id = $ctx.Request.QueryString['id']
      $db = Read-Db
      $db.userListings = @($db.userListings | Where-Object { $_.id -ne $id })
      Save-Db $db
      Send-Json $ctx 200 @{ deleted = $true }
      $ctx.Response.OutputStream.Close()
      continue
    }

    if ($path -eq '/api/pass' -and $method -eq 'POST') {
      $body = Read-JsonBody $ctx
      $phone = ([string]$body.phone) -replace '\D', ''
      if ([string]::IsNullOrEmpty($phone)) { $phone = 'guest' }
      $db = Read-Db
      $db.passes[$phone] = @{
        freeUnlocksUsed = [int]$body.passState.freeUnlocksUsed
        unlockedIds     = @($body.passState.unlockedIds | Where-Object { $_ -ne $null })
        passActive      = [bool]$body.passState.passActive
        passExpiresAt   = $body.passState.passExpiresAt
      }
      Save-Db $db
      Send-Json $ctx 200 $db.passes[$phone]
      $ctx.Response.OutputStream.Close()
      continue
    }

    if ($path -eq '/api/launch-mode' -and $method -eq 'POST') {
      $body = Read-JsonBody $ctx
      $db = Read-Db
      $db.launchMode = if ($body.mode -eq 'free') { 'free' } else { 'pass' }
      Save-Db $db
      Send-Json $ctx 200 @{ launchMode = $db.launchMode }
      $ctx.Response.OutputStream.Close()
      continue
    }

    if ($path -eq '/api/reset' -and $method -eq 'POST') {
      $db = Get-DefaultDb
      Save-Db $db
      Send-Json $ctx 200 @{ reset = $true }
      $ctx.Response.OutputStream.Close()
      continue
    }

    # --- Serve Uploaded Photos from data/uploads ---
    if ($path.StartsWith('/uploads/')) {
      $safeName = [System.IO.Path]::GetFileName($path)
      $imgPath = Join-Path $uploadsDir $safeName
      if (Test-Path $imgPath -PathType Leaf) {
        $ext = [System.IO.Path]::GetExtension($imgPath).ToLower()
        $ctx.Response.ContentType = if ($mime.ContainsKey($ext)) { $mime[$ext] } else { 'application/octet-stream' }
        $bytes = [System.IO.File]::ReadAllBytes($imgPath)
        $ctx.Response.ContentLength64 = $bytes.Length
        $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
      } else {
        $ctx.Response.StatusCode = 404
      }
      $ctx.Response.OutputStream.Close()
      continue
    }

    # --- Serve Static Files ---
    $rel = $path.TrimStart('/')
    if ([string]::IsNullOrEmpty($rel)) { $rel = 'index.html' }
    $file = Join-Path $root $rel
    if (Test-Path $file -PathType Leaf) {
      $ext = [System.IO.Path]::GetExtension($file).ToLower()
      $ctx.Response.ContentType = if ($mime.ContainsKey($ext)) { $mime[$ext] } else { 'application/octet-stream' }
      $bytes = [System.IO.File]::ReadAllBytes($file)
      $ctx.Response.ContentLength64 = $bytes.Length
      $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
    } else {
      $ctx.Response.StatusCode = 404
    }
    $ctx.Response.OutputStream.Close()
  } catch {
    try { $ctx.Response.OutputStream.Close() } catch {}
  }
}
