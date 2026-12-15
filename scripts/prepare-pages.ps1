param([string]$SitePath)

$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
if (-not $SitePath) {
    $SitePath = Join-Path $root 'dist'
}
$SitePath = [System.IO.Path]::GetFullPath($SitePath)
if ($SitePath.TrimEnd('\') -eq $root.TrimEnd('\')) {
    throw 'The output directory must not be the project root.'
}
New-Item -ItemType Directory -Path $SitePath -Force | Out-Null

foreach ($name in @('index.html', 'LICENSE', 'css', 'js', 'images', 'data')) {
    $source = Join-Path $root $name
    if (-not (Test-Path -LiteralPath $source)) {
        throw "Missing source resource: $source"
    }
    Copy-Item -LiteralPath $source -Destination $SitePath -Recurse -Force
}

$scripts = @('banks.js', 'taxonomy-bank.js', 'questions.js', 'audio.js', 'game.js', 'main.js')
foreach ($name in $scripts) {
    $source = Join-Path $root "js/$name"
    $destination = Join-Path $SitePath "js/$name"
    if (-not (Test-Path -LiteralPath $destination -PathType Leaf)) {
        throw "Missing Pages script: $destination"
    }
    if ((Get-FileHash -LiteralPath $source).Hash -ne (Get-FileHash -LiteralPath $destination).Hash) {
        throw "Outdated Pages script: $destination"
    }
}

$htmlPath = Join-Path $SitePath 'index.html'
$html = [System.IO.File]::ReadAllText($htmlPath)
foreach ($name in $scripts) {
    $reference = '<script src="js/' + $name + '"></script>'
    if (-not $html.Contains($reference)) {
        throw "Missing HTML script reference: $name"
    }
    $code = [System.IO.File]::ReadAllText((Join-Path $SitePath "js/$name"))
    $code = [regex]::Replace($code, '</script', '<\/script', [System.Text.RegularExpressions.RegexOptions]::IgnoreCase)
    $replacement = '<script data-inline-source="js/' + $name + '">' + "`n" + $code + "`n</script>"
    $html = $html.Replace($reference, $replacement)
}
[System.IO.File]::WriteAllText($htmlPath, $html, [System.Text.UTF8Encoding]::new($false))
if ($html.Contains('<script src="js/')) {
    throw 'The deployment HTML still requires external game scripts.'
}

$archivePath = Join-Path $root 'pvz-edu-h5-static.zip'
$resources = @('index.html', 'LICENSE', 'css', 'js', 'images', 'data') | ForEach-Object { Join-Path $SitePath $_ }
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$stream = [System.IO.File]::Create($archivePath)
$archive = [System.IO.Compression.ZipArchive]::new($stream, [System.IO.Compression.ZipArchiveMode]::Create)
try {
    foreach ($resource in $resources) {
        foreach ($file in (Get-ChildItem -LiteralPath $resource -Recurse -File)) {
            $entryName = $file.FullName.Substring($SitePath.TrimEnd('\').Length + 1).Replace('\', '/')
            [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $file.FullName, $entryName, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
        }
    }
} finally {
    $archive.Dispose()
    $stream.Dispose()
}
$archive = [System.IO.Compression.ZipFile]::OpenRead($archivePath)
try {
    foreach ($entry in (@('index.html') + ($scripts | ForEach-Object { "js/$_" }))) {
        if (-not $archive.GetEntry($entry)) {
            throw "Missing ZIP resource: $entry"
        }
    }
} finally {
    $archive.Dispose()
}
Write-Output 'PASS: all six scripts are embedded in index.html and included in the static site ZIP.'
Write-Output "Static site: $SitePath"
Write-Output "Upload this HTML to the website root: $htmlPath"
Write-Output "Upload archive: $archivePath"