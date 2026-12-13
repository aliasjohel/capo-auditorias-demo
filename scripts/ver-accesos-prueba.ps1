# Consultar solo en la computadora del usuario; nunca imprimir credenciales.
param([switch]$CheckOnly, [switch]$CheckUI)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security
$accessFile = Join-Path $env:LOCALAPPDATA 'CAPO-Codex\acceptance-run.dpapi'
$encrypted = [IO.File]::ReadAllBytes($accessFile)
$bytes = [Security.Cryptography.ProtectedData]::Unprotect($encrypted, $null, [Security.Cryptography.DataProtectionScope]::CurrentUser)
try { $fixture = [Text.Encoding]::UTF8.GetString($bytes) | ConvertFrom-Json }
finally { [Array]::Clear($bytes, 0, $bytes.Length) }
$accounts = @($fixture.users | Where-Object { $_.label -in @('admin','auditor_a','direction') })
if ($accounts.Count -ne 3) { throw 'No se encontraron las tres cuentas de prueba esperadas.' }
foreach ($account in $accounts) {
    $expected = 'capo.acceptance.' + $fixture.run + '.' + $account.label + '@example.test'
    if ($account.email -ne $expected -or $account.password.Length -lt 24) { throw 'La identidad sintética no coincide.' }
}
if ($CheckOnly) {
    Write-Output 'DPAPI correcto: 3 cuentas sintéticas disponibles. No se muestran credenciales.'
    exit
}
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$window = New-Object Windows.Forms.Form
$window.Text = 'CAPO 2.0 · Accesos privados de prueba'
$window.Size = New-Object Drawing.Size(850, 370)
$window.StartPosition = 'CenterScreen'
$window.TopMost = $true
$window.FormBorderStyle = 'FixedDialog'
$window.MaximizeBox = $false
$info = New-Object Windows.Forms.Label
$info.Text = "Solo datos sintéticos. No publicar estas credenciales ni adjuntar capturas.`nAbrí la candidata en cada dispositivo y usá una cuenta distinta."
$info.SetBounds(18, 12, 800, 42)
$window.Controls.Add($info)
$roles = @{admin='Administrador'; auditor_a='Auditor'; direction='Dirección'}
$row = 0
foreach ($account in $accounts) {
    $y = 62 + 72 * $row
    $label = New-Object Windows.Forms.Label
    $label.Text = $roles[$account.label]
    $label.SetBounds(18, $y, 120, 24)
    $window.Controls.Add($label)
    $email = New-Object Windows.Forms.TextBox
    $email.Text = $account.email
    $email.ReadOnly = $true
    $email.SetBounds(140, $y, 480, 24)
    $window.Controls.Add($email)
    $password = New-Object Windows.Forms.TextBox
    $password.Text = $account.password
    $password.ReadOnly = $true
    $password.UseSystemPasswordChar = $true
    $password.SetBounds(140, ($y+27), 480, 24)
    $window.Controls.Add($password)
    foreach ($entry in @(@('Copiar correo',$email),@('Copiar contraseña',$password))) {
        $button = New-Object Windows.Forms.Button
        $button.Text = $entry[0]
        $button.Tag = $entry[1]
        $button.SetBounds(630, ($y + $(if ($entry[0] -eq 'Copiar correo') {0} else {27})), 170, 25)
        $button.Add_Click({ [Windows.Forms.Clipboard]::SetText($this.Tag.Text) })
        $window.Controls.Add($button)
    }
    $row++
}
$show = New-Object Windows.Forms.CheckBox
$show.Text = 'Mostrar contraseñas en esta ventana privada'
$show.SetBounds(140, 285, 500, 25)
$show.Add_CheckedChanged({
    foreach ($control in $window.Controls) {
        if ($control -is [Windows.Forms.TextBox] -and $control.Top -in @(89,161,233)) { $control.UseSystemPasswordChar = -not $this.Checked }
    }
})
$window.Controls.Add($show)
$window.Add_FormClosed({
    # Clear only a clipboard value that still matches one of these passwords.
    if ([Windows.Forms.Clipboard]::ContainsText()) {
        $currentClipboard = [Windows.Forms.Clipboard]::GetText()
        if ($accounts.password -contains $currentClipboard) { [Windows.Forms.Clipboard]::Clear() }
    }
})
if ($CheckUI) {
    $timer = New-Object Windows.Forms.Timer
    $timer.Interval = 500
    $timer.Add_Tick({ $timer.Stop(); $window.Close() })
    $timer.Start()
}
[void]$window.ShowDialog()
if ($CheckUI) { $timer.Dispose(); Write-Output 'Visor privado comprobado; no se imprimieron ni copiaron credenciales.' }
$window.Dispose()
$fixture = $null
$accounts = $null
