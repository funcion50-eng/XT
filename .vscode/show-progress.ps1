$progressPath = Join-Path $PSScriptRoot "progress.json"
$progress = Get-Content -Raw -Encoding UTF8 -LiteralPath $progressPath | ConvertFrom-Json
$items = @($progress.items)
$total = $items.Count
$done = @($items | Where-Object { $_.status -eq "done" }).Count
if ($total -gt 0) { $percent = [math]::Round(($done / $total) * 100) } else { $percent = 0 }
Write-Host ""
Write-Host "XT - Progreso" -ForegroundColor Cyan
Write-Host ("Avance: " + $percent + "% - Hitos completados: " + $done + " de " + $total) -ForegroundColor White
Write-Host ""
foreach ($item in $items) { if ($item.status -eq "done") { $marker = "[Hecho]"; $color = "Green" } elseif ($item.status -eq "in-progress") { $marker = "[En curso]"; $color = "Yellow" } elseif ($item.status -eq "blocked") { $marker = "[Acceso pendiente]"; $color = "DarkYellow" } else { $marker = "[Pendiente]"; $color = "Gray" }; Write-Host ($marker + " " + $item.title) -ForegroundColor $color }
Write-Host ""
