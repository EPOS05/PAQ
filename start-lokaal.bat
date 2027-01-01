@echo off
cd /d "%~dp0"
title Prisma Audio QR - lokaal testen
where py >nul 2>nul
if %errorlevel%==0 (
  py -3 lokaal_server.py
  goto einde
)
where python >nul 2>nul
if %errorlevel%==0 (
  python lokaal_server.py
  goto einde
)
echo.
echo Python is niet gevonden op deze computer.
echo Installeer Python via https://www.python.org/downloads/
echo (vink tijdens het installeren "Add python.exe to PATH" aan)
echo en dubbelklik daarna opnieuw op dit bestand.
echo.
:einde
pause
