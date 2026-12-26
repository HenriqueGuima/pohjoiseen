# Setup: database, deploys and updates

Same idea as gm-tracker, with its own database and folders. Do this once. Never paste the passwords or tokens into a chat.

## 1. Database (cPanel > MySQL Databases)

Create the database `henriqu2_pohjoiseen` and a user `henriqu2_pohjoiseen` with a new password, and give that user all privileges on it. No tables to create: the API does it.

## 2. Admin token (PowerShell)

```powershell
$b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); -join ($b | % { $_.ToString('x2') }) | Set-Clipboard
```

It's now on the clipboard. Keep it in your password manager: steps 3 and 6 use it.

## 3. config.php (cPanel > File Manager)

In your home folder, **outside** `public_html`, create the folder `pohjoiseen-private`. In it, create `config.php` with the contents of `api/private/config.example.php`, then fill in the database password and the admin token. Set its permissions to 600.

Check that PHP is 8.1 or newer (cPanel > MultiPHP Manager). gm-tracker already needs that.

## 4. GitHub

Create a **private** repository `pohjoiseen`. Under Settings > Secrets and variables > Actions, add:

| Secret | Value |
|---|---|
| `FTP_HOST`, `FTP_USER`, `FTP_PASSWORD` | the same as in gm-tracker (GitHub doesn't show them again, so take them from your password manager) |
| `KEYSTORE_B64` | `[Convert]::ToBase64String([IO.File]::ReadAllBytes("$PWD\signing\key.p12")) \| Set-Clipboard` |
| `KEYSTORE_PASSWORD` | `(Get-Content signing\password.txt -Raw).Trim() \| Set-Clipboard` |

Run both PowerShell lines from this folder. Then read the three files in `docs\workflows`, move them into place (the first two lines below), and push:

```powershell
cd D:\Projects\pohjoiseen
New-Item -ItemType Directory -Force .github; Move-Item docs\workflows .github\workflows
git init -b main
git add .
git status   # signing/ must NOT be listed
git commit -m "First version"
git remote add origin https://github.com/HenriqueGuima/pohjoiseen.git
git push -u origin main
```

The push runs `deploy-api`.

## 5. Check the API

Open https://henriqueguimaraes.eu/pohjoiseen-api/health. It should say `"ok":true`; `app` is the version phones are offered. If it says `false`, the database name, user or password in `config.php` is wrong.

## 6. Create your account (PowerShell)

```powershell
$token = Read-Host 'Admin token'
$user = Read-Host 'User name'
$pw = Read-Host 'Password (12 characters or more)'
$body = @{ username = $user; display_name = $user; password = $pw } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri https://henriqueguimaraes.eu/pohjoiseen-api/admin/set-user -Headers @{ 'X-Admin-Token' = $token } -ContentType 'application/json; charset=utf-8' -Body $body
```

Run it again with the same user name to change the password.

## 7. First release

GitHub > Actions > build-apk > Run workflow > `0.2.0`. Download the APK from the release and install it over the current app. Then open Account in the app and sign in.

From then on: add the changes to `changelog.json`, run build-apk with the next version, and the app offers the update by itself.

## Back up the signing key

Keep a copy of `signing/` somewhere safe outside this folder. Without that key, updates can't install over the app.
