param([switch]$Check)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$base=Join-Path $env:LOCALAPPDATA 'TingjianCloud\BaiduGateway'
$homeUrl='http://127.0.0.1:19545'
$exe='D:\音乐播放器\openlist\openlist.exe'

function Connect-LocalGateway {
    $cfg=Get-Content -Raw -Encoding UTF8 -LiteralPath "$base\data\config.json" | ConvertFrom-Json
    if ($cfg.scheme.address -ne '127.0.0.1' -or $cfg.scheme.http_port -ne 19545) {throw '配置与本机端口不匹配'}
    $listener=Get-NetTCPConnection -LocalPort 19545 -State Listen -ErrorAction SilentlyContinue
    if (!$listener) {
        Start-Process $exe -WorkingDirectory $base -ArgumentList server -WindowStyle Hidden
        Start-Sleep 3
        $listener=Get-NetTCPConnection -LocalPort 19545 -State Listen
    }
    if (@($listener).Count -ne 1 -or $listener.LocalAddress -ne '127.0.0.1' -or (Get-Process -Id $listener.OwningProcess).Path -ne $exe) {throw '端口被其他程序占用'}
    $admin=Import-Clixml -LiteralPath "$base\key.xml"
    $payload=@{username='admin';password=$admin.GetNetworkCredential().Password}|ConvertTo-Json
    $login=Invoke-RestMethod "$homeUrl/api/auth/login" -Method Post -Body $payload -ContentType application/json -MaximumRedirection 0 -TimeoutSec 10
    if ($login.code -ne 200) {throw '本机管理员登录失败'}
    return @{Authorization=$login.data.token}
}
function Read-CloudMounts {
    $script:headers=Connect-LocalGateway
    $r=Invoke-RestMethod "$homeUrl/api/admin/storage/list" -Headers $script:headers -MaximumRedirection 0 -TimeoutSec 10
    if($r.code -ne 200){throw '无法取得挂载列表'}
    $script:mounts=@($r.data.content | Where-Object { $_.mount_path -and !$_.disabled })
    $list.Items.Clear()
    foreach($m in $script:mounts){
        $state=if($m.status -eq 'work'){'可用'}else{'需检查授权'}
        [void]$list.Items.Add("$($m.mount_path)    ·    $($m.driver)    ·    $state")
    }
    if($list.Items.Count){$list.SelectedIndex=0}
    $status.Text="已连接 $homeUrl   ·   共 $($list.Items.Count) 个挂载"
}
function Get-CloudReader($mount) {
    if($mount.mount_path -eq '/百度音乐'){return Import-Clixml -LiteralPath "$base\reader.xml"}
    $id=[int]$mount.id
    $file="$base\reader-$id.xml"
    if(Test-Path -LiteralPath $file){return Import-Clixml -LiteralPath $file}
    $reader=[pscredential]::new("music$id",(ConvertTo-SecureString ([guid]::NewGuid().ToString('N')) -AsPlainText -Force))
    $payload=@{username=$reader.UserName;password=$reader.GetNetworkCredential().Password;role=0;permission=256;base_path=$mount.mount_path;disabled=$false}|ConvertTo-Json
    $r=Invoke-RestMethod "$homeUrl/api/admin/user/create" -Method Post -Headers (Connect-LocalGateway) -Body ([Text.Encoding]::UTF8.GetBytes($payload)) -ContentType 'application/json; charset=utf-8' -MaximumRedirection 0
    if($r.code -ne 200){throw '只读账号创建失败'}
    $reader|Export-Clixml -LiteralPath $file
    return $reader
}
[Windows.Forms.Application]::EnableVisualStyles()
$f=New-Object Windows.Forms.Form
$f.Text='听见云  ·  网盘配置'
$f.ClientSize='650,470'
$f.FormBorderStyle='FixedDialog'
$f.MaximizeBox=$false
$f.StartPosition='CenterScreen'
$f.BackColor=[Drawing.Color]::White
$f.Font=New-Object Drawing.Font('Microsoft YaHei UI',10)
function Add-Field($type,$x,$y,$w,$h,$text){
    $c=New-Object "Windows.Forms.$type"
    $c.SetBounds($x,$y,$w,$h)
    $c.Text=$text
    $f.Controls.Add($c)
    return $c
}
$status=Add-Field Label 24 16 605 28 '连接本机服务中…'
$manage=Add-Field Button 24 51 182 38 '打开 OpenList 后台'
$showAdmin=Add-Field Button 218 51 184 38 '查看本机管理员口令'
$refresh=Add-Field Button 414 51 210 38 '刷新挂载列表'
$tip=Add-Field Label 24 104 605 50 '添加网盘请进入后台「管理 → 存储 → 添加」，根目录选音乐文件夹。保存后刷新列表，选择挂载，再查看只读连接。'
$list=Add-Field ListBox 24 157 600 110 ''
$readerBtn=Add-Field Button 24 273 225 38 '创建或查看只读连接'
$hide=Add-Field Button 261 273 155 38 '隐藏连接信息'
$info=Add-Field TextBox 24 322 600 116 ''
$info.Multiline=$true
$info.Height=116
$info.ReadOnly=$true
$info.Text='百度网盘已配置，无需再次添加。其他网盘请选择 WebDAV，账号根目录已对应挂载，音乐目录留空。'
$manage.Add_Click({Start-Process "$homeUrl/@manage/storage"})
$hide.Add_Click({$info.Clear()})
$list.Add_SelectedIndexChanged({$info.Clear()})
$showAdmin.Add_Click({try{
    $admin=Import-Clixml -LiteralPath "$base\key.xml"
    $info.Text="仅供本机 OpenList 网页登录，请勿填入播放器或分享。`r`n账号  admin`r`n口令  "+$admin.GetNetworkCredential().Password
}catch{$info.Text='无法读取本机管理凭证。'}})
$readerBtn.Add_Click({try{
    if($list.SelectedIndex -lt 0){return}
    $m=$script:mounts[$list.SelectedIndex]
    if($m.status -ne 'work'){$info.Text='请先在管理后台修复挂载。';return}
    $user=Get-CloudReader $m
    $info.Text="听见云 → 网盘音乐 → 添加 → WebDAV   名称填 $($m.mount_path)`r`n地址  $homeUrl/dav   音乐目录留空`r`n账号  $($user.UserName)`r`n口令  "+$user.GetNetworkCredential().Password
}catch{$info.Text='创建或读取只读账号失败，请检查后台用户管理和挂载。'}})
$refresh.Add_Click({try{Read-CloudMounts}catch{$status.Text='连接失败，请检查本机配置和 19545 端口。'}})
if($Check){Read-CloudMounts; $status.Text; $f.Dispose();return}
$f.Add_Shown({$refresh.PerformClick()})
[void]$f.ShowDialog()

