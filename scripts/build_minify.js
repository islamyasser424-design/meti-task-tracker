const fs = require('fs');
const path = require('path');
const { minify } = require('terser');

async function build() {
  console.log('🚀 Starting METI zero-database production build...');
  const root = path.join(__dirname, '..');
  const dist = path.join(root, 'dist');

  if (!fs.existsSync(dist)) {
    fs.mkdirSync(dist, { recursive: true });
  }

  const jsTargets = [
    { src: 'sheets-data-service.js', out: 'sheets-data-service.min.js' },
    { src: 'dashboard-ui.js', out: 'dashboard-ui.min.js' },
    { src: 'analytics-engine.js', out: 'analytics-engine.min.js' }
  ];

  for (const t of jsTargets) {
    const code = fs.readFileSync(path.join(root, t.src), 'utf8');
    console.log(`📦 Minifying ${t.src} (${(code.length / 1024).toFixed(1)} KB)...`);
    const min = await minify(code, {
      compress: { defaults: false, drop_debugger: true, dead_code: true },
      mangle: false,
      format: { comments: false }
    });
    if (min.error) throw min.error;
    fs.writeFileSync(path.join(dist, t.out), min.code, 'utf8');
    const saved = (((code.length - min.code.length) / code.length) * 100).toFixed(1);
    console.log(`  ✓ Written dist/${t.out} (${(min.code.length / 1024).toFixed(1)} KB, saved ${saved}%)`);
  }

  const cssSrc = fs.readFileSync(path.join(root, 'dashboard-ui.css'), 'utf8');
  const cssMin = cssSrc
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([\{\}:;,])\s*/g, '$1')
    .replace(/;}/g, '}')
    .trim();
  fs.writeFileSync(path.join(dist, 'dashboard-ui.min.css'), cssMin, 'utf8');
  const cssSaved = (((cssSrc.length - cssMin.length) / cssSrc.length) * 100).toFixed(1);
  console.log(`  ✓ Written dist/dashboard-ui.min.css (${(cssMin.length / 1024).toFixed(1)} KB, saved ${cssSaved}%)`);

  console.log('✅ Zero-DB production build completed successfully!');
}

build().catch(err => {
  console.error('❌ Build failed:', err);
  process.exit(1);
});
