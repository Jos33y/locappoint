$ErrorActionPreference = 'Stop'

Write-Host ""
Write-Host "  Locappoint - Cleanup: content4 content4: links between the blog, the guides and Help" -ForegroundColor Cyan
Write-Host ""

$root = (Get-Location).Path
$pkgPath = Join-Path $root 'package.json'
if (-not (Test-Path $pkgPath)) { Write-Host "  [ABORT] Run this from the repo root." -ForegroundColor Red; exit 1 }
$pkg = Get-Content $pkgPath -Raw | ConvertFrom-Json
if ($pkg.name -ne 'locappoint') { Write-Host "  [ABORT] package.json is not locappoint." -ForegroundColor Red; exit 1 }

$dirty = git status --porcelain -- src 2>$null
if ($dirty) { Write-Host "  [WARN] src has uncommitted changes. Commit the patch first." -ForegroundColor Yellow }

$paths = @(
    'scripts\content-html.mjs.backup-content4',
    'src\content\blog\fresha-alternatives-nigeria.md.backup-content4',
    'src\content\blog\haircut-price-lagos.md.backup-content4',
    'src\content\blog\start-barbershop-nigeria.md.backup-content4',
    'src\content\blog\stop-no-shows-salon-barbershop-nigeria.md.backup-content4',
    'src\content\guides\book-a-service.md.backup-content4',
    'src\content\guides\calls-and-chat.md.backup-content4',
    'src\content\guides\confirm-move-cancel.md.backup-content4',
    'src\content\guides\get-paid-with-paystack.md.backup-content4',
    'src\content\guides\hours-and-closed-days.md.backup-content4',
    'src\content\guides\join-a-call.md.backup-content4',
    'src\content\guides\move-or-cancel.md.backup-content4',
    'src\content\guides\pay-and-receipts.md.backup-content4',
    'src\content\guides\report-a-problem.md.backup-content4',
    'src\content\guides\services-and-prices.md.backup-content4',
    'src\content\guides\set-up-your-booking-page.md.backup-content4',
    'src\content\guides\share-your-booking-link.md.backup-content4',
    'src\content\guides\turn-on-notifications.md.backup-content4',
    'src\content\markdown.js.backup-content4',
    'src\content\pages\about.md.backup-content4',
    'src\content\pages\help.md.backup-content4',
    'src\pages\app\blog\BlogPost.jsx.backup-content4',
    'tests\run.mjs.backup-content4',
    'content4.zip',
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
