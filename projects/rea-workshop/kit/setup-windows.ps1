# AI4U "Reverse Engineer Anything" workshop setup (Windows / PowerShell)
# Safe to re-run: each step skips itself when already done.
# Run:  powershell -ExecutionPolicy Bypass -File .\setup-windows.ps1

$ErrorActionPreference = 'Continue'
function Refresh-Path {
  $env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' +
              [Environment]::GetEnvironmentVariable('Path','User')
}
function Node-Ok {
  try { $v = (node -v) -replace '^v','' } catch { return $false }
  $p = $v.Split('.') | ForEach-Object { [int]$_ }
  # rea-agents 6.8 needs ^22.23.4 || ^24.22.1 || >=26.12.1
  if ($p[0] -eq 22) { return ($p[1] -gt 23) -or ($p[1] -eq 23 -and $p[2] -ge 4) }
  if ($p[0] -eq 24) { return ($p[1] -gt 22) -or ($p[1] -eq 22 -and $p[2] -ge 1) }
  if ($p[0] -eq 26) { return ($p[1] -gt 12) -or ($p[1] -eq 12 -and $p[2] -ge 1) }
  return $p[0] -gt 26
}

Write-Host "== 1. Node.js =="
if (-not (Node-Ok)) {
  winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements
  winget upgrade --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements
  Refresh-Path
}
node -v

Write-Host "== 2. Claude Code =="
if (-not (Get-Command claude -ErrorAction SilentlyContinue)) {
  irm https://claude.ai/install.ps1 | iex
  Refresh-Path
}
claude --version

Write-Host "== 3. REA as an MCP server for Claude Code =="
$list = (claude mcp list 2>&1) -join "`n"
if ($list -notmatch '(?m)^rea[: ]') {
  claude mcp add --scope user rea -- npx.cmd -y rea-agents@latest mcp
}
npx.cmd -y rea-agents@latest --version
claude mcp list

Write-Host "== 4. rea-lab folder + Chrome launcher =="
$lab = Join-Path $env:USERPROFILE 'rea-lab'
New-Item -ItemType Directory -Force -Path $lab | Out-Null
$chrome = @(
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if ($chrome) {
  "& `"$chrome`" --remote-debugging-port=9222 --user-data-dir=`"`$env:TEMP\rea-chrome`" https://play2048.co" |
    Set-Content (Join-Path $lab 'start-rea-chrome.ps1')
  "@echo off`r`nstart `"`" `"$chrome`" --remote-debugging-port=9222 --user-data-dir=`"%TEMP%\rea-chrome`" https://play2048.co" |
    Set-Content (Join-Path $lab 'start-rea-chrome.bat')
  Write-Host "Chrome launcher written to $lab"
} else {
  Write-Host "Chrome not found. Install it from google.com/chrome, then re-run this script."
}

Write-Host "`nDone. Next: double-click rea-lab\start-rea-chrome.bat, then in a new terminal:"
Write-Host "  cd ~\rea-lab ; claude"
