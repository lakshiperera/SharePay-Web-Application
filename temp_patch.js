const fs = require('fs');
const path = require('path');
const file = path.join(__dirname, 'src/services/userService.js');
let text = fs.readFileSync(file, 'utf8');
const broken = /const normalizePhone = \(value\) => \{[\s\S]*?return value \? value\.replace\(\/\[\^.*?\]\/g, ''\) : null;[\s\S]*?\};/;
const replacement = `const normalizePhone = (value) => {
  return value ? value.replace(/[^\\d+]/g, '') : null;
};`;
if (!broken.test(text)) {
  console.error('Broken pattern not found');
  process.exit(1);
}
text = text.replace(broken, replacement);
fs.writeFileSync(file, text, 'utf8');
console.log('patched');
