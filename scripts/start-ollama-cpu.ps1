# Ollama только на CPU (обход ошибки CUDA на GTX 1060 / старых драйверах)
Get-Process ollama*, "ollama app" -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep 2

$env:OLLAMA_LLM_LIBRARY = "cpu_avx2"
$env:OLLAMA_LLM_LIBRARY = "cpu_avx2"
$env:OLLAMA_NUM_GPU = "0"
$env:OLLAMA_HOST = "127.0.0.1:11434"

Write-Host "Starting Ollama (CPU only, OLLAMA_LLM_LIBRARY=cpu_avx2)..."
ollama serve
