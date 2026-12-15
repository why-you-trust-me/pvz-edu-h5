param([string]$SitePath)

$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
if (-not $SitePath) {
    $SitePath = Join-Path $root 'pvz-edu-h5'
}
New-Item -ItemType Directory -Path $SitePath -Force | Out-Null

foreach ($name in @('index.html', 'LICENSE', 'css', 'images', 'data')) {
    $destination = Join-Path $SitePath $name
    if (-not (Test-Path -LiteralPath $destination)) {
        Copy-Item -LiteralPath (Join-Path $root $name) -Destination $SitePath -Recurse
    }
}
Copy-Item -LiteralPath (Join-Path $root 'js') -Destination $SitePath -Recurse -Force

foreach ($name in @('banks.js', 'taxonomy-bank.js', 'questions.js', 'audio.js', 'game.js', 'main.js')) {
    $source = Join-Path $root "js/$name"
    $destination = Join-Path $SitePath "js/$name"
    if (-not (Test-Path -LiteralPath $destination -PathType Leaf)) {
        throw "Missing Pages script: $destination"
    }
    if ((Get-FileHash -LiteralPath $source).Hash -ne (Get-FileHash -LiteralPath $destination).Hash) {
        throw "Outdated Pages script: $destination"
    }
}
Write-Output 'PASS: all six Pages scripts are present and match the game source.'
Write-Output "Static site: $SitePath"