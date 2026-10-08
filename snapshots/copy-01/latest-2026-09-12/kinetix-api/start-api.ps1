$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$python = Join-Path $root '.venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $python)) {
  throw 'Backend environment is missing. Create .venv and run pip install -r requirements.txt first.'
}
$env:MPLCONFIGDIR = Join-Path $root 'data\matplotlib'
New-Item -ItemType Directory -Path $env:MPLCONFIGDIR -Force | Out-Null
$envFile = Join-Path $root '.env'
if (Test-Path -LiteralPath $envFile) {
  Get-Content -LiteralPath $envFile | ForEach-Object {
    if ($_ -match '^\s*([^#][A-Za-z0-9_]*)=(.*)$') {
      [Environment]::SetEnvironmentVariable($matches[1], $matches[2].Trim(), 'Process')
    }
  }
}
Set-Location -LiteralPath $root
& $python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
