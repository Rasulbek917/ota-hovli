// Internetga joylash uchun toza nusxa: node web-build.mjs -> dist/
// Faqat o'yinga kerak fayllar ko'chiriladi: kalitlar, server va sinov papkalari kirmaydi.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, posix } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const out = join(root, "dist");
// Vercel node_modules papkasini tarqatmaydi: kutubxonalar vendor/ ichiga o'tadi
const published = (file) => file.replace(/^node_modules\//, "vendor/");

const page = readFileSync(join(root, "index.html"), "utf8");
const map = JSON.parse(/<script type="importmap">([\s\S]*?)<\/script>/.exec(page)[1]).imports;
const bare = (name) => {
  if (map[name]) return map[name].slice(2);
  const prefix = Object.keys(map).find((key) => key.endsWith("/") && name.startsWith(key));
  return prefix ? map[prefix].slice(2) + name.slice(prefix.length) : null;
};

/** Sahifa import qiladigan barcha JS fayllar. */
function modules(entry) {
  const found = new Set(), queue = [entry];
  const pattern = /(?:^|[\s;}])(?:import|export)\s*(?:[\w*{}\s,$]*?\sfrom\s*)?["']([^"'\n]+)["']|import\(\s*["']([^"'\n]+)["']\s*\)/gm;
  while (queue.length) {
    const file = queue.pop();
    if (found.has(file)) continue;
    found.add(file);
    for (const [, a, b] of readFileSync(join(root, file), "utf8").matchAll(pattern)) {
      const name = a ?? b;
      const target = name.startsWith(".") ? posix.join(posix.dirname(file), name) : bare(name);
      // node uchun yozilgan shartli importlar (fs, path...) o'tkazib yuboriladi
      if (target && existsSync(join(root, target)) && statSync(join(root, target)).isFile()) queue.push(target);
    }
  }
  return [...found];
}

const folder = (dir, kinds) => readdirSync(join(root, dir)).filter((n) => kinds.test(n)).map((n) => `${dir}/${n}`);
const files = [
  ...modules("src/main.js"),
  "style.css",
  "manifest.webmanifest",
  "sw.js",
  ...folder("icons", /\.png$/),
  ...folder("models/glb", /\.glb$/),
  ...folder("models/textures", /\.jpg$/),
  ...folder("sounds", /\.(ogg|mp3|json|txt)$/),
];

rmSync(out, { recursive: true, force: true });
for (const file of files) {
  const target = join(out, published(file));
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(join(root, file), target);
}
writeFileSync(join(out, "index.html"), page.replaceAll('"./node_modules/', '"./vendor/'));
console.log(`dist/ tayyor: ${files.length + 1} ta fayl`);
