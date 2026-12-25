# Ledger Chat Agent for Windows. In PowerShell:  irm @@ORIGIN@@/agent/install.ps1 | iex
#
# Installs, for this user only and without administrator rights:
#   %LOCALAPPDATA%\LedgerChatAgent   the agent @@VERSION@@ and its own Node.js @@NODE@@ (yours, if any, is not touched)
#   an icon called "Ledger Chat Agent"    on the desktop and in the Start menu
# Everything it downloads is checked before it is used: Node.js (nodejs.org) and the agent (@@ORIGIN@@) against
# the SHA-256 below, each library (registry.npmjs.org) against the agent's lock file.
# To remove it, delete those. What it saves about you is in %USERPROFILE%\.ledgerchat-agent.
#
# Only ASCII in this file: Windows PowerShell 5.1 does not agree with every server about the encoding.
function Install-LedgerAgent {
  $ErrorActionPreference = 'Stop'
  $ProgressPreference = 'SilentlyContinue' # the progress bar of 5.1 makes a download many times slower
  Set-StrictMode -Version 2
  $origin = '@@ORIGIN@@'; $version = '@@VERSION@@'; $tarSha = '@@TAR_SHA@@'
  $nodeName = 'node-v@@NODE@@-win-x64'; $nodeSha = '@@NODE_WIN_SHA@@'

  # es | ro | en, from the language of Windows. \u00e9 and the like are read by Unescape.
  $lang = (Get-UICulture).TwoLetterISOLanguageName
  function Pick([string]$es, [string]$ro, [string]$en) { if ($lang -eq 'es') { $s = $es } elseif ($lang -eq 'ro') { $s = $ro } else { $s = $en }; [regex]::Unescape($s) }
  function Get-Checked([string]$url, [string]$file, [string]$sha) {
    Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $file
    if ((Get-FileHash -Algorithm SHA256 -LiteralPath $file).Hash -ne $sha) {
      throw ((Pick 'La descarga no es la esperada y no se ha usado. Vuelve a intentarlo en un minuto:' 'Desc\u0103rcarea nu este cea a\u0219teptat\u0103 \u0219i nu a fost folosit\u0103. \u00cencearc\u0103 din nou peste un minut:' 'The download is not the expected one and was not used. Try again in a minute:') + " $url")
    }
  }
  function Invoke-Checked([string]$exe, [string[]]$arguments) {
    & $exe @arguments
    if ($LASTEXITCODE -ne 0) { throw "$([IO.Path]::GetFileName($exe)): $LASTEXITCODE" }
  }

  # Windows on ARM runs the x64 copy too: XMTP has none of its own for it.
  if (-not [Environment]::Is64BitOperatingSystem) { throw (Pick 'Hace falta un Windows de 64 bits.' 'Este nevoie de Windows pe 64 de bi\u021bi.' 'A 64-bit Windows is needed.') }
  $tar = Join-Path $env:SystemRoot 'System32\tar.exe'
  if (-not (Test-Path -LiteralPath $tar)) { throw (Pick 'Hace falta Windows 10 1809 o posterior.' 'Este nevoie de Windows 10 1809 sau mai nou.' 'Windows 10 1809 or later is needed.') }
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

  $base = Join-Path $env:LOCALAPPDATA 'LedgerChatAgent'
  $name = "$version-$($tarSha.Substring(0, 12))"
  $versions = Join-Path $base 'versions'
  $here = Join-Path $versions $name
  $tmp = Join-Path $base ('tmp-' + [Guid]::NewGuid().ToString('N').Substring(0, 8))
  New-Item -ItemType Directory -Force -Path $versions, $tmp | Out-Null
  try {
    if (-not (Test-Path -LiteralPath (Join-Path $here 'ready'))) {
      Write-Host (Pick 'Descargando Ledger Chat Agent. Son unos 250 MB: puede tardar unos minutos.' 'Se descarc\u0103 Ledger Chat Agent. Sunt aproximativ 250 MB: poate dura c\u00e2teva minute.' 'Downloading Ledger Chat Agent. It is about 250 MB: it can take a few minutes.')
      Get-Checked "$origin/agent/ledgerchat-agent.tar" "$tmp\agent.tar" $tarSha
      Get-Checked "https://nodejs.org/dist/v@@NODE@@/$nodeName.zip" "$tmp\node.zip" $nodeSha
      $new = Join-Path $tmp 'new'; $app = Join-Path $new 'app'
      New-Item -ItemType Directory -Force -Path $app | Out-Null
      Invoke-Checked $tar @('-xf', "$tmp\node.zip", '-C', $new)
      Rename-Item -LiteralPath (Join-Path $new $nodeName) -NewName 'node'
      Invoke-Checked $tar @('-xf', "$tmp\agent.tar", '-C', $app)
      $node = Join-Path $new 'node\node.exe'
      Push-Location -LiteralPath $app
      try { Invoke-Checked $node @((Join-Path $new 'node\node_modules\npm\bin\npm-cli.js'), 'ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund', '--no-update-notifier', '--loglevel=error', '--registry=https://registry.npmjs.org/', "--cache=$tmp\npm") } finally { Pop-Location }
      Invoke-Checked $node @("$app\installer\prune.mjs", $app)
      Invoke-Checked $node @("$app\bin\ledgerchat-agent.js", 'check-install')
      New-Item -ItemType File -Path (Join-Path $new 'ready') | Out-Null
      if (Test-Path -LiteralPath $here) { Remove-Item -Recurse -Force -LiteralPath $here }
      Move-Item -LiteralPath $new -Destination $here
    }

    # %~dp0 is the folder of the .cmd: the file stays ASCII whatever the user is called.
    $bin = Join-Path $base 'bin'; New-Item -ItemType Directory -Force -Path $bin | Out-Null
    $cmd = Join-Path $bin 'ledgerchat-agent.cmd'
    Set-Content -LiteralPath $cmd -Encoding Ascii -Value @('@echo off', 'setlocal', 'set "LEDGERCHAT_LAUNCHER=%~f0"', "`"%~dp0..\versions\$name\node\node.exe`" `"%~dp0..\versions\$name\app\bin\ledgerchat-agent.js`" %*")
    # A version that is still open cannot be deleted: it goes the next time.
    Get-ChildItem -LiteralPath $versions -Directory | Where-Object { $_.Name -ne $name } | ForEach-Object { Remove-Item -Recurse -Force -LiteralPath $_.FullName -ErrorAction SilentlyContinue }

    $shell = New-Object -ComObject WScript.Shell
    foreach ($folder in @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'))) {
      if (-not $folder) { continue }
      $link = $shell.CreateShortcut((Join-Path $folder 'Ledger Chat Agent.lnk'))
      $link.TargetPath = $cmd; $link.Arguments = 'start'; $link.WorkingDirectory = $env:USERPROFILE
      $link.IconLocation = Join-Path $here 'app\installer\icon.ico'
      $link.Save()
      Remove-Item -Force -LiteralPath (Join-Path $folder 'Ledger Agent.lnk') -ErrorAction SilentlyContinue # its name until 3.3.0
    }
  } finally {
    Remove-Item -Recurse -Force -LiteralPath $tmp -ErrorAction SilentlyContinue
  }
  Write-Host (Pick 'Instalado. La pr\u00f3xima vez, \u00e1brelo con el icono Ledger Chat Agent del escritorio.' 'Instalat. Data viitoare, deschide-l cu pictograma Ledger Chat Agent de pe desktop.' 'Installed. Next time, open it with the Ledger Chat Agent icon on the desktop.')
  if (-not $env:LEDGERCHAT_NO_START) { & $cmd start }
}

# Called on the last line: a script cut off half way does nothing.
Install-LedgerAgent
