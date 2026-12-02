<#
.SYNOPSIS
  NSG-Inventory.ps1 - Quet cau hinh phan cung tu dong cho NSG IT Asset Management
.DESCRIPTION
  Thu thap CPU, RAM, Mainboard, GPU, O cung, IP, MAC, Windows, Man hinh va xuat ra file JSON.
#>

$ErrorActionPreference = "SilentlyContinue"

Write-Host "Dang quet cau hinh may tinh..." -ForegroundColor Cyan

# System & BIOS
$cs = Get-CimInstance Win32_ComputerSystem
$bios = Get-CimInstance Win32_BIOS
$os = Get-CimInstance Win32_OperatingSystem
$board = Get-CimInstance Win32_BaseBoard

# CPU
$cpu = Get-CimInstance Win32_Processor | Select-Object -First 1

# RAM
$ramModules = Get-CimInstance Win32_PhysicalMemory
$totalRamBytes = ($ramModules | Measure-Object -Property Capacity -Sum).Sum
$totalRamGB = [math]::Round($totalRamBytes / 1GB, 0)

# GPU
$gpus = Get-CimInstance Win32_VideoController | Where-Object { $_.Name -notmatch "Microsoft Basic" }
$gpuNames = ($gpus | Select-Object -ExpandProperty Name) -join ", "

# Storage
$disks = Get-CimInstance Win32_DiskDrive
$diskSummary = ($disks | ForEach-Object {
    $gb = [math]::Round($_.Size / 1GB, 0)
    "$($_.Model) ($gb GB)"
}) -join " | "

# Network (Active IPv4 & MAC)
$net = Get-CimInstance Win32_NetworkAdapterConfiguration | Where-Object { $_.IPEnabled -eq $true } | Select-Object -First 1
$ipAddress = ($net.IPAddress | Where-Object { $_ -match "^\d+\.\d+\.\d+\.\d+$" } | Select-Object -First 1)
$macAddress = $net.MACAddress

# Monitors
$monitors = Get-CimInstance -Namespace root\wmi -ClassName WmiMonitorID
$monitorNames = ($monitors | ForEach-Object {
    $name = ($_.UserFriendlyName | Where-Object { $_ -ne 0 } | ForEach-Object { [char]$_ }) -join ""
    if ($name) { $name.Trim() }
}) -join ", "

$result = [ordered]@{
    scannedAt       = (Get-Date).ToString("yyyy-MM-ddTHH:mm:ssK")
    hostname        = $env:COMPUTERNAME
    serialNumber    = if ($bios.SerialNumber) { $bios.SerialNumber.Trim() } else { "" }
    manufacturer    = if ($cs.Manufacturer) { $cs.Manufacturer.Trim() } else { "" }
    model           = if ($cs.Model) { $cs.Model.Trim() } else { "" }
    cpu             = if ($cpu.Name) { $cpu.Name.Trim() } else { "" }
    ramCapacity     = "$totalRamGB GB"
    ramModules      = ($ramModules | Measure-Object).Count
    motherboard     = "$($board.Manufacturer) $($board.Product)".Trim()
    gpu             = $gpuNames
    storageCapacity = $diskSummary
    ipAddress       = $ipAddress
    macAddress      = $macAddress
    operatingSystem = "$($os.Caption) ($($os.OSArchitecture))".Trim()
    monitorInfo     = $monitorNames
}

$outFile = Join-Path (Get-Location) "NSG-Inventory-$($env:COMPUTERNAME).json"
$result | ConvertTo-Json -Depth 3 | Out-File -FilePath $outFile -Encoding UTF8

Write-Host "Hoan tat! Da xuat file: $outFile" -ForegroundColor Green
Write-Host "Hay tai file JSON nay len he thong quan ly tai san de dong bo cau hinh." -ForegroundColor Yellow
