<#
.SYNOPSIS
  NSG-Inventory.ps1 (v2.0.0) - Quet cau hinh phan cung toan dien cho NSG IT Asset Management
.DESCRIPTION
  Thu thap CPU, Mainboard, RAM, GPU, Storage, Network, Windows, Monitor, Peripherals, Laptop Battery.
  Giu nguyen cac truong JSON cu de tuong thich Firebase, dong thoi bo sung du lieu chi tiet.
#>

$ErrorActionPreference = "SilentlyContinue"
$AgentVersion = "2.0.0"

function Clean-Str([object]$val) {
    if ($null -eq $val) { return $null }
    $s = ($val.ToString() -replace "`0", "").Trim()
    if ([string]::IsNullOrWhiteSpace($s)) { return $null }
    return $s
}

function Decode-WmiChars([uint16[]]$arr) {
    if ($null -eq $arr) { return $null }
    $chars = $arr | Where-Object { $_ -ne 0 } | ForEach-Object { [char]$_ }
    return Clean-Str ($chars -join "")
}

Write-Host "==================================================" -ForegroundColor Cyan
Write-Host "  NSG INVENTORY AGENT v$AgentVersion - QUET CAU HINH PC" -ForegroundColor Cyan
Write-Host "==================================================" -ForegroundColor Cyan

# 1. SYSTEM & BIOS
$cs = Get-CimInstance Win32_ComputerSystem
$bios = Get-CimInstance Win32_BIOS
$os = Get-CimInstance Win32_OperatingSystem
$board = Get-CimInstance Win32_BaseBoard

# 2. CPU
$cpus = @(Get-CimInstance Win32_Processor)
$cpuList = @($cpus | ForEach-Object {
    [ordered]@{
        manufacturer = Clean-Str $_.Manufacturer
        model        = Clean-Str $_.Name
        cores        = $_.NumberOfCores
        threads      = $_.NumberOfLogicalProcessors
        baseClockMHz = $_.CurrentClockSpeed
        maxClockMHz  = $_.MaxClockSpeed
        socket       = Clean-Str $_.SocketDesignation
    }
})
$primaryCpu = if ($cpuList.Count -gt 0) { $cpuList[0].model } else { $null }

# 3. MAINBOARD
$biosDate = if ($bios.ReleaseDate) { $bios.ReleaseDate.ToString("yyyy-MM-dd") } else { $null }
$mainboardDetails = [ordered]@{
    manufacturer = Clean-Str $board.Manufacturer
    model        = Clean-Str $board.Product
    serialNumber = Clean-Str $board.SerialNumber
    biosVersion  = Clean-Str $bios.SMBIOSBIOSVersion
    biosDate     = $biosDate
}
$primaryBoard = Clean-Str "$($mainboardDetails.manufacturer) $($mainboardDetails.model)"

# 4. RAM
$ramModules = @(Get-CimInstance Win32_PhysicalMemory)
$totalRamBytes = ($ramModules | Measure-Object -Property Capacity -Sum).Sum
$totalRamGB = if ($totalRamBytes) { [math]::Round($totalRamBytes / 1GB, 0) } else { 0 }

$smbiosTypeMap = @{
    24 = "DDR3"; 26 = "DDR4"; 34 = "DDR5"
}
$ramItems = @($ramModules | ForEach-Object {
    $tCode = [int]$_.SMBIOSMemoryType
    $ddr = if ($smbiosTypeMap.ContainsKey($tCode)) { $smbiosTypeMap[$tCode] } else { "Unknown" }
    [ordered]@{
        manufacturer    = Clean-Str $_.Manufacturer
        partNumber      = Clean-Str $_.PartNumber
        capacityGB      = if ($_.Capacity) { [math]::Round($_.Capacity / 1GB, 2) } else { $null }
        type            = $ddr
        speedMHz        = $_.Speed
        configuredMHz   = $_.ConfiguredClockSpeed
        slot            = Clean-Str $_.DeviceLocator
    }
})
$primaryRamType = ($ramItems | Where-Object { $_.type -ne "Unknown" } | Select-Object -First 1).type

# 5. GPU
$gpus = @(Get-CimInstance Win32_VideoController | Where-Object { $_.Name -notmatch "Microsoft Basic" })
$gpuList = @($gpus | ForEach-Object {
    $name = Clean-Str $_.Name
    $vramGB = if ($_.AdapterRAM -and $_.AdapterRAM -gt 0) { [math]::Round($_.AdapterRAM / 1GB, 2) } else { $null }
    $isDedicated = ($name -match "NVIDIA|GeForce|RTX|GTX|Quadro|Radeon RX|Arc ")
    [ordered]@{
        manufacturer  = Clean-Str $_.AdapterCompatibility
        model         = $name
        vramGB        = $vramGB
        driverVersion = Clean-Str $_.DriverVersion
        type          = if ($isDedicated) { "Dedicated" } else { "Integrated" }
    }
})
$primaryGpu = ($gpuList | ForEach-Object { $_.model }) -join ", "

# 6. STORAGE (Physical + Partitions)
$disks = @(Get-CimInstance Win32_DiskDrive)
$physicalDisks = @($disks | ForEach-Object {
    $media = Clean-Str $_.MediaType
    $iface = Clean-Str $_.InterfaceType
    $busType = if ($_.Model -match "NVMe" -or $iface -eq "NVMe") { "NVMe" }
               elseif ($media -match "SSD" -or $_.Model -match "SSD") { "SSD" }
               elseif ($media -match "Fixed") { "HDD/SSD" }
               else { "Unknown" }
    [ordered]@{
        model      = Clean-Str $_.Model
        serial     = Clean-Str $_.SerialNumber
        interface  = $iface
        type       = $busType
        capacityGB = if ($_.Size) { [math]::Round($_.Size / 1GB, 2) } else { $null }
    }
})
$volumes = @(Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3" | ForEach-Object {
    $total = if ($_.Size) { [math]::Round($_.Size / 1GB, 2) } else { 0 }
    $free = if ($_.FreeSpace) { [math]::Round($_.FreeSpace / 1GB, 2) } else { 0 }
    [ordered]@{
        drive     = Clean-Str $_.DeviceID
        label     = Clean-Str $_.VolumeName
        totalGB   = $total
        usedGB    = [math]::Round($total - $free, 2)
        freeGB    = $free
    }
})
$diskSummary = ($physicalDisks | ForEach-Object { "$($_.model) ($($_.capacityGB) GB)" }) -join " | "

# 7. NETWORK
$adapters = @(Get-CimInstance Win32_NetworkAdapter | Where-Object { $_.PhysicalAdapter -eq $true })
$netConfigs = @(Get-CimInstance Win32_NetworkAdapterConfiguration | Where-Object { $_.IPEnabled -eq $true })
$lanMac = $null; $wifiMac = $null; $primaryIp = $null; $primaryMac = $null
$netList = @($adapters | ForEach-Object {
    $idx = $_.DeviceID
    $cfg = $netConfigs | Where-Object { $_.Index -eq $idx } | Select-Object -First 1
    $ip = if ($cfg) { ($cfg.IPAddress | Where-Object { $_ -match "^\d+\.\d+\.\d+\.\d+$" } | Select-Object -First 1) } else { $null }
    $mac = Clean-Str $_.MACAddress
    $isWifi = ($_.Name -match "Wi-Fi|Wireless|WLAN|802\.11")
    if ($isWifi -and $mac -and -not $wifiMac) { $wifiMac = $mac }
    if (-not $isWifi -and $mac -and -not $lanMac) { $lanMac = $mac }
    if ($ip -and -not $primaryIp) { $primaryIp = $ip; $primaryMac = $mac }
    [ordered]@{
        name       = Clean-Str $_.Name
        type       = if ($isWifi) { "Wi-Fi" } else { "LAN" }
        macAddress = $mac
        ipv4       = $ip
        speedMbps  = if ($_.Speed -and $_.Speed -gt 0) { [math]::Round($_.Speed / 1MB, 0) } else { $null }
        connected  = ($_.NetConnectionStatus -eq 2)
    }
})

# 8. WINDOWS
$installDate = if ($os.InstallDate) { $os.InstallDate.ToString("yyyy-MM-dd") } else { $null }
$license = Get-CimInstance SoftwareLicensingProduct -Filter "ApplicationID='55c92734-d682-4d71-983e-d6ec3f16059f' AND PartialProductKey IS NOT NULL" | Select-Object -First 1
$licStatus = if ($license) {
    switch ([int]$license.LicenseStatus) {
        1 { "Licensed" }
        2 { "OOBGrace" }
        3 { "OOTGrace" }
        5 { "Notification" }
        default { "Unknown" }
    }
} else { "Unknown" }

$windowsDetails = [ordered]@{
    name           = Clean-Str $os.Caption
    version        = Clean-Str $os.Version
    buildNumber    = Clean-Str $os.BuildNumber
    architecture   = Clean-Str $os.OSArchitecture
    installDate    = $installDate
    licenseStatus  = $licStatus
}

# 9. MONITORS
$wmiMonitors = @(Get-CimInstance -Namespace root\wmi -ClassName WmiMonitorID)
$monitorList = @($wmiMonitors | ForEach-Object {
    [ordered]@{
        manufacturer = Decode-WmiChars $_.ManufacturerName
        model        = Decode-WmiChars $_.UserFriendlyName
        serial       = Decode-WmiChars $_.SerialNumberID
    }
})
$primaryMonitors = ($monitorList | ForEach-Object { $_.model } | Where-Object { $_ }) -join ", "

# 10. PERIPHERALS
$printers = @(Get-CimInstance Win32_Printer | Where-Object { $_.Name -notmatch "Microsoft Print to PDF|OneNote|Fax|XPS" } | ForEach-Object { Clean-Str $_.Name })
$keyboards = @(Get-CimInstance Win32_Keyboard | ForEach-Object { Clean-Str $_.Description })
$mice = @(Get-CimInstance Win32_PointingDevice | ForEach-Object { Clean-Str $_.Description })

# 11. LAPTOP BATTERY
$battery = Get-CimInstance Win32_Battery | Select-Object -First 1
$batteryStatic = Get-CimInstance -Namespace root\wmi -ClassName BatteryStaticData | Select-Object -First 1
$batteryFull = Get-CimInstance -Namespace root\wmi -ClassName BatteryFullChargedCapacity | Select-Object -First 1
$batteryDetails = if ($battery) {
    $design = if ($batteryStatic.DesignedCapacity) { $batteryStatic.DesignedCapacity } else { $null }
    $full = if ($batteryFull.FullChargedCapacity) { $batteryFull.FullChargedCapacity } else { $null }
    $wear = if ($design -and $full -and $design -gt 0) { [math]::Round((1 - ($full / $design)) * 100, 1) } else { $null }
    [ordered]@{
        present            = $true
        chargePercent      = $battery.EstimatedChargeRemaining
        designedCapacity   = $design
        fullChargedCapacity = $full
        wearPercent        = $wear
    }
} else { $null }

$result = [ordered]@{
    # Legacy / Firebase-compatible top-level fields
    agentVersion     = $AgentVersion
    scannedAt        = (Get-Date).ToString("yyyy-MM-ddTHH:mm:ssK")
    hostname         = Clean-Str $env:COMPUTERNAME
    serialNumber     = Clean-Str $bios.SerialNumber
    manufacturer     = Clean-Str $cs.Manufacturer
    model            = Clean-Str $cs.Model
    cpu              = $primaryCpu
    ramCapacity      = "$totalRamGB GB"
    ramType          = $primaryRamType
    ramModules       = $ramItems.Count
    motherboard      = $primaryBoard
    gpu              = $primaryGpu
    storageCapacity  = $diskSummary
    ipAddress        = $primaryIp
    macAddress       = $primaryMac
    operatingSystem  = Clean-Str "$($windowsDetails.name) ($($windowsDetails.architecture))"
    monitorInfo      = $primaryMonitors
    # Detailed v2.0.0 sections
    cpuDetails       = $cpuList
    mainboardDetails = $mainboardDetails
    ramDetails       = $ramItems
    gpuDetails       = $gpuList
    storageDetails   = [ordered]@{ physicalDisks = $physicalDisks; volumes = $volumes }
    networkDetails   = [ordered]@{ lanMac = $lanMac; wifiMac = $wifiMac; adapters = $netList }
    windowsDetails   = $windowsDetails
    monitorDetails   = $monitorList
    peripherals      = [ordered]@{ printers = $printers; keyboards = $keyboards; mice = $mice }
    laptopBattery    = $batteryDetails
}

$outDir = Get-Location
$outJson = Join-Path $outDir "NSG-Inventory-$($env:COMPUTERNAME).json"
$outTxt = Join-Path $outDir "NSG-Inventory-$($env:COMPUTERNAME).txt"

# Compare with previous scan if exists
if (Test-Path $outJson) {
    try {
        $prev = Get-Content $outJson -Raw -Encoding UTF8 | ConvertFrom-Json
        $diffs = @()
        foreach ($k in @("cpu", "ramCapacity", "motherboard", "gpu", "storageCapacity", "monitorInfo")) {
            if ($prev.$k -ne $result[$k]) {
                $diffs += "$k : '$($prev.$k)' -> '$($result[$k])'"
            }
        }
        if ($diffs.Count -gt 0) {
            Write-Host "PHAT HIEN THAY DOI SO VOI LAN QUET TRUOC:" -ForegroundColor Red
            $diffs | ForEach-Object { Write-Host "  - $_" -ForegroundColor Yellow }
        }
    } catch {}
}

$jsonText = $result | ConvertTo-Json -Depth 6
# Validate JSON
$null = $jsonText | ConvertFrom-Json
$jsonText | Out-File -FilePath $outJson -Encoding UTF8

$txtLines = @(
    "=== CAU HINH MAY TINH: $($result.hostname) (Agent v$AgentVersion) ===",
    "Thoi gian quet : $($result.scannedAt)",
    "Hang / Model   : $($result.manufacturer) $($result.model)",
    "Serial Number  : $($result.serialNumber)",
    "CPU            : $($result.cpu)",
    "Mainboard      : $($result.motherboard) (BIOS: $($mainboardDetails.biosVersion))",
    "RAM            : $($result.ramCapacity) ($($result.ramType), $($result.ramModules) thanh)",
    "O cung         : $($result.storageCapacity)",
    "Card man hinh  : $($result.gpu)",
    "Man hinh       : $($result.monitorInfo)",
    "He dieu hanh   : $($result.operatingSystem) [Build $($windowsDetails.buildNumber) - $($windowsDetails.licenseStatus)]",
    "Dia chi IP     : $($result.ipAddress)",
    "LAN MAC        : $lanMac",
    "Wi-Fi MAC      : $wifiMac"
)
$txtLines | Out-File -FilePath $outTxt -Encoding UTF8

Write-Host "HOAN TAT! Da xuat file:" -ForegroundColor Green
Write-Host "  JSON: $outJson" -ForegroundColor Yellow
Write-Host "  TXT : $outTxt" -ForegroundColor Yellow
