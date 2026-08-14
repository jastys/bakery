const fs = require('fs');
const path = require('path');

const htmlPath = path.resolve(process.cwd(), 'dist/index.html');
let html = fs.readFileSync(htmlPath, 'utf8');

html = html.replace(
  /<link rel="stylesheet" crossorigin href="([^"]+)">/,
  (_match, href) => {
    const assetPath = href.replace(/^\/manager\//, '').replace(/^\//, '');
    const cssPath = path.resolve(process.cwd(), 'dist', assetPath);
    const css = fs.readFileSync(cssPath, 'utf8').replace(/<\/style/gi, '<\\/style');
    return `<style>${css}</style>`;
  }
);

if (!/<script type="module"[^>]+src="[^"]+"><\/script>/.test(html)) {
  throw new Error('Vite module script was not found in dist/index.html');
}

fs.writeFileSync(htmlPath, html);
