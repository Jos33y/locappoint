$ErrorActionPreference = 'Stop'

Write-Host ""
Write-Host "  Locappoint - Cleanup: content3 Learn: the menu, the front page and For business ways in, and Guides, Help and the blog in the front page's design" -ForegroundColor Cyan
Write-Host ""

$root = (Get-Location).Path
$pkgPath = Join-Path $root 'package.json'
if (-not (Test-Path $pkgPath)) { Write-Host "  [ABORT] Run this from the repo root." -ForegroundColor Red; exit 1 }
$pkg = Get-Content $pkgPath -Raw | ConvertFrom-Json
if ($pkg.name -ne 'locappoint') { Write-Host "  [ABORT] package.json is not locappoint." -ForegroundColor Red; exit 1 }

$dirty = git status --porcelain -- src 2>$null
if ($dirty) { Write-Host "  [WARN] src has uncommitted changes. Commit the patch first." -ForegroundColor Yellow }

$paths = @(
    'src\components\common\AppHeader.jsx.backup-content3',
    'src\content\markdown.js.backup-content3',
    'src\content\pages\help.md.backup-content3',
    'src\content\site.js.backup-content3',
    'src\pages\app\AppHome.jsx.backup-content3',
    'src\pages\app\ForBusiness.jsx.backup-content3',
    'src\pages\app\blog\Article.jsx.backup-content3',
    'src\pages\app\blog\BlogIndex.jsx.backup-content3',
    'src\pages\app\guides\GuidePost.jsx.backup-content3',
    'src\pages\app\guides\GuidesIndex.jsx.backup-content3',
    'src\pages\app\guides\HelpPage.jsx.backup-content3',
    'src\styles\app\header.css.backup-content3',
    'tests\suites\blog.mjs.backup-content3',
    'tests\suites\guides.mjs.backup-content3',
    'content3.zip',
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
