const assert = require('node:assert/strict');
const test = require('node:test');
const { JSDOM } = require('jsdom');

function loadPlugin(config) {
  const dom = new JSDOM('<!doctype html><html><body></body></html>');
  const pluginPath = require.resolve('../src/index.js');

  delete require.cache[pluginPath];

  global.$docsify = {
    shiki: config,
  };
  global.DOMParser = dom.window.DOMParser;

  return require('../src/index.js');
}

test('registers itself as a docsify plugin', () => {
  loadPlugin({
    highlighter: {
      codeToHtml(code) {
        return '<pre class="shiki"><code>' + code + '</code></pre>';
      },
    },
  });

  assert.equal(typeof global.DocsifyShiki.install, 'function');
  assert.equal(global.$docsify.plugins.length, 1);
});

test('highlights code blocks with the configured highlighter', async () => {
  const plugin = loadPlugin({
    theme: 'github-dark',
    highlighter: {
      codeToHtml(code, options) {
        return (
          '<pre class="shiki ' +
          options.theme +
          '" data-lang="' +
          options.lang +
          '"><code>' +
          code +
          '</code></pre>'
        );
      },
    },
  });

  const html = await plugin.highlight(
    '<pre data-lang="js" class="language-js"><code class="language-js">const answer = 42;</code></pre>',
  );

  assert.match(html, /class="shiki github-dark"/);
  assert.match(html, /data-lang="js"/);
  assert.match(html, /const answer = 42;/);
});

test('keeps the original html when loading fails', async () => {
  const plugin = loadPlugin({
    load() {
      throw Error('boom');
    },
  });
  const html = '<pre><code>plain</code></pre>';
  const hook = {
    afterEach(fn) {
      this.fn = fn;
    },
  };

  plugin.install(hook);

  const result = await new Promise(resolve => hook.fn(html, resolve));

  assert.equal(result, html);
});
