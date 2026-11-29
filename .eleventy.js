const { DateTime } = require("luxon");
const pluginTOC = require("eleventy-plugin-toc");
const markdownIt = require("markdown-it");
const markdownItAnchor = require("markdown-it-anchor");
const markdownItHighlightJS = require("markdown-it-highlightjs");
const embeds = require("eleventy-plugin-embed-everything");
const sizeOf = require("image-size");
const eleventyWebcPlugin = require("@11ty/eleventy-plugin-webc");
const { eleventyImagePlugin } = require("@11ty/eleventy-img");
const path = require('path');
const fs = require('fs');

const mdOptions = {
  html: true,
  breaks: true,
  linkify: true,
  typographer: true,
};

const mdAnchorOpts = {
  permalink: markdownItAnchor.permalink.ariaHidden({
    placement: 'before',
    class: 'anchor-link',
    symbol: '#',
    // tabindex="-1": los enlaces ancla llevan aria-hidden="true", así que no
    // deben ser enfocables (un contenedor/enlace aria-hidden no puede estar en
    // el orden de tabulación). Mejora la accesibilidad para lectores de
    // pantalla y la navegación de agentes de IA.
    renderAttrs: () => ({ tabindex: '-1' }),
  }),
  level: [1, 2, 3, 4],
};

module.exports = function (eleventyConfig) {
  
  eleventyConfig.addDataExtension("json", (contents) => JSON.parse(contents));
  eleventyConfig.addTemplateFormats("njk");
  // --- SEO: atributos de imagen inyectados en build -------------------------
  // Recorre el HTML final y, para cada <img>:
  //   * normaliza width/height invalidos: el atributo HTML solo admite enteros,
  //     asi que width="150px" pasa a width="150" y width="100%" se mueve a
  //     style="width:100%" para no cambiar como se ve.
  //   * anade width y height leidos del fichero real, manteniendo la proporcion
  //     si ya habia uno de los dos, para que el navegador reserve el hueco y la
  //     pagina no de saltos al cargar (CLS). Requiere img{height:auto} en CSS.
  //   * anade loading y decoding: la primera imagen de cada pagina se marca
  //     eager y con prioridad alta porque suele ser la que mide el LCP; el
  //     resto van en diferido.
  // Identico en hsgservice.es, centredentalbaste.com y centremedicbaste.com.
  const imageSize = require("image-size");
  const dimCache = new Map();
  const realSize = (src) => {
    const file = require("path").join("src", src.trim());
    if (!dimCache.has(file)) {
      try {
        const { width, height } = imageSize(file);
        dimCache.set(file, width && height ? { width, height } : null);
      } catch (e) {
        dimCache.set(file, null);
      }
    }
    return dimCache.get(file);
  };
  eleventyConfig.addTransform("imgDimensions", function (content) {
    if (!(this.page.outputPath || "").endsWith(".html")) return content;
    let n = 0;
    return content.replace(/<img\b[^>]*>/g, (tag) => {
      n += 1;
      let out = tag;
      const num = (name) => {
        const m = out.match(new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`));
        if (!m) return null;
        const v = m[1].trim();
        if (/^\d+$/.test(v)) return parseInt(v, 10);
        const px = v.match(/^(\d+(?:\.\d+)?)px$/);
        if (px) {
          out = out.replace(m[0], `${name}="${Math.round(parseFloat(px[1]))}"`);
          return Math.round(parseFloat(px[1]));
        }
        // valor no expresable como entero (100%, auto, 10em): fuera del atributo
        out = out.replace(m[0], "");
        if (v !== "auto") {
          out = /\bstyle\s*=\s*"/.test(out)
            ? out.replace(/\bstyle\s*=\s*"/, `style="${name}:${v};`)
            : out.replace(/<img\b/, `<img style="${name}:${v}"`);
        }
        return null;
      };
      let w = num("width");
      let h = num("height");
      if (w === null || h === null) {
        const m = out.match(/src="\s*(\/[^"]+)\s*"/);
        const real = m ? realSize(m[1]) : null;
        if (real) {
          if (w === null && h === null) { w = real.width; h = real.height; }
          else if (h === null) h = Math.round(w * real.height / real.width);
          else w = Math.round(h * real.width / real.height);
          if (!/\bwidth\s*=/.test(out)) out = out.replace(/<img\b/, `<img width="${w}"`);
          if (!/\bheight\s*=/.test(out)) out = out.replace(/<img\b/, `<img height="${h}"`);
        }
      }
      if (!/\bloading\s*=/.test(out)) {
        out = out.replace(/<img\b/, n === 1 ? '<img loading="eager" fetchpriority="high"' : '<img loading="lazy"');
      }
      if (!/\bdecoding\s*=/.test(out)) out = out.replace(/<img\b/, '<img decoding="async"');
      return out.replace(/\s{2,}/g, " ");
    });
  });

  eleventyConfig.addPassthroughCopy("./src/css/style.css");

  eleventyConfig.addPassthroughCopy("src/53da5864ad133ed4140cf1eb84f7a6d1.txt"); // IndexNow (pekeseo)
  eleventyConfig.addPassthroughCopy("./src/assets");
  eleventyConfig.addPassthroughCopy("src/pages", "pages");
  eleventyConfig.addPassthroughCopy("src/site.webmanifest");
  eleventyConfig.addPassthroughCopy("src/robots.txt");
  eleventyConfig.addPassthroughCopy("src/google5f3d2fed92020926.html");
  eleventyConfig.ignores.add("src/interno/**");
  eleventyConfig.addPassthroughCopy("src/interno");
  eleventyConfig.addPassthroughCopy("src/_redirects", "_redirects");

  // Netlify CMS
  eleventyConfig.addPassthroughCopy("./admin");
  // Netlify/Decap CMS + config files bundled with webpack
  eleventyConfig.addPassthroughCopy("dist");
  eleventyConfig.addPairedShortcode("myShortcode", function (content) {
    return `<div class="is-flex full-container-blog content-center">${content}</div>`;
  });
  eleventyConfig.addFilter("nextInCollection", (collection, currentSlug) => {
    const currentIndex = getIndex(collection, currentSlug);
    const pages = collection.filter((page, index) => {
      return index == currentIndex + 1 ? page : false;
    });
    return pages.length ? pages[0] : false;
  });
  eleventyConfig.addFilter("nextInCollectionnext", (collection, currentSlug) => {
    const currentIndex = getIndex(collection, currentSlug);
    const pages = collection.filter((page, index) => {
      return index == currentIndex + 2 ? page : false;
    });
    return pages.length ? pages[0] : false;
  });
  eleventyConfig.addFilter("prevInCollection", (collection, currentSlug) => {
    const currentIndex = getIndex(collection, currentSlug);
    const pages = collection.filter((page, index) => {
      return index == currentIndex - 1 ? page : false;
    });
    return pages.length ? pages[0] : false;
  });
  eleventyConfig.addFilter("prevInCollectionnext", (collection, currentSlug) => {
    const currentIndex = getIndex(collection, currentSlug);
    const pages = collection.filter((page, index) => {
      return index == currentIndex - 2 ? page : false;
    });
    return pages.length ? pages[0] : false;
  });
  // Miles con punto, como se escriben los importes en espanol: 6900 -> 6.900.
  eleventyConfig.addFilter("euros", function (n) {
    if (typeof n !== "number" || !isFinite(n)) return n;
    return n.toLocaleString("es-ES");
  });

  eleventyConfig.addShortcode("image", function (src, alt, title, cla) {
    const dimensions = sizeOf(`./src/assets/static/images/${src}`);
    return `<img class="${cla}" src="/assets/static/images/${src}" alt="${alt}" title="${title}" width="${dimensions.width}" height="${dimensions.height}">`;
  });
  eleventyConfig.addShortcode("br", function () {
    return `<br>`;
  });
  eleventyConfig.addShortcode("br2", function () {
    return `<br><br>`;
  });
  eleventyConfig.addShortcode("br3", function () {
    return `<br><br><br>`;
  });
  eleventyConfig.addFilter("wrapWithDiv", function(markdownString) {
    return markdownString.replace(/--(.*?)--/g, '<div class="bold">$1</div>');
  });
  eleventyConfig.addFilter("splitContent", function (content, separator) {
    return String(content || "").split(separator);
  });
  // Separa el bloque introductorio (1.er titular + texto) del resto del artículo
  eleventyConfig.addFilter("splitLeadContent", function (content) {
    const html = String(content || "");
    const h2matches = [...html.matchAll(/<h2\b/gi)].map((m) => m.index);

    if (!h2matches.length) {
      return { lead: html, rest: "" };
    }

    let splitAt;
    if (h2matches.length >= 2) {
      const between = html.slice(h2matches[0], h2matches[1]);
      const hasParagraph = /<p[\s>]/i.test(between);
      if (!hasParagraph && h2matches.length >= 3) {
        splitAt = h2matches[2];
      } else {
        splitAt = h2matches[1];
      }
    } else {
      splitAt = html.length;
    }

    return {
      lead: html.slice(0, splitAt).trim(),
      rest: html.slice(splitAt).trim(),
    };
  });
  eleventyConfig.addNunjucksFilter("mdbr", function(value) {
    const nunjucksSafe = require("nunjucks").runtime.markSafe;
    if (!value) {
      return nunjucksSafe('');
    }
    return nunjucksSafe(value
      .replace(/-(.*?)-/g, '<span class="bold">$1</span>')
      .replace(/\*\*\*/g, '<br>')
      .replace(/\*\*/g, '<br>')
      .replace(/\^+/gm, function(match) {
        return '<br>'.repeat(match.length);
      })
    );
  });

  // Define la ruta a la carpeta de templates
  const templatesDir = path.resolve(__dirname, 'src', '_includes', 'templates');
  const templates = fs.readdirSync(templatesDir).filter(file => file.endsWith('.njk'));

  eleventyConfig.addGlobalData('pluginTemplates', templates.map(file => path.join(templatesDir, file)));

  eleventyConfig.addFilter("mbbr", function (markdownString) {
    return markdownString.replace(/-(.*?)-/g, '<span class="bold">$1</span>');
  });
  eleventyConfig.addPlugin(embeds);
  eleventyConfig.setLibrary(
    "md",
    markdownIt(mdOptions)
      .use(markdownItAnchor, mdAnchorOpts)
      .use(markdownItHighlightJS)
  );
  eleventyConfig.addPlugin(pluginTOC);
  eleventyConfig.addFilter("postDate", (dateObj) => {
    return DateTime.fromJSDate(dateObj).toLocaleString(DateTime.DATE_MED);
  });


  eleventyConfig.addFilter("formatearFecha", (date) => {
    return DateTime.fromJSDate(new Date(date)).setLocale('es').toFormat("dd 'de' MMMM 'de' yyyy");
  });

  function getIndex(collection, currentSlug) {
    return collection.findIndex((page) => page.fileSlug === currentSlug);
  }
  eleventyConfig.addFilter("prevInCollection1", (collection, currentSlug) => {
    const currentIndex = getIndex(collection, currentSlug);
    const pages = collection.filter((page, index) => {
      return index == currentIndex - 1 ? page : false;
    });
    return pages.length ? pages[0] : false;
  });
  eleventyConfig.addFilter("prevInCollection2", (collection, currentSlug) => {
    const currentIndex = getIndex(collection, currentSlug);
    const pages = collection.filter((page, index) => {
      return index == currentIndex - 2 ? page : false;
    });
    return pages.length ? pages[0] : false;
  });
  eleventyConfig.addFilter("prevInCollection3", (collection, currentSlug) => {
    const currentIndex = getIndex(collection, currentSlug);
    const pages = collection.filter((page, index) => {
      return index === currentIndex - 3 ? page : false;
    });
    return pages.length ? pages[0] : false;
  });
  eleventyConfig.addFilter("reverseWords", function (value) {
    if (typeof value === "string") {
      return value.split("").reverse().join("");
    }
    return value;
  });

  // WebC
  eleventyConfig.addPlugin(eleventyWebcPlugin, {
    components: [
      "npm:@11ty/eleventy-img/*.webc",
    ],
  });
  eleventyConfig.addPlugin(eleventyImagePlugin, {
    formats: ["webp"],
    urlPath: "/assets/static/",
    outputDir: "public/assets/static/",
    defaultAttributes: {
      loading: "lazy",
      decoding: "async",
    },
  });

  // Add filenames to .njk files
  eleventyConfig.on('beforeBuild', () => {
    const templatesDir = path.resolve(__dirname, 'src', '_includes', 'templates');
    const templates = fs.readdirSync(templatesDir).filter(file => file.endsWith('.njk'));
    
    templates.forEach(file => {
      const filePath = path.join(templatesDir, file);
      const content = fs.readFileSync(filePath, 'utf-8');
      if (!content.startsWith(`<!-- ${file} -->`)) {
        const newContent = `<!-- ${file} -->\n` + content;
        fs.writeFileSync(filePath, newContent, 'utf-8');
      }
    });
  });

  return {
    dir: {
      data: "_data",
      input: "src",
      output: "public",
    },
    passthroughFileCopy: true,
  };
};