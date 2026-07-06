(function (global) {
  'use strict';

  var defaultOptions = {
    defaultLanguage: 'text',
    langs: [],
    theme: 'github-light',
    themes: [],
    url: 'https://esm.run/shiki@3/bundle/web',
    warnOnError: false,
  };
  var highlighterPromise;

  function toArray(value) {
    if (!value) {
      return [];
    }

    return Array.isArray(value) ? value : [value];
  }

  function getDocsifyConfig() {
    return global.$docsify || {};
  }

  function getOptions() {
    var config = getDocsifyConfig().shiki;
    var options =
      config === true
        ? Object.assign({}, defaultOptions)
        : Object.assign({}, defaultOptions, config || {});

    options.langs = toArray(options.langs);
    options.themes = toArray(options.themes);

    if (!options.theme && options.themes.length) {
      options.theme = options.themes[0];
    }

    if (!options.themes.length && options.theme) {
      options.themes = [options.theme];
    }

    return options;
  }

  function getLanguage(pre, code, defaultLanguage) {
    var className = (code.className || '') + ' ' + (pre.className || '');
    var langMatch = className.match(/(?:^|\s)(?:language|lang)-([^\s]+)/);

    return (
      pre.getAttribute('data-lang') ||
      code.getAttribute('data-lang') ||
      (langMatch && langMatch[1]) ||
      defaultLanguage
    );
  }

  function getHighlighterFromModule(mod, options) {
    if (mod && mod.codeToHtml) {
      return mod;
    }

    if (mod && mod.createHighlighter) {
      return mod.createHighlighter({
        langs: options.langs,
        themes: options.themes,
      });
    }
  }

  function loadHighlighter(options) {
    if (options.highlighter) {
      return typeof options.highlighter === 'function'
        ? options.highlighter(options)
        : options.highlighter;
    }

    if (options.load) {
      return Promise.resolve(options.load(options)).then(function (loaded) {
        return getHighlighterFromModule(loaded, options) || loaded;
      });
    }

    if (global.shiki) {
      return getHighlighterFromModule(global.shiki, options);
    }

    if (options.url) {
      return import(options.url).then(function (mod) {
        return getHighlighterFromModule(mod, options);
      });
    }

    throw Error(
      'Shiki is not available. Configure $docsify.shiki.highlighter, $docsify.shiki.load, or $docsify.shiki.url.',
    );
  }

  function getHighlighter(options) {
    if (!highlighterPromise) {
      highlighterPromise = Promise.resolve().then(function () {
        return loadHighlighter(options);
      });
    }

    return highlighterPromise;
  }

  function codeToHtml(highlighter, code, lang, options) {
    return Promise.resolve(
      highlighter.codeToHtml(
        code,
        Object.assign(
          {
            lang: lang,
            theme: options.theme,
          },
          options.codeToHtmlOptions || {},
        ),
      ),
    ).then(function (html) {
      if (typeof options.transform === 'function') {
        return options.transform(html, {
          code: code,
          highlighter: highlighter,
          lang: lang,
          options: options,
        });
      }

      return html;
    });
  }

  function warn(options, message, err) {
    if (options.warnOnError && global.console && global.console.warn) {
      global.console.warn(message, err);
    }
  }

  function highlight(html) {
    var options = getOptions();
    var parser = new global.DOMParser();
    var doc = parser.parseFromString(html, 'text/html');
    var blocks = Array.prototype.slice.call(doc.querySelectorAll('pre > code'));

    if (!blocks.length) {
      return Promise.resolve(html);
    }

    return getHighlighter(options)
      .then(function (highlighter) {
        return Promise.all(
          blocks.map(function (code) {
            var pre = code.parentElement;
            var lang = getLanguage(pre, code, options.defaultLanguage);

            return codeToHtml(
              highlighter,
              code.textContent || '',
              lang,
              options,
            )
              .then(function (highlighted) {
                var fragment = parser.parseFromString(highlighted, 'text/html');
                var highlightedPre = fragment.body.firstElementChild;

                if (highlightedPre) {
                  if (!highlightedPre.getAttribute('data-lang')) {
                    highlightedPre.setAttribute('data-lang', lang);
                  }

                  pre.replaceWith(highlightedPre);
                }
              })
              .catch(function (err) {
                warn(
                  options,
                  'Shiki failed to highlight language "' + lang + '".',
                  err,
                );
              });
          }),
        );
      })
      .then(function () {
        return doc.body.innerHTML;
      });
  }

  function install(hook) {
    hook.afterEach(function (html, next) {
      highlight(html)
        .then(next)
        .catch(function (err) {
          warn(getOptions(), 'Shiki highlighting failed.', err);
          next(html);
        });
    });
  }

  var api = {
    install: install,
    highlight: highlight,
  };

  global.DocsifyShiki = api;
  global.$docsify = global.$docsify || {};
  global.$docsify.plugins = [install].concat(global.$docsify.plugins || []);

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
