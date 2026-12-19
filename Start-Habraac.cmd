@echo off
setlocal
cd /d "%~dp0"
if not exist node_modules\.bin\next.cmd (
 call npm.cmd ci || goto fail
)
if not exist backend\.env.local (
 call npm.cmd run setup || goto fail
 echo Save your password.
 pause
)
call npm.cmd run check || goto fail
echo Open http://127.0.0.1:3000 when ready.
call npm.cmd run dev
exit /b
:fail
echo Check Node.js, MongoDB and backend\.env.local.
pause
