// Sets expo.android.versionCode in app.json for CI builds (not committed).
const fs = require('fs');
const path = require('path');
const code = parseInt(process.argv[2], 10);
if (!Number.isInteger(code) || code < 1) {
  console.error('Usage: node scripts/set-version-code.js <positive integer>');
  process.exit(1);
}
const file = path.join(__dirname, '..', 'app.json');
const json = JSON.parse(fs.readFileSync(file, 'utf8'));
json.expo.android = { ...(json.expo.android || {}), versionCode: code };
fs.writeFileSync(file, JSON.stringify(json, null, 2) + '\n');
console.log(`android.versionCode = ${code}`);
