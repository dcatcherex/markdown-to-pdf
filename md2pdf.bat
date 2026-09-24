@echo off
chcp 65001 >nul
rem Drag .md files or a folder onto this file to export PDFs.
if not exist "%~dp0node_modules" (
  echo First run: installing dependencies...
  pushd "%~dp0"
  call npm install
  popd
)
if "%~1"=="" (
  node "%~dp0bin\md2pdf.js" --help
) else (
  node "%~dp0bin\md2pdf.js" %*
)
pause
