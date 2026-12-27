@echo off
rem Aqua 2.0 starten (Windows): legt beim ersten Mal eine Python-Umgebung an und öffnet den Web-Chat.
rem   scripts\start.bat [MODELLVERZEICHNIS]
setlocal
cd /d "%~dp0\.."
set MODEL=%1
if "%MODEL%"=="" set MODEL=modell
if not exist "%MODEL%\config.json" (
  echo Kein Modell gefunden unter "%MODEL%". Bitte das Modellverzeichnis angeben:
  echo   scripts\start.bat PFAD\ZUM\MODELL
  exit /b 1
)
if not exist .venv (
  echo Erstelle Python-Umgebung ^(.venv^) fuer Aqua 2.0 ...
  py -3 -m venv .venv || python -m venv .venv
  .venv\Scripts\python -m pip install --upgrade pip >nul
  .venv\Scripts\python -m pip install numpy regex torch
)
echo Starte Aqua 2.0 ...
.venv\Scripts\python -m kern serve --model "%MODEL%" --open
