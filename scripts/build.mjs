// Rebuilds index.html from projects.json.
// Runs in GitHub Actions on every push to main, and can be run by hand:
//   node scripts/build.mjs
//
// To add or change a project, edit projects.json only. Nothing else on the page
// is touched: the generator rewrites only the block between the two markers in
// index.html (<!-- projects:start --> ... <!-- projects:end -->).

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pagePath = join(root, "index.html");
const dataPath = join(root, "projects.json");

const START = "<!-- projects:start -->";
const END = "<!-- projects:end -->";

const esc = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\u00b7/g, "&middot;");

const attr = (value) => esc(value).replace(/"/g, "&quot;");

const pad = (n) => " ".repeat(n);

function chipRow(items, indent, extra = "") {
  const out = [pad(indent) + `<div class="stack"${extra}>`];
  for (const item of items) out.push(pad(indent + 2) + `<span class="chip">${esc(item)}</span>`);
  out.push(pad(indent) + "</div>");
  return out;
}

function linkRow(links, indent) {
  const out = [pad(indent) + '<div class="card-links">'];
  for (const link of links) {
    const cls = link.primary ? "btn primary" : "btn";
    out.push(
      pad(indent + 2) +
        `<a class="${cls}" href="${attr(link.url)}" target="_blank" rel="noopener">${esc(link.text)}</a>`
    );
  }
  out.push(pad(indent) + "</div>");
  return out;
}

function renderCard(project) {
  const out = [];
  const featured = project.featured === true;

  if (featured) {
    out.push(pad(8) + '<article class="card featured">');
    out.push(pad(10) + "<div>");
    out.push(pad(12) + `<p class="label">${esc(project.label)}</p>`);
    out.push(pad(12) + `<h3>${esc(project.title)}</h3>`);
    out.push(pad(12) + `<p>${esc(project.description)}</p>`);
    if (project.tags?.length) out.push(...chipRow(project.tags, 12));
    if (project.links?.length) out.push(...linkRow(project.links, 12));
    out.push(pad(10) + "</div>");
    if (project.metrics?.length) {
      out.push(pad(10) + '<div class="metrics" aria-label="Project facts">');
      for (const metric of project.metrics) {
        const wide = metric.detail ? ' style="grid-column:1/-1"' : "";
        const detail = metric.detail ? `<p class="mcls">${esc(metric.detail)}</p>` : "";
        out.push(
          pad(12) +
            `<div class="metric"${wide}><b>${esc(metric.value)}</b><span>${esc(metric.label)}</span>${detail}</div>`
        );
      }
      out.push(pad(10) + "</div>");
    }
    out.push(pad(8) + "</article>");
  } else {
    out.push(pad(8) + '<article class="card">');
    out.push(pad(10) + `<p class="label">${esc(project.label)}</p>`);
    out.push(pad(10) + `<h3>${esc(project.title)}</h3>`);
    out.push(pad(10) + `<p>${esc(project.description)}</p>`);
    if (project.tags?.length) out.push(...chipRow(project.tags, 10));
    if (project.facts?.length) out.push(...chipRow(project.facts, 10, ' style="margin-top:10px"'));
    if (project.links?.length) out.push(...linkRow(project.links, 10));
    if (project.status) {
      out.push(pad(10) + `<span class="status"><span class="dot"></span>${esc(project.status)}</span>`);
    }
    out.push(pad(8) + "</article>");
  }

  return out.join("\n");
}

function renderBlock(data) {
  const heading = data.heading ?? {};
  const out = [];
  out.push(pad(6) + '<div class="section-head">');
  if (heading.kicker) out.push(pad(8) + `<p class="kicker">${esc(heading.kicker)}</p>`);
  out.push(pad(8) + `<h2>${esc(heading.title)}</h2>`);
  if (heading.intro) out.push(pad(8) + `<p>${esc(heading.intro)}</p>`);
  out.push(pad(6) + "</div>");
  out.push("");
  out.push(pad(6) + '<div class="work-grid">');
  out.push(data.projects.map(renderCard).join("\n\n"));
  out.push(pad(6) + "</div>");
  return out.join("\n");
}

const page = readFileSync(pagePath, "utf8");

if (!page.includes(START) || !page.includes(END)) {
  console.error(`index.html is missing ${START} or ${END}. Nothing was rebuilt.`);
  process.exit(1);
}

let data;
try {
  data = JSON.parse(readFileSync(dataPath, "utf8"));
} catch (error) {
  console.error(`projects.json is not valid JSON: ${error.message}`);
  console.error("Nothing was rebuilt, so the live page is unchanged.");
  process.exit(1);
}

if (!Array.isArray(data.projects) || data.projects.length === 0) {
  console.error('projects.json needs a non-empty "projects" list. Nothing was rebuilt.');
  process.exit(1);
}

const pattern = new RegExp(`${START}[\\s\\S]*?${END}`);
const next = page.replace(pattern, `${START}\n${renderBlock(data)}\n${pad(6)}${END}`);

if (next === page) {
  console.log("index.html is already up to date.");
} else {
  writeFileSync(pagePath, next);
  console.log(`index.html rebuilt from projects.json (${data.projects.length} projects).`);
}
