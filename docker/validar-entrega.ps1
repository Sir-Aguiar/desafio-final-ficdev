param([switch]$Instalar, [switch]$ManterInfra)

$ErrorActionPreference = 'Stop'
$repo = Split-Path $PSScriptRoot -Parent
$variaveis = @{
    TEST_POSTGRES_ADMIN_URL = 'postgresql://postgres:kev04-local-only@127.0.0.1:15434/postgres'
    TEST_POSTGRES_NODE_URL = 'postgresql://ficdev_node:kev04-node-only@127.0.0.1:15434/ficdev_app'
    TEST_POSTGRES_PYTHON_URL = 'postgresql://ficdev_python:kev04-python-only@127.0.0.1:15434/ficdev_app'
    TEST_REDIS_URL = 'redis://127.0.0.1:16384/14'
    TEST_SMTP_URL = 'smtp://127.0.0.1:11025'
    TEST_MAILPIT_URL = 'http://127.0.0.1:18025'
}
$anteriores = @{}
foreach ($nome in $variaveis.Keys) {
    $anteriores[$nome] = [Environment]::GetEnvironmentVariable($nome)
    [Environment]::SetEnvironmentVariable($nome, $variaveis[$nome])
}
function Conferir([string]$etapa, [scriptblock]$comando) {
    Write-Host "Validando: $etapa"
    & $comando
    if ($LASTEXITCODE -ne 0) { throw "Falha: $etapa (exit $LASTEXITCODE)" }
}
$infraIniciada = $false
Push-Location $repo
try {
    Conferir 'referencia do codigo' { git rev-parse HEAD }
    Conferir 'alteracoes locais' { git status --short }
    Conferir 'infraestrutura descartavel' {
        docker compose -p kev-delivery-tests -f backend/test/compose.recuperacao.yaml up -d --build --wait
    }
    $infraIniciada = $true
    Push-Location backend
    try {
        if ($Instalar) { Conferir 'dependencias backend' { npm.cmd ci } }
        Conferir 'build backend' { npm.cmd run build }
        Conferir 'build seed' { npm.cmd run build:seed }
        Conferir 'lint backend' { npm.cmd run lint }
        Conferir 'unitarios' { npm.cmd test -- --maxWorkers=2 }
        Conferir 'HTTP' { npm.cmd run test:e2e -- --maxWorkers=2 }
        Conferir 'integracao' { npm.cmd run test:integracao -- --no-file-parallelism }
    } finally { Pop-Location }
    Push-Location frontend
    try {
        if ($Instalar) { Conferir 'dependencias frontend' { npm.cmd ci } }
        Conferir 'regressao da triagem' { npm.cmd test }
        Conferir 'lint frontend' { npm.cmd run lint }
        Conferir 'build frontend' { npm.cmd run build }
    } finally { Pop-Location }
    Push-Location backend-python
    try {
        if (!(Test-Path -LiteralPath '.venv/Scripts/python.exe')) {
            Conferir 'ambiente Python' { python -m venv .venv }
            Conferir 'dependencias Python' { .venv/Scripts/python.exe -m pip install -r requirements.txt }
        } elseif ($Instalar) {
            Conferir 'dependencias Python' { .venv/Scripts/python.exe -m pip install -r requirements.txt }
        }
        Conferir 'testes Python' { .venv/Scripts/python.exe -m unittest discover -s tests -v }
    } finally { Pop-Location }
    Write-Host 'Checks locais aprovados. Ensaio de navegador, canal externo e aceite da equipe sao registrados separadamente.'
} finally {
    if ($infraIniciada -and !$ManterInfra) {
        docker compose -p kev-delivery-tests -f backend/test/compose.recuperacao.yaml down
    }
    foreach ($nome in $anteriores.Keys) {
        [Environment]::SetEnvironmentVariable($nome, $anteriores[$nome])
    }
    Pop-Location
}
