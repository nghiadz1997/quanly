@echo off
pushd "%~dp0"
chcp 65001 >nul
title NSG IT Asset - Quet cau hinh may tinh tu dong
echo ==================================================
echo   NSG IT ASSET - QUET CAU HINH MAY TINH TU DONG
echo ==================================================
echo.
echo Dang thu thap thong tin phan cung, vui long cho...
echo.

powershell -NoProfile -ExecutionPolicy Bypass -Command "& { $cs = Get-CimInstance Win32_ComputerSystem; $bios = Get-CimInstance Win32_BIOS; $os = Get-CimInstance Win32_OperatingSystem; $board = Get-CimInstance Win32_BaseBoard; $cpu = Get-CimInstance Win32_Processor | Select-Object -First 1; $ram = Get-CimInstance Win32_PhysicalMemory; $ramGB = [math]::Round((($ram | Measure-Object -Property Capacity -Sum).Sum) / 1GB, 0); $gpus = Get-CimInstance Win32_VideoController | Where-Object { $_.Name -notmatch 'Microsoft Basic' }; $gpuNames = ($gpus | Select-Object -ExpandProperty Name) -join ', '; $disks = Get-CimInstance Win32_DiskDrive; $diskStr = ($disks | ForEach-Object { \"$($_.Model) ($([math]::Round($_.Size / 1GB, 0)) GB)\" }) -join ' | '; $net = Get-CimInstance Win32_NetworkAdapterConfiguration | Where-Object { $_.IPEnabled -eq $true } | Select-Object -First 1; $ip = ($net.IPAddress | Where-Object { $_ -match '^\d+\.\d+\.\d+\.\d+$' } | Select-Object -First 1); $monitors = Get-CimInstance -Namespace root\wmi -ClassName WmiMonitorID -ErrorAction SilentlyContinue; $monStr = ($monitors | ForEach-Object { $n = (($_.UserFriendlyName | Where-Object { $_ -ne 0 } | ForEach-Object { [char]$_ }) -join ''); if ($n) { $n.Trim() } }) -join ', '; $res = [ordered]@{ scannedAt = (Get-Date).ToString('yyyy-MM-ddTHH:mm:ssK'); hostname = $env:COMPUTERNAME; serialNumber = if ($bios.SerialNumber) { $bios.SerialNumber.Trim() } else { '' }; manufacturer = if ($cs.Manufacturer) { $cs.Manufacturer.Trim() } else { '' }; model = if ($cs.Model) { $cs.Model.Trim() } else { '' }; cpu = if ($cpu.Name) { $cpu.Name.Trim() } else { '' }; ramCapacity = \"$ramGB GB\"; ramModules = ($ram | Measure-Object).Count; motherboard = \"$($board.Manufacturer) $($board.Product)\".Trim(); gpu = $gpuNames; storageCapacity = $diskStr; ipAddress = $ip; macAddress = $net.MACAddress; operatingSystem = \"$($os.Caption) ($($os.OSArchitecture))\".Trim(); monitorInfo = $monStr }; $out = Join-Path (Get-Location) \"NSG-Inventory-$($env:COMPUTERNAME).json\"; $res | ConvertTo-Json -Depth 3 | Out-File -FilePath $out -Encoding UTF8; Write-Host 'HOAN TAT! Da xuat file:' -ForegroundColor Green; Write-Host $out -ForegroundColor Yellow }"

echo.
echo Ban co the dong cua so nay va tai file .json len web quan ly.
pause
