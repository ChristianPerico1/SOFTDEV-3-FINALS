$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $projectRoot

if (-not (Test-Path "dist")) {
    throw "The dist folder was not found. Run 'npm run build' before deploying."
}

$currentBranch = git branch --show-current
if (-not $currentBranch) {
    throw "Could not determine the current git branch."
}

# Create or switch to the GitHub Pages branch.
$branchExists = git show-ref --verify --quiet refs/heads/gh-pages
if ($LASTEXITCODE -eq 0) {
    git checkout gh-pages
} else {
    git checkout --orphan gh-pages
}

# Copy the built static site to a temporary location before cleaning the branch.
$tempSiteDir = Join-Path $env:TEMP "student-attendance-pages-$PID"
New-Item -ItemType Directory -Path $tempSiteDir -Force | Out-Null
Copy-Item -Path "$projectRoot\dist\*" -Destination $tempSiteDir -Recurse -Force

# Remove the old repository contents from the branch and publish the built site.
git rm -r --cached . --ignore-unmatch *> $null
Get-ChildItem -Force | Where-Object { $_.Name -notin @('.git', '.github') } | Remove-Item -Recurse -Force
Copy-Item -Path "$tempSiteDir\*" -Destination "$projectRoot" -Recurse -Force
Remove-Item -Recurse -Force $tempSiteDir

# Commit and publish the static site.
git add .
$hasChanges = git diff --cached --quiet --exit-code
if ($LASTEXITCODE -eq 1) {
    git commit -m "Deploy GitHub Pages"
    git push -u origin gh-pages --force
} else {
    git push -u origin gh-pages --force
}

# Return to the original branch.
git checkout $currentBranch
Write-Host "Deployment complete. In GitHub, enable Pages for the gh-pages branch with the root folder."
