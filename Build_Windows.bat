@echo off
cd /d "%~dp0"
where go >nul 2>nul || (echo Install Go 1.23 or newer from https://go.dev/dl/ & pause & exit /b 1)
go build -trimpath -o NAYAN.exe . || exit /b 1
NAYAN.exe -check
