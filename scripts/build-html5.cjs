'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parse } = require('parse5');

const root = path.resolve(__dirname, '..');
const outputIndex = process.argv.indexOf('--output');
const output = path.resolve(root, outputIndex < 0 ? 'dist' : process.argv[outputIndex + 1]);
assert.notEqual(output, root, 'The output directory must not be the project root.');
const scripts = ['banks.js', 'taxonomy-bank.js', 'questions.js', 'audio.js', 'game.js', 'main.js'];

if (!process.argv.includes('--check')) {
  fs.mkdirSync(output, { recursive: true });
  for (const resource of ['index.html', 'LICENSE', 'css', 'js', 'images', 'data']) {
    fs.cpSync(path.join(root, resource), path.join(output, resource), { recursive: true });
  }
  let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  for (const filename of scripts) {
    const reference = `<script src="js/${filename}"></script>`;
    assert.ok(html.includes(reference), `Missing HTML script reference: ${filename}`);
    const code = fs.readFileSync(path.join(root, 'js', filename), 'utf8').replace(/<\/script/gi, '<\\/script');
    html = html.replace(reference, () => `<script data-inline-source="js/${filename}">\n${code}\n</script>`);
  }
  html = html.replace('</head>', '<meta name="pvz-build" content="inline-html5-v1">\n</head>');
  fs.writeFileSync(path.join(output, 'index.html'), html);
}

const embedded = [];
function validate(node) {
  const attributes = Object.fromEntries((node.attrs || []).map(attribute => [attribute.name, attribute.value]));
  if (node.tagName === 'script') {
    assert.ok(!attributes.src, `External script remains: ${attributes.src}`);
    embedded.push(attributes['data-inline-source']);
  }
  const resource = node.tagName === 'link' ? attributes.href : node.tagName === 'img' ? attributes.src : null;
  if (resource) {
    assert.ok(!/^(?:[a-z]+:|\/\/)/i.test(resource), `Remote dependency: ${resource}`);
    assert.ok(fs.existsSync(path.resolve(output, resource)), `Missing resource: ${resource}`);
  }
  for (const child of node.childNodes || []) validate(child);
}
validate(parse(fs.readFileSync(path.join(output, 'index.html'), 'utf8')));
assert.deepEqual(embedded, scripts.map(filename => `js/${filename}`));
for (const filename of scripts) {
  assert.ok(fs.readFileSync(path.join(root, 'js', filename)).equals(fs.readFileSync(path.join(output, 'js', filename))), `Outdated script: ${filename}`);
}
assert.ok(fs.existsSync(path.join(output, 'data', 'TAXONOMY-LICENSE.txt')));
console.log('PASS: six embedded scripts, their order, local resources and taxonomy license.');
console.log(`HTML5 output: ${output}`);