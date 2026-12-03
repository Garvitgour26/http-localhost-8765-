param(
    [int]$Port = 8765
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

Add-Type -AssemblyName System.Net.Http

$Listener = New-Object System.Net.HttpListener
$Prefix = "http://localhost:$Port/"
$Listener.Prefixes.Add($Prefix)

try {
    $Listener.Start()
} catch {
    Write-Host "Failed to start listener on $Prefix : $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

Write-Host "Topper (My Study. My Rules.) running at $Prefix" -ForegroundColor Green
Write-Host "Root: $Root"
Write-Host "Press Ctrl+C to stop."

$MimeTypes = @{
    ".html" = "text/html; charset=utf-8"
    ".js"   = "application/javascript; charset=utf-8"
    ".mjs"  = "application/javascript; charset=utf-8"
    ".css"  = "text/css; charset=utf-8"
    ".json" = "application/json; charset=utf-8"
    ".svg"  = "image/svg+xml"
    ".png"  = "image/png"
    ".jpg"  = "image/jpeg"
    ".webp" = "image/webp"
    ".ico"  = "image/x-icon"
}

function Send-Json($Response, $Data, [int]$StatusCode = 200) {
    $Json = $Data | ConvertTo-Json -Depth 10 -Compress
    $Bytes = [System.Text.Encoding]::UTF8.GetBytes($Json)
    $Response.StatusCode = $StatusCode
    $Response.ContentType = "application/json; charset=utf-8"
    $Response.AddHeader("Access-Control-Allow-Origin", "*")
    $Response.ContentLength64 = $Bytes.Length
    $Response.OutputStream.Write($Bytes, 0, $Bytes.Length)
    $Response.Close()
}

function Fetch-OfficialPage([string]$Url, [string]$SourceName) {
    try {
        [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 -bor [Net.SecurityProtocolType]::Tls13
        $Handler = New-Object System.Net.Http.HttpClientHandler
        $Handler.AllowAutoRedirect = $true
        $Client = New-Object System.Net.Http.HttpClient($Handler)
        $Client.Timeout = [TimeSpan]::FromSeconds(12)
        $Client.DefaultRequestHeaders.Add("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) RBSE-Study-Planner/1.0")
        $Resp = $Client.GetAsync($Url).GetAwaiter().GetResult()
        $Html = $Resp.Content.ReadAsStringAsync().GetAwaiter().GetResult()
        $Status = [int]$Resp.StatusCode
        $Client.Dispose()

        if (-not $Resp.IsSuccessStatusCode) {
            return @{
                source = $SourceName
                url = $Url
                ok = $false
                error = "HTTP $Status"
                items = @()
            }
        }

        # Extract anchor tags with meaningful text (academic notices / syllabus / model papers)
        $Matches = [regex]::Matches($Html, '<a[^>]+href=["'']([^"'']+)["''][^>]*>(.*?)</a>', [System.Text.RegularExpressions.RegexOptions]::IgnoreCase -bor [System.Text.RegularExpressions.RegexOptions]::Singleline)
        $Items = @()
        $Seen = @{}
        $Keywords = '(?i)(class.?12|XII|senior secondary|syllabus|model paper|question|exam|board|practical|2026|2027|ncert|rational|deleted|time.?table|blue.?print|marking|sample|notice|curriculum|geography|political|drawing|hindi|english)'

        foreach ($m in $Matches) {
            $Href = $m.Groups[1].Value.Trim()
            $RawText = [regex]::Replace($m.Groups[2].Value, '<[^>]+>', ' ')
            $Text = [System.Net.WebUtility]::HtmlDecode($RawText)
            $Text = [regex]::Replace($Text, '\s+', ' ').Trim()

            if ($Text.Length -lt 12 -or $Text.Length -gt 220) { continue }
            if ($Href -match '^(javascript:|#|mailto:)') { continue }
            if ($Text -notmatch $Keywords) { continue }

            $FullUrl = $Href
            if ($Href -notmatch '^https?://') {
                $BaseUri = [Uri]$Url
                $FullUrl = (New-Object Uri($BaseUri, $Href)).AbsoluteUri
            }

            $Key = "$Text|$FullUrl"
            if ($Seen.ContainsKey($Key)) { continue }
            $Seen[$Key] = $true

            $Items += @{
                title = $Text
                url = $FullUrl
                source = $SourceName
            }
            if ($Items.Count -ge 15) { break }
        }

        return @{
            source = $SourceName
            url = $Url
            ok = $true
            status = $Status
            checkedAt = (Get-Date).ToString("o")
            items = $Items
        }
    } catch {
        return @{
            source = $SourceName
            url = $Url
            ok = $false
            error = $_.Exception.Message
            checkedAt = (Get-Date).ToString("o")
            items = @()
        }
    }
}

while ($Listener.IsListening) {
    try {
        $Context = $Listener.GetContext()
        $Request = $Context.Request
        $Response = $Context.Response
        $Path = $Request.Url.AbsolutePath

        if ($Path -eq "/api/health") {
            Send-Json $Response @{ ok = $true; server = "topper-ps"; time = (Get-Date).ToString("o") }
            continue
        }

        if ($Path -eq "/api/config") {
            $FbCfg = $null
            if ($env:FIREBASE_WEB_CONFIG) {
                try { $FbCfg = $env:FIREBASE_WEB_CONFIG | ConvertFrom-Json } catch { $FbCfg = $null }
            }
            Send-Json $Response @{
                ok = $true
                firebaseConfig = $FbCfg
                hasServerAI = [bool]$env:GEMINI_API_KEY
                hasCloudDatabase = [bool]($FbCfg -and $FbCfg.apiKey -and $FbCfg.projectId)
            }
            continue
        }

        if ($Path -eq "/api/ai" -and $Request.HttpMethod -eq "POST") {
            if (-not $env:GEMINI_API_KEY) {
                Send-Json $Response @{ error = "Server AI service is not configured yet (GEMINI_API_KEY missing)." } 503
                continue
            }
            try {
                $Reader = New-Object System.IO.StreamReader($Request.InputStream, [System.Text.Encoding]::UTF8)
                $RawBody = $Reader.ReadToEnd()
                $Payload = $RawBody | ConvertFrom-Json
                $Model = if ($Payload.model) { $Payload.model } else { "gemini-2.5-flash" }
                $BodyJson = $Payload.body | ConvertTo-Json -Depth 20 -Compress
                $GemUrl = "https://generativelanguage.googleapis.com/v1beta/models/${Model}:generateContent?key=$($env:GEMINI_API_KEY)"
                [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 -bor [Net.SecurityProtocolType]::Tls13
                $Client = New-Object System.Net.Http.HttpClient
                $Client.Timeout = [TimeSpan]::FromSeconds(45)
                $Content = New-Object System.Net.Http.StringContent($BodyJson, [System.Text.Encoding]::UTF8, "application/json")
                $Up = $Client.PostAsync($GemUrl, $Content).GetAwaiter().GetResult()
                $UpStr = $Up.Content.ReadAsStringAsync().GetAwaiter().GetResult()
                $Status = [int]$Up.StatusCode
                $Client.Dispose()
                $Bytes = [System.Text.Encoding]::UTF8.GetBytes($UpStr)
                $Response.StatusCode = $Status
                $Response.ContentType = "application/json; charset=utf-8"
                $Response.ContentLength64 = $Bytes.Length
                $Response.OutputStream.Write($Bytes, 0, $Bytes.Length)
                $Response.Close()
            } catch {
                Send-Json $Response @{ error = $_.Exception.Message } 500
            }
            continue
        }

        if ($Path -eq "/api/syllabus") {
            if ($Request.HttpMethod -eq "GET") {
                $Rbse = Fetch-OfficialPage "https://rajeduboard.rajasthan.gov.in/" "RBSE Official Portal"
                $Ncert = Fetch-OfficialPage "https://ncert.nic.in/syllabus.php" "NCERT Official Portal"
                $NcertTextbooks = Fetch-OfficialPage "https://ncert.nic.in/textbook.php" "NCERT Textbooks Portal"
                Send-Json $Response @{
                    checkedAt = (Get-Date).ToString("o")
                    sources = @($Rbse, $Ncert, $NcertTextbooks)
                }
                continue
            }
            $Reader = New-Object System.IO.StreamReader($Request.InputStream, [System.Text.Encoding]::UTF8)
            $RawBody = $Reader.ReadToEnd()
            $ReqData = $RawBody | ConvertFrom-Json
            $SubjName = $ReqData.subjectName
            $Sess = if ($ReqData.session) { $ReqData.session } else { "2026–2027" }
            if (-not $env:GEMINI_API_KEY) {
                Send-Json $Response @{
                    officialSubjectName = $SubjName
                    verificationStatus = "Verification Pending"
                    officialSourceUrl = "https://rajeduboard.rajasthan.gov.in/"
                    ncertReferenceUrl = "https://ncert.nic.in/syllabus.php"
                    session = $Sess
                    examPattern = ""
                    practicalSyllabus = ""
                    deletedChapters = @()
                    books = @()
                }
                continue
            }
            Send-Json $Response @{
                officialSubjectName = $SubjName
                verificationStatus = "Verification Pending"
                officialSourceUrl = "https://rajeduboard.rajasthan.gov.in/"
                ncertReferenceUrl = "https://ncert.nic.in/syllabus.php"
                session = $Sess
                examPattern = ""
                practicalSyllabus = ""
                deletedChapters = @()
                books = @()
            }
            continue
        }

        if ($Path -eq "/api/official-check") {
            $Rbse = Fetch-OfficialPage "https://rajeduboard.rajasthan.gov.in/" "RBSE Official Portal"
            $Ncert = Fetch-OfficialPage "https://ncert.nic.in/syllabus.php" "NCERT Official Portal"
            $NcertTextbooks = Fetch-OfficialPage "https://ncert.nic.in/textbook.php" "NCERT Textbooks Portal"
            Send-Json $Response @{
                checkedAt = (Get-Date).ToString("o")
                sources = @($Rbse, $Ncert, $NcertTextbooks)
            }
            continue
        }

        if ($Path -eq "/api/official-syllabus") {
            $Query = $Request.Url.Query
            $RbseHome = Fetch-OfficialPage "https://rajeduboard.rajasthan.gov.in/" "RBSE Official Portal"
            $NcertSyl = Fetch-OfficialPage "https://ncert.nic.in/syllabus.php" "NCERT Syllabus Portal"
            $NcertBooks = Fetch-OfficialPage "https://ncert.nic.in/textbook.php" "NCERT Textbooks Portal"
            Send-Json $Response @{
                checkedAt = (Get-Date).ToString("o")
                query = $Query
                rbsePortalUrl = "https://rajeduboard.rajasthan.gov.in/"
                ncertPortalUrl = "https://ncert.nic.in/syllabus.php"
                sources = @($RbseHome, $NcertSyl, $NcertBooks)
            }
            continue
        }

        if ($Path -eq "/") { $Path = "/index.html" }
        $RelPath = $Path.TrimStart('/').Replace('/', [IO.Path]::DirectorySeparatorChar)
        $FullPath = [IO.Path]::GetFullPath((Join-Path $Root $RelPath))

        # Prevent path traversal outside Root
        if (-not $FullPath.StartsWith($Root, [StringComparison]::OrdinalIgnoreCase)) {
            $Response.StatusCode = 403
            $Response.Close()
            continue
        }

        if (-not (Test-Path $FullPath -PathType Leaf)) {
            $Response.StatusCode = 404
            $Bytes = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
            $Response.OutputStream.Write($Bytes, 0, $Bytes.Length)
            $Response.Close()
            continue
        }

        $Ext = [IO.Path]::GetExtension($FullPath).ToLowerInvariant()
        $ContentType = if ($MimeTypes.ContainsKey($Ext)) { $MimeTypes[$Ext] } else { "application/octet-stream" }
        $Bytes = [System.IO.File]::ReadAllBytes($FullPath)
        $Response.StatusCode = 200
        $Response.ContentType = $ContentType
        $Response.AddHeader("Cache-Control", "no-cache")
        $Response.ContentLength64 = $Bytes.Length
        $Response.OutputStream.Write($Bytes, 0, $Bytes.Length)
        $Response.Close()
    } catch {
        # Keep server alive on single request errors
        try { $Context.Response.Close() } catch {}
    }
}
