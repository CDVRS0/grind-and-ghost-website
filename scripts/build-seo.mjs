// Generates route-specific initial HTML without changing the site's client navigation.
import { cpSync, mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
const out = join(root, 'dist');
const source = readFileSync(join(root, 'index.html'), 'utf8');
const origin = 'https://www.grindandghost.com';
const fail = message => { throw new Error(message); };
const esc = value => value.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const metaBlock = source.match(/const pageSeo = \{([\s\S]*?)\n  \};/);
if (!metaBlock) fail('Missing pageSeo configuration');
const entries = [...metaBlock[1].matchAll(/^\s*(\w+): \['([^']*)', '([^']*)'\],?$/gm)];
const pageIds = [...source.matchAll(/<div id="page-([a-z]+)" class="page(?: active)?">/g)].map(m => m[1]);
if (!entries.length || entries.length !== pageIds.length || new Set(pageIds).size !== pageIds.length ||
    new Set(entries.map(e=>e[1])).size !== entries.length ||
    entries.some(e=>!pageIds.includes(e[1]))) fail('pageSeo and route fragments no longer match');
function replaceOne(text, re, replacement) {
  const matches = [...text.matchAll(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags+'g'))];
  if (matches.length !== 1) fail('Expected one occurrence: '+re);
  return text.replace(re, () => replacement);
}
mkdirSync(out, {recursive:true});
// Only known public assets: do not copy checkout internals or build source.
for (const name of ['assets', 'Images ', 'revamp.css', 'robots.txt', 'sitemap.xml']) {
  if (!existsSync(join(root,name))) fail('Missing public asset: '+name);
  cpSync(join(root,name),join(out,name),{recursive:true});
}
for (const [,id,title,description] of entries) {
  const path = id === 'home' ? '/' : '/'+id;
  const url = origin+path;
  let html = source;
  html = replaceOne(html, /<title>[^<]*<\/title>/, '<title>'+esc(title)+'</title>');
  html = replaceOne(html, /<link rel="canonical" href="[^"]+">/, '<link rel="canonical" href="'+url+'">');
  html = replaceOne(html, /<meta name="description" content="[^"]*">/, '<meta name="description" content="'+esc(description)+'">');
  html = replaceOne(html, /<meta property="og:title" content="[^"]*">/, '<meta property="og:title" content="'+esc(title)+'">');
  html = replaceOne(html, /<meta property="og:description" content="[^"]*">/, '<meta property="og:description" content="'+esc(description)+'">');
  html = replaceOne(html, /<meta property="og:url" content="[^"]*">/, '<meta property="og:url" content="'+url+'">');
  html = html.replace(/(<div id="page-[a-z]+" class="page) active(")/g,'$1$2');
  const tag = '<div id="page-'+id+'" class="page">';
  if (!html.includes(tag)) fail('Missing page fragment: '+id);
  html = html.replace(tag, '<div id="page-'+id+'" class="page active">');
  if ([...html.matchAll(/<div id="page-[a-z]+" class="page active">/g)].length !== 1) fail('Invalid active route: '+id);
  writeFileSync(join(out,id==='home'?'index.html':id+'.html'),html);
}
// The calculator is its own native page, not a hidden SPA fragment.
const standalone = [{ path:'/budget-finder', file:'budget-finder.html' }];
for (const {path,file} of standalone) {
  const html = readFileSync(join(root,file),'utf8');
  if (!html.includes('<link rel="canonical" href="'+origin+path+'">')) fail('Invalid standalone canonical: '+path);
  cpSync(join(root,file),join(out,file));
}
for (const file of ['label-mark.png','mic.webp']) {
  if (!existsSync(join(out,'assets','budget-finder',file))) fail('Missing calculator asset: '+file);
}
const sitemap = readFileSync(join(out,'sitemap.xml'),'utf8');
const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
const expected = [...entries.map(e=>origin+(e[1]==='home'?'/':'/'+e[1])), ...standalone.map(e=>origin+e.path)];
if(sitemapUrls.length!==expected.length || new Set(sitemapUrls).size!==expected.length || expected.some(url=>!sitemapUrls.includes(url))) fail('Update sitemap.xml to match pageSeo routes');
console.log('Built '+expected.length+' indexable HTML pages at '+out);
