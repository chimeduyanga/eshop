// Writes the placeholder artwork referenced by src/db/seed-data.ts into public/placeholders/.
// Original, generated art (ASSUMPTION E2: replaced by real photography before launch). Deterministic output.
// Run: node scripts/gen-placeholders.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { categories, products } from "../src/db/seed-data.ts";

const OUT = join(import.meta.dirname, "..", "public", "placeholders");
mkdirSync(OUT, { recursive: true });

// Warm palette: [background top, background bottom, object fill, object shade]
const PALETTES: Record<string, [string, string, string, string]> = {
  living: ["#efe6da", "#dccbb6", "#8a5a3b", "#6e4630"],
  lighting: ["#f3ead9", "#e2cfae", "#efe3cc", "#c9a97a"],
  ceramics: ["#ece4d8", "#d9c9b3", "#d8c6a8", "#b49a78"],
  textiles: ["#efe8dd", "#ddd0bd", "#d9cdb9", "#b8a68b"],
  knitwear: ["#eee6dc", "#dbcbb8", "#d8ccbb", "#b5a48c"],
  accessories: ["#efe5d8", "#dcc8b0", "#b07a4a", "#8c5d36"],
};

// One simple silhouette per category, drawn in a 400×500 box (product cards are 4:5).
function shape(category: string, fill: string, shade: string, variant: number) {
  const dx = variant === 2 ? 14 : 0;
  switch (category) {
    case "living":
      return `<ellipse cx="${200 + dx}" cy="215" rx="110" ry="22" fill="${fill}"/>
<path d="M${175 + dx} 235 Q${150 + dx} 320 ${175 + dx} 400 L${225 + dx} 400 Q${250 + dx} 320 ${225 + dx} 235 Z" fill="${shade}"/>
<ellipse cx="${200 + dx}" cy="402" rx="60" ry="10" fill="${shade}" opacity=".5"/>`;
    case "lighting":
      return `<path d="M${130 + dx} 250 L${270 + dx} 250 L${245 + dx} 150 L${155 + dx} 150 Z" fill="${fill}" stroke="${shade}" stroke-width="3"/>
<rect x="${192 + dx}" y="250" width="16" height="110" fill="${shade}"/>
<ellipse cx="${200 + dx}" cy="370" rx="55" ry="16" fill="${shade}"/>
<circle cx="${200 + dx}" cy="230" r="70" fill="#fff6dc" opacity=".35"/>`;
    case "ceramics":
      return `<path d="M${170 + dx} 140 L${230 + dx} 140 L${225 + dx} 175 Q${285 + dx} 240 ${255 + dx} 390 L${145 + dx} 390 Q${115 + dx} 240 ${175 + dx} 175 Z" fill="${fill}" stroke="${shade}" stroke-width="2"/>
${[0, 1, 2, 3, 4, 5].map((i) => `<circle cx="${165 + dx + ((i * 37) % 80)}" cy="${230 + ((i * 53) % 140)}" r="2.5" fill="${shade}"/>`).join("")}`;
    case "textiles":
      return `<rect x="${110 + dx}" y="150" width="180" height="240" rx="10" fill="${fill}" stroke="${shade}" stroke-width="2"/>
${[0, 1, 2, 3, 4, 5, 6].map((i) => `<line x1="${110 + dx}" y1="${180 + i * 30}" x2="${290 + dx}" y2="${180 + i * 30}" stroke="${shade}" stroke-width="2" opacity=".6"/>`).join("")}
${[0, 1, 2, 3, 4].map((i) => `<line x1="${140 + dx + i * 30}" y1="150" x2="${140 + dx + i * 30}" y2="390" stroke="${shade}" stroke-width="2" opacity=".6"/>`).join("")}`;
    case "knitwear":
      return `<path d="M${150 + dx} 150 L${250 + dx} 150 L${320 + dx} 200 L${295 + dx} 250 L${265 + dx} 230 L${265 + dx} 390 L${135 + dx} 390 L${135 + dx} 230 L${105 + dx} 250 L${80 + dx} 200 Z" fill="${fill}" stroke="${shade}" stroke-width="2" stroke-linejoin="round"/>
<path d="M${178 + dx} 150 Q${200 + dx} 175 ${222 + dx} 150" fill="none" stroke="${shade}" stroke-width="3"/>
<line x1="${135 + dx}" y1="375" x2="${265 + dx}" y2="375" stroke="${shade}" stroke-width="2"/>`;
    default:
      return `<path d="M${130 + dx} 210 L${270 + dx} 210 L${285 + dx} 390 L${115 + dx} 390 Z" fill="${fill}"/>
<path d="M${165 + dx} 215 Q${165 + dx} 140 ${200 + dx} 140 Q${235 + dx} 140 ${235 + dx} 215" fill="none" stroke="${shade}" stroke-width="7"/>
<line x1="${130 + dx}" y1="235" x2="${270 + dx}" y2="235" stroke="${shade}" stroke-width="2" opacity=".6"/>`;
  }
}

function svg(category: string, label: string, variant: number, override?: string) {
  const [top, bottom, fill, shade] = PALETTES[category] ?? PALETTES.living;
  const f = override ?? fill;
  const bg = variant === 2 ? [bottom, top] : [top, bottom];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500" role="img" aria-label="${label}">
<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bg[0]}"/><stop offset="1" stop-color="${bg[1]}"/></linearGradient></defs>
<rect width="400" height="500" fill="url(#g)"/>
<rect y="400" width="400" height="100" fill="${shade}" opacity=".08"/>
${shape(category, f, shade, variant)}
<text x="200" y="465" text-anchor="middle" font-family="Georgia, serif" font-size="18" fill="${shade}" opacity=".75">${label}</text>
</svg>
`;
}

let written = 0;
const write = (name: string, body: string) => {
  writeFileSync(join(OUT, `${name}.svg`), body);
  written++;
};

for (const c of categories) write(`cat-${c.slug}`, svg(c.slug, c.name, 1));
for (const p of products) {
  p.gallery.forEach((url, i) => {
    const name = url.replace("/placeholders/", "").replace(".svg", "");
    write(name, svg(p.category, p.name, i + 1, p.colors?.[0]?.hex));
  });
  for (const c of p.colors ?? []) {
    if (!c.image || p.gallery.includes(c.image)) continue;
    write(c.image.replace("/placeholders/", "").replace(".svg", ""), svg(p.category, `${p.name} · ${c.name}`, 1, c.hex));
  }
}
console.log(`wrote ${written} placeholder images to ${OUT}`);
