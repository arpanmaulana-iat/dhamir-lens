import fs from 'fs';
import path from 'path';

const assert = (cond, msg) => {
  if (!cond) {
    console.error(`\n[GAGAL ASSERT] ${msg}`);
    process.exit(1);
  }
};

// Pastikan korpus 44 ayat tidak disentuh sama sekali
const dataPath = path.resolve('src/data/dhamir_data.json');
assert(fs.existsSync(dataPath), 'src/data/dhamir_data.json tidak ditemukan.');

// ============================================================================
// 1. UPGRADE src/App.jsx (TOKEN WARNA ARC, DUAL-ENCODING, ROWGAP DINAMIS, HOVER, ARIA)
// ============================================================================
const appPath = path.resolve('src/App.jsx');
assert(fs.existsSync(appPath), 'src/App.jsx tidak ditemukan.');
let appCode = fs.readFileSync(appPath, 'utf-8');

// 1a. Helper warna token tema & pola garis dual-encoding (idempoten)
const helperArcBlock = `  // Helper warna panah berbasis token tema CSS & pola garis dual-encoding (ramah buta warna)
  const getArcToken = (idx) => \`var(--dl-arc-\${(idx % 3) + 1})\`;
  const getArcDash = (idx) => (idx % 3 === 1 ? '7 4' : idx % 3 === 2 ? '3 3 9 3' : 'none');

  `;

if (!appCode.includes('const getArcToken =')) {
  const anchorExport = 'export default function App() {';
  assert(appCode.includes(anchorExport), 'Anchor export default function App() tidak ditemukan di src/App.jsx.');
  appCode = appCode.replace(anchorExport, `${helperArcBlock}${anchorExport}`);
}

// 1b. Tambahkan state panahHover & rowGapDinamis (idempoten)
if (!appCode.includes('const [panahHover, setPanahHover]')) {
  const anchorState = 'const [panahTerpilih, setPanahTerpilih] = useState(null);';
  assert(appCode.includes(anchorState), 'Anchor state panahTerpilih tidak ditemukan di src/App.jsx.');
  appCode = appCode.replace(
    anchorState,
    `${anchorState}\n    const [panahHover, setPanahHover] = useState(null);\n    const [rowGapDinamis, setRowGapDinamis] = useState(null);`
  );
}

// 1c. Reset panahHover & rowGapDinamis saat pindah kaidah/ayat (tetap pertahankan reset panahTerpilih & kataTerpilih)
if (!appCode.includes('setPanahHover(null);')) {
  appCode = appCode.replace(
    /setPanahTerpilih\(null\);\s*\n(\s*)setKataTerpilih\(null\);/g,
    'setPanahTerpilih(null);\n$1setPanahHover(null);\n$1setRowGapDinamis(null);\n$1setKataTerpilih(null);'
  );
}

// 1d. Perbarui hitungKoordinatPanah: hitung rowGapDinamis anti-infinite-loop + pakai getArcToken/getArcDash
const regexHitung =
  /\/\/ --- ALGORITMA SVG ANTI-TABRAKAN TEKS[\s\S]*?setGarisPanah\(hasil\);\s*\}, \[ayatIdxAktif, dataAktif\.id, perspektifAktif, perspektifIdx, tabUtama\]\);/;
assert(regexHitung.test(appCode), 'Blok hitungKoordinatPanah tidak ditemukan di src/App.jsx.');

const blokHitungV5 = `// --- ALGORITMA SVG ANTI-TABRAKAN TEKS v5 (TOKEN TEMA, DUAL-ENCODING, & ROWGAP DINAMIS ANTI-LOOP) ---
    const hitungKoordinatPanah = useCallback(() => {
      if (!stageRef.current || tabUtama !== 'visualisasi' || !perspektifAktif) return;
      const stageEl = stageRef.current;
      const stageRect = stageEl.getBoundingClientRect();
      const stageW = stageRect.width;

      const allTokenBoxes = Object.entries(tokenRefs.current)
        .filter(([, el]) => Boolean(el))
        .map(([id, el]) => {
          const r = el.getBoundingClientRect();
          return {
            id,
            left: r.left - stageRect.left,
            right: r.right - stageRect.left,
            top: r.top - stageRect.top,
            bottom: r.bottom - stageRect.top,
            cx: r.left - stageRect.left + r.width / 2,
            cy: r.top - stageRect.top + r.height / 2
          };
        });

      const rawItems = perspektifAktif.panah
        .map((item, index) => {
          const elDari = tokenRefs.current[item.dari];
          let elKe = null;
          let targetKey = item.ke;

          if (item.ke === 'external') {
            if (typeof item.ke_segmen === 'number' && externalSegmentRefs.current[item.ke_segmen]) {
              elKe = externalSegmentRefs.current[item.ke_segmen];
              targetKey = \`external_seg_\${item.ke_segmen}\`;
            } else {
              elKe = externalMarjaRef.current;
            }
          } else {
            elKe = tokenRefs.current[item.ke];
          }

          if (!elDari || !elKe) return null;

          const rectDari = elDari.getBoundingClientRect();
          const rectKe = elKe.getBoundingClientRect();

          const dTop = rectDari.top - stageRect.top;
          const dBottom = rectDari.bottom - stageRect.top;
          const kTop = rectKe.top - stageRect.top;
          const kBottom = rectKe.bottom - stageRect.top;

          let mode = 'same';
          if (item.ke === 'external') {
            mode = 'external';
          } else if (dTop - kTop > 30) {
            mode = 'up';
          } else if (kTop - dTop > 30) {
            mode = 'down';
          }

          return {
            item,
            index,
            mode,
            targetKey,
            dTop,
            dBottom,
            kTop,
            kBottom,
            baseStartX: rectDari.left - stageRect.left + rectDari.width / 2,
            baseEndX: rectKe.left - stageRect.left + rectKe.width / 2
          };
        })
        .filter(Boolean);

      const startGroups = new Map();
      const endGroups = new Map();
      rawItems.forEach((entry) => {
        const sKey = \`\${entry.item.dari}_\${entry.mode === 'down' ? 'B' : 'T'}\`;
        if (!startGroups.has(sKey)) startGroups.set(sKey, []);
        startGroups.get(sKey).push(entry);

        const eKey = \`\${entry.targetKey}_\${entry.mode === 'up' || entry.mode === 'external' ? 'B' : 'T'}\`;
        if (!endGroups.has(eKey)) endGroups.set(eKey, []);
        endGroups.get(eKey).push(entry);
      });

      const startOffsetMap = new Map();
      startGroups.forEach((arr) => {
        arr.sort((a, b) => a.baseEndX - b.baseEndX);
        const step = arr.length > 2 ? 16 : 22;
        arr.forEach((entry, rank) => {
          startOffsetMap.set(entry.index, (rank - (arr.length - 1) / 2) * step);
        });
      });

      const endOffsetMap = new Map();
      endGroups.forEach((arr) => {
        arr.sort((a, b) => a.baseStartX - b.baseStartX);
        const isExt = arr[0].mode === 'external';
        const step = isExt ? (arr.length > 2 ? 26 : 32) : (arr.length > 2 ? 16 : 22);
        arr.forEach((entry, rank) => {
          endOffsetMap.set(entry.index, (rank - (arr.length - 1) / 2) * step);
        });
      });

      const sameRowEntries = rawItems.filter((e) => e.mode === 'same');
      sameRowEntries.sort(
        (a, b) => Math.abs(a.baseEndX - a.baseStartX) - Math.abs(b.baseEndX - b.baseStartX)
      );
      const sameTierMap = new Map();
      sameRowEntries.forEach((entry, tier) => sameTierMap.set(entry.index, tier));

      // Hitung tambahan rowGap dinamis jika ada tumpukan tier panah sebaris (> 1 tier) dengan penjaga anti-infinite-loop
      const maxSameTier =
        sameRowEntries.length > 0 ? Math.max(...Array.from(sameTierMap.values())) : 0;
      const targetRowGap = maxSameTier >= 1 ? Math.min(140, 84 + maxSameTier * 26) : null;
      setRowGapDinamis((prev) => (prev === targetRowGap ? prev : targetRowGap));

      const upEntries = rawItems.filter((e) => e.mode === 'external' || e.mode === 'up');
      const upRankMap = new Map();
      upEntries.forEach((entry, rank) => upRankMap.set(entry.index, rank));

      const hasil = rawItems.map((entry) => {
        const { item, index, mode, dTop, dBottom, kTop, kBottom, baseStartX, baseEndX } = entry;
        const startX = baseStartX + (startOffsetMap.get(index) || 0);
        const endX = baseEndX + (endOffsetMap.get(index) || 0);

        let startY = dTop - 4;
        let endY = kTop - 10;
        let path = '';
        let puncakX = (startX + endX) / 2;
        let puncakY = Math.min(startY, endY) - 40;

        if (mode === 'external' || mode === 'up') {
          startY = dTop - 4;
          endY = kBottom + 10;
          const dy = Math.max(24, startY - endY);

          const minX = Math.min(startX, endX) - 10;
          const maxX = Math.max(startX, endX) + 10;
          const blockers = allTokenBoxes.filter(
            (b) =>
              b.id !== item.dari &&
              b.id !== item.ke &&
              b.cy > endY + 6 &&
              b.cy < startY - 6 &&
              b.right > minX &&
              b.left < maxX
          );

          if (blockers.length > 0) {
            const midX = (startX + endX) / 2;
            const rank = upRankMap.get(index) || 0;
            const pilihKiri = midX < stageW / 2;
            const laneX = pilihKiri
              ? Math.max(20, 26 + (rank % 2) * 14)
              : Math.min(stageW - 20, stageW - 26 - (rank % 2) * 14);

            const ctrlY1 = startY - dy * 0.22;
            const ctrlY2 = endY + dy * 0.28;
            path = \`M \${startX} \${startY} C \${laneX} \${ctrlY1}, \${laneX} \${ctrlY2}, \${endX} \${endY}\`;

            const t = 0.5;
            const mt = 1 - t;
            puncakX =
              mt * mt * mt * startX +
              3 * mt * mt * t * laneX +
              3 * mt * t * t * laneX +
              t * t * t * endX;
            puncakY =
              mt * mt * mt * startY +
              3 * mt * mt * t * ctrlY1 +
              3 * mt * t * t * ctrlY2 +
              t * t * t * endY;
          } else {
            const ctrlY1 = startY - dy * 0.48;
            const ctrlY2 = endY + dy * 0.48;
            path = \`M \${startX} \${startY} C \${startX} \${ctrlY1}, \${endX} \${ctrlY2}, \${endX} \${endY}\`;

            const rank = upRankMap.get(index) || 0;
            const t = upEntries.length <= 1 ? 0.52 : 0.45 + (rank % 2) * 0.14;
            const mt = 1 - t;
            puncakX =
              mt * mt * mt * startX +
              3 * mt * mt * t * startX +
              3 * mt * t * t * endX +
              t * t * t * endX;
            puncakY =
              mt * mt * mt * startY +
              3 * mt * mt * t * ctrlY1 +
              3 * mt * t * t * ctrlY2 +
              t * t * t * endY;
          }
        } else if (mode === 'down') {
          startY = dBottom + 4;
          endY = kTop - 10;
          const dy = Math.max(24, endY - startY);
          const ctrlY1 = startY + dy * 0.48;
          const ctrlY2 = endY - dy * 0.48;
          path = \`M \${startX} \${startY} C \${startX} \${ctrlY1}, \${endX} \${ctrlY2}, \${endX} \${endY}\`;
          puncakX = 0.5 * startX + 0.5 * endX;
          puncakY = 0.5 * startY + 0.5 * endY;
        } else {
          startY = dTop - 4;
          endY = kTop - 10;
          const jarakX = Math.abs(endX - startX);
          const topMostY = Math.min(startY, endY);
          const tier = sameTierMap.get(index) || 0;
          const baseArc = Math.min(98, Math.max(50, jarakX * 0.27 + 22)) + tier * 24;
          const ctrlY = Math.max(18, topMostY - baseArc);

          path = \`M \${startX} \${startY} C \${startX} \${ctrlY}, \${endX} \${ctrlY}, \${endX} \${endY}\`;
          puncakX = 0.5 * startX + 0.5 * endX;
          puncakY = 0.125 * startY + 0.75 * ctrlY + 0.125 * endY;
        }

        return {
          ...item,
          index,
          warna: getArcToken(index),
          dasharray: getArcDash(index),
          startX,
          startY,
          endX,
          endY,
          path,
          puncakX,
          puncakY,
          markerId: \`arrow-\${dataAktif.id}-\${ayatIdxAktif}-\${perspektifIdx}-\${index}\`
        };
      });

      setGarisPanah(hasil);
    }, [ayatIdxAktif, dataAktif.id, perspektifAktif, perspektifIdx, tabUtama]);`;

appCode = appCode.replace(regexHitung, blokHitungV5);

// 1e. Perbarui blok render <svg> panah: pakai panahAktif (hover || klik), marker proporsional fokus, dual-encoding dasharray
const regexSvgBlock = /\{tampilkanPanah && \(\s*<svg[\s\S]*?<\/svg>\s*\)\}/;
assert(regexSvgBlock.test(appCode), 'Blok SVG panah tidak ditemukan di src/App.jsx.');

const svgBlockV5 = `{tampilkanPanah && (() => {
                      const panahAktif = panahHover !== null ? panahHover : panahTerpilih;
                      return (
                        <svg className="absolute inset-0 w-full h-full pointer-events-none z-20 overflow-visible">
                          <defs>
                            {garisPanah.map((g) => {
                              const isFokus = panahAktif === g.index;
                              const mSize = isFokus ? 31 : 25;
                              return (
                                <marker
                                  key={g.markerId}
                                  id={g.markerId}
                                  viewBox="0 0 24 24"
                                  markerWidth={mSize}
                                  markerHeight={mSize}
                                  refX="19"
                                  refY="12"
                                  orient="auto"
                                  markerUnits="userSpaceOnUse"
                                >
                                  <path
                                    d="M 2 2.5 L 22 12 L 2 21.5 L 7 12 Z"
                                    fill={g.warna}
                                  />
                                </marker>
                              );
                            })}
                          </defs>

                          {garisPanah.map((g) => {
                            const isRedup = panahAktif !== null && panahAktif !== g.index;
                            const isFokus = panahAktif === g.index;

                            return (
                              <g
                                key={g.index}
                                style={{
                                  opacity: isRedup ? 0.16 : 1,
                                  transition: 'opacity 180ms ease'
                                }}
                              >
                                <path
                                  d={g.path}
                                  fill="none"
                                  stroke={g.warna}
                                  strokeWidth={isFokus ? '4.2' : '3.2'}
                                  strokeLinecap="round"
                                  strokeDasharray={g.dasharray}
                                  className={isFokus && g.dasharray !== 'none' ? 'animate-panah' : ''}
                                  markerEnd={\`url(#\${g.markerId})\`}
                                />
                                {/* Titik Pangkal (Origin Dot) pada Dhamir */}
                                <circle
                                  cx={g.startX}
                                  cy={g.startY}
                                  r={isFokus ? '6' : '5.2'}
                                  fill={g.warna}
                                  stroke="var(--dl-canvas-a, #ffffff)"
                                  strokeWidth="2.4"
                                />
                                {/* Lencana Nomor Panah */}
                                <circle
                                  cx={g.puncakX}
                                  cy={g.puncakY}
                                  r={isFokus ? '13' : '12'}
                                  fill={g.warna}
                                  stroke="var(--dl-canvas-a, #ffffff)"
                                  strokeWidth="2.5"
                                />
                                <text
                                  x={g.puncakX}
                                  y={g.puncakY + 4}
                                  textAnchor="middle"
                                  fill="#ffffff"
                                  fontSize="12"
                                  fontWeight="bold"
                                >
                                  {g.index + 1}
                                </text>
                              </g>
                            );
                          })}
                        </svg>
                      );
                    })()}`;

appCode = appCode.replace(regexSvgBlock, svgBlockV5);

// 1f. Oper --dl-row-gap-dyn ke kontainer baris kata Arab (tanpa merusak data-arab-scale)
const regexTokenContainer =
  /<div\s+dir="rtl"\s+lang="ar"\s+(?:style=\{\{[^}]*\}\}\s+)?className="font-arab flex flex-wrap justify-center items-baseline[^"]*"\s*>/;
assert(regexTokenContainer.test(appCode), 'Kontainer token Arab tidak ditemukan di src/App.jsx.');

appCode = appCode.replace(
  regexTokenContainer,
  `<div
                      dir="rtl"
                      lang="ar"
                      style={{ '--dl-row-gap-dyn': rowGapDinamis ? \`\${rowGapDinamis}px\` : '0px' }}
                      className="font-arab flex flex-wrap justify-center items-baseline gap-x-4 sm:gap-x-6 gap-y-16 text-3xl sm:text-5xl relative z-10"
                    >`
);

// 1g. Tambahkan aria-pressed={terpilih} pada tombol token kata Arab
if (!appCode.includes('aria-pressed={terpilih}')) {
  const anchorTokenBtn = 'onClick={() => setKataTerpilih(token)}';
  assert(appCode.includes(anchorTokenBtn), 'Anchor tombol token kata tidak ditemukan di src/App.jsx.');
  appCode = appCode.replace(
    anchorTokenBtn,
    `aria-pressed={terpilih}\n                            ${anchorTokenBtn}`
  );
}

// 1h. Sinkronkan kartu "Rincian Jalur Panah Rujukan" dengan token tema, indikator dual-encoding garis, & panahHover
const regexRincianPanah =
  /\{perspektifAktif\.panah\.map\(\(p, idx\) => \{[\s\S]*?<\/button>\s*\);\s*\}\)\}/;
assert(regexRincianPanah.test(appCode), 'Blok Rincian Jalur Panah Rujukan tidak ditemukan di src/App.jsx.');

const rincianPanahV5 = `{perspektifAktif.panah.map((p, idx) => {
                          const aktif = panahTerpilih === idx;
                          const sedangDisorot =
                            (panahHover !== null ? panahHover : panahTerpilih) === idx;
                          const warnaTema = getArcToken(idx);
                          const polaGaris = getArcDash(idx);
                          return (
                            <button
                              key={idx}
                              type="button"
                              aria-pressed={aktif}
                              onMouseEnter={() => setPanahHover(idx)}
                              onMouseLeave={() => setPanahHover(null)}
                              onClick={() => setPanahTerpilih(aktif ? null : idx)}
                              style={{
                                borderColor: sedangDisorot ? warnaTema : 'var(--dl-line, #d6d3d1)'
                              }}
                              className={\`text-left p-3.5 rounded-xl border-2 transition flex items-start gap-3 \${
                                sedangDisorot ? 'bg-stone-50 shadow-sm' : 'bg-white hover:bg-stone-50'
                              }\`}
                            >
                              <div className="flex flex-col items-center gap-1.5 shrink-0 mt-0.5">
                                <span
                                  style={{ backgroundColor: warnaTema }}
                                  className="w-6 h-6 rounded-full text-white text-xs font-extrabold flex items-center justify-center shadow-sm"
                                >
                                  {idx + 1}
                                </span>
                                <svg
                                  width="28"
                                  height="6"
                                  viewBox="0 0 28 6"
                                  aria-hidden="true"
                                  className="overflow-visible"
                                >
                                  <line
                                    x1="1"
                                    y1="3"
                                    x2="27"
                                    y2="3"
                                    stroke={warnaTema}
                                    strokeWidth="2.8"
                                    strokeLinecap="round"
                                    strokeDasharray={polaGaris}
                                  />
                                </svg>
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-sm font-bold text-slate-900">
                                  {renderLabelPanah(p.label)}
                                </div>
                                <p className="text-xs sm:text-sm text-slate-700 mt-1 leading-relaxed">
                                  {p.penjelasan_singkat}
                                </p>
                              </div>
                            </button>
                          );
                        })}`;

appCode = appCode.replace(regexRincianPanah, rincianPanahV5);

// Reset panahHover saat ganti perspektif mufasir
appCode = appCode.replace(
  'setPerspektifIdx(idx);\n                            setPanahTerpilih(null);',
  'setPerspektifIdx(idx);\n                            setPanahTerpilih(null);\n                            setPanahHover(null);'
);

// Pastikan tidak ada sisa g.warna/p.warna yang mem-bypass token tema
assert(appCode.includes('getArcToken(index)'), 'Mapping getArcToken di SVG gagal.');
assert(appCode.includes('getArcToken(idx)'), 'Mapping getArcToken di Rincian Jalur Panah gagal.');
assert(appCode.includes('aria-pressed={terpilih}'), 'Atribut aria-pressed gagal ditambahkan.');

fs.writeFileSync(appPath, appCode, 'utf-8');
console.log('[1/3] src/App.jsx diperbarui ke v5 (token tema panah, dual-encoding, rowGap dinamis, hover-preview, aria-pressed).');

// ============================================================================
// 2. UPGRADE src/styles/manuscript-theme.css (PALET 3 TEMA + TOKEN ARC + ROWGAP MAX)
// ============================================================================
const cssPath = path.resolve('src/styles/manuscript-theme.css');
assert(fs.existsSync(cssPath), 'src/styles/manuscript-theme.css tidak ditemukan.');
let cssCode = fs.readFileSync(cssPath, 'utf-8');

// 2a. Tema Kertas: Putih Porselen Cerah & Mewah (beda tegas dari Sepia, tanpa undertone krem kusam)
const regexKertasRoot = /:root,\s*\nhtml\[data-theme="kertas"\]\s*\{[\s\S]*?\n\}/;
assert(regexKertasRoot.test(cssCode), 'Blok tema Kertas tidak ditemukan di manuscript-theme.css.');

const kertasV5 = `:root,
html[data-theme="kertas"] {
  --dl-bg: #F6F8FA;
  --dl-bg2: #EDF1F4;
  --dl-surf: #FFFFFF;
  --dl-surf2: #F8FAFB;
  --dl-panel: #EFF5F3;
  --dl-ink: #0F231E;
  --dl-ink-soft: #2B403A;
  --dl-muted: #586B66;
  --dl-gold: #B07E20;
  --dl-gold-hi: #CFA044;
  --dl-gold-deep: #8A5E12;
  --dl-line: #DCE4E2;
  --dl-line-strong: #C9B27C;
  --dl-accent: #0B5544;
  --dl-accent-bg: #E8F4F0;
  --dl-btn-primary-bg: #0B5544;
  --dl-btn-primary-ink: #FFFFFF;
  --dl-btn-primary-border: #084033;
  --dl-active-bg: #D9A63B;
  --dl-active-ink: #11221D;
  --dl-opt-bg: #EDF2F1;
  --dl-opt-ink: #0F231E;
  --dl-opt-border: #C5D3CF;
  --dl-canvas-a: #FFFFFF;
  --dl-canvas-b: #FCFDFE;
  --dl-header-bg: #FFFFFF;
  --dl-header-ink: #0F231E;
  --dl-header-sub: #586B66;
  --dl-nav-track: #EEF2F1;
  --dl-nav-active-bg: #0B5544;
  --dl-nav-active-ink: #FFFFFF;
  --dl-arc-1: #0B5544;
  --dl-arc-2: #B87A14;
  --dl-arc-3: #2C5282;
  --dl-shadow: 0 12px 32px -20px rgba(15, 35, 30, 0.14), 0 2px 8px -3px rgba(15, 35, 30, 0.05);
  --dl-mesh:
    radial-gradient(940px 560px at 6% -6%, rgba(11, 85, 68, 0.055), transparent 58%),
    radial-gradient(820px 520px at 95% 4%, rgba(184, 138, 46, 0.055), transparent 56%),
    linear-gradient(175deg, #FCFDFE, #F4F7F9 55%, #F6F8FA);
  --dl-arab-font: "Scheherazade New", "Amiri", serif;
  --dl-star: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cg fill='%23000'%3E%3Crect x='5' y='5' width='14' height='14'/%3E%3Crect x='5' y='5' width='14' height='14' transform='rotate(45 12 12)'/%3E%3C/g%3E%3C/svg%3E");
  --dl-khatam-light: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Cg fill='none' stroke='%23B88A2E' stroke-width='1.05' opacity='0.055'%3E%3Crect x='24' y='24' width='52' height='52'/%3E%3Crect x='24' y='24' width='52' height='52' transform='rotate(45 50 50)'/%3E%3Ccircle cx='50' cy='50' r='11'/%3E%3C/g%3E%3C/svg%3E");
  --dl-khatam-dark: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Cg fill='none' stroke='%23F2C866' stroke-width='1.2' opacity='0.13'%3E%3Crect x='24' y='24' width='52' height='52'/%3E%3Crect x='24' y='24' width='52' height='52' transform='rotate(45 50 50)'/%3E%3Ccircle cx='50' cy='50' r='11'/%3E%3C/g%3E%3C/svg%3E");
  --ic-home: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23000' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M3 10.5L12 3l9 7.5'/%3E%3Cpath d='M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5'/%3E%3C/svg%3E");
  --ic-map: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23000' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Ccircle cx='12' cy='12' r='9'/%3E%3Cpolygon points='16.2 7.8 14.1 14.1 7.8 16.2 9.9 9.9 16.2 7.8'/%3E%3C/svg%3E");
  --ic-book: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23000' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M2 4h7a4 4 0 0 1 3 1.4A4 4 0 0 1 15 4h7v15h-7a3 3 0 0 0-3 2 3 3 0 0 0-3-2H2z'/%3E%3Cline x1='12' y1='5.4' x2='12' y2='21'/%3E%3C/svg%3E");
  --ic-gloss: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23000' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M4 19.5A2.5 2.5 0 0 1 6.5 17H20'/%3E%3Cpath d='M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z'/%3E%3Cline x1='9' y1='7' x2='16' y2='7'/%3E%3Cline x1='9' y1='11' x2='15' y2='11'/%3E%3C/svg%3E");
  --ic-quiz: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23000' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M12 20h9'/%3E%3Cpath d='M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z'/%3E%3C/svg%3E");
}`;

cssCode = cssCode.replace(regexKertasRoot, kertasV5);

// 2b. Tema Sepia: Perkamen Antik Hangat (terakota/mahoni/oker, 0% hijau/biru dingin)
const regexSepiaRoot = /html\[data-theme="sepia"\]\s*\{[\s\S]*?\n\}/;
assert(regexSepiaRoot.test(cssCode), 'Blok tema Sepia tidak ditemukan di manuscript-theme.css.');

const sepiaV5 = `html[data-theme="sepia"] {
  --dl-bg: #E8D9BC;
  --dl-bg2: #DCC8A3;
  --dl-surf: #F5EBD6;
  --dl-surf2: #EDE0C5;
  --dl-panel: #E3D1B0;
  --dl-ink: #2B1C10;
  --dl-ink-soft: #4A3320;
  --dl-muted: #694E37;
  --dl-gold: #8A4B14;
  --dl-gold-hi: #B87932;
  --dl-gold-deep: #66340C;
  --dl-line: #CFB68A;
  --dl-line-strong: #AD7E3E;
  --dl-accent: #8C3B1E;
  --dl-accent-bg: #EFE0CE;
  --dl-btn-primary-bg: #6B3812;
  --dl-btn-primary-ink: #FDF6E8;
  --dl-btn-primary-border: #4F270B;
  --dl-active-bg: #C48832;
  --dl-active-ink: #24160A;
  --dl-opt-bg: #DFCCA8;
  --dl-opt-ink: #2B1C10;
  --dl-opt-border: #BA9A67;
  --dl-canvas-a: #FAF1DE;
  --dl-canvas-b: #EDE0C2;
  --dl-header-bg: #EFE1C4;
  --dl-header-ink: #2B1C10;
  --dl-header-sub: #694E37;
  --dl-nav-track: #E2CFA9;
  --dl-nav-active-bg: #6B3812;
  --dl-nav-active-ink: #FDF6E8;
  --dl-arc-1: #8C3B1E;
  --dl-arc-2: #A66A14;
  --dl-arc-3: #5E261C;
  --dl-shadow: 0 14px 32px -20px rgba(64, 38, 12, 0.30), 0 3px 10px -4px rgba(64, 38, 12, 0.12);
  --dl-mesh:
    radial-gradient(880px 540px at 8% -4%, rgba(173, 126, 62, 0.22), transparent 60%),
    radial-gradient(760px 500px at 94% 8%, rgba(140, 59, 30, 0.14), transparent 58%),
    linear-gradient(172deg, #EFE2C6, #E2CFA9 55%, #E8D9BC);
}`;

cssCode = cssCode.replace(regexSepiaRoot, sepiaV5);

// 2c. Tema Zamrud: Tambahkan --dl-arc-1/2/3 kontras tinggi mewah (emas terang, toska zamrud, koral lembut)
const regexZamrudRoot = /html\[data-theme="zamrud"\]\s*\{[\s\S]*?\n\}/;
assert(regexZamrudRoot.test(cssCode), 'Blok tema Zamrud tidak ditemukan di manuscript-theme.css.');

const zamrudV5 = `html[data-theme="zamrud"] {
  --dl-bg: #04211B;
  --dl-bg2: #07332A;
  --dl-surf: #0A2A23;
  --dl-surf2: #0E3A30;
  --dl-panel: #08241E;
  --dl-ink: #F3EAD8;
  --dl-ink-soft: #CDE0D7;
  --dl-muted: #A8C4B7;
  --dl-gold: #F2C866;
  --dl-gold-hi: #FBE7B4;
  --dl-gold-deep: #9E7320;
  --dl-line: #1D4C40;
  --dl-line-strong: #9E7320;
  --dl-accent: #45E3C5;
  --dl-accent-bg: rgba(14, 124, 99, 0.24);
  --dl-btn-primary-bg: #13614E;
  --dl-btn-primary-ink: #FBE7B4;
  --dl-btn-primary-border: #C89E46;
  --dl-active-bg: #F2C866;
  --dl-active-ink: #04211B;
  --dl-opt-bg: #134237;
  --dl-opt-ink: #FBE7B4;
  --dl-opt-border: #C89E46;
  --dl-canvas-a: #0C332B;
  --dl-canvas-b: #06211B;
  --dl-header-bg: #031915;
  --dl-header-ink: #FBE7B4;
  --dl-header-sub: #A8C4B7;
  --dl-nav-track: #082F27;
  --dl-nav-active-bg: #F2C866;
  --dl-nav-active-ink: #04211B;
  --dl-arc-1: #F2C866;
  --dl-arc-2: #45E3C5;
  --dl-arc-3: #F28B72;
  --dl-shadow: 0 24px 50px -24px rgba(0, 0, 0, 0.78), 0 6px 16px -6px rgba(0, 0, 0, 0.5);
  --dl-mesh:
    radial-gradient(980px 640px at 8% -6%, rgba(63, 217, 188, 0.16), transparent 62%),
    radial-gradient(840px 580px at 95% 8%, rgba(242, 200, 102, 0.14), transparent 60%),
    linear-gradient(170deg, #04211B, #07332A 52%, #04211B);
}`;

cssCode = cssCode.replace(regexZamrudRoot, zamrudV5);

// 2d. Hapus blok v5 lama bila ada lalu tambahkan aturan penyempurnaan v5 (idempoten)
cssCode = cssCode.replace(/\n\/\* === DHAMIR-LENS v5 START === \*\/[\s\S]*?\/\* === DHAMIR-LENS v5 END === \*\/\n?/g, '');

const patchCssV5 = `
/* === DHAMIR-LENS v5 START === */
/* 1. ROW-GAP DINAMIS ANTI-TABRAK TIER (MENYATU DENGAN KONTROL SPASI BARIS DRAWER) */
html[data-arab-gap="standar"] .kanvas-mushaf div.font-arab.flex {
  --dl-row-gap-base: 4.5rem;
  row-gap: max(var(--dl-row-gap-base), var(--dl-row-gap-dyn, 0px)) !important;
}
html[data-arab-gap="lega"] .kanvas-mushaf div.font-arab.flex {
  --dl-row-gap-base: 5.5rem;
  row-gap: max(var(--dl-row-gap-base), var(--dl-row-gap-dyn, 0px)) !important;
}
html[data-arab-gap="ekstra"] .kanvas-mushaf div.font-arab.flex {
  --dl-row-gap-base: 6.75rem;
  row-gap: max(var(--dl-row-gap-base), var(--dl-row-gap-dyn, 0px)) !important;
}

/* 2. TEMA KERTAS v5: PUTIH PORSELEN CERAH, ROYAL EMERALD, & EMAS SAMPANYE (TEGAS BEDA DARI SEPIA) */
html[data-theme="kertas"] .kanvas-mushaf {
  background: linear-gradient(180deg, #FFFFFF 0%, #FCFDFE 100%) !important;
  border: 2px solid #CEB882 !important;
  box-shadow: inset 0 0 0 5px #FFFFFF, inset 0 0 0 6.5px #E8EEF0, 0 16px 36px -22px rgba(15, 35, 30, 0.16) !important;
}
html[data-theme="kertas"] .kanvas-mushaf::after {
  background-color: #B88A2E !important;
  opacity: 0.28 !important;
}
html[data-theme="kertas"] .kanvas-mushaf > div.absolute {
  background-color: #F7FAF9 !important;
  border-color: #C7D7D2 !important;
  color: #0B5544 !important;
}
html[data-theme="kertas"] main aside button.bg-emerald-950,
html[data-theme="kertas"] main .lg\\:hidden button.bg-emerald-950 {
  background: linear-gradient(135deg, #F4FAF8 0%, #EAF4F0 100%) !important;
  border: 1.5px solid #B6CFC7 !important;
  border-left: 4px solid #0B5544 !important;
  color: #0F231E !important;
}

/* 3. TEMA SEPIA v5: 0% HIJAU/BIRU DINGIN (TERAKOTA HANGAT + OKER + TAUPE) */
html[data-theme="sepia"] main .bg-emerald-100\\/90,
html[data-theme="sepia"] main .kanvas-mushaf .bg-emerald-100\\/90,
html[data-theme="sepia"] main button.bg-emerald-50 {
  background-color: #EFE0D4 !important;
  border-color: #9E5132 !important;
  color: #4A1D0C !important;
}
html[data-theme="sepia"] main .bg-emerald-600 {
  background-color: #8C3B1E !important;
  border-color: #692A14 !important;
}
html[data-theme="sepia"] main .kanvas-mushaf .border-emerald-600 {
  border-color: #8C3B1E !important;
}
html[data-theme="sepia"] main .bg-sky-50,
html[data-theme="sepia"] main .bg-sky-100\\/85 {
  background-color: #E7DED3 !important;
  border-color: #8A745E !important;
  color: #3D2E20 !important;
}
html[data-theme="sepia"] main .bg-sky-500 {
  background-color: #7D654E !important;
}
html[data-theme="sepia"] main .text-sky-950,
html[data-theme="sepia"] main .text-sky-900 {
  color: #3D2E20 !important;
}

/* 4. TEMA ZAMRUD v5: WARNA ARC ASLI TAJAM TANPA OVER-BRIGHTNESS FILTER */
html[data-theme="zamrud"] .kanvas-mushaf svg g path,
html[data-theme="zamrud"] .kanvas-mushaf svg marker path {
  filter: drop-shadow(0 0 2px rgba(0, 0, 0, 0.45)) !important;
}
/* === DHAMIR-LENS v5 END === */
`;

cssCode = cssCode.trimEnd() + '\n' + patchCssV5;
assert(cssCode.includes('--dl-arc-1: #0B5544;'), 'Token --dl-arc Kertas gagal ditulis.');
assert(cssCode.includes('--dl-arc-1: #8C3B1E;'), 'Token --dl-arc Sepia gagal ditulis.');
assert(cssCode.includes('--dl-arc-1: #F2C866;'), 'Token --dl-arc Zamrud gagal ditulis.');
assert(cssCode.includes('data-arab-scale="xl"'), 'Aturan data-arab-scale tidak boleh hilang.');

fs.writeFileSync(cssPath, cssCode, 'utf-8');
console.log('[2/3] src/styles/manuscript-theme.css diperbarui ke v5 (3 palet tema + token --dl-arc + rowGap max).');

// ============================================================================
// 3. FIX MEMORY LEAK LISTENER HMR DI src/styles/manuscript-boot.js
// ============================================================================
const bootPath = path.resolve('src/styles/manuscript-boot.js');
assert(fs.existsSync(bootPath), 'src/styles/manuscript-boot.js tidak ditemukan.');
let bootCode = fs.readFileSync(bootPath, 'utf-8');

// 3a. Panggil cleanup listener lama di awal bootManuscriptUI()
if (!bootCode.includes('window.__dlCleanup?.()')) {
  bootCode = bootCode.replace(
    'if (typeof document === "undefined") return;',
    'if (typeof document === "undefined") return;\n  if (typeof window !== "undefined") window.__dlCleanup?.();'
  );
}

// 3b. Ubah listener keydown & scroll anonim menjadi named handler + simpan ke window.__dlCleanup
const regexKeydown = /document\.addEventListener\("keydown", \(e\) => \{\s*if \(e\.key === "Escape"\) setOpen\(false\);\s*\}\);/;
if (regexKeydown.test(bootCode)) {
  bootCode = bootCode.replace(
    regexKeydown,
    'const onKeyDown = (e) => { if (e.key === "Escape") setOpen(false); };\n  document.addEventListener("keydown", onKeyDown);'
  );
}

const regexScroll = /window\.addEventListener\("scroll", \(\) => \{\s*topBtn\.classList\.toggle\("show", window\.scrollY > 360\);\s*\}, \{ passive: true \}\);/;
if (regexScroll.test(bootCode)) {
  bootCode = bootCode.replace(
    regexScroll,
    `const onScroll = () => { topBtn.classList.toggle("show", window.scrollY > 360); };
  window.addEventListener("scroll", onScroll, { passive: true });

  window.__dlCleanup = () => {
    document.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("scroll", onScroll);
  };`
  );
}

// 3c. Sinkronkan meta theme-color tema Kertas ke #FFFFFF
bootCode = bootCode.replace(
  'const THEME_COLORS = { kertas: "#F8F6F0", sepia: "#EFE1C4", zamrud: "#031915" };',
  'const THEME_COLORS = { kertas: "#FFFFFF", sepia: "#EFE1C4", zamrud: "#031915" };'
);

assert(bootCode.includes('window.__dlCleanup?.()'), 'Cleanup HMR di manuscript-boot.js gagal dipasang.');
assert(bootCode.includes('window.__dlCleanup = () =>'), 'Fungsi __dlCleanup di manuscript-boot.js gagal didefinisikan.');

fs.writeFileSync(bootPath, bootCode, 'utf-8');
console.log('[3/3] src/styles/manuscript-boot.js diperbarui ke v5 (cleanup listener HMR bebas memory leak).');

console.log('\n======================================================================');
console.log('[SUKSES 100%] DHAMIR-LENS v5 SIAP DIBUILD! Jalankan: npm run build');
console.log('======================================================================');