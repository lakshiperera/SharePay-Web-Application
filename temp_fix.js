const fs = require('fs');
const path = require('path');
const file = path.join(__dirname, 'src/services/userService.js');
let t = fs.readFileSync(file, 'utf8');
const start = t.indexOf('const normalizePhone =');
const end = t.indexOf('export const getUserById = async (uid) => {');
if (start < 0 || end < 0) {
  console.error('Markers not found', start, end);
  process.exit(1);
}
const replacement = `const normalizePhone = (value) => {
  return value ? value.replace(/[^\\d+]/g, '') : null;
};

`;
t = t.slice(0, start) + replacement + t.slice(end);
fs.writeFileSync(file, t, 'utf8');
console.log('fixed');
