import React, { useState, useEffect, useRef, useCallback } from 'react';
  import dhamirData from './data/dhamir_data.json';
  import { penelitiInfo, definisiDhamir, glosariumData, kuisData } from './data/ui_content.js';
  
  // Helper penghapus harakat untuk pencarian Arab di Glosarium & Indeks
  const normalisasiArab = (teks = '') =>
    teks.replace(/[\u064B-\u065F\u0670\u0640]/g, '').trim();
  
  // Helper merender teks Indonesia yang mengandung sisipan kata Arab agar font Arab besar, tidak putus harakat, dan aman RTL/LTR
  const renderTeksCampuran = (teks) => {
    if (!teks) return null;
    const bagian = teks.split(/([\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]+(?:\s+[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]+)*)/g);
    return bagian.map((segmen, idx) => {
      if (/[\u0600-\u06FF]/.test(segmen)) {
        return (
          <bdi
            key={idx}
            lang="ar"
            dir="rtl"
            className="font-arab text-xl sm:text-2xl font-bold text-emerald-950 px-1 inline-block leading-normal align-middle"
          >
            {segmen}
          </bdi>
        );
      }
      return <span key={idx}>{segmen}</span>;
    });
  };
  
  // Helper memecah string pada '/' HANYA di luar tanda kurung (...) agar "(Manusia / Mereka)" tidak terbelah
  const splitLuarKurung = (teks) => {
    const hasil = [];
    let depth = 0;
    let buf = '';
    for (let i = 0; i < teks.length; i++) {
      const ch = teks[i];
      if (ch === '(') depth++;
      else if (ch === ')' && depth > 0) depth--;
      if (ch === '/' && depth === 0) {
        if (buf.trim()) hasil.push(buf.trim());
        buf = '';
      } else {
        buf += ch;
      }
    }
    if (buf.trim()) hasil.push(buf.trim());
    return hasil;
  };

  // Helper merender Lencana Marja' Eksternal dengan isolasi RTL/LTR (<bdi>) & ref per segmen
  const renderMarjaEksternal = (teks, segmentRefs) => {
    if (!teks) return 'مرجع خارجي (Rujukan Konteks)';
    const segmenPerGarisMiring = splitLuarKurung(teks);
    return (
      <span className="inline-flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
        {segmenPerGarisMiring.map((segmen, idx) => {
          const match = segmen.match(/^([\u0600-\u06FF\s\u064B-\u065F\u0670—–-]+)\s*(\(.+\))?$/);
          const setSegRef = (el) => {
            if (segmentRefs && segmentRefs.current) {
              segmentRefs.current[idx] = el;
            }
          };
          if (match) {
            const arab = match[1].trim();
            const latin = match[2] ? match[2].trim() : '';
            return (
              <React.Fragment key={idx}>
                {idx > 0 && <span className="text-amber-400/70 font-sans select-none">/</span>}
                <span ref={setSegRef} className="inline-flex items-center gap-1.5 px-1">
                  <bdi lang="ar" dir="rtl" className="font-arab text-xl sm:text-2xl font-bold text-amber-200">
                    {arab}
                  </bdi>
                  {latin && (
                    <bdi dir="ltr" className="font-sans text-xs sm:text-sm font-semibold text-emerald-100">
                      {latin}
                    </bdi>
                  )}
                </span>
              </React.Fragment>
            );
          }
          return (
            <React.Fragment key={idx}>
              {idx > 0 && <span className="text-amber-400/70 font-sans select-none">/</span>}
              <span ref={setSegRef} className="inline-flex items-center px-1">
                <bdi dir="auto" className="text-sm sm:text-base font-bold">
                  {segmen}
                </bdi>
              </span>
            </React.Fragment>
          );
        })}
      </span>
    );
  };
  
  
  // Helper merender label jalur panah (Dhamir → Marja') agar teks Arab tidak dibalik oleh Unicode Bidi
  const renderLabelPanah = (teks) => {
    if (!teks) return null;
    const segmen = teks.split(/\s*(?:→|->|⟶|=>)\s*/);
    if (segmen.length <= 1) {
      return <span dir="auto">{renderTeksCampuran(teks)}</span>;
    }
    return (
      <span dir="ltr" className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
        {segmen.map((bagian, idx) => {
          const adaArab = /[\u0600-\u06FF]/.test(bagian);
          return (
            <React.Fragment key={idx}>
              {idx > 0 && (
                <span
                  dir="ltr"
                  aria-hidden="true"
                  className="font-sans font-extrabold text-amber-600 px-0.5 select-none"
                >
                  →
                </span>
              )}
              <bdi
                dir={adaArab ? 'rtl' : 'ltr'}
                lang={adaArab ? 'ar' : undefined}
                className={adaArab ? 'font-arab text-lg sm:text-xl font-bold leading-snug' : ''}
              >
                {bagian}
              </bdi>
            </React.Fragment>
          );
        })}
      </span>
    );
  };

    // Helper warna panah berbasis token tema CSS & pola garis dual-encoding (ramah buta warna)
  const getArcToken = (idx) => `var(--dl-arc-${(idx % 3) + 1})`;
  const getArcDash = (idx) => (idx % 3 === 1 ? '7 4' : idx % 3 === 2 ? '3 3 9 3' : 'none');
  const getArcInk = (idx) => `var(--dl-arc-ink-${(idx % 3) + 1}, #ffffff)`;
  const getArcShape = (idx) => (idx % 3 === 1 ? 'diamond' : idx % 3 === 2 ? 'square' : 'circle');

  export default function App() {
    // --- STATE NAVIGASI & INTERAKSI ---
    const [tabUtama, setTabUtama] = useState('beranda');
    const [bukaTawdhih, setBukaTawdhih] = useState(false);
    const [cariGlosarium, setCariGlosarium] = useState('');
    const [cariIndeksKaidah, setCariIndeksKaidah] = useState('');
    const [kaidahTerbuka, setKaidahTerbuka] = useState({ k1: true }); // Collapsible di tab 9 Kaidah
  
    // State Kuis dengan penyimpanan localStorage
    const [jawabanUser, setJawabanUser] = useState(() => {
      try {
        const tersimpan = localStorage.getItem('dhamir_lens_quiz_v2');
        return tersimpan ? JSON.parse(tersimpan) : {};
      } catch {
        return {};
      }
    });
    const [filterKaidahKuis, setFilterKaidahKuis] = useState('semua');
    const [modeKuis, setModeKuis] = useState('fokus'); // 'fokus' | 'semua' | 'rapor'
    const [soalAktifIdx, setSoalAktifIdx] = useState(0);
  
    const [infoIstilahAktif, setInfoIstilahAktif] = useState(null);
    const [notifikasiSalin, setNotifikasiSalin] = useState(false);
  
    // --- STATE VISUALISASI PANAH ---
    const [pencarian, setPencarian] = useState('');
    const [kaidahIdAktif, setKaidahIdAktif] = useState(dhamirData[0].id);
    const [ayatIdxAktif, setAyatIdxAktif] = useState(0);
    const [perspektifIdx, setPerspektifIdx] = useState(0);
    const [panahTerpilih, setPanahTerpilih] = useState(null);
    const [panahHover, setPanahHover] = useState(null);
    const [rowGapDinamis, setRowGapDinamis] = useState(null);
    const [tokenHoverId, setTokenHoverId] = useState(null);
    const [filterTipeAyat, setFilterTipeAyat] = useState('semua'); // 'semua' | 'khilaf' | 'eksternal'
    const [kataTerpilih, setKataTerpilih] = useState(null);
    const [tampilkanPanah, setTampilkanPanah] = useState(true);
    const [garisPanah, setGarisPanah] = useState([]);
  
    // --- REFS UNTUK SVG PANAH ---
    const stageRef = useRef(null);
    const tokenRefs = useRef({});
    const externalMarjaRef = useRef(null);
    const externalSegmentRefs = useRef({});
  
    // Simpan progres kuis ke localStorage
    useEffect(() => {
      try {
        localStorage.setItem('dhamir_lens_quiz_v2', JSON.stringify(jawabanUser));
      } catch {
        // Abaikan jika mode privat memblokir localStorage
      }
    }, [jawabanUser]);
  
    // --- FILTER DATA ---
    const ayatCocokTipe = (a, tipe = filterTipeAyat) => {
      if (tipe === 'khilaf') return (a.perspektif?.length || 0) > 1;
      if (tipe === 'eksternal') {
        return (
          Boolean(a.marja_eksternal) ||
          a.perspektif.some((p) => p.panah.some((x) => x.ke === 'external'))
        );
      }
      return true;
    };

    const totalAyatKhilaf = dhamirData.reduce(
      (acc, k) => acc + k.daftar_ayat.filter((a) => ayatCocokTipe(a, 'khilaf')).length,
      0
    );
    const totalAyatEksternal = dhamirData.reduce(
      (acc, k) => acc + k.daftar_ayat.filter((a) => ayatCocokTipe(a, 'eksternal')).length,
      0
    );

    const dataTerfilter = dhamirData.filter((item) => {
      const q = pencarian.toLowerCase();
      const cocokTipe = item.daftar_ayat.some((a) => ayatCocokTipe(a));
      if (!cocokTipe) return false;
      const cocokKaidah =
        item.judul_kaidah.toLowerCase().includes(q) ||
        item.kategori.toLowerCase().includes(q) ||
        item.terjemah_kaidah.toLowerCase().includes(q);
      const cocokAyat = item.daftar_ayat.some(
        (a) => ayatCocokTipe(a) && a.surah_ayat.toLowerCase().includes(q)
      );
      return cocokKaidah || cocokAyat;
    });
  
    const indeksKaidahTerfilter = dhamirData.filter((item) => {
      const q = cariIndeksKaidah.toLowerCase();
      const qArab = normalisasiArab(cariIndeksKaidah);
      return (
        item.judul_kaidah.toLowerCase().includes(q) ||
        item.kategori.toLowerCase().includes(q) ||
        item.terjemah_kaidah.toLowerCase().includes(q) ||
        item.tawdhih_kaidah.toLowerCase().includes(q) ||
        (qArab && normalisasiArab(item.redaksi_kaidah).includes(qArab)) ||
        item.daftar_ayat.some((a) => a.surah_ayat.toLowerCase().includes(q))
      );
    });
  
    // Pencarian Glosarium mendukung Latin & Teks Arab (dengan/tanpa harakat)
    const glosariumTerfilter = glosariumData.filter((item) => {
      const q = cariGlosarium.toLowerCase().trim();
      if (!q) return true;
      const qArab = normalisasiArab(cariGlosarium);
      const cocokLatin =
        item.istilah.toLowerCase().includes(q) ||
        item.arti.toLowerCase().includes(q) ||
        (item.contoh && item.contoh.toLowerCase().includes(q));
      const cocokArab =
        qArab.length > 0 &&
        ((item.arab && normalisasiArab(item.arab).includes(qArab)) ||
          (item.contoh && normalisasiArab(item.contoh).includes(qArab)));
      return cocokLatin || cocokArab;
    });
  
    // Filter soal kuis berdasarkan kaidah
    const daftarSoalAktif =
      filterKaidahKuis === 'semua'
        ? kuisData
        : kuisData.filter((q) => q.kaidahId === filterKaidahKuis);
  
    const dataAktif = dhamirData.find((item) => item.id === kaidahIdAktif) || dhamirData[0];
    const ayatAktif = dataAktif.daftar_ayat[ayatIdxAktif] || dataAktif.daftar_ayat[0];
    const perspektifAktif = ayatAktif?.perspektif[perspektifIdx] || ayatAktif?.perspektif[0];
  
    const totalAyatKorpus = dhamirData.reduce((acc, k) => acc + k.daftar_ayat.length, 0);
  
    const totalTerjawab = Object.keys(jawabanUser).length;
    const totalBenar = kuisData.reduce(
      (acc, q) => (jawabanUser[q.id] === q.jawabanBenar ? acc + 1 : acc),
      0
    );
  
    // --- ALGORITMA SVG ANTI-TABRAKAN TEKS v5.2 (STRAIGHT-NECK COAXIAL ARROWHEADS + MARGIN-RAIL) ---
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
              targetKey = `external_seg_${item.ke_segmen}`;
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
        const sKey = `${entry.item.dari}_${entry.mode === 'down' ? 'B' : 'T'}`;
        if (!startGroups.has(sKey)) startGroups.set(sKey, []);
        startGroups.get(sKey).push(entry);

        const eKey = `${entry.targetKey}_${entry.mode === 'up' || entry.mode === 'external' ? 'B' : 'T'}`;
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
        const step = isExt ? (arr.length > 2 ? 26 : 32) : (arr.length > 2 ? 18 : 24);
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

      const maxSameTier =
        sameRowEntries.length > 0 ? Math.max(...Array.from(sameTierMap.values())) : 0;
      const targetRowGap = maxSameTier >= 1 ? Math.min(144, 90 + maxSameTier * 26) : null;
      setRowGapDinamis((prev) => (prev === targetRowGap ? prev : targetRowGap));

      const upEntries = rawItems.filter((e) => e.mode === 'external' || e.mode === 'up');
      const upRankMap = new Map();
      upEntries.forEach((entry, rank) => upRankMap.set(entry.index, rank));

      let railLeftCount = 0;
      let railRightCount = 0;

      // Jalur rel sudut tumpul dengan jaminan leher vertikal lurus masuk ke refX=6 kepala panah
      const buildRoundedRailPath = (sx, sy, yLow, railX, yHigh, ex, ey) => {
        const dirOut = railX >= sx ? 1 : -1;
        const dirIn = ex >= railX ? 1 : -1;
        const r1 = Math.max(4, Math.min(13, Math.abs(sy - yLow) * 0.42, Math.abs(railX - sx) * 0.42));
        const r2 = Math.max(4, Math.min(13, Math.abs(yLow - yHigh) * 0.38, Math.abs(railX - sx) * 0.42));
        const r3 = Math.max(4, Math.min(13, Math.abs(yLow - yHigh) * 0.38, Math.abs(ex - railX) * 0.42));
        const r4 = Math.max(4, Math.min(12, Math.max(4, Math.abs(yHigh - ey) - 6), Math.abs(ex - railX) * 0.42));

        return [
          `M ${sx} ${sy}`,
          `L ${sx} ${yLow + r1}`,
          `Q ${sx} ${yLow} ${sx + dirOut * r1} ${yLow}`,
          `L ${railX - dirOut * r2} ${yLow}`,
          `Q ${railX} ${yLow} ${railX} ${yLow - r2}`,
          `L ${railX} ${yHigh + r3}`,
          `Q ${railX} ${yHigh} ${railX + dirIn * r3} ${yHigh}`,
          `L ${ex - dirIn * r4} ${yHigh}`,
          `Q ${ex} ${yHigh} ${ex} ${yHigh - r4}`,
          `L ${ex} ${ey}`
        ].join(' ');
      };

      // Jarak stem dari tepi kotak target ke titik refX=6 (ujung panah menjulur 13.5px ke depan -> tip berhenti ~5px di luar kotak)
      const STEM_GAP = 19;

      const hasil = rawItems.map((entry) => {
        const { item, index, mode, dTop, dBottom, kTop, kBottom, baseStartX, baseEndX } = entry;
        const startX = baseStartX + (startOffsetMap.get(index) || 0);
        const endX = baseEndX + (endOffsetMap.get(index) || 0);

        let startY = dTop - 4;
        let endY = kTop - STEM_GAP;
        let path = '';
        let puncakX = (startX + endX) / 2;
        let puncakY = Math.min(startY, endY) - 40;

        if (mode === 'external' || mode === 'up') {
          startY = dTop - 4;
          endY = kBottom + STEM_GAP;
          const dy = Math.max(18, startY - endY);

          const interRowBoxes = allTokenBoxes.filter(
            (b) => b.id !== item.dari && b.id !== item.ke && b.cy > kBottom + 10 && b.cy < startY - 10
          );

          const minX = Math.min(startX, endX) - 18;
          const maxX = Math.max(startX, endX) + 18;
          const blockers = interRowBoxes.filter((b) => b.right > minX && b.left < maxX);

          if (blockers.length > 0) {
            const blockerMinLeft = Math.min(...interRowBoxes.map((b) => b.left));
            const blockerMaxRight = Math.max(...interRowBoxes.map((b) => b.right));
            const ruangKiri = blockerMinLeft;
            const ruangKanan = stageW - blockerMaxRight;

            const distKiri = Math.abs(startX - blockerMinLeft);
            const distKanan = Math.abs(blockerMaxRight - startX);
            let pilihKiri = distKiri <= distKanan;
            if (pilihKiri && ruangKiri < 32 && ruangKanan > ruangKiri) pilihKiri = false;
            if (!pilihKiri && ruangKanan < 32 && ruangKiri > ruangKanan) pilihKiri = true;

            let railX;
            let railSlot;
            if (pilihKiri) {
              railSlot = railLeftCount++;
              railX = Math.max(18, Math.min(blockerMinLeft - 24, 34) - railSlot * 16);
              if (railX >= blockerMinLeft - 14) railX = Math.max(14, blockerMinLeft - 18);
            } else {
              railSlot = railRightCount++;
              railX = Math.min(stageW - 18, Math.max(blockerMaxRight + 24, stageW - 34) + railSlot * 16);
              if (railX <= blockerMaxRight + 14) railX = Math.min(stageW - 14, blockerMaxRight + 18);
            }

            const lowestBlockerBottom = Math.max(...interRowBoxes.map((b) => b.bottom));
            const highestBlockerTop = Math.min(...interRowBoxes.map((b) => b.top));

            const yLowRaw = (startY + lowestBlockerBottom) / 2;
            const yHighRaw = (endY + highestBlockerTop) / 2;
            const yLow = Math.min(startY - 14, Math.max(lowestBlockerBottom + 10, yLowRaw)) - railSlot * 7;
            const yHigh = Math.max(endY + 14, Math.min(highestBlockerTop - 10, yHighRaw)) + railSlot * 7;

            path = buildRoundedRailPath(startX, startY, yLow, railX, yHigh, endX, endY);
            puncakX = railX;
            puncakY = (yLow + yHigh) / 2;
          } else {
            // Lorong bebas: S-curve mulus + leher vertikal lurus 10px sebelum masuk ke refX=6 kepala panah!
            if (Math.abs(endX - startX) < 6) {
              path = `M ${startX} ${startY} L ${endX} ${endY}`;
              puncakX = startX;
              puncakY = (startY + endY) / 2;
            } else {
              const neck = Math.min(10, Math.max(5, dy * 0.24));
              const sNeckY = startY - neck * 0.65;
              const eNeckY = endY + neck;
              const midY = (sNeckY + eNeckY) / 2;

              path = `M ${startX} ${startY} L ${startX} ${sNeckY} C ${startX} ${midY}, ${endX} ${midY}, ${endX} ${eNeckY} L ${endX} ${endY}`;

              const rank = upRankMap.get(index) || 0;
              const t = upEntries.length <= 1 ? 0.5 : 0.42 + (rank % 2) * 0.16;
              const mt = 1 - t;
              puncakX =
                mt * mt * mt * startX +
                3 * mt * mt * t * startX +
                3 * mt * t * t * endX +
                t * t * t * endX;
              puncakY =
                mt * mt * mt * sNeckY +
                3 * mt * mt * t * midY +
                3 * mt * t * t * midY +
                t * t * t * eNeckY;
            }
          }
        } else if (mode === 'down') {
          startY = dBottom + 4;
          endY = kTop - STEM_GAP;
          const dy = Math.max(18, endY - startY);
          if (Math.abs(endX - startX) < 6) {
            path = `M ${startX} ${startY} L ${endX} ${endY}`;
            puncakX = startX;
            puncakY = (startY + endY) / 2;
          } else {
            const neck = Math.min(10, Math.max(5, dy * 0.24));
            const sNeckY = startY + neck * 0.65;
            const eNeckY = endY - neck;
            const midY = (sNeckY + eNeckY) / 2;

            path = `M ${startX} ${startY} L ${startX} ${sNeckY} C ${startX} ${midY}, ${endX} ${midY}, ${endX} ${eNeckY} L ${endX} ${endY}`;
            puncakX = 0.5 * startX + 0.5 * endX;
            puncakY = midY;
          }
        } else {
          // Sebaris: kurva pelangi bersih + leher vertikal lurus 9px masuk tegak lurus ke atas Marja'
          startY = dTop - 4;
          endY = kTop - STEM_GAP;
          const neckY = endY - 9;
          const jarakX = Math.abs(endX - startX);
          const topMostY = Math.min(startY, neckY);
          const tier = sameTierMap.get(index) || 0;
          const baseArc = Math.min(86, Math.max(38, jarakX * 0.25 + 16)) + tier * 24;
          const ctrlY = Math.max(18, topMostY - baseArc);

          path = `M ${startX} ${startY} C ${startX} ${ctrlY}, ${endX} ${ctrlY}, ${endX} ${neckY} L ${endX} ${endY}`;
          puncakX = 0.5 * startX + 0.5 * endX;
          puncakY = 0.125 * startY + 0.75 * ctrlY + 0.125 * neckY;
        }

        return {
          ...item,
          index,
          warna: getArcToken(index),
          warnaTeks: getArcInk(index),
          dasharray: getArcDash(index),
          bentukPangkal: getArcShape(index),
          startX,
          startY,
          endX,
          endY,
          path,
          puncakX,
          puncakY,
          markerId: `arrow-${dataAktif.id}-${ayatIdxAktif}-${perspektifIdx}-${index}`
        };
      });

      setGarisPanah(hasil);
    }, [ayatIdxAktif, dataAktif.id, perspektifAktif, perspektifIdx, tabUtama]);
  
    useEffect(() => {
      const rafId = requestAnimationFrame(hitungKoordinatPanah);
      const t1 = setTimeout(hitungKoordinatPanah, 120);
      const t2 = setTimeout(hitungKoordinatPanah, 320);

      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(hitungKoordinatPanah);
      }

      const stageEl = stageRef.current;
      const observer = new ResizeObserver(() => {
        hitungKoordinatPanah();
      });

      if (stageEl) {
        observer.observe(stageEl);
        stageEl.addEventListener('scroll', hitungKoordinatPanah, { passive: true });
      }

      window.addEventListener('resize', hitungKoordinatPanah);
      return () => {
        cancelAnimationFrame(rafId);
        clearTimeout(t1);
        clearTimeout(t2);
        observer.disconnect();
        if (stageEl) {
          stageEl.removeEventListener('scroll', hitungKoordinatPanah);
        }
        window.removeEventListener('resize', hitungKoordinatPanah);
      };
    }, [hitungKoordinatPanah, tampilkanPanah]);
  
    const pilihKaidah = (id, indexAyat = 0) => {
      tokenRefs.current = {};
      externalSegmentRefs.current = {};
      setKaidahIdAktif(id);
      setAyatIdxAktif(indexAyat);
      setPerspektifIdx(0);
      setPanahTerpilih(null);
      setPanahHover(null);
      setRowGapDinamis(null);
      setKataTerpilih(null);
    };
  
    const pilihAyat = (idx) => {
      tokenRefs.current = {};
      externalSegmentRefs.current = {};
      setAyatIdxAktif(idx);
      setPerspektifIdx(0);
      setPanahTerpilih(null);
      setPanahHover(null);
      setRowGapDinamis(null);
      setKataTerpilih(null);
    };
  
    const toggleLipatKaidah = (id) => {
      setKaidahTerbuka((prev) => ({ ...prev, [id]: !prev[id] }));
    };
  
    const bukaAtauTutupSemuaKaidah = (statusBuka) => {
      const baru = {};
      dhamirData.forEach((k) => {
        baru[k.id] = statusBuka;
      });
      setKaidahTerbuka(baru);
    };
  
    // --- PINTASAN KEYBOARD AKADEMIK (1/2/3 TEMA, F FOKUS, <-/-> AYAT, V MODE UJI) ---
    useEffect(() => {
      const onShortcut = (e) => {
        const tag = (e.target?.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || e.ctrlKey || e.metaKey || e.altKey) return;

        if (e.key === '1') {
          window.__dlSetTheme?.('kertas');
        } else if (e.key === '2') {
          window.__dlSetTheme?.('sepia');
        } else if (e.key === '3') {
          window.__dlSetTheme?.('zamrud');
        } else if (tabUtama === 'visualisasi') {
          if (e.key === 'f' || e.key === 'F') {
            window.__dlToggleFocus?.();
          } else if (e.key === 'v' || e.key === 'V') {
            setTampilkanPanah((prev) => !prev);
          } else if (e.key === 'ArrowRight' && dataAktif?.daftar_ayat?.length > 1) {
            pilihAyat((ayatIdxAktif + 1) % dataAktif.daftar_ayat.length);
          } else if (e.key === 'ArrowLeft' && dataAktif?.daftar_ayat?.length > 1) {
            pilihAyat((ayatIdxAktif - 1 + dataAktif.daftar_ayat.length) % dataAktif.daftar_ayat.length);
          }
        }
      };
      window.addEventListener('keydown', onShortcut);
      return () => window.removeEventListener('keydown', onShortcut);
    }, [tabUtama, ayatIdxAktif, dataAktif]);

    // --- EKSPOR DIAGRAM VEKTOR SVG MURNI (ALA SPACY DISPLACY — SIAP TEMPEL BAB IV SKRIPSI) ---
    const unduhDiagramSVG = () => {
      if (!stageRef.current || !ayatAktif || !perspektifAktif) return;
      const stageRect = stageRef.current.getBoundingClientRect();
      const W = Math.ceil(stageRect.width);
      const H = Math.ceil(stageRect.height);
      const cs = getComputedStyle(document.documentElement);
      const getVar = (name, fb) => (cs.getPropertyValue(name) || '').trim() || fb;

      const bgA = getVar('--dl-canvas-a', '#FFFFFF');
      const bgB = getVar('--dl-canvas-b', '#FCFDFE');
      const lineStrong = getVar('--dl-line-strong', '#C9B27C');
      const ink = getVar('--dl-ink', '#0F231E');
      const muted = getVar('--dl-muted', '#586B66');
      const arcColors = [
        getVar('--dl-arc-1', '#0B5544'),
        getVar('--dl-arc-2', '#B87A14'),
        getVar('--dl-arc-3', '#2C5282')
      ];
      const arcInks = [
        getVar('--dl-arc-ink-1', '#FFFFFF'),
        getVar('--dl-arc-ink-2', '#FFFFFF'),
        getVar('--dl-arc-ink-3', '#FFFFFF')
      ];
      const esc = (s = '') =>
        String(s)
          .replace(/&/g, '&')
          .replace(/</g, '<')
          .replace(/>/g, '>')
          .replace(/"/g, '"');

      let extSvg = '';
      if (externalMarjaRef.current) {
        const er = externalMarjaRef.current.getBoundingClientRect();
        const ex = er.left - stageRect.left;
        const ey = er.top - stageRect.top;
        const extCs = getComputedStyle(externalMarjaRef.current);
        extSvg = `
          <rect x="${ex.toFixed(1)}" y="${ey.toFixed(1)}" width="${er.width.toFixed(1)}" height="${er.height.toFixed(1)}" rx="${(er.height / 2).toFixed(1)}" fill="${extCs.backgroundColor}" stroke="${extCs.borderColor}" stroke-width="2" />
          <text x="${(ex + er.width / 2).toFixed(1)}" y="${(ey + er.height / 2 + 5).toFixed(1)}" text-anchor="middle" fill="#FBE6B7" font-family="'Scheherazade New','Amiri',serif" font-size="18" font-weight="700">${esc(ayatAktif.marja_eksternal || '')}</text>`;
      }

      const tokenSvgs = ayatAktif.tokens
        .map((tok) => {
          const el = tokenRefs.current[tok.id];
          if (!el) return '';
          const r = el.getBoundingClientRect();
          const x = r.left - stageRect.left;
          const y = r.top - stageRect.top;
          const tcs = getComputedStyle(el);
          const bgCol = tcs.backgroundColor;
          const txtCol = tcs.color || ink;
          const isHighlight = bgCol && bgCol !== 'rgba(0, 0, 0, 0)' && bgCol !== 'transparent';
          const box = isHighlight
            ? `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${r.width.toFixed(1)}" height="${r.height.toFixed(1)}" rx="10" fill="${bgCol}" stroke="${tcs.borderBottomColor}" stroke-width="2" />`
            : '';
          return `${box}<text x="${(x + r.width / 2).toFixed(1)}" y="${(y + r.height * 0.62).toFixed(1)}" text-anchor="middle" direction="rtl" fill="${txtCol}" font-family="'Scheherazade New','Amiri',serif" font-size="40" font-weight="${isHighlight ? '700' : '400'}">${esc(tok.teks)}</text>`;
        })
        .join('\n');

      const markerDefs = garisPanah
        .map((g, idx) => {
          const col = arcColors[idx % 3];
          return `<marker id="exp_m_${idx}" viewBox="0 0 24 24" markerWidth="24" markerHeight="24" refX="6" refY="12" orient="auto" markerUnits="userSpaceOnUse"><path d="M 1.5 3.5 L 22 12 L 1.5 20.5 L 6.5 12 Z" fill="${col}"/></marker>`;
        })
        .join('');

      const panahSvgs = garisPanah
        .map((g, idx) => {
          const col = arcColors[idx % 3];
          const txtCol = arcInks[idx % 3];
          const dashAttr = g.dasharray !== 'none' ? `stroke-dasharray="${g.dasharray}"` : '';
          let anchorSvg = `<circle cx="${g.startX.toFixed(1)}" cy="${g.startY.toFixed(1)}" r="5.5" fill="${col}" stroke="${bgA}" stroke-width="2.2"/>`;
          if (g.bentukPangkal === 'diamond') {
            anchorSvg = `<polygon points="${g.startX.toFixed(1)},${(g.startY - 6.5).toFixed(1)} ${(g.startX + 6.5).toFixed(1)},${g.startY.toFixed(1)} ${g.startX.toFixed(1)},${(g.startY + 6.5).toFixed(1)} ${(g.startX - 6.5).toFixed(1)},${g.startY.toFixed(1)}" fill="${bgA}" stroke="${col}" stroke-width="2.6"/>`;
          } else if (g.bentukPangkal === 'square') {
            anchorSvg = `<rect x="${(g.startX - 5).toFixed(1)}" y="${(g.startY - 5).toFixed(1)}" width="10" height="10" rx="1.5" fill="${col}" stroke="${bgA}" stroke-width="2.2"/>`;
          }
          return `
            <path d="${g.path}" fill="none" stroke="${bgA}" stroke-width="6.5" stroke-linecap="butt" stroke-linejoin="round" opacity="0.92"/>
            <path d="${g.path}" fill="none" stroke="${col}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" ${dashAttr} marker-end="url(#exp_m_${idx})"/>
            ${anchorSvg}
            <circle cx="${g.puncakX.toFixed(1)}" cy="${g.puncakY.toFixed(1)}" r="12" fill="${col}" stroke="${bgA}" stroke-width="2.4"/>
            <text x="${g.puncakX.toFixed(1)}" y="${(g.puncakY + 4).toFixed(1)}" text-anchor="middle" fill="${txtCol}" font-family="'Plus Jakarta Sans',sans-serif" font-size="12" font-weight="700">${idx + 1}</text>`;
        })
        .join('\n');

      const svgDoc = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H + 34}" viewBox="0 0 ${W} ${H + 34}">
  <defs>
    <linearGradient id="dlBg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${bgA}"/>
      <stop offset="100%" stop-color="${bgB}"/>
    </linearGradient>
    ${markerDefs}
  </defs>
  <rect x="1" y="1" width="${W - 2}" height="${H + 32}" rx="16" fill="url(#dlBg)" stroke="${lineStrong}" stroke-width="2"/>
  <text x="18" y="24" fill="${muted}" font-family="'Plus Jakarta Sans',sans-serif" font-size="12" font-weight="700">${esc(ayatAktif.surah_ayat)} • ${esc(perspektifAktif.nama)} — Dhamir-Lens (Qawa'id al-Tafsir al-Sabt)</text>
  <g transform="translate(0, 18)">
    ${extSvg}
    ${tokenSvgs}
    ${panahSvgs}
  </g>
</svg>`;

      const blob = new Blob([svgDoc], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const slug = ayatAktif.surah_ayat.replace(/[^a-zA-Z0-9]+/g, '_');
      a.href = url;
      a.download = `DhamirLens_${ayatAktif.id_ayat}_${slug}.svg`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    };

    // --- FITUR EKSPOR SITASI ILMIAH DDR TIPE 1 ---
    const salinSitasiIlmiah = () => {
      if (!ayatAktif || !perspektifAktif) return;
      const teksArabUtuh = ayatAktif.tokens.map((t) => t.teks).join(' ');
      const daftarJalur = perspektifAktif.panah
        .map((p, i) => `   ${i + 1}. ${p.label} (${p.penjelasan_singkat})`)
        .join('\n');
  
      const teksSitasi = `[SITASI LABORATORIUM DIGITAL DHAMIR-LENS]
  • Pengembang Instrumen: ${penelitiInfo.nama} (${penelitiInfo.email})
  • Kaidah: ${dataAktif.judul_kaidah} (${dataAktif.kategori})
  • Matan Kaidah: ${dataAktif.redaksi_kaidah}
  • Objek Ayat: ${ayatAktif.surah_ayat} — ﴿ ${teksArabUtuh} ﴾
  • Terjemahan: "${ayatAktif.terjemahan}"
  • Pendekatan / Perspektif: ${perspektifAktif.nama} (Metode: ${perspektifAktif.metode_tarjih})
  • Skema Jalur Rujukan Dhamir:
  ${daftarJalur}
  • Analisis: ${perspektifAktif.analisis}
  • Qarinah Penentu: ${perspektifAktif.qarinah}
  • Batasan Kaidah (Hudud): ${dataAktif.hudud_kaidah || '-'}
  • Otoritas Rujukan: ${perspektifAktif.rujukan} | Kitab Qawa'id al-Tafsir Jam'an wa Dirasatan (Dr. Khalid bin Utsman al-Sabt)`;
  
      navigator.clipboard.writeText(teksSitasi);
      setNotifikasiSalin(true);
      setTimeout(() => setNotifikasiSalin(false), 3000);
    };
  
    const infoLegenda = {
      dhamir: "Dhamir: Kata ganti (seperti -hu, -ha, hum) yang merujuk pada lafaz lain.",
      marja: "Marja': Kata atau entitas yang menjadi tempat kembalinya dhamir.",
      qarinah: "Qarinah: Indikator atau petunjuk konteks dalam ayat yang menguatkan arah kembalinya dhamir."
    };
  
    // ==========================================================
    // TAB 1: BERANDA (DENGAN IDENTITAS PENELITI & KONTAK KRISAR)
    // ==========================================================
    const renderBeranda = () => (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-7 sm:py-12 space-y-8 sm:space-y-10 animate-fade-in">
        <div className="text-center space-y-3.5">
          <span className="inline-block text-xs sm:text-sm font-extrabold uppercase tracking-widest text-emerald-900 bg-emerald-100 border border-emerald-300 px-3.5 py-1.5 rounded-full">
            Instrumen Penelitian DDR Tipe 1 • Jurusan Ilmu Al-Qur’an & Tafsir
          </span>
          <h2 className="text-2xl sm:text-5xl font-extrabold text-slate-900 leading-tight">
            Selamat Datang di Dhamir-Lens
          </h2>
          <p className="text-sm sm:text-lg text-slate-700 leading-relaxed max-w-2xl mx-auto">
            Laboratorium digital interaktif untuk memetakan dan memvisualisasikan kaidah{' '}
            <em>Marja' al-Dhamir</em> berdasarkan kitab <strong>Qawa'id al-Tafsir</strong> karya Dr. Khalid bin Utsman al-Sabt.
          </p>
        </div>
  
        {/* Bar Statistik Interaktif */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
          <button
            onClick={() => setTabUtama('indeks')}
            className="bg-white hover:border-emerald-600 p-4 sm:p-5 rounded-2xl border border-stone-200 text-center shadow-sm transition group"
          >
            <div className="text-2xl sm:text-3xl font-extrabold text-emerald-800 group-hover:scale-105 transition">
              {dhamirData.length}
            </div>
            <div className="text-xs sm:text-sm font-bold text-slate-700 mt-1">Kaidah Utama →</div>
          </button>
          <button
            onClick={() => setTabUtama('visualisasi')}
            className="bg-white hover:border-amber-500 p-4 sm:p-5 rounded-2xl border border-stone-200 text-center shadow-sm transition group"
          >
            <div className="text-2xl sm:text-3xl font-extrabold text-amber-600 group-hover:scale-105 transition">
              {totalAyatKorpus}
            </div>
            <div className="text-xs sm:text-sm font-bold text-slate-700 mt-1">Ayat Tathbiq →</div>
          </button>
          <button
            onClick={() => setTabUtama('glosarium')}
            className="bg-white hover:border-emerald-600 p-4 sm:p-5 rounded-2xl border border-stone-200 text-center shadow-sm transition group"
          >
            <div className="text-2xl sm:text-3xl font-extrabold text-emerald-800 group-hover:scale-105 transition">
              {glosariumData.length}
            </div>
            <div className="text-xs sm:text-sm font-bold text-slate-700 mt-1">Istilah Kunci →</div>
          </button>
          <button
            onClick={() => setTabUtama('kuis')}
            className="bg-white hover:border-amber-500 p-4 sm:p-5 rounded-2xl border border-stone-200 text-center shadow-sm transition group"
          >
            <div className="text-2xl sm:text-3xl font-extrabold text-amber-600 group-hover:scale-105 transition">
              {kuisData.length}
            </div>
            <div className="text-xs sm:text-sm font-bold text-slate-700 mt-1">Soal Evaluasi →</div>
          </button>
        </div>
  
        {/* Kartu Definisi Dhamir */}
        <div className="bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-950 p-6 sm:p-8 rounded-3xl border border-emerald-800 shadow-xl space-y-5 relative overflow-hidden">
          <div className="flex items-center justify-between flex-wrap gap-3 relative z-10">
            <div className="flex items-center gap-3">
              <span className="flex items-center justify-center w-9 h-9 rounded-xl bg-amber-400 text-emerald-950 font-arab font-bold text-2xl pb-1 shadow">
                ض
              </span>
              <h3 className="text-lg sm:text-2xl font-extrabold text-amber-300">
                {definisiDhamir.judul}
              </h3>
            </div>
            <span className="text-xs font-extrabold bg-emerald-950/90 text-amber-200 px-3.5 py-1.5 rounded-full border border-amber-400/40">
              Kitab Hlm. {definisiDhamir.halaman}
            </span>
          </div>
  
          <p
            dir="rtl"
            lang="ar"
            className="font-arab text-2xl sm:text-3xl text-right text-white leading-[2.1] bg-black/25 p-5 sm:p-6 rounded-2xl border border-emerald-700/60 relative z-10"
          >
            {definisiDhamir.arab}
          </p>
  
          <p className="text-emerald-50 leading-relaxed text-sm sm:text-base border-l-4 border-amber-400 pl-4 sm:pl-5 bg-emerald-950/50 py-3.5 pr-4 rounded-r-xl relative z-10">
            {definisiDhamir.penjelasan}
          </p>
  
          <div className="pt-3 border-t border-emerald-800/80 text-xs sm:text-sm text-emerald-100 relative z-10">
            <strong className="text-amber-300">Otoritas Rujukan:</strong>{' '}
            {definisiDhamir.rujukan.join(' | ')}
          </div>
        </div>
  
        {/* Panduan 3 Langkah Penggunaan */}
        <div className="space-y-4">
          <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 text-center">
            Alur Penggunaan Laboratorium Dhamir-Lens
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {definisiDhamir.langkah_penggunaan.map((item, idx) => (
              <div key={idx} className="bg-white p-5 rounded-2xl border border-stone-200 shadow-sm space-y-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-900 text-amber-300 font-extrabold text-sm flex items-center justify-center">
                  {idx + 1}
                </div>
                <h4 className="text-base font-extrabold text-slate-900">{item.judul}</h4>
                <p className="text-sm text-slate-700 leading-relaxed">{item.deskripsi}</p>
              </div>
            ))}
          </div>
        </div>
  
        {/* Kartu Identitas Penyusun Skripsi & Saluran Kritik/Saran */}
        <div className="bg-white p-6 sm:p-7 rounded-3xl border-2 border-emerald-800/20 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2">
            <span className="inline-block text-xs font-extrabold uppercase tracking-wider bg-amber-100 text-amber-950 px-3 py-1 rounded-full border border-amber-300">
              Identitas Peneliti & Pengembang
            </span>
            <h3 className="text-xl sm:text-2xl font-extrabold text-emerald-950">
              {penelitiInfo.nama}
            </h3>
            <p className="text-sm text-slate-700 font-semibold">
              {penelitiInfo.peran} — {penelitiInfo.bidang}
            </p>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-2xl">
              {penelitiInfo.catatanValidasi} Apabila Anda menemukan masukan terkait akurasi rujukan halaman, analisis i'rab, maupun pengalaman antarmuka (UI/UX), silakan kirimkan kritik dan saran Anda.
            </p>
          </div>
  
          <div className="flex flex-col sm:flex-row md:flex-col gap-2.5 w-full md:w-auto shrink-0">
            <a
              href={`mailto:${penelitiInfo.email}?subject=Kritik%20%26%20Saran%20Aplikasi%20Dhamir-Lens`}
              className="bg-emerald-900 hover:bg-emerald-800 text-white px-5 py-3 rounded-xl text-xs sm:text-sm font-extrabold text-center shadow-sm transition"
            >
              <span className="inline-flex items-center justify-center gap-2"><svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/></svg><span>Kirim Kritik &amp; Saran</span></span>
            </a>
            <div className="text-xs font-bold text-slate-700 bg-stone-100 px-3.5 py-2 rounded-xl border border-stone-200 text-center select-all">
              {penelitiInfo.email}
            </div>
          </div>
        </div>
  
        <div className="flex flex-col sm:flex-row justify-center gap-3 pt-1">
          <button
            onClick={() => setTabUtama('visualisasi')}
            className="bg-emerald-900 hover:bg-emerald-800 text-white px-7 py-3.5 rounded-2xl font-extrabold text-sm sm:text-base shadow-md transition"
          >
            Buka Peta Visualisasi Ayat →
          </button>
          <button
            onClick={() => setTabUtama('indeks')}
            className="bg-white hover:bg-stone-100 text-emerald-950 border border-stone-300 px-7 py-3.5 rounded-2xl font-bold text-sm sm:text-base transition"
          >
            Lihat Himpunan 9 Kaidah
          </button>
        </div>
      </div>
    );
  
    // ==========================================================
    // TAB 3: INDEKS PENGHIMPUN 9 KAIDAH (DENGAN KARTU COLLAPSIBLE)
    // ==========================================================
    const renderIndeksKaidah = () => (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-7 sm:py-10 space-y-5 animate-fade-in">
        <div className="bg-white p-5 sm:p-7 rounded-2xl border border-stone-200 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="inline-block text-xs font-extrabold uppercase tracking-wider bg-emerald-100 text-emerald-900 px-3 py-1 rounded-full">
                Korpus Utuh Bab Al-Dhama'ir (Hlm. 398–419)
              </span>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 pt-1">
                Himpunan 9 Kaidah Marja' al-Dhamir
              </h2>
              <p className="text-xs sm:text-sm text-slate-700">
                Ketuk judul kaidah untuk membuka atau melipat rincian matan dan daftar ayat penerapannya.
              </p>
            </div>
  
            <div className="flex flex-col sm:items-end gap-2 shrink-0">
              <div className="relative w-full sm:w-72">
                <input
                  type="text"
                  value={cariIndeksKaidah}
                  onChange={(e) => setCariIndeksKaidah(e.target.value)}
                  placeholder="Cari kaidah, teks Arab, atau surah..."
                  className="w-full pl-9 pr-4 py-2 text-sm bg-stone-50 border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                />
                <svg
                  className="w-4 h-4 text-slate-500 absolute left-3 top-2.5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => bukaAtauTutupSemuaKaidah(true)}
                  className="text-xs font-bold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 rounded-lg border border-emerald-200 transition"
                >
                  Buka Semua
                </button>
                <button
                  type="button"
                  onClick={() => bukaAtauTutupSemuaKaidah(false)}
                  className="text-xs font-bold text-slate-700 bg-stone-100 hover:bg-stone-200 px-3 py-1.5 rounded-lg border border-stone-300 transition"
                >
                  Lipat Semua
                </button>
              </div>
            </div>
          </div>
        </div>
  
        <div className="space-y-3.5">
          {indeksKaidahTerfilter.map((k) => {
            const terbuka = Boolean(kaidahTerbuka[k.id]) || cariIndeksKaidah.trim().length > 0;
            return (
              <div
                key={k.id}
                className="bg-white rounded-2xl border border-stone-200 hover:border-emerald-600 transition shadow-sm overflow-hidden"
              >
                {/* Header Kaidah yang Bisa Diketuk (Collapsible) */}
                <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 bg-white">
                  <button
                    type="button"
                    onClick={() => toggleLipatKaidah(k.id)}
                    className="flex items-center gap-3 text-left flex-1 min-w-[240px]"
                  >
                    <span className="w-9 h-9 rounded-xl bg-emerald-950 text-amber-300 text-sm font-extrabold flex items-center justify-center shrink-0">
                      {k.nomor_kaidah}
                    </span>
                    <div className="flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-900 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          Bab: {k.kategori}
                        </span>
                        <span className="text-xs font-bold text-slate-600">
                          ({k.daftar_ayat.length} Ayat)
                        </span>
                      </div>
                      <h3 className="text-sm sm:text-lg font-extrabold text-slate-900 mt-1">
                        {k.judul_kaidah}
                      </h3>
                    </div>
                    <span className="text-slate-500 font-bold text-sm px-2">
                      {terbuka ? '▲' : '▼'}
                    </span>
                  </button>
  
                  <button
                    type="button"
                    onClick={() => {
                      pilihKaidah(k.id, 0);
                      setTabUtama('visualisasi');
                    }}
                    className="text-xs font-extrabold px-3.5 py-2 rounded-xl bg-emerald-900 hover:bg-emerald-800 text-white transition shrink-0"
                  >
                    Peta Ayat →
                  </button>
                </div>
  
                {terbuka && (
                  <div className="px-4 sm:px-5 pb-5 pt-1 space-y-4 border-t border-stone-100 animate-fade-in">
                    <div className="kanvas-mushaf p-4 rounded-xl border border-amber-300/80 border-r-4 border-r-emerald-800 space-y-2.5">
                      <p
                        dir="rtl"
                        lang="ar"
                        className="font-arab text-2xl sm:text-3xl text-right text-slate-950 leading-loose"
                      >
                        {k.redaksi_kaidah}
                      </p>
                      <p className="text-xs sm:text-sm text-slate-800 leading-relaxed pt-2 border-t border-stone-200">
                        <strong className="text-emerald-950">Terjemah:</strong> {k.terjemah_kaidah}
                      </p>
                      <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                        <strong className="text-slate-900">Tawdhih:</strong> {k.tawdhih_kaidah}
                      </p>
                      {k.hudud_kaidah && (
                        <div className="bg-amber-50/90 border border-amber-300 p-3 rounded-xl space-y-1.5 mt-2">
                          <p className="text-xs sm:text-sm text-amber-950 leading-relaxed">
                            <strong>Batasan Kaidah (Ḥudūd):</strong> {k.hudud_kaidah}
                          </p>
                          {k.rahasia_balaghah && (
                            <p className="text-xs sm:text-sm text-slate-800 leading-relaxed pt-1 border-t border-amber-200">
                              <strong className="text-emerald-950">Rahasia Balāgah:</strong> {k.rahasia_balaghah}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
  
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700 font-semibold">
                        <span className="uppercase tracking-wider text-slate-600">
                          Pilih Ayat Penerapan ({k.daftar_ayat.length} Ayat):
                        </span>
                        <span className="text-emerald-900 bg-emerald-50 px-2.5 py-0.5 rounded border border-emerald-200">
                          {k.sumber_kitab}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {k.daftar_ayat.map((a, idx) => (
                          <button
                            key={a.id_ayat}
                            onClick={() => {
                              pilihKaidah(k.id, idx);
                              setTabUtama('visualisasi');
                            }}
                            className="px-3 py-1.5 rounded-lg text-xs font-bold bg-stone-100 hover:bg-amber-400 hover:text-emerald-950 text-slate-800 border border-stone-300 transition"
                          >
                            {a.surah_ayat}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  
    // ==========================================================
    // TAB 4: GLOSARIUM (BADGE TIDAK TABRAKAN & TEKS ARAB INLINE BESAR)
    // ==========================================================
    const renderGlosarium = () => (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-7 sm:py-10 space-y-6 animate-fade-in">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">Glosarium Istilah</h2>
            <p className="text-sm sm:text-base text-slate-700">
              Kamus ringkas terminologi Ulumul Qur'an dan Nahwu (mendukung pencarian Latin maupun Arab).
            </p>
          </div>
  
          <div className="relative w-full sm:w-80">
            <input
              type="text"
              value={cariGlosarium}
              onChange={(e) => setCariGlosarium(e.target.value)}
              placeholder="Cari istilah Latin atau Arab (ضَمِير)..."
              className="w-full pl-9 pr-4 py-2.5 text-sm bg-white border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            <svg
              className="w-4 h-4 text-slate-500 absolute left-3 top-3"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>
        </div>
  
        {glosariumTerfilter.length === 0 ? (
          <div className="bg-white p-8 rounded-2xl border border-stone-200 text-center text-slate-600 text-sm">
            Istilah "{cariGlosarium}" tidak ditemukan.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {glosariumTerfilter.map((item, idx) => (
              <div
                key={idx}
                className="bg-white p-5 sm:p-6 rounded-2xl border border-stone-200 hover:border-emerald-600 transition shadow-sm flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  {/* Header dipisah dan diberi flex-wrap agar Mudhaf & Mudhaf Ilayh tidak bertabrakan dengan judul Arab */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-2.5">
                    <span className="inline-block text-sm sm:text-base font-extrabold text-emerald-950 bg-emerald-50 px-3 py-1 rounded-lg border border-emerald-200">
                      {item.istilah}
                    </span>
                    {item.arab && (
                      <bdi
                        dir="rtl"
                        lang="ar"
                        className="font-arab text-2xl sm:text-3xl font-bold text-amber-900 leading-normal"
                      >
                        {item.arab}
                      </bdi>
                    )}
                  </div>
                  <p className="text-slate-800 text-sm sm:text-base leading-relaxed">
                    {renderTeksCampuran(item.arti)}
                  </p>
                </div>
                {item.contoh && (
                  <div className="bg-amber-50/90 border-l-4 border-amber-500 p-3.5 rounded-r-xl text-xs sm:text-sm text-amber-950 leading-relaxed">
                    <strong>Contoh:</strong> {renderTeksCampuran(item.contoh)}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  
    // ==========================================================
    // TAB 5: KUIS INTERAKTIF (4 OPSI, PENJELASAN OPSI SALAH, FILTER KAIDAH, & RAPOR SKOR)
    // ==========================================================
    const renderSatuKartuSoal = (quiz, idx, totalDaftar) => {
      const pilihanUser = jawabanUser[quiz.id];
      const sudahJawab = Boolean(pilihanUser);
      const objekPilihanUser = quiz.pilihan.find((o) => o.kode === pilihanUser);
  
      return (
        <div
          key={quiz.id}
          className="bg-white p-5 sm:p-7 rounded-2xl border border-stone-200 shadow-sm space-y-4 animate-fade-in"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider bg-amber-100 text-amber-950 px-3 py-1 rounded-full border border-amber-300">
              Soal {idx + 1} dari {totalDaftar} • {quiz.kaidahTerkait}
            </span>
            {sudahJawab && (
              <span
                className={`text-xs font-extrabold px-3 py-1 rounded-full ${
                  pilihanUser === quiz.jawabanBenar
                    ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                    : 'bg-rose-100 text-rose-900 border border-rose-300'
                }`}
              >
                {pilihanUser === quiz.jawabanBenar ? '✓ Jawaban Anda Benar' : '✗ Jawaban Anda Kurang Tepat'}
              </span>
            )}
          </div>
  
          {/* Kutipan Matan Ayat Berbahasa Arab */}
          {quiz.kutipanArab && (
            <div className="kanvas-mushaf p-4 rounded-xl border border-amber-300/80 border-r-4 border-r-emerald-800">
              <p
                dir="rtl"
                lang="ar"
                className="font-arab text-2xl sm:text-3xl text-right text-slate-950 leading-loose"
              >
                {quiz.kutipanArab}
              </p>
            </div>
          )}
  
          <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-relaxed">
            {renderTeksCampuran(quiz.soal)}
          </h3>
  
          <div className="space-y-2.5">
            {quiz.pilihan.map((opsi) => {
              const dipilih = pilihanUser === opsi.kode;
              const adalahKunci = opsi.kode === quiz.jawabanBenar;
  
              let kelasTombol =
                'bg-stone-50 hover:bg-amber-50/70 text-slate-900 border-stone-300';
              if (sudahJawab) {
                if (adalahKunci) {
                  kelasTombol =
                    'bg-emerald-50 border-emerald-600 text-emerald-950 font-bold ring-1 ring-emerald-500';
                } else if (dipilih && !adalahKunci) {
                  kelasTombol =
                    'bg-rose-50 border-rose-500 text-rose-950 font-semibold';
                } else {
                  // Kontras ditingkatkan agar tidak terlalu pucat saat selesai menjawab
                  kelasTombol = 'bg-stone-50 text-slate-700 border-stone-300';
                }
              }
  
              return (
                <button
                  key={opsi.kode}
                  type="button"
                  onClick={() =>
                    setJawabanUser((prev) => ({ ...prev, [quiz.id]: opsi.kode }))
                  }
                  className={`w-full text-left p-3.5 sm:p-4 rounded-xl border-2 text-sm sm:text-base transition flex items-start gap-3 ${kelasTombol}`}
                >
                  <span
                    className={`w-7 h-7 rounded-full text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5 ${
                      sudahJawab && adalahKunci
                        ? 'bg-emerald-700 text-white'
                        : sudahJawab && dipilih && !adalahKunci
                        ? 'bg-rose-600 text-white'
                        : 'bg-stone-200 text-slate-900'
                    }`}
                  >
                    {sudahJawab && adalahKunci ? '✓' : sudahJawab && dipilih && !adalahKunci ? '✗' : opsi.kode}
                  </span>
                  <span className="flex-1 leading-relaxed">{renderTeksCampuran(opsi.teks)}</span>
                </button>
              );
            })}
          </div>
  
          {/* Umpan Balik Mendalam: Alasan Opsi yang Dipilih + Kunci Jawaban (Dengan Ikon ✓) */}
          {sudahJawab && (
            <div
              className={`p-4 sm:p-5 rounded-xl border animate-fade-in text-sm sm:text-base space-y-2.5 ${
                pilihanUser === quiz.jawabanBenar
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  : 'bg-amber-50 border-amber-300 text-slate-900'
              }`}
            >
              {pilihanUser !== quiz.jawabanBenar && objekPilihanUser?.alasan && (
                <div className="bg-rose-50 border border-rose-200 p-3 rounded-lg text-rose-950 text-xs sm:text-sm">
                  <strong>Mengapa Opsi {pilihanUser} Kurang Tepat?</strong> {objekPilihanUser.alasan}
                </div>
              )}
  
              <div className="font-extrabold text-emerald-900 flex items-center gap-1.5">
                <span>✓ Kunci Jawaban Benar: Opsi {quiz.jawabanBenar}</span>
              </div>
  
              <p className="leading-relaxed text-slate-800">{quiz.pembahasan}</p>
  
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => {
                    pilihKaidah(quiz.kaidahId, 0);
                    setTabUtama('visualisasi');
                  }}
                  className="text-xs font-extrabold text-emerald-900 bg-white hover:bg-emerald-100 border border-emerald-300 px-3 py-1.5 rounded-lg transition"
                >
                  Pelajari Kaidah Terkait di Peta Ayat →
                </button>
              </div>
            </div>
          )}
        </div>
      );
    };
  
    // Komponen Rapor Skor Per Kaidah
    const renderRaporKaidah = () => (
      <div className="bg-white p-5 sm:p-7 rounded-2xl border border-stone-200 shadow-sm space-y-5 animate-fade-in">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
          <div>
            <h3 className="text-lg sm:text-xl font-extrabold text-slate-900">
              Rapor Penguasaan Per Kaidah (1–9)
            </h3>
            <p className="text-xs sm:text-sm text-slate-600">
              Progres Anda tersimpan otomatis di peramban ini. Klik "Pelajari Ulang" pada kaidah yang belum dikuasai.
            </p>
          </div>
          <div className="bg-emerald-950 text-amber-300 px-4 py-2 rounded-xl text-sm font-extrabold">
            Total Skor: {totalBenar} / {kuisData.length} ({Math.round((totalBenar / kuisData.length) * 100)}%)
          </div>
        </div>
  
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {dhamirData.map((kaidah) => {
            const soalKaidahIni = kuisData.filter((q) => q.kaidahId === kaidah.id);
            const terjawabKaidah = soalKaidahIni.filter((q) => Boolean(jawabanUser[q.id])).length;
            const benarKaidah = soalKaidahIni.filter(
              (q) => jawabanUser[q.id] === q.jawabanBenar
            ).length;
  
            return (
              <div
                key={kaidah.id}
                className="p-4 rounded-xl border border-stone-200 bg-stone-50/70 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider bg-emerald-100 text-emerald-900 px-2.5 py-0.5 rounded">
                      Kaidah {kaidah.nomor_kaidah}
                    </span>
                    <span
                      className={`text-xs font-extrabold px-2.5 py-0.5 rounded-full ${
                        terjawabKaidah === 0
                          ? 'bg-stone-200 text-slate-700'
                          : benarKaidah === soalKaidahIni.length
                          ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                          : 'bg-amber-100 text-amber-900 border border-amber-300'
                      }`}
                    >
                      Skor: {benarKaidah}/{soalKaidahIni.length} Benar
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900 leading-snug">
                    {kaidah.judul_kaidah}
                  </h4>
                </div>
  
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      pilihKaidah(kaidah.id, 0);
                      setTabUtama('visualisasi');
                    }}
                    className="text-xs font-bold bg-white hover:bg-emerald-50 text-emerald-900 border border-emerald-300 px-3 py-1.5 rounded-lg transition"
                  >
                    Pelajari Ulang Kaidah {kaidah.nomor_kaidah} →
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFilterKaidahKuis(kaidah.id);
                      setSoalAktifIdx(0);
                      setModeKuis('fokus');
                    }}
                    className="text-xs font-bold bg-emerald-900 hover:bg-emerald-800 text-white px-3 py-1.5 rounded-lg transition"
                  >
                    Latihan Kaidah Ini
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  
    const renderKuis = () => {
      const idxAman = Math.min(soalAktifIdx, Math.max(0, daftarSoalAktif.length - 1));
      const soalSekarang = daftarSoalAktif[idxAman];
  
      return (
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-7 sm:py-10 space-y-5 animate-fade-in">
          {/* Header Skor, Filter Kaidah, & Mode Tampilan */}
          <div className="bg-white p-4 sm:p-6 rounded-2xl border border-stone-200 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                  Evaluasi Kaidah Dhamir
                </h2>
                <p className="text-xs sm:text-sm text-slate-700">
                  Progres tersimpan otomatis: <strong>{totalTerjawab}</strong> dari {kuisData.length} soal terjawab
                </p>
              </div>
  
              <div className="flex flex-wrap items-center gap-2">
                <div className="bg-emerald-50 border border-emerald-300 px-3.5 py-2 rounded-xl">
                  <span className="text-xs font-bold text-emerald-900 mr-1.5">Skor:</span>
                  <span className="text-base font-extrabold text-emerald-950">
                    {totalBenar} / {kuisData.length}
                  </span>
                </div>
  
                <button
                  type="button"
                  onClick={() => setModeKuis(modeKuis === 'rapor' ? 'fokus' : 'rapor')}
                  className={`text-xs font-extrabold px-3.5 py-2.5 rounded-xl border transition ${
                    modeKuis === 'rapor'
                      ? 'bg-amber-400 text-emerald-950 border-amber-500'
                      : 'bg-emerald-900 text-white border-emerald-950 hover:bg-emerald-800'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5"><svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.1" viewBox="0 0 24 24"><path d="M18 20V10"/><path d="M12 20V4"/><path d="M6 20v-6"/></svg><span>{modeKuis === 'rapor' ? 'Kembali ke Soal' : 'Rapor Per Kaidah'}</span></span>
                </button>
  
                <button
                  type="button"
                  onClick={() => setModeKuis(modeKuis === 'semua' ? 'fokus' : 'semua')}
                  className="text-xs font-bold bg-stone-100 hover:bg-stone-200 text-slate-800 px-3 py-2.5 rounded-xl border border-stone-300 transition"
                >
                  {modeKuis === 'semua' ? 'Mode: Per Soal' : 'Mode: Semua Soal'}
                </button>
  
                {totalTerjawab > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setJawabanUser({});
                      setSoalAktifIdx(0);
                      localStorage.removeItem('dhamir_lens_quiz_v2');
                    }}
                    className="text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 px-3 py-2.5 rounded-xl transition"
                  >
                    Reset Skor
                  </button>
                )}
              </div>
            </div>
  
            {/* Filter Latihan Per Kaidah */}
            <div className="pt-3 border-t border-stone-100 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                Filter Latihan Per Kaidah:
              </span>
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
                <button
                  type="button"
                  onClick={() => {
                    setFilterKaidahKuis('semua');
                    setSoalAktifIdx(0);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition shrink-0 ${
                    filterKaidahKuis === 'semua'
                      ? 'bg-emerald-950 text-white border-emerald-950'
                      : 'bg-stone-100 text-slate-800 border-stone-300 hover:bg-stone-200'
                  }`}
                >
                  Semua ({kuisData.length})
                </button>
                {dhamirData.map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => {
                      setFilterKaidahKuis(k.id);
                      setSoalAktifIdx(0);
                      if (modeKuis === 'rapor') setModeKuis('fokus');
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition shrink-0 ${
                      filterKaidahKuis === k.id
                        ? 'bg-amber-400 text-emerald-950 border-amber-500 font-extrabold'
                        : 'bg-stone-100 text-slate-800 border-stone-300 hover:bg-stone-200'
                    }`}
                  >
                    Kaidah {k.nomor_kaidah}
                  </button>
                ))}
              </div>
            </div>
  
            {/* Bar Nomor Soal */}
            {modeKuis !== 'rapor' && (
              <div className="pt-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                {daftarSoalAktif.map((q, idx) => {
                  const jwb = jawabanUser[q.id];
                  const aktif = modeKuis === 'fokus' && idxAman === idx;
                  let warnaPil = 'bg-stone-100 text-slate-800 border-stone-300';
                  if (jwb) {
                    warnaPil =
                      jwb === q.jawabanBenar
                        ? 'bg-emerald-600 text-white border-emerald-700'
                        : 'bg-rose-600 text-white border-rose-700';
                  }
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => {
                        setModeKuis('fokus');
                        setSoalAktifIdx(idx);
                      }}
                      className={`w-9 h-9 rounded-xl text-xs font-extrabold border transition shrink-0 flex items-center justify-center ${warnaPil} ${
                        aktif ? 'ring-2 ring-amber-500 ring-offset-2 scale-105' : ''
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
  
          {/* Konten Kuis atau Rapor */}
          {modeKuis === 'rapor' ? (
            renderRaporKaidah()
          ) : modeKuis === 'fokus' && soalSekarang ? (
            <div className="space-y-4">
              {renderSatuKartuSoal(soalSekarang, idxAman, daftarSoalAktif.length)}
              <div className="flex items-center justify-between gap-3">
                {/* Kontras tombol Soal Sebelumnya dipertegas */}
                <button
                  type="button"
                  disabled={idxAman === 0}
                  onClick={() => setSoalAktifIdx((i) => Math.max(0, i - 1))}
                  className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold bg-white hover:bg-stone-100 border-2 border-slate-400 text-slate-900 disabled:opacity-40 disabled:border-stone-300 transition shadow-sm"
                >
                  ← Soal Sebelumnya
                </button>
                {idxAman < daftarSoalAktif.length - 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setSoalAktifIdx((i) => Math.min(daftarSoalAktif.length - 1, i + 1))
                    }
                    className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold bg-emerald-900 hover:bg-emerald-800 text-white transition shadow-sm"
                  >
                    Soal Berikutnya →
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setModeKuis('rapor')}
                    className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold bg-amber-400 hover:bg-amber-300 text-emerald-950 border border-amber-500 transition shadow-sm"
                  >
                    Lihat Rapor Hasil Akhir →
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {daftarSoalAktif.map((quiz, idx) =>
                renderSatuKartuSoal(quiz, idx, daftarSoalAktif.length)
              )}
            </div>
          )}
        </div>
      );
    };
  
    // ==========================================================
    // TAB 2: VISUALISASI PETA AYAT
    // ==========================================================
    const renderVisualisasi = () => {
      const punyaBanyakPerspektif = ayatAktif && ayatAktif.perspektif.length > 1;
      const adaPanahEksternal =
        perspektifAktif && perspektifAktif.panah.some((p) => p.ke === 'external');
  
      return (
        <div className="max-w-7xl w-full mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-5 animate-fade-in">
          {/* Navigasi Kaidah Horizontal untuk HP & Tablet */}
          <div className="lg:hidden space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-950">
                Pilih Kaidah (1–9)
              </span>
              <span className="text-xs font-semibold text-slate-600">Geser ke samping →</span>
            </div>
            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
              {dhamirData.map((item) => {
                const aktif = item.id === dataAktif.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                          const idxFirst = item.daftar_ayat.findIndex((a) => ayatCocokTipe(a));
                          pilihKaidah(item.id, idxFirst >= 0 ? idxFirst : 0);
                        }}
                    className={`shrink-0 px-3.5 py-2.5 rounded-xl border text-left transition ${
                      aktif
                        ? 'bg-emerald-950 text-white border-emerald-950 shadow-md'
                        : 'bg-white text-slate-800 border-stone-200 hover:border-emerald-500'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-xs font-extrabold px-2 py-0.5 rounded-md ${
                          aktif
                            ? 'bg-amber-400 text-emerald-950'
                            : 'bg-emerald-100 text-emerald-900'
                        }`}
                      >
                        Kaidah {item.nomor_kaidah}
                      </span>
                      <span
                        className={`text-xs font-semibold ${
                          aktif ? 'text-emerald-200' : 'text-slate-600'
                        }`}
                      >
                        {item.daftar_ayat.length} Ayat
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
  
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Sidebar Desktop */}
            <aside className="hidden lg:block lg:col-span-4 space-y-4 sticky top-24">
              <div className="bg-white p-4 rounded-2xl border border-stone-200 shadow-sm space-y-3.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                    Bab Al-Dhama'ir (9 Kaidah)
                  </h2>
                  <span className="text-xs font-bold bg-emerald-50 text-emerald-900 px-2.5 py-0.5 rounded-full border border-emerald-200">
                    {totalAyatKorpus} Ayat
                  </span>
                </div>
  
                <div className="relative">
                  <input
                    type="text"
                    value={pencarian}
                    onChange={(e) => setPencarian(e.target.value)}
                    placeholder="Cari kaidah, kategori, atau surah..."
                    className="w-full pl-9 pr-3 py-2.5 text-sm bg-stone-50 border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white transition"
                  />
                  <svg
                    className="w-4 h-4 text-slate-500 absolute left-3 top-3"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                </div>

                {/* Filtered Views ala Readwise Reader: saring cepat Semua / Khilaf / Marja' Eksternal */}
                <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                  {[
                    { id: 'semua', label: `Semua (${totalAyatKorpus})` },
                    { id: 'khilaf', label: `Khilaf (${totalAyatKhilaf})` },
                    { id: 'eksternal', label: `Eksternal (${totalAyatEksternal})` }
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        setFilterTipeAyat(f.id);
                        const kaidahCocok = dhamirData.find((k) =>
                          k.daftar_ayat.some((a) => ayatCocokTipe(a, f.id))
                        );
                        if (kaidahCocok) {
                          const idxCocok = kaidahCocok.daftar_ayat.findIndex((a) =>
                            ayatCocokTipe(a, f.id)
                          );
                          if (!ayatCocokTipe(ayatAktif, f.id)) {
                            pilihKaidah(kaidahCocok.id, idxCocok >= 0 ? idxCocok : 0);
                          }
                        }
                      }}
                      className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border transition text-center ${
                        filterTipeAyat === f.id
                          ? 'bg-emerald-900 text-white border-emerald-900'
                          : 'bg-stone-50 text-slate-700 border-stone-200 hover:bg-stone-100'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
  
                <div className="space-y-2 max-h-[560px] overflow-y-auto pr-1">
                  {dataTerfilter.map((item) => {
                    const aktif = item.id === dataAktif.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => pilihKaidah(item.id)}
                        className={`w-full text-left p-3.5 rounded-xl border transition-all ${
                          aktif
                            ? 'bg-emerald-950 text-white border-emerald-950 shadow-md'
                            : 'bg-stone-50 text-slate-800 border-stone-200 hover:border-emerald-500 hover:bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span
                            className={`text-xs font-bold px-2 py-0.5 rounded-md ${
                              aktif
                                ? 'bg-amber-400 text-emerald-950'
                                : 'bg-emerald-100 text-emerald-900'
                            }`}
                          >
                            Bab: {item.kategori}
                          </span>
                          <span
                            className={`text-xs font-bold ${
                              aktif ? 'text-amber-300' : 'text-slate-600'
                            }`}
                          >
                            {item.daftar_ayat.length} Ayat
                          </span>
                        </div>
                        <p className="text-sm font-bold leading-snug">{item.judul_kaidah}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </aside>
  
            {/* Area Utama Kanvas */}
            <section className="lg:col-span-8 space-y-5">
              {/* Kartu Rumusan Kaidah */}
              <div className="bg-white p-4 sm:p-6 rounded-2xl border border-stone-200 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-950 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
                    Rumusan Kaidah ({dataAktif.kategori})
                  </span>
                  <span className="text-xs font-bold text-slate-700 bg-stone-100 px-2.5 py-1 rounded-lg">
                    {dataAktif.sumber_kitab}
                  </span>
                </div>
  
                <h2 className="text-base sm:text-xl font-extrabold text-slate-900 leading-snug">
                  {dataAktif.judul_kaidah}
                </h2>
  
                <div className="kanvas-mushaf border border-amber-300/80 border-r-4 border-r-emerald-800 p-4 sm:p-5 rounded-xl space-y-3">
                  <p
                    dir="rtl"
                    lang="ar"
                    className="font-arab text-2xl sm:text-3xl text-right text-slate-950 leading-loose"
                  >
                    {dataAktif.redaksi_kaidah}
                  </p>
  
                  <div className="pt-2 border-t border-stone-200">
                    <button
                      type="button"
                      onClick={() => setBukaTawdhih(!bukaTawdhih)}
                      className="w-full flex items-center justify-between text-xs sm:text-sm font-extrabold text-emerald-900 hover:text-emerald-700 py-1 text-left"
                    >
                      <span>
                        {bukaTawdhih
                          ? 'Sembunyikan Terjemah & Penjelasan (Tawdhih) Kaidah'
                          : 'Lihat Terjemah & Penjelasan (Tawdhih) Kaidah'}
                      </span>
                      <span className="text-sm ml-2 shrink-0">{bukaTawdhih ? '▲' : '▼'}</span>
                    </button>
  
                    {bukaTawdhih && (
                      <div className="mt-3 space-y-2 text-sm animate-fade-in">
                        <p className="text-slate-900 leading-relaxed">
                          <span className="font-bold text-emerald-950">Terjemah Kaidah:</span>{' '}
                          {dataAktif.terjemah_kaidah}
                        </p>
                        <p className="text-slate-700 leading-relaxed">
                          <span className="font-bold text-slate-900">Tawdhih al-Qa'idah:</span>{' '}
                          {dataAktif.tawdhih_kaidah}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
  
                {/* Pilihan Ayat */}
                <div className="pt-1 space-y-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700 block">
                    Pilih Ayat Penerapan / Tathbiq ({dataAktif.daftar_ayat.length} Ayat):
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {dataAktif.daftar_ayat.map((ayat, idx) => {
                      const aktif = idx === ayatIdxAktif;
                      return (
                        <button
                          key={ayat.id_ayat}
                          onClick={() => pilihAyat(idx)}
                          className={`px-3 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold border transition text-left ${
                            aktif
                              ? 'bg-amber-400 text-emerald-950 border-amber-500 shadow-sm'
                              : 'bg-stone-50 text-slate-800 border-stone-200 hover:border-emerald-500 hover:bg-white'
                          }`}
                        >
                          <span className="block font-extrabold">{ayat.surah_ayat}</span>
                          <span className="text-[11px] font-semibold opacity-90">
                            {ayat.label_kategori}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
  
              {/* Kanvas Visualisasi Ayat */}
              {ayatAktif && perspektifAktif && (
                <div className="bg-white p-4 sm:p-6 rounded-2xl border border-stone-200 shadow-sm space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-stone-200">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base sm:text-lg font-extrabold text-emerald-950">
                          {ayatAktif.surah_ayat}
                        </span>
                        <span className="text-xs font-bold bg-amber-100 text-amber-950 px-2.5 py-1 rounded-full border border-amber-300">
                          {ayatAktif.label_kategori}
                        </span>
                      </div>
                      <span className="text-xs sm:text-sm text-slate-600 block mt-1">
                        {punyaBanyakPerspektif
                          ? 'Ayat ini memiliki khilaf/ragam tinjauan: ketuk tombol pendapat ulama di bawah untuk membandingkan arah panah'
                          : "Ketuk kata bahasa Arab pada kanvas atau kartu jalur di bawah untuk membedah i'rab dan rujukan dhamir"}
                      </span>
                    </div>
  
                    {/* Bar Tombol Aksi */}
                    <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
                      <button
                        type="button"
                        onClick={unduhDiagramSVG}
                        title="Unduh diagram vektor SVG murni (siap tempel ke naskah)"
                        className="px-3 py-2 rounded-xl text-xs font-bold border border-stone-300 bg-stone-50 hover:bg-stone-100 text-slate-800 transition flex items-center gap-1.5"
                      >
                        <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.1" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                        <span>Unduh SVG</span>
                      </button>

                      <button
                        type="button"
                        onClick={salinSitasiIlmiah}
                        className="px-3 py-2 rounded-xl text-xs font-bold border border-stone-300 bg-stone-50 hover:bg-stone-100 text-slate-800 transition flex items-center gap-1.5"
                      >
                        <span className="inline-flex items-center gap-1.5">{notifikasiSalin ? '✓ Sitasi Tersalin!' : (<><svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.1" viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg><span>Salin Sitasi Ilmiah</span></>)}</span>
                      </button>
  
                      <button
                        type="button"
                        onClick={() => setTampilkanPanah(!tampilkanPanah)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition flex items-center gap-2 ${
                          tampilkanPanah
                            ? 'bg-emerald-50 text-emerald-950 border-emerald-300'
                            : 'bg-amber-500 text-slate-950 border-amber-600 shadow-sm'
                        }`}
                      >
                        <span className="w-2 h-2 rounded-full bg-current"></span>
                        {tampilkanPanah ? 'Panah: Aktif' : 'Mode Uji'}
                      </button>
                    </div>
                  </div>
  
                  {/* Tombol Pendapat Ulama */}
                  <div className="space-y-1.5">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600 block">
                      {punyaBanyakPerspektif
                        ? `Perbandingan Pendapat Ulama (${ayatAktif.perspektif.length} Perspektif):`
                        : 'Pendekatan Kaidah & Penafsiran:'}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {ayatAktif.perspektif.map((p, idx) => (
                        <button
                          key={p.id}
                          onClick={() => {
                            setPerspektifIdx(idx);
                            setPanahTerpilih(null);
                            setPanahHover(null);
                          }}
                          className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition text-left ${
                            perspektifIdx === idx
                              ? 'bg-emerald-900 text-white shadow-md'
                              : 'bg-stone-100 text-slate-800 hover:bg-stone-200 border border-stone-200'
                          }`}
                        >
                          {p.nama}
                        </button>
                      ))}
                    </div>
                  </div>
  
                  {/* Legenda Warna Interaktif */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setInfoIstilahAktif(infoIstilahAktif === 'dhamir' ? null : 'dhamir')
                          }
                          className="inline-flex items-center gap-1.5 font-bold bg-amber-50 hover:bg-amber-100 px-2.5 py-1 rounded-lg border border-amber-300 text-amber-950 transition"
                        >
                          <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span>
                          Isim Dhamir ⓘ
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setInfoIstilahAktif(infoIstilahAktif === 'marja' ? null : 'marja')
                          }
                          className="inline-flex items-center gap-1.5 font-bold bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1 rounded-lg border border-emerald-300 text-emerald-950 transition"
                        >
                          <span className="w-2.5 h-2.5 rounded-full bg-emerald-600"></span>
                          Marja' (Rujukan) ⓘ
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setInfoIstilahAktif(infoIstilahAktif === 'qarinah' ? null : 'qarinah')
                          }
                          className="inline-flex items-center gap-1.5 font-bold bg-sky-50 hover:bg-sky-100 px-2.5 py-1 rounded-lg border border-sky-300 text-sky-950 transition"
                        >
                          <span className="w-2.5 h-2.5 rounded-full bg-sky-500"></span>
                          Qarinah ⓘ
                        </button>
                      </div>
                      <span className="text-xs font-semibold text-slate-600">
                        ● Titik = Dhamir  →  ▲ Panah = Marja' • Ketuk kata Arab untuk bedah I'rab
                      </span>
                    </div>
  
                    {infoIstilahAktif && (
                      <div className="bg-slate-900 text-white text-xs sm:text-sm px-4 py-2.5 rounded-xl flex items-center justify-between gap-3 animate-fade-in">
                        <span>{infoLegenda[infoIstilahAktif]}</span>
                        <button
                          onClick={() => setInfoIstilahAktif(null)}
                          className="text-amber-300 font-bold shrink-0"
                        >
                          Tutup
                        </button>
                      </div>
                    )}
                  </div>
  
                  {/* Panggung Kanvas Mushaf */}
                  <div
                    key={`${dataAktif.id}-${ayatIdxAktif}`}
                    ref={stageRef}
                    className="kanvas-mushaf relative pt-32 pb-12 px-4 sm:px-10 rounded-2xl border-2 border-amber-300/80 shadow-inner overflow-hidden"
                  >
                    {/* Label Pojok Kanvas dengan dir="rtl" dan ukuran lebih jelas agar kurung tidak terbalik */}
                    <div
                      dir="rtl"
                      lang="ar"
                      className="absolute top-2.5 right-3.5 font-arab text-sm sm:text-base font-bold text-amber-900/80 select-none bg-amber-100/70 px-3 py-0.5 rounded-full border border-amber-300/60"
                    >
                      ﴿ نَصُّ الْآيَةِ وَتَحْلِيلُ الضَّمَائِرِ ﴾
                    </div>
  
                    {tampilkanPanah && (() => {
                      const panahAktif = panahHover !== null ? panahHover : panahTerpilih;
                      return (
                        <svg className="absolute inset-0 w-full h-full pointer-events-none z-20 overflow-visible">
                          <defs>
                            {garisPanah.map((g) => {
                              const terkaitToken =
                                tokenHoverId !== null &&
                                (g.dari === tokenHoverId || g.ke === tokenHoverId);
                              const isFokus = panahAktif === g.index || terkaitToken;
                              const mSize = isFokus ? 25 : 21;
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
                            const adaFilterToken =
                              tokenHoverId !== null &&
                              garisPanah.some(
                                (x) => x.dari === tokenHoverId || x.ke === tokenHoverId
                              );
                            const terkaitToken =
                              tokenHoverId !== null &&
                              (g.dari === tokenHoverId || g.ke === tokenHoverId);
                            const isFokus = panahAktif === g.index || terkaitToken;
                            const isRedup =
                              (panahAktif !== null && panahAktif !== g.index) ||
                              (panahAktif === null && adaFilterToken && !terkaitToken);

                            return (
                              <g
                                key={g.index}
                                style={{
                                  opacity: isRedup ? 0.16 : 1,
                                  transition: 'opacity 180ms ease'
                                }}
                              >
                                {/* Lapisan Halo sewarna kanvas agar garis tajam & tidak kotor saat berdekatan */}
                                <path
                                  d={g.path}
                                  fill="none"
                                  stroke="var(--dl-canvas-a, #ffffff)"
                                  strokeWidth={isFokus ? '7.5' : '6.5'}
                                  strokeLinecap="butt"
                                  strokeLinejoin="round"
                                  opacity="0.9"
                                />
                                {/* Kurva Panah Utama */}
                                <path
                                  d={g.path}
                                  fill="none"
                                  stroke={g.warna}
                                  strokeWidth={isFokus ? '4' : '3.1'}
                                  strokeLinecap="butt"
                                  strokeLinejoin="round"
                                  strokeDasharray={g.dasharray}
                                  className={isFokus && g.dasharray !== 'none' ? 'animate-panah' : ''}
                                  markerEnd={`url(#${g.markerId})`}
                                />
                                {/* Dual-Encoding Jangkar Pangkal (Bulat / Belah Ketupat Berlubang / Persegi) */}
                                {g.bentukPangkal === 'diamond' ? (
                                  <polygon
                                    points={`${g.startX},${g.startY - (isFokus ? 7.5 : 6.5)} ${g.startX + (isFokus ? 7.5 : 6.5)},${g.startY} ${g.startX},${g.startY + (isFokus ? 7.5 : 6.5)} ${g.startX - (isFokus ? 7.5 : 6.5)},${g.startY}`}
                                    fill="var(--dl-canvas-a, #ffffff)"
                                    stroke={g.warna}
                                    strokeWidth="2.8"
                                  />
                                ) : g.bentukPangkal === 'square' ? (
                                  <rect
                                    x={g.startX - (isFokus ? 6 : 5)}
                                    y={g.startY - (isFokus ? 6 : 5)}
                                    width={isFokus ? 12 : 10}
                                    height={isFokus ? 12 : 10}
                                    rx="2"
                                    fill={g.warna}
                                    stroke="var(--dl-canvas-a, #ffffff)"
                                    strokeWidth="2.4"
                                  />
                                ) : (
                                  <circle
                                    cx={g.startX}
                                    cy={g.startY}
                                    r={isFokus ? '6' : '5.4'}
                                    fill={g.warna}
                                    stroke="var(--dl-canvas-a, #ffffff)"
                                    strokeWidth="2.4"
                                  />
                                )}
                                {/* Lencana Nomor Panah dengan Teks Kontras WCAG AAA */}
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
                                  fill={g.warnaTeks}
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
                    })()}
  
                    {/* Lencana Marja' Eksternal dengan Pemisahan RTL/LTR (<bdi>) & Jarak ekstra agar bebas tabrakan */}
                    {(ayatAktif.marja_eksternal || adaPanahEksternal) && (
                      <div className="flex justify-center mb-16 sm:mb-20 relative z-10">
                        <div
                          ref={externalMarjaRef}
                          className="bg-emerald-950 text-amber-200 px-5 py-2 rounded-full border-2 border-amber-400 shadow-md text-center"
                        >
                          {renderMarjaEksternal(ayatAktif.marja_eksternal, externalSegmentRefs)}
                        </div>
                      </div>
                    )}
  
                    {/* Baris Kaligrafi Ayat dengan Jarak Baris Longgar (gap-y-14) agar Panah Tidak Memotong Huruf */}
                    <div
                      dir="rtl"
                      lang="ar"
                      style={{ '--dl-row-gap-dyn': rowGapDinamis ? `${rowGapDinamis}px` : '0px' }}
                      className="font-arab flex flex-wrap justify-center items-baseline gap-x-4 sm:gap-x-6 gap-y-16 px-8 sm:px-14 text-3xl sm:text-5xl relative z-10"
                    >
                      {ayatAktif.tokens.map((token) => {
                        const terpilih = kataTerpilih?.id === token.id;
                        const adalahDariAktif = perspektifAktif.panah.some((p) => p.dari === token.id);
                        const adalahKeAktif = perspektifAktif.panah.some((p) => p.ke === token.id);
                        const peranEfektif = tampilkanPanah
                          ? adalahDariAktif
                            ? 'dhamir'
                            : adalahKeAktif
                            ? 'marja'
                            : token.peran === 'qarinah'
                            ? 'qarinah'
                            : 'netral'
                          : token.peran;

                        let gayaKata =
                          'text-slate-950 hover:bg-amber-100/70 px-2 py-1 rounded-lg border-b-2 border-dashed border-stone-300 hover:border-amber-500';
                        let tagKecil = null;

                        if (peranEfektif === 'dhamir') {
                          gayaKata =
                            'bg-amber-200/80 text-amber-950 border-b-4 border-amber-500 px-2.5 py-1 rounded-t-xl font-bold shadow-sm';
                          tagKecil = { teks: 'Dhamir', warna: 'text-amber-900' };
                        } else if (peranEfektif === 'marja') {
                          gayaKata =
                            'bg-emerald-100/90 text-emerald-950 border-b-4 border-emerald-600 px-2.5 py-1 rounded-t-xl font-bold shadow-sm';
                          tagKecil = { teks: "Marja'", warna: 'text-emerald-900' };
                        } else if (peranEfektif === 'qarinah') {
                          gayaKata =
                            'bg-sky-100/85 text-sky-950 border-b-4 border-sky-500 px-2.5 py-1 rounded-t-xl font-bold shadow-sm';
                          tagKecil = { teks: 'Qarinah', warna: 'text-sky-900' };
                        }

                        return (
                          <button
                            key={token.id}
                            type="button"
                            aria-pressed={terpilih}
                            onMouseEnter={() => setTokenHoverId(token.id)}
                            onMouseLeave={() => setTokenHoverId(null)}
                            onClick={() => setKataTerpilih(token)}
                            ref={(el) => (tokenRefs.current[token.id] = el)}
                            className={`relative inline-flex flex-col items-center transition-all active:scale-95 cursor-pointer ${gayaKata} ${
                              terpilih ? 'ring-4 ring-amber-400/60 scale-105' : ''
                            }`}
                          >
                            <span className="leading-[1.75]">{token.teks}</span>
                            {tagKecil && (
                              <span
                                dir="ltr"
                                className={`font-sans text-[10px] sm:text-[11px] font-extrabold tracking-wide -mt-1 ${tagKecil.warna}`}
                              >
                                {tagKecil.teks}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
  
                  {/* Box I'rab Kata */}
                  {kataTerpilih && (
                    <div className="bg-emerald-950 text-white p-4 sm:p-5 rounded-2xl border border-amber-400/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md animate-fade-in">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span
                            dir="rtl"
                            lang="ar"
                            className="font-arab text-2xl sm:text-3xl text-amber-300 font-bold"
                          >
                            {kataTerpilih.teks}
                          </span>
                          {kataTerpilih.arti && (
                            <span className="text-xs sm:text-sm font-semibold text-emerald-200">
                              ("{kataTerpilih.arti}")
                            </span>
                          )}
                          <span className="text-xs font-bold bg-emerald-900 text-amber-200 px-3 py-1 rounded-lg border border-emerald-700">
                            {kataTerpilih.jenis_nahwu}
                          </span>
                        </div>
                        <p className="text-sm text-emerald-50 leading-relaxed">
                          {kataTerpilih.keterangan_kata}
                        </p>
                      </div>
                      <button
                        onClick={() => setKataTerpilih(null)}
                        className="text-xs font-bold text-amber-300 hover:text-white self-end sm:self-center px-3 py-1.5 rounded-lg bg-white/10"
                      >
                        Tutup
                      </button>
                    </div>
                  )}
  
                  {/* Rincian Jalur Panah */}
                  {tampilkanPanah && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                          Rincian Jalur Panah Rujukan (Ketuk untuk sorot panah)
                        </span>
                        {panahTerpilih !== null && (
                          <button
                            onClick={() => setPanahTerpilih(null)}
                            className="text-xs font-bold text-emerald-800 hover:underline"
                          >
                            Tampilkan Semua
                          </button>
                        )}
                      </div>
  
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {perspektifAktif.panah.map((p, idx) => {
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
                              className={`text-left p-3.5 rounded-xl border-2 transition flex items-start gap-3 ${
                                sedangDisorot ? 'bg-stone-50 shadow-sm' : 'bg-white hover:bg-stone-50'
                              }`}
                            >
                              <div className="flex flex-col items-center gap-1.5 shrink-0 mt-0.5">
                                <span
                                  style={{ backgroundColor: warnaTema, color: getArcInk(idx) }}
                                  className="w-6 h-6 rounded-full text-xs font-extrabold flex items-center justify-center shadow-sm"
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
                        })}
                      </div>
                    </div>
                  )}
  
                  {/* Terjemahan Ayat */}
                  <blockquote className="text-sm sm:text-base italic text-slate-800 bg-stone-50 border-l-4 border-emerald-700 px-4 py-3.5 rounded-r-xl leading-relaxed">
                    "{ayatAktif.terjemahan}"
                  </blockquote>
  
                  {/* KARTU TERPADU: ANALISIS TARJIH, QARINAH, & TAKHRIJ KITAB */}
                  <div className="bg-emerald-50/80 rounded-2xl border border-emerald-300 overflow-hidden">
                    <div className="p-4 sm:p-5 space-y-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-emerald-950">
                          Analisis Tarjih & Qarinah ({perspektifAktif.nama})
                        </h3>
                        <span className="text-xs font-bold text-emerald-950 bg-emerald-200/70 border border-emerald-400 px-2.5 py-0.5 rounded-md">
                          Metode: {perspektifAktif.metode_tarjih}
                        </span>
                      </div>
  
                      <p className="text-sm sm:text-base text-slate-900 leading-relaxed">
                        {perspektifAktif.analisis}
                      </p>
  
                      <div className="text-xs sm:text-sm text-emerald-950 bg-white p-3.5 rounded-xl border border-emerald-300 leading-relaxed shadow-sm">
                        <span className="font-extrabold text-emerald-900">Qarinah Penentu:</span>{' '}
                        {perspektifAktif.qarinah}
                      </div>
                    </div>
  
                    <div className="bg-amber-100/90 border-t border-amber-300 px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs sm:text-sm">
                      <div className="text-amber-950">
                        <span className="font-extrabold uppercase tracking-wider text-[11px] bg-amber-300/80 text-amber-950 px-2 py-0.5 rounded mr-2">
                          Takhrij Kitab
                        </span>
                        <span className="font-bold">{perspektifAktif.rujukan}</span>
                      </div>
                      <span className="text-xs font-semibold text-amber-950">
                        Qawa'id al-Tafsir (Dr. Khalid al-Sabt)
                      </span>
                    </div>
                  </div>

                  {/* PANEL BATASAN KAIDAH (HUDUD) & RAHASIA BALAGHAH (MENJAWAB KRITIK AZIZ & MUHSIN 2024) */}
                  {dataAktif.hudud_kaidah && (
                    <div className="bg-amber-50/90 rounded-2xl border border-amber-300 p-4 sm:p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-amber-950">
                          Panel Batasan Kaidah (Ḥudūd) &amp; Rahasia Balāgah
                        </h3>
                        <span className="text-[11px] font-bold bg-amber-200/80 text-amber-950 px-2.5 py-0.5 rounded-md border border-amber-300">
                          Kaidah {dataAktif.nomor_kaidah} • Al-Sabt &amp; Aziz–Muhsin (2024)
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-900 leading-relaxed bg-white p-3.5 rounded-xl border border-amber-200">
                        <strong className="text-amber-950">Batasan Keberlakuan (Ḥudūd):</strong>{' '}
                        {dataAktif.hudud_kaidah}
                      </p>
                      {dataAktif.rahasia_balaghah && (
                        <p className="text-xs sm:text-sm text-slate-800 leading-relaxed bg-white p-3.5 rounded-xl border border-emerald-200">
                          <strong className="text-emerald-950">Isyarat &amp; Rahasia Balāgah:</strong>{' '}
                          {dataAktif.rahasia_balaghah}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        </div>
      );
    };
  
    const daftarMenu = [
      { id: 'beranda', label: 'Beranda', ikon: '🏠' },
      { id: 'visualisasi', label: 'Peta Ayat', ikon: '🧭' },
      { id: 'indeks', label: '9 Kaidah', ikon: '📖' },
      { id: 'glosarium', label: 'Glosarium', ikon: '🔤' },
      { id: 'kuis', label: 'Latihan', ikon: '✍️' }
    ];
  
    return (
      <div className="min-h-screen flex flex-col bg-[#f4f3ee] pb-24 lg:pb-0">
        {/* Header Utama */}
        <header className="bg-emerald-950 text-white border-b border-emerald-900 sticky top-0 z-40 shadow-md">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setTabUtama('beranda')}
              className="flex items-center gap-3 text-left group"
            >
              <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/50 flex items-center justify-center shrink-0">
                <span className="font-arab text-xl font-bold text-amber-300 pt-1">ض</span>
              </div>
              <div>
                <h1
                  style={{ color: '#ffffff' }}
                  className="text-base sm:text-lg font-extrabold tracking-tight leading-none text-white group-hover:text-amber-300 transition"
                >
                  Dhamir-Lens
                </h1>
                <span className="text-[11px] text-emerald-200 block mt-0.5">
                  Oleh: {penelitiInfo.nama}
                </span>
              </div>
            </button>
  
            {/* Navigasi Atas hanya untuk Layar Desktop Lebar (lg >= 1024px) agar HP dalam Mode Desktop tetap memakai Bottom Nav */}
            <nav className="hidden lg:flex gap-1.5 bg-emerald-900/80 p-1 rounded-xl border border-emerald-800">
              {daftarMenu.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setTabUtama(tab.id)}
                  className={`px-4 py-2 rounded-lg text-sm font-bold transition-colors ${
                    tabUtama === tab.id
                      ? 'bg-amber-400 text-emerald-950 shadow-sm font-extrabold'
                      : 'text-emerald-100 hover:bg-emerald-800/70 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </nav>
          </div>
        </header>
  
        <main className="flex-1">
          {tabUtama === 'beranda' && renderBeranda()}
          {tabUtama === 'visualisasi' && renderVisualisasi()}
          {tabUtama === 'indeks' && renderIndeksKaidah()}
          {tabUtama === 'glosarium' && renderGlosarium()}
          {tabUtama === 'kuis' && renderKuis()}
        </main>
  
        {/* Bottom Navigation Bar untuk Semua Layar HP & Tablet (< 1024px) */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 bg-emerald-950 text-white border-t border-emerald-800 z-50 grid grid-cols-5 py-2 px-1 shadow-2xl">
          {daftarMenu.map((tab) => {
            const aktif = tabUtama === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setTabUtama(tab.id)}
                className={`flex flex-col items-center justify-center py-1 rounded-lg transition ${
                  aktif ? 'text-amber-300 font-extrabold' : 'text-emerald-100/80 font-medium'
                }`}
              >
                <span className="text-base leading-none mb-1">{tab.ikon}</span>
                <span className="text-[11px] leading-none tracking-tight">{tab.label}</span>
              </button>
            );
          })}
        </nav>
  
        {/* Footer dengan Identitas Peneliti, Email Krisar, dan Padding Bawah Aman */}
        <footer className="bg-white border-t border-stone-200 py-6 mt-auto">
          <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs sm:text-sm text-slate-700 font-medium text-center sm:text-left">
            <div>
              <strong>Dhamir-Lens</strong> — Instrumen DDR Tipe 1 Visualisasi Marja‘ al-Ḍamīr (Rujukan Kitab Dr. Khalid bin Utsman al-Sabt)
            </div>
            <div>
              Peneliti: <strong>{penelitiInfo.nama}</strong> • Kritik & Saran:{' '}
              <a
                href={`mailto:${penelitiInfo.email}?subject=Masukan%20Aplikasi%20Dhamir-Lens`}
                className="text-emerald-800 font-bold hover:underline"
              >
                {penelitiInfo.email}
              </a>
            </div>
          </div>
        </footer>
      </div>
    );
  }
