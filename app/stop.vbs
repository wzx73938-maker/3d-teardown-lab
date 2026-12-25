' 3D Teardown Lab - stop the background server (ASCII only)
Option Explicit
Dim fso, appDir, portFile, port, h
Set fso = CreateObject("Scripting.FileSystemObject")
appDir = fso.GetParentFolderName(WScript.ScriptFullName)
portFile = appDir & "\.runtime\port.txt"
port = "17800"
On Error Resume Next
If fso.FileExists(portFile) Then
  Dim f, v
  Set f = fso.OpenTextFile(portFile, 1)
  v = Trim(f.ReadAll())
  f.Close
  If IsNumeric(v) Then port = v
End If
Set h = CreateObject("WinHttp.WinHttpRequest.5.1")
If Not h Is Nothing Then
  h.SetTimeouts 250, 250, 250, 800
  h.Open "GET", "http://127.0.0.1:" & port & "/api/shutdown", False
  h.Send
End If
On Error Goto 0
