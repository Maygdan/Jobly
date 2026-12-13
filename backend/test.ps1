$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    if (Get-Command go -ErrorAction SilentlyContinue) {
        go test ./...
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    } else {
        if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
            throw 'Install Go 1.25+ or Docker Desktop to run backend tests.'
        }
        docker run --rm -v "${PSScriptRoot}:/src" -w /src golang:1.25-alpine go test ./...
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    }
} finally {
    Pop-Location
}
