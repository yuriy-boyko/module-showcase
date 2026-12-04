'use strict';
/** run.sh templates — lists the image templates and the guide templates. */
const fs = require('fs');
const path = require('path');
const common = require('../lib/common.cjs');

console.log('Image templates (run.sh images <showcase> --template <name>):');
for (const template of common.listTemplates()) {
    console.log(`  ${template.name.padEnd(16)} ${template.size.width}×${template.size.height}  kinds: ${Object.keys(template.kinds).join(', ')}`);
    console.log(`  ${''.padEnd(16)} ${template.description || ''}`);
}
console.log('\nGuide templates (run.sh guide <showcase> --template <name>):');
const guideDir = path.join(common.TOOL_DIR, 'templates', 'guide');
for (const name of fs.readdirSync(guideDir)) {
    const file = path.join(guideDir, name, 'template.json');
    const description = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')).description || '' : '';
    console.log(`  ${name.padEnd(16)} ${description}`);
}
