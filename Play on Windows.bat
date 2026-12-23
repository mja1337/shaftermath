@echo off
rem Double-click to play Shaftermath. Starts the game's local server and opens the game in your browser.
rem The server runs on Node.js. If this PC has none, a copy is put in the .runtime folder here, and nothing else on the PC changes.
title Shaftermath
cd /d "%~dp0"
if not exist "tools\serve.mjs" goto unzip

set "NODE=node.exe"
call :works
if "%errorlevel%"=="0" goto play
set "NODE=.runtime\node.exe"
call :works
if "%errorlevel%"=="0" goto play

set "VERSION=v24.24.0"
set "ARCH=x64"
set "HASH=48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcb38e"
if /i "%PROCESSOR_ARCHITECTURE%"=="ARM64" set "ARCH=arm64"
if /i "%PROCESSOR_ARCHITEW6432%"=="ARM64" set "ARCH=arm64"
if "%ARCH%"=="arm64" set "HASH=d195496fd982b3eb399836039a4e94a110c887aa500d33ac3e4c0a4f347de096"
echo Setting up Shaftermath. This happens once and takes a minute or two.
echo It needs Node.js, which is free. Downloading it from nodejs.org into this folder, about 90 MB.
echo.
if not exist ".runtime" mkdir ".runtime"
"%SystemRoot%\System32\curl.exe" -fL --retry 2 --progress-bar -o ".runtime\node.part" "https://nodejs.org/dist/%VERSION%/win-%ARCH%/node.exe"
if not "%errorlevel%"=="0" goto failed
"%SystemRoot%\System32\certutil.exe" -hashfile ".runtime\node.part" SHA256 | "%SystemRoot%\System32\findstr.exe" /i /c:"%HASH%" >nul
if not "%errorlevel%"=="0" goto damaged
move /y ".runtime\node.part" ".runtime\node.exe" >nul
call :works
if not "%errorlevel%"=="0" goto norun
cls

:play
"%NODE%" tools\serve.mjs --open
echo.
pause
exit /b

:works
"%NODE%" -e "process.exit(parseInt(process.versions.node) < 18 ? 1 : 0)" >nul 2>nul
exit /b

:unzip
echo The rest of the game is missing. If you downloaded a ZIP, right-click it and choose Extract All.
echo Then open this file from the extracted folder.
goto stop

:failed
echo.
echo The download did not work. Check your internet connection, then double-click this file again.
goto stop

:damaged
del ".runtime\node.part"
echo.
echo The download was damaged, so it was not used. Double-click this file to try again.
goto stop

:norun
echo.
echo Node.js does not run on this PC. It needs a 64-bit version of Windows 10 or newer.

:stop
echo.
pause
exit /b 1
