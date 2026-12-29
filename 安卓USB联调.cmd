@echo off
chcp 65001 >nul
setlocal
set "ADB=D:\Android\Sdk\platform-tools\adb.exe"
if not exist "%ADB%" goto failed
echo 请先启动电脑上的听见云，用 USB 连接你自己的手机并允许 USB 调试。
echo 连接期间，手机上的应用可访问电脑 OpenList 的 19545 端口，包括管理登录页。
echo 仅在可信手机上使用。测试结束后按任意键断开，或拔掉 USB 线。
choice /C YN /M "开始临时连接"
if errorlevel 2 exit /b
"%ADB%" -d reverse --no-rebind tcp:19545 tcp:19545
if errorlevel 1 goto failed
echo 手机 WebDAV 地址 http://127.0.0.1:19545/dav
echo 使用网盘配置窗口中的只读账号。按任意键结束连接。
pause >nul
"%ADB%" -d reverse --remove tcp:19545
if errorlevel 1 echo 请拔掉 USB 线断开连接。
exit /b
:failed
echo 未建立新连接。请检查 USB 调试授权、设备数量和端口占用。
pause
