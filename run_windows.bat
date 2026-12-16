@echo off
setlocal
cd /d "%~dp0" || exit /b 1
title Redline - Thermal Racing Lab
set "PYTHONPATH="
set "PYTHONHOME="
set "PYTHONUTF8=1"
set "GAMEPY=.venv\Scripts\python.exe"
if exist "%GAMEPY%" goto check
echo Creating a local Python environment for Redline...
if exist "%USERPROFILE%\AppData\Local\Programs\Python\Python39\python.exe" (
    "%USERPROFILE%\AppData\Local\Programs\Python\Python39\python.exe" -m venv .venv
) else (
    where.exe py >nul 2>&1
    if errorlevel 1 (
        python -m venv .venv
    ) else (
        py -3 -m venv .venv
    )
)
if not exist "%GAMEPY%" goto failed
:check
if exist ".venv\redline-installed.txt" (
    fc /b "requirements.txt" ".venv\redline-installed.txt" >nul
    if not errorlevel 1 goto play
)
echo Installing Streamlit. The first launch needs an internet connection.
"%GAMEPY%" -m pip install --disable-pip-version-check --upgrade pip
"%GAMEPY%" -m pip install --disable-pip-version-check -r requirements.txt
if errorlevel 1 goto failed
copy /y requirements.txt .venv\redline-installed.txt >nul
:play
echo Starting Redline at http://127.0.0.1:8595/
echo Leave this window open while you drive. If Redline is already running, open the link above.
"%GAMEPY%" -m streamlit run app.py --server.address=127.0.0.1 --server.port=8595 --browser.serverAddress=127.0.0.1 --browser.gatherUsageStats=false
if not errorlevel 1 exit /b 0
:failed
echo Redline could not start. Check the messages above and use a supported Python version.
pause
exit /b 1
