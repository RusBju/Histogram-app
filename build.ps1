# Package the editable dashboard and its dependencies as a single offline file.
$ErrorActionPreference = 'Stop'
function Read-Asset([string]$Path) {
    return [IO.File]::ReadAllText((Join-Path $PSScriptRoot $Path))
}

$html = Read-Asset 'index.html'
$html = $html.Replace('<link rel="stylesheet" href="src/styles.css">', "<style>$(Read-Asset 'src/styles.css')</style>")
foreach ($tag in [regex]::Matches($html, '<script src="([^"]+)"></script>')) {
    $script = Read-Asset $tag.Groups[1].Value
    if ($script -match '</script') { throw "Cannot inline $($tag.Value)" }
    $html = $html.Replace($tag.Value, "<script>$script`n</script>")
}
$licenses = Get-ChildItem (Join-Path $PSScriptRoot 'vendor\*.LICENSE') | ForEach-Object {
    $_.BaseName
    [IO.File]::ReadAllText($_.FullName)
}
$html += "`n<!--`n" + ($licenses -join "`n") + "`n-->`n"
$output = Join-Path $PSScriptRoot 'Histogram.html'
[IO.File]::WriteAllText($output, $html, [Text.UTF8Encoding]::new($false))
Write-Output $output
