// Points the generated android/app/build.gradle release build at android/app/release.keystore,
// reading passwords from environment variables at build time (never written to disk).
const fs = require('fs');
const path = require('path');
const file = path.join(__dirname, '..', 'android', 'app', 'build.gradle');
let gradle = fs.readFileSync(file, 'utf8');

const releaseConfig = `
        release {
            storeFile file('release.keystore')
            storePassword System.getenv('KEYSTORE_PASSWORD')
            keyAlias System.getenv('KEY_ALIAS')
            keyPassword System.getenv('KEY_PASSWORD')
        }`;

if (!gradle.includes("file('release.keystore')")) {
  gradle = gradle.replace(/signingConfigs\s*\{/, (m) => `${m}${releaseConfig}`);
}
// In buildTypes.release, swap the debug signing config for the release one.
gradle = gradle.replace(
  /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig\s+signingConfigs\.debug/,
  '$1signingConfig signingConfigs.release'
);
if (!gradle.includes('signingConfig signingConfigs.release')) {
  console.error('Could not wire release signing into build.gradle');
  process.exit(1);
}
fs.writeFileSync(file, gradle);
console.log('Release signing configured');
