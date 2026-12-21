$ErrorActionPreference = 'Stop'

Write-Host ""
Write-Host "  Locappoint - Cleanup: content2 Guides, Help and About: 13 guides with the real screens, readable by search engines and AI tools" -ForegroundColor Cyan
Write-Host ""

$root = (Get-Location).Path
$pkgPath = Join-Path $root 'package.json'
if (-not (Test-Path $pkgPath)) { Write-Host "  [ABORT] Run this from the repo root." -ForegroundColor Red; exit 1 }
$pkg = Get-Content $pkgPath -Raw | ConvertFrom-Json
if ($pkg.name -ne 'locappoint') { Write-Host "  [ABORT] package.json is not locappoint." -ForegroundColor Red; exit 1 }

$dirty = git status --porcelain -- src 2>$null
if ($dirty) { Write-Host "  [WARN] src has uncommitted changes. Commit the patch first." -ForegroundColor Yellow }

$paths = @(
    'scripts\blog-og.mjs.backup-content2',
    'scripts\content-html.mjs.backup-content2',
    'server\index.mjs.backup-content2',
    'server\seo.mjs.backup-content2',
    'src\BookingApp.jsx.backup-content2',
    'src\components\common\Appfooter.jsx.backup-content2',
    'src\content\markdown.js.backup-content2',
    'src\content\site.js.backup-content2',
    'src\pages\app\blog\BlogPost.jsx.backup-content2',
    'src\pages\app\blog\OgCard.jsx.backup-content2',
    'src\pages\app\blog\blog.css.backup-content2',
    'src\pages\app\blog\og-card.css.backup-content2',
    'src\pages\business\Help.jsx.backup-content2',
    'src\pages\client\Support.jsx.backup-content2',
    'tests\harness\main.jsx.backup-content2',
    'tests\run.mjs.backup-content2',
    'content2.zip',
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
