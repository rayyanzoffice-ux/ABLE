@echo off
cd /d "%~dp0"
for %%P in (8742 8752 8762) do NAYAN.exe -port %%P -stop
echo Close the three NAYAN Ward Python console windows to stop the frontend proxies. Close browser tabs to release the camera.
