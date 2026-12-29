@echo off
chcp 65001 >nul
setlocal
set "adb=D:\Android\Sdk\platform-tools\adb.exe"
set "apk=%~dp0artifacts\OpenList-Mobile-v4.2.9.26102517_arm64-v8a.apk"
if not exist "%adb%" goto error
if not exist "%apk%" goto error
"%adb%" -d shell getprop ro.product.model | findstr /x "PLG110" >nul || goto device
"%adb%" -d shell pm path com.openlist.mobile | findstr "package:" >nul && goto launch
certutil -hashfile "%apk%" SHA256 | findstr /i "7bfc371faf3e82b15af82b80a32edbb7d6e8209987ea0ef3f56d62822eb99df6" >nul || goto error
echo 请在手机上确认安装官方 OpenList Mobile。
"%adb%" -d install "%apk%" || goto error
:launch
"%adb%" -d reverse --list | findstr /c:"tcp:19545 tcp:19545" >nul && "%adb%" -d reverse --remove tcp:19545
"%adb%" -d shell am start -n com.openlist.mobile/com.openlist.mobile.MainActivity || goto error
echo 手机端已打开。还需要配置手机本机服务和网盘授权。
pause
exit /b 0
:device
echo 请连接本人的 OPPO Find X9 Pro 并授权 USB 调试。
pause
exit /b 1
:error
echo 安装或启动失败，请检查文件、签名校验和手机提示。
pause
exit /b 1
