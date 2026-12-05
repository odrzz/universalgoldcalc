@echo off
rem Opens the Universal Gold Dex with saving on (edits to the Splits tab are written to src\dex\splits.js).
cd /d "%~dp0"
node tools\dex_editor.js
pause
