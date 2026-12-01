$ErrorActionPreference = "Continue"
npm run build
if ($LASTEXITCODE -ne 0) { exit 1 }

Copy-Item "dist\index.html" "dist\404.html" -Force
$tmp = "C:\Temp\mg-pages"
Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue

$repo = "https://github.com/LucianoCarvalhoUra/moneyguia.git"
git clone --branch gh-pages --single-branch $repo $tmp 2>$null
if ($LASTEXITCODE -ne 0) {
    Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
    New-Item -ItemType Directory -Path $tmp -Force | Out-Null
    git -C $tmp init
    git -C $tmp checkout -b gh-pages
    git -C $tmp remote add origin $repo
}

Get-ChildItem $tmp -Force | Where-Object { $_.Name -ne ".git" } | Remove-Item -Recurse -Force
Copy-Item "dist\*" $tmp -Recurse -Force
git -C $tmp add -A
git -C $tmp commit -m "deploy: atualiza GitHub Pages"
git -C $tmp push -u origin gh-pages --force