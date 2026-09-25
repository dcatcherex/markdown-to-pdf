@echo off
chcp 65001 >nul
rem Opens the theme editor. Drag a .md file or folder onto this file to design the theme with your own document.
if not exist "%~dp0node_modules" (
  echo First run: installing dependencies...
  pushd "%~dp0"
  call npm install
  popd
)
if "%~1"=="" (
  node "%~dp0bin\md2pdf.js" editor
) else (
  node "%~dp0bin\md2pdf.js" editor "%~1"
)
pause
