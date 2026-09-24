@echo off
chcp 65001 >nul
rem Drag a .md file or folder onto this file to open the live preview.
if not exist "%~dp0node_modules" (
  echo First run: installing dependencies...
  pushd "%~dp0"
  call npm install
  popd
)
if "%~1"=="" (
  node "%~dp0bin\md2pdf.js" preview "%~dp0samples"
) else (
  node "%~dp0bin\md2pdf.js" preview "%~1"
)
pause
