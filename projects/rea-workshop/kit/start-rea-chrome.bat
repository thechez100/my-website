@echo off
rem Opens a separate Chrome window REA can read (port 9222). Keep it open while you work.
set CHROME=%ProgramFiles%\Google\Chrome\Application\chrome.exe
if not exist "%CHROME%" set CHROME=%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe
start "" "%CHROME%" --remote-debugging-port=9222 --user-data-dir="%TEMP%\rea-chrome" https://play2048.co
