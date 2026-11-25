$ErrorActionPreference = 'Stop'

Write-Host ""
Write-Host "  Locappoint - Cleanup: chat2b Guests chat from the manage link; signing up with the same email keeps the chat; guests are told by email or WhatsApp" -ForegroundColor Cyan
Write-Host ""

$root = (Get-Location).Path
$pkgPath = Join-Path $root 'package.json'
if (-not (Test-Path $pkgPath)) { Write-Host "  [ABORT] Run this from the repo root." -ForegroundColor Red; exit 1 }
$pkg = Get-Content $pkgPath -Raw | ConvertFrom-Json
if ($pkg.name -ne 'locappoint') { Write-Host "  [ABORT] package.json is not locappoint." -ForegroundColor Red; exit 1 }

$dirty = git status --porcelain -- src 2>$null
if ($dirty) { Write-Host "  [WARN] src has uncommitted changes. Commit the patch first." -ForegroundColor Yellow }

$paths = @(
    'src\BookingApp.jsx.backup-chat2b',
    'src\components\chat\ChatCards.jsx.backup-chat2b',
    'src\components\client\bookings\UpcomingBooking.jsx.backup-chat2b',
    'src\pages\app\ChatRoom.jsx.backup-chat2b',
    'src\services\chat.js.backup-chat2b',
    'src\styles\app\chat.css.backup-chat2b',
    'supabase\functions\_shared\wa-chat.ts.backup-chat2b',
    'supabase\functions\notify\emails\index.ts.backup-chat2b',
    'tests\harness\fakeSupabase.js.backup-chat2b',
    'tests\harness\main.jsx.backup-chat2b',
    'tests\suites\chat.mjs.backup-chat2b',
    'tests\suites\emails.mjs.backup-chat2b',
    'tests\suites\whatsapp.mjs.backup-chat2b',
    'chat2b.zip',
    'payload'
)

$present = @()
foreach ($p in $paths) {
    if (Test-Path (Join-Path $root $p)) { Write-Host "  [PRESENT] $p"; $present += $p }
    else { Write-Host "  [ABSENT]  $p" -ForegroundColor DarkGray }
}
if (-not $present.Count) { Write-Host ""; Write-Host "  Nothing to clean." -ForegroundColor Green; exit 0 }

Write-Host ""
$answer = Read-Host "  Delete the present files? (y/n)"
if ($answer -ne 'y') { Write-Host "  Cancelled." -ForegroundColor Yellow; exit 0 }
foreach ($p in $present) { Remove-Item (Join-Path $root $p) -Recurse -Force }
Write-Host ""
Write-Host "  Cleaned. Delete this script after you commit." -ForegroundColor Green
Write-Host ""
