# start-demo.ps1 - Chuan bi moi truong demo Local AI (Ollama) cho EngVoca
# Cach dung: powershell -File scripts/start-demo.ps1   (them -Tunnel de bat cloudflared)
param(
    [string]$Model = 'qwen2.5:3b',
    [string]$KeepAlive = '30m',
    [switch]$Tunnel
)

$OllamaUrl = 'http://localhost:11434'
$WebPort = 3000
$script:Failed = $false

function Write-Step($t) { Write-Host ''; Write-Host ('== ' + $t) -ForegroundColor Cyan }
function Write-Ok($t)   { Write-Host ('  [OK]   ' + $t) -ForegroundColor Green }
function Write-Warn($t) { Write-Host ('  [WARN] ' + $t) -ForegroundColor Yellow }
function Write-Bad($t)  { Write-Host ('  [FAIL] ' + $t) -ForegroundColor Red; $script:Failed = $true }

function Test-Ollama {
    try {
        $r = Invoke-WebRequest -Uri ($OllamaUrl + '/api/tags') -UseBasicParsing -TimeoutSec 4
        return ($r.StatusCode -eq 200)
    } catch { return $false }
}

Write-Step '1/6 Ollama'
if (-not (Test-Ollama)) {
    Write-Warn 'Ollama chua chay, dang thu bat...'
    Start-Process -FilePath 'ollama' -ArgumentList 'serve' -WindowStyle Hidden
    for ($i = 0; $i -lt 10 -and -not (Test-Ollama); $i++) { Start-Sleep -Seconds 1 }
}
if (Test-Ollama) { Write-Ok ('Ollama dang chay: ' + $OllamaUrl) }
else { Write-Bad 'Khong bat duoc Ollama. Kiem tra da cai Ollama va co lenh ollama trong PATH.'; exit 1 }

Write-Step ('2/6 Model ' + $Model)
try {
    $names = (Invoke-RestMethod -Uri ($OllamaUrl + '/api/tags') -TimeoutSec 5).models.name
    if ($names -contains $Model) { Write-Ok ('Da co model ' + $Model) }
    else { Write-Bad ('Chua co model ' + $Model + '. Chay: ollama pull ' + $Model); exit 1 }
} catch { Write-Bad ('Khong doc duoc danh sach model: ' + $_.Exception.Message); exit 1 }
Write-Step '3/6 Warm-up model (qua API, khong dung ollama run)'
try {
    $body = @{
        model      = $Model
        stream     = $false
        keep_alive = $KeepAlive
        messages   = @(@{ role = 'user'; content = 'Say OK.' })
        options    = @{ num_predict = 4 }
    } | ConvertTo-Json -Depth 5
    $sw = [Diagnostics.Stopwatch]::StartNew()
    Invoke-RestMethod -Uri ($OllamaUrl + '/api/chat') -Method Post -Body $body -ContentType 'application/json; charset=utf-8' -TimeoutSec 120 | Out-Null
    $sw.Stop()
    Write-Ok ('Warm-up xong trong {0:N1}s, keep_alive={1}' -f $sw.Elapsed.TotalSeconds, $KeepAlive)
} catch { Write-Bad ('Warm-up that bai: ' + $_.Exception.Message) }

Write-Step '4/6 ollama ps'
$ps = (& ollama ps 2>&1 | Out-String).Trim()
Write-Host $ps
if ($ps -match '100% GPU') { Write-Ok 'Model chay 100% GPU' }
elseif ($ps -match 'CPU') { Write-Warn 'Model chia CPU/GPU nen se cham hon. Dong bot ung dung dang dung RAM/VRAM.' }
else { Write-Warn 'Khong thay model trong ollama ps' }

Write-Step ('5/6 Web dev server (cong ' + $WebPort + ')')
$web = $false
try { if (Get-NetTCPConnection -LocalPort $WebPort -State Listen -ErrorAction Stop) { $web = $true } } catch { }
if ($web) { Write-Ok ('Co tien trinh dang nghe cong ' + $WebPort) }
else { Write-Warn ('Chua co gi o cong ' + $WebPort + '. Chay: cd engvoca-web-main; npm run dev') }
Write-Step '6/6 URL proxy theo noi chay app'
$lan = (Get-NetIPConfiguration -ErrorAction SilentlyContinue | Where-Object { $_.IPv4DefaultGateway -ne $null -and $_.NetAdapter.Status -eq 'Up' } | Select-Object -First 1).IPv4Address.IPAddress
Write-Host ('  Web (Chrome/Edge)      : http://localhost:' + $WebPort + '/api/ai')
Write-Host ('  Android emulator       : http://10.0.2.2:' + $WebPort + '/api/ai')
if ($lan) { Write-Host ('  Dien thoai cung Wi-Fi  : http://' + $lan + ':' + $WebPort + '/api/ai  (chay web: npx next dev -H 0.0.0.0, mo firewall cong ' + $WebPort + ')') }
Write-Host '  Doi URL khi chay Flutter: flutter run --dart-define=AI_PROXY_URL=<url>'

if ($Tunnel) {
    Write-Host ''
    if (Get-Command cloudflared -ErrorAction SilentlyContinue) {
        Write-Ok 'Bat cloudflared tunnel. Copy URL https://xxxx.trycloudflare.com roi them /api/ai'
        & cloudflared tunnel --url ('http://localhost:' + $WebPort)
    } else {
        Write-Warn 'Chua cai cloudflared. Cai: winget install Cloudflare.cloudflared'
    }
}

Write-Host ''
if ($script:Failed) { Write-Host 'Co buoc that bai, xem [FAIL] o tren.' -ForegroundColor Red; exit 1 }
Write-Host 'San sang demo.' -ForegroundColor Green