' 3D Teardown Lab - silent launcher (ASCII only, no console window)
Option Explicit

Dim sh, fso, scriptDir, appDir, rtDir, envFile, portFile, profileDir
Dim nodeExe, browserExe, port, url, cmd, i, p2, c, candidates, arg, dryRun

dryRun = False
For Each arg In WScript.Arguments
  If LCase(arg) = "/dry" Then dryRun = True
Next

Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
' Works from app\ itself AND from the copy placed in the project root.
If LCase(fso.GetFileName(scriptDir)) = "app" Then
  appDir = scriptDir
Else
  appDir = scriptDir & "\app"
End If
rtDir = appDir & "\.runtime"
If Not fso.FolderExists(rtDir) Then fso.CreateFolder rtDir
envFile = rtDir & "\env.ini"
portFile = rtDir & "\port.txt"
profileDir = rtDir & "\profile"

nodeExe = ReadIni(envFile, "node")
browserExe = ReadIni(envFile, "browser")
If nodeExe = "" Then nodeExe = "node"

If browserExe = "" Or Not fso.FileExists(browserExe) Then
  candidates = Array( _
    "C:\Program Files\Google\Chrome\Application\chrome.exe", _
    "C:\Program Files (x86)\Google\Chrome\Application\chrome.exe", _
    "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe", _
    "C:\Program Files\Microsoft\Edge\Application\msedge.exe")
  For Each c In candidates
    If fso.FileExists(c) Then
      browserExe = c
      Exit For
    End If
  Next
End If
If browserExe = "" Then
  MsgBox "Chrome / Edge not found. Please run app/tools/install.py again.", 16, "3D Teardown Lab"
  WScript.Quit 1
End If

port = ReadPort()
url = "http://127.0.0.1:" & port & "/app/shell.html"

' /dry: validate syntax, env paths and the health probe without launching windows
If dryRun Then
  WScript.Echo "node=" & nodeExe
  WScript.Echo "browser=" & browserExe
  WScript.Echo "port=" & port
  WScript.Echo "alive=" & Alive(port)
  WScript.Quit 0
End If

If Not Alive(port) Then
  If fso.FileExists(portFile) Then fso.DeleteFile portFile, True
  cmd = """" & nodeExe & """ """ & appDir & "\server.js"""
  sh.Run cmd, 0, False
  For i = 1 To 48
    WScript.Sleep 250
    p2 = ReadPort()
    If p2 <> port Then
      port = p2
      url = "http://127.0.0.1:" & port & "/app/shell.html"
    End If
    If Alive(port) Then Exit For
  Next
End If

If Not fso.FolderExists(profileDir) Then fso.CreateFolder profileDir

cmd = """" & browserExe & """ --app=" & url & _
      " --user-data-dir=""" & profileDir & """" & _
      " --window-size=1520,940 --window-position=60,40" & _
      " --no-first-run --no-default-browser-check --disable-background-networking"
sh.Run cmd, 1, False

Function ReadIni(path, key)
  On Error Resume Next
  Dim f, line, pos, k
  ReadIni = ""
  If Not fso.FileExists(path) Then Exit Function
  Set f = fso.OpenTextFile(path, 1)
  Do While Not f.AtEndOfStream
    line = Trim(f.ReadLine())
    pos = InStr(line, "=")
    If pos > 0 Then
      k = Trim(Left(line, pos - 1))
      If LCase(k) = LCase(key) Then
        ReadIni = Trim(Mid(line, pos + 1))
        Exit Do
      End If
    End If
  Loop
  f.Close
  On Error Goto 0
End Function

Function ReadPort()
  On Error Resume Next
  Dim f, v
  ReadPort = "17800"
  If fso.FileExists(portFile) Then
    Set f = fso.OpenTextFile(portFile, 1)
    v = Trim(f.ReadAll())
    f.Close
    If IsNumeric(v) Then ReadPort = v
  End If
  On Error Goto 0
End Function

Function Alive(p)
  On Error Resume Next
  Dim h, ok
  Alive = False
  Set h = CreateObject("WinHttp.WinHttpRequest.5.1")
  If h Is Nothing Then Set h = CreateObject("MSXML2.XMLHTTP")
  If h Is Nothing Then Exit Function
  h.SetTimeouts 250, 250, 250, 600
  h.Open "GET", "http://127.0.0.1:" & p & "/api/health", False
  h.Send
  ok = False
  If Err.Number = 0 Then
    If h.Status = 200 Then
      If InStr(h.ResponseText, "3d-teardown-lab") > 0 Then ok = True
    End If
  End If
  Alive = ok
  Set h = Nothing
  On Error Goto 0
End Function
