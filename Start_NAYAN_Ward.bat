@echo off
cd /d "%~dp0"
if not exist NAYAN.exe (echo Build NAYAN.exe first with Build_Windows.bat. & pause & exit /b 1)
where python >nul 2>nul || (echo Install Python 3.10 or newer. & pause & exit /b 1)
for %%P in (8742 8752 8762) do (
 curl.exe -fsS http://127.0.0.1:%%P/ -o NUL 2>nul || start "NAYAN Bed %%P" "%~dp0NAYAN.exe" -port %%P -no-open
)
for %%P in (8743 8753 8763) do (
 curl.exe -fsS http://127.0.0.1:%%P/ -o NUL 2>nul || start "NAYAN Ward %%P" python "%~dp0serve.py" %%P
)
timeout /t 3 /nobreak > NUL
start "" http://127.0.0.1:8743/
start "" http://127.0.0.1:8743/ward.html
