Ledger mobile: full project (Expo SDK 58)

BEFORE BUILDING, edit two values
1. src/config.ts  -> paste your Google WEB client ID (copy it from your old src/config.ts).
2. app.json       -> "android": { "package": ... } must be the same package name as your old app
                     and your Google Cloud Android OAuth client. It is "com.yourname.ledger" here.

BUILD (run inside this folder)
  npm ci
  npx eas-cli login
  npx eas-cli init          (choose your existing Expo project if it offers one)
  npx eas-cli build -p android --profile preview

GOOGLE SIGN-IN
The APK's signing key SHA-1 must be listed in your Google Cloud Android OAuth client.
Check it with:  npx eas-cli credentials
If you see DEVELOPER_ERROR at sign-in, the SHA-1 or package name does not match.
