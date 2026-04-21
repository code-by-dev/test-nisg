const fs = require('fs');

const html = fs.readFileSync('dashboard.html', 'utf8');

const matches = html.match(/<script>([\s\S]*?)<\/script>/g);

if (matches) {
  matches.forEach((script, i) => {
    const content = script.replace(/<\/?script>/g, '');
    fs.writeFileSync(`temp${i}.js`, content);
  });
  console.log('All scripts extracted');
} else {
  console.log('No script found');
}