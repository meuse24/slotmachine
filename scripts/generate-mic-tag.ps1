# Offline original M24 tag. Requires the Windows desktop English voice.
Add-Type -AssemblyName System.Speech
$tagVoice = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
    $tagVoice.SelectVoice('Microsoft David Desktop')
    $tagVoice.Rate = -1
    $tagFormat = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(22050, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
    $tagVoice.SetOutputToWaveFile((Join-Path $PSScriptRoot '../assets/m24-mic-drop.wav'), $tagFormat)
    $tagVoice.Speak('M twenty four. Run this block!')
} finally { $tagVoice.Dispose() }
