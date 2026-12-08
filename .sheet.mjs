import { createRequire } from "module";
import fs from "fs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const dir = process.argv[2], outp = process.argv[3], names = process.argv[4].split(","), cols = Number(process.argv[5] || 3);
const html = `<body style="margin:0;background:#222;display:grid;grid-template-columns:repeat(${cols},1fr);gap:6px;padding:6px;font:12px sans-serif;color:#fff">${names.map((n) => `<div><div>${n}</div><img style="width:100%" src="data:image/webp;base64,${fs.readFileSync(`${dir}/${n}.webp`).toString("base64")}"></div>`).join("")}</body>`;
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1500, height: 900 } });
await p.setContent(html); await p.waitForTimeout(500); await p.screenshot({ path: outp, fullPage: true }); await b.close();
