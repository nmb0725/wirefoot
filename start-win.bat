@echo off
chcp 65001 >nul
setlocal
set "DIR=%~dp0web"
set "URL=http://127.0.0.1:8765/"
echo Starting WireFoot (KMS4-WF WebHID Tool) at %URL%
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
  start "" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" "%URL%"
) else if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" (
  start "" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" "%URL%"
) else if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" (
  start "" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" "%URL%"
) else (
  start "" "%URL%"
)
python -m http.server 8765 --bind 127.0.0.1 --directory "%DIR%"
