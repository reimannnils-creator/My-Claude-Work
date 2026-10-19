@echo off
REM Startet PixelKlar unter Windows. Beim ersten Start wird eine virtuelle
REM Python-Umgebung angelegt und alle Abhaengigkeiten werden installiert.
cd /d "%~dp0"
if not exist .venv\Scripts\python.exe (
    echo Erster Start: richte Python-Umgebung ein ^(einige Minuten^) ...
    py -3 -m venv .venv 2>nul || python -m venv .venv
    if errorlevel 1 (
        echo Python wurde nicht gefunden. Bitte Python 3.10 oder neuer von https://www.python.org installieren.
        pause
        exit /b 1
    )
    .venv\Scripts\python.exe -m pip install --upgrade pip
    .venv\Scripts\python.exe -m pip install -r requirements.txt
)
start "" .venv\Scripts\pythonw.exe -m pixelklar %*
