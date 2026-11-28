# SNCF Lightbox - script de generation de la police (Windows PowerShell)
#
# Prerequis : Python 3.9 ou plus recent, installe avec l'option
# "Add python.exe to PATH" cochee (https://www.python.org/downloads/).
# Ce script installe lui-meme les paquets Python necessaires
# (fonttools, svgelements, numpy) puis lance build_font.py.
#
# Utilisation : clic droit sur ce fichier > Executer avec PowerShell (ou
# ouvrez un terminal PowerShell dans ce dossier et lancez ".\build_font.ps1").
# La police est ecrite dans tools/aspects/fonts (SNCF-Lightbox-Regular.otf), a
# partir de SNCF-Lightbox.svg et font.json.

$ErrorActionPreference = "Stop"

function Get-PythonCommand {
    foreach ($cmd in @("py", "python", "python3")) {
        if (Get-Command $cmd -ErrorAction SilentlyContinue) {
            return $cmd
        }
    }
    return $null
}

$python = Get-PythonCommand
if (-not $python) {
    Write-Host "Python est introuvable sur ce PC." -ForegroundColor Red
    Write-Host "Installez Python 3.9+ depuis https://www.python.org/downloads/"
    Write-Host "IMPORTANT : cochez la case 'Add python.exe to PATH' pendant l'installation."
    Read-Host "Appuyez sur Entree pour fermer"
    exit 1
}

Write-Host "Python trouve : $python"
Write-Host "Installation/mise a jour des dependances (fonttools, svgelements, numpy)..."
& $python -m pip install --upgrade pip fonttools svgelements numpy
if ($LASTEXITCODE -ne 0) {
    Write-Host "Echec de l'installation des dependances pip." -ForegroundColor Red
    Read-Host "Appuyez sur Entree pour fermer"
    exit 1
}

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$builderPath = Join-Path $scriptDir "build_font.py"

Write-Host "Generation de la police..."
& $python $builderPath

if ($LASTEXITCODE -eq 0) {
    Write-Host "Termine : police ecrite dans tools\aspects\fonts" -ForegroundColor Green
} else {
    Write-Host "La generation a echoue, voir le message d'erreur ci-dessus." -ForegroundColor Red
}
Read-Host "Appuyez sur Entree pour fermer"
