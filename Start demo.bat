@echo off
rem Double-click to show the product on this computer. See docs\demo.md.
title Phone agent demo - close this window to stop
cd /d "%~dp0"
rem Kept in your user folder: Windows can't install some packages inside long folder paths.
set "ENVDIR=%USERPROFILE%\.phone-agent-demo"
if exist "%ENVDIR%\ready" goto run
echo Setting up. Only needed once, and takes a few minutes...
py -3.13 -m venv "%ENVDIR%" || goto nopython
"%ENVDIR%\Scripts\python.exe" -m pip install --quiet --disable-pip-version-check -r requirements.txt -r requirements-local.txt || goto failed
echo done> "%ENVDIR%\ready"
:run
"%ENVDIR%\Scripts\python.exe" -m app.demo %*
if errorlevel 1 goto failed
exit /b 0
:nopython
echo.
echo Python 3.13 is missing. Install it from https://www.python.org, then try again.
pause
exit /b 1
:failed
echo.
echo The demo stopped. The lines above say why.
pause
exit /b 1
