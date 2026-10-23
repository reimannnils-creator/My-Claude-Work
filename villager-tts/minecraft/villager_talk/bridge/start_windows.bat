@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist .venv (
  echo Erster Start: Python-Umgebung wird eingerichtet - einmalig, ein paar Minuten ...
  py -3.12 -m venv .venv 2>nul || py -3.11 -m venv .venv 2>nul || python -m venv .venv
  .venv\Scripts\python -m pip install --upgrade pip
  .venv\Scripts\python -m pip install -r requirements.txt
)
.venv\Scripts\python villager_talk_bridge.py %*
pause
