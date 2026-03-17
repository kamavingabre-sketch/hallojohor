// ╔══════════════════════════════════════════════════════════╗
// ║     WEB DASHBOARD - Admin Laporan Kecamatan              ║
// ║     Hallo Johor — Medan Johor                            ║
// ║     Jalankan: node web.js                                ║
// ╚══════════════════════════════════════════════════════════╝

import http from 'http';
import ExcelJS from 'exceljs';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { queueFeedback, getLivechatSessions, addLivechatMessage, closeLivechatSessionById, markLivechatRead, queueLivechatReply } from './store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const CONFIG = {
  PORT: process.env.WEB_PORT || 3000,
  ADMIN_USERNAME: process.env.ADMIN_USER || 'admin',
  ADMIN_PASSWORD: process.env.ADMIN_PASS || 'medanjohor2025',
  DATA_DIR: './data',
  SESSION_EXPIRE_HOURS: 8,
};

const sessions = new Map();
const createSession = () => {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, { createdAt: Date.now() });
  return token;
};
const validateSession = (token) => {
  if (!token || !sessions.has(token)) return false;
  const s = sessions.get(token);
  if (Date.now() - s.createdAt > CONFIG.SESSION_EXPIRE_HOURS * 3600000) {
    sessions.delete(token);
    return false;
  }
  return true;
};
const parseCookies = (req) => {
  const raw = req.headers.cookie || '';
  return Object.fromEntries(
    raw.split(';').map(c => {
      const [k, ...v] = c.trim().split('=');
      return [k?.trim(), decodeURIComponent(v.join('='))];
    }).filter(([k]) => k)
  );
};
const parseBody = (req) => new Promise(resolve => {
  let body = '';
  req.on('data', chunk => body += chunk);
  req.on('end', () => {
    try { resolve(Object.fromEntries(new URLSearchParams(body))); }
    catch { resolve({}); }
  });
});

const parseJSONBody = (req) => new Promise(resolve => {
  let body = '';
  req.on('data', chunk => body += chunk);
  req.on('end', () => {
    try { resolve(JSON.parse(body)); }
    catch { resolve({}); }
  });
});

// Pastikan folder foto_feedback tersedia
const FOTO_FEEDBACK_DIR = path.join(__dirname, CONFIG.DATA_DIR, 'foto_feedback');
if (!fs.existsSync(FOTO_FEEDBACK_DIR)) fs.mkdirSync(FOTO_FEEDBACK_DIR, { recursive: true });

const readJSON = (file) => {
  const p = path.join(__dirname, CONFIG.DATA_DIR, file);
  if (!fs.existsSync(p)) return {};
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return {}; }
};
const getLaporan = () => {
  const d = readJSON('laporan_archive.json');
  return (d.laporan || []).sort((a, b) => new Date(b.tanggal) - new Date(a.tanggal));
};
const getGroups = () => (readJSON('laporan_groups.json').groups || []);
const esc = (s) => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const fmtDate = (iso) => {
  try {
    return new Date(iso).toLocaleString('id-ID', {
      timeZone:'Asia/Jakarta', day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit'
    });
  } catch { return iso || '-'; }
};

const pageLogin = (error = '') => `<!DOCTYPE html>
<html lang="id"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Login — Hallo Johor Admin</title>
<link href="https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=DM+Sans:wght@400;500&display=swap" rel="stylesheet">
<style>
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
:root{--bg:#040d1a;--card:#0e1e38;--border:#1a3356;--cyan:#00c8ff;--green:#00e5a0;--text:#e2eaf5;--muted:#4a6a8a}
body{background:var(--bg);color:var(--text);font-family:'DM Sans',sans-serif;min-height:100vh;display:flex;align-items:center;justify-content:center;background-image:radial-gradient(ellipse 70% 60% at 15% 10%,rgba(0,200,255,.07) 0%,transparent 60%),radial-gradient(ellipse 60% 50% at 85% 85%,rgba(0,229,160,.05) 0%,transparent 60%),linear-gradient(rgba(0,200,255,.025) 1px,transparent 1px),linear-gradient(90deg,rgba(0,200,255,.025) 1px,transparent 1px);background-size:auto,auto,48px 48px,48px 48px}
.wrap{width:100%;max-width:400px;padding:24px;animation:up .5s ease both}
@keyframes up{from{opacity:0;transform:translateY(20px)}to{opacity:1;transform:none}}
.logo{text-align:center;margin-bottom:36px}
.logo-box{width:60px;height:60px;background:linear-gradient(135deg,var(--cyan),var(--green));border-radius:18px;display:inline-flex;align-items:center;justify-content:center;font-size:26px;margin-bottom:14px;box-shadow:0 0 36px rgba(0,200,255,.3)}
.logo-name{font-family:'Syne',sans-serif;font-size:24px;font-weight:800;background:linear-gradient(135deg,#fff 30%,var(--cyan));-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text}
.logo-sub{font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:2px;margin-top:3px}
.card{background:var(--card);border:1px solid var(--border);border-radius:20px;padding:32px;box-shadow:0 24px 60px rgba(0,0,0,.4)}
.card h2{font-family:'Syne',sans-serif;font-size:19px;font-weight:700;margin-bottom:5px}
.card p{font-size:13px;color:var(--muted);margin-bottom:24px}
.field{margin-bottom:16px}
label{display:block;font-size:11px;font-weight:500;color:var(--muted);text-transform:uppercase;letter-spacing:1px;margin-bottom:7px}
input{width:100%;background:#0d1f3c;border:1px solid var(--border);border-radius:10px;padding:12px 14px;color:var(--text);font-family:'DM Sans',sans-serif;font-size:14px;outline:none;transition:border-color .2s,box-shadow .2s}
input:focus{border-color:#0090c8;box-shadow:0 0 0 3px rgba(0,200,255,.1)}
.btn{width:100%;padding:13px;background:linear-gradient(135deg,#0090c8,var(--cyan));border:none;border-radius:10px;color:#040d1a;font-family:'Syne',sans-serif;font-size:14px;font-weight:700;cursor:pointer;margin-top:6px;transition:opacity .2s}
.btn:hover{opacity:.88}
.err{background:rgba(255,77,109,.1);border:1px solid rgba(255,77,109,.25);color:#ff8fa3;border-radius:10px;padding:11px 14px;font-size:13px;margin-bottom:18px}
.foot{text-align:center;font-size:11px;color:var(--muted);margin-top:22px}
</style></head><body>
<div class="wrap">
  <div class="logo">
    <div class="logo-box">🏙️</div>
    <div class="logo-name">Hallo Johor</div>
    <div class="logo-sub">Dashboard Admin</div>
  </div>
  <div class="card">
    <h2>Selamat Datang 👋</h2>
    <p>Masuk untuk mengelola laporan pengaduan masyarakat.</p>
    ${error ? `<div class="err">⚠️ ${esc(error)}</div>` : ''}
    <form method="POST" action="/login">
      <div class="field"><label>Username</label><input type="text" name="username" placeholder="admin" required autocomplete="username"></div>
      <div class="field"><label>Password</label><input type="password" name="password" placeholder="••••••••" required autocomplete="current-password"></div>
      <button type="submit" class="btn">Masuk ke Dashboard →</button>
    </form>
  </div>
  <p class="foot">Kecamatan Medan Johor — Sistem Pengaduan Digital</p>
</div></body></html>`;

const pageDashboard = (laporan, groups) => {
  const total = laporan.length;
  const now = new Date();
  const today = laporan.filter(l => new Date(l.tanggal).toDateString() === now.toDateString()).length;
  const thisMonth = laporan.filter(l => {
    const d = new Date(l.tanggal);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  }).length;

  const katCount = {}, kelCount = {}, dailyCount = {};
  laporan.forEach(l => {
    katCount[l.kategori] = (katCount[l.kategori] || 0) + 1;
    kelCount[l.kelurahan] = (kelCount[l.kelurahan] || 0) + 1;
    const day = new Date(l.tanggal).toLocaleDateString('id-ID', { day:'2-digit', month:'short' });
    dailyCount[day] = (dailyCount[day] || 0) + 1;
  });

  const katList = Object.entries(katCount).sort((a,b) => b[1]-a[1]);
  const kelList = Object.entries(kelCount).sort((a,b) => b[1]-a[1]);
  const allKat  = [...new Set(laporan.map(l => l.kategori))].filter(Boolean);
  const allKel  = [...new Set(laporan.map(l => l.kelurahan))].filter(Boolean);
  const last10  = Object.entries(dailyCount).slice(-10);

  const cDayL = JSON.stringify(last10.map(d=>d[0]));
  const cDayD = JSON.stringify(last10.map(d=>d[1]));
  const cKatL = JSON.stringify(katList.slice(0,7).map(k=>k[0]));
  const cKatD = JSON.stringify(katList.slice(0,7).map(k=>k[1]));
  const cKelL = JSON.stringify(kelList.slice(0,6).map(k=>k[0]));
  const cKelD = JSON.stringify(kelList.slice(0,6).map(k=>k[1]));

  const rows = laporan.map(l => `
    <tr data-kat="${esc(l.kategori)}" data-kel="${esc(l.kelurahan)}">
      <td><span class="id-badge">#${String(l.id||0).padStart(4,'0')}</span></td>
      <td><div class="fw5">${esc(l.namaPelapor)}</div><div class="fz12 text-muted">${esc((l.pelapor||'').replace('@s.whatsapp.net',''))}</div></td>
      <td><span class="kat-tag">${esc(l.kategori)}</span></td>
      <td>${esc(l.kelurahan)}</td>
      <td class="fz13 text-muted2" style="max-width:220px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${esc(l.isi)}">${esc((l.isi||'').substring(0,60))}${(l.isi||'').length>60?'…':''}</td>
      <td><a class="map-link" href="https://www.google.com/maps?q=${l.koordinat?.lat||0},${l.koordinat?.lon||0}" target="_blank">📍 Peta</a></td>
      <td class="fz12 text-muted2">${fmtDate(l.tanggal)}</td>
      <td><button class="det-btn" onclick='showDetail(${JSON.stringify(l)})'>Detail</button></td>
    </tr>`).join('');

  const katOpts = allKat.map(k=>`<option value="${esc(k)}">${esc(k)}</option>`).join('');
  const kelOpts = allKel.map(k=>`<option value="${esc(k)}">${esc(k)}</option>`).join('');
  const groupRows = groups.length ? groups.map(g=>`
    <tr>
      <td class="fz13 fw5">${esc(g.name||g.id)}</td>
      <td><span class="id-badge fz11">${esc(g.id)}</span></td>
      <td class="fz12 text-muted2">${fmtDate(g.addedAt)}</td>
      <td><span class="status-ok">● Aktif</span></td>
    </tr>`).join('') :
    `<tr><td colspan="4" class="empty-row">Belum ada grup terdaftar</td></tr>`;

  const recentRows = laporan.slice(0,5).map(l=>`
    <tr>
      <td><span class="id-badge">#${String(l.id||0).padStart(4,'0')}</span></td>
      <td class="fw5">${esc(l.namaPelapor)}</td>
      <td><span class="kat-tag">${esc(l.kategori)}</span></td>
      <td>${esc(l.kelurahan)}</td>
      <td class="fz12 text-muted2">${fmtDate(l.tanggal)}</td>
      <td><button class="det-btn" onclick='showDetail(${JSON.stringify(l)})'>Detail</button></td>
    </tr>`).join('');

  return `<!DOCTYPE html>
<html lang="id"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Dashboard — Hallo Johor Admin</title>
<link href="https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=DM+Sans:wght@400;500&family=JetBrains+Mono:wght@500&display=swap" rel="stylesheet">
<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js"><\/script>
<style>
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
:root{--bg:#040d1a;--bg2:#071326;--bg3:#0d1f3c;--card:#0e1e38;--border:#1a3356;--border2:#243d5c;--cyan:#00c8ff;--cyan2:#0090c8;--green:#00e5a0;--amber:#fbbf24;--red:#ff4d6d;--purple:#a78bfa;--text:#e2eaf5;--text2:#8facc5;--muted:#4a6a8a;--sb:256px}
body{background:var(--bg);color:var(--text);font-family:'DM Sans',sans-serif;min-height:100vh;display:flex}
a{color:inherit;text-decoration:none}
::-webkit-scrollbar{width:5px;height:5px}::-webkit-scrollbar-track{background:var(--bg2)}::-webkit-scrollbar-thumb{background:var(--border2);border-radius:3px}
.sb{width:var(--sb);background:var(--bg2);border-right:1px solid var(--border);display:flex;flex-direction:column;position:fixed;top:0;left:0;bottom:0;z-index:100}
.sb-logo{padding:24px 20px 18px;border-bottom:1px solid var(--border)}
.sb-logo .ico{font-size:28px;display:block;margin-bottom:8px}
.sb-logo .name{font-family:'Syne',sans-serif;font-size:18px;font-weight:800;background:linear-gradient(135deg,#fff 20%,var(--cyan));-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text}
.sb-logo .sub{font-size:10px;color:var(--muted);text-transform:uppercase;letter-spacing:1.5px;margin-top:2px}
.sb-nav{padding:16px 12px;flex:1;overflow-y:auto}
.nav-sec{font-size:9px;font-weight:600;color:var(--muted);text-transform:uppercase;letter-spacing:2px;padding:0 8px;margin:16px 0 6px}
.nav-sec:first-child{margin-top:0}
.ni{display:flex;align-items:center;gap:9px;padding:9px 10px;border-radius:9px;font-size:13px;font-weight:500;color:var(--text2);cursor:pointer;transition:all .15s;margin-bottom:1px}
.ni:hover{background:var(--bg3);color:var(--text)}.ni.on{background:rgba(0,200,255,.12);color:var(--cyan)}
.ni .ic{font-size:15px;width:18px;text-align:center}
.sb-foot{padding:14px;border-top:1px solid var(--border)}
.logout{display:flex;align-items:center;gap:8px;width:100%;padding:9px 12px;background:rgba(255,77,109,.08);border:1px solid rgba(255,77,109,.15);border-radius:9px;color:#ff8fa3;font-family:'DM Sans',sans-serif;font-size:13px;cursor:pointer;transition:all .15s}
.logout:hover{background:rgba(255,77,109,.15)}
.main{margin-left:var(--sb);flex:1;display:flex;flex-direction:column;min-height:100vh}
.topbar{background:var(--bg2);border-bottom:1px solid var(--border);padding:16px 28px;display:flex;align-items:center;justify-content:space-between;position:sticky;top:0;z-index:50}
.topbar-title{font-family:'Syne',sans-serif;font-size:17px;font-weight:700}
.topbar-r{display:flex;align-items:center;gap:10px}
.badge-live{display:flex;align-items:center;gap:5px;font-size:11px;color:var(--green);background:rgba(0,229,160,.1);border:1px solid rgba(0,229,160,.2);padding:4px 10px;border-radius:20px}
.badge-live::before{content:'';width:5px;height:5px;background:var(--green);border-radius:50%;animation:pulse 2s infinite}
@keyframes pulse{0%,100%{opacity:1}50%{opacity:.3}}
.ref-btn{background:var(--bg3);border:1px solid var(--border2);border-radius:7px;padding:6px 12px;color:var(--text2);font-size:12px;cursor:pointer;transition:all .15s}
.ref-btn:hover{border-color:var(--cyan2);color:var(--cyan)}
.content{padding:28px;flex:1}
.sec{display:none}.sec.on{display:block}
.sec-title{font-family:'Syne',sans-serif;font-size:21px;font-weight:800;margin-bottom:3px}
.sec-sub{font-size:12px;color:var(--muted);margin-bottom:22px}
.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-bottom:24px}
.sc{background:var(--card);border:1px solid var(--border);border-radius:15px;padding:20px 22px;position:relative;overflow:hidden;animation:fi .4s ease both}
@keyframes fi{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.sc::after{content:'';position:absolute;top:0;left:0;right:0;height:2px;background:var(--ac,var(--cyan))}
.sc.g{--ac:var(--green)}.sc.a{--ac:var(--amber)}.sc.p{--ac:var(--purple)}
.sc-lbl{font-size:10px;font-weight:600;color:var(--muted);text-transform:uppercase;letter-spacing:1.5px;margin-bottom:10px}
.sc-val{font-family:'JetBrains Mono',monospace;font-size:34px;font-weight:500;line-height:1}
.sc-desc{font-size:11px;color:var(--text2);margin-top:7px}.sc-ico{position:absolute;right:18px;top:18px;font-size:26px;opacity:.25}
.charts{display:grid;grid-template-columns:2fr 1fr 1fr;gap:14px;margin-bottom:24px}
.cc{background:var(--card);border:1px solid var(--border);border-radius:15px;padding:20px 22px}
.cc-title{font-family:'Syne',sans-serif;font-size:13px;font-weight:700;margin-bottom:2px}
.cc-sub{font-size:11px;color:var(--muted);margin-bottom:16px}
.tc{background:var(--card);border:1px solid var(--border);border-radius:15px;overflow:hidden}
.tc-head{padding:18px 22px;border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.tc-head-l{display:flex;align-items:center;gap:10px}
.tc-name{font-family:'Syne',sans-serif;font-size:14px;font-weight:700}
.cnt-badge{background:rgba(0,200,255,.1);border:1px solid rgba(0,200,255,.2);color:var(--cyan);font-family:'JetBrains Mono',monospace;font-size:11px;padding:2px 9px;border-radius:20px}
.filters{display:flex;gap:8px;flex-wrap:wrap}
select,input[type=text]{background:var(--bg3);border:1px solid var(--border2);border-radius:7px;padding:7px 10px;color:var(--text);font-family:'DM Sans',sans-serif;font-size:12px;outline:none;transition:border-color .2s}
select:focus,input[type=text]:focus{border-color:var(--cyan2)}
input[type=text]{width:180px}
.tbl-wrap{overflow-x:auto}
table{width:100%;border-collapse:collapse;font-size:13px}
th{background:var(--bg3);padding:11px 16px;text-align:left;font-size:10px;font-weight:600;color:var(--muted);text-transform:uppercase;letter-spacing:1px;border-bottom:1px solid var(--border);white-space:nowrap}
td{padding:13px 16px;border-bottom:1px solid rgba(26,51,86,.5);vertical-align:middle}
tr:last-child td{border-bottom:none}
tr:hover td{background:rgba(13,31,60,.5)}
.id-badge{font-family:'JetBrains Mono',monospace;font-size:12px;background:rgba(0,200,255,.08);color:var(--cyan);padding:2px 8px;border-radius:6px}
.kat-tag{background:rgba(167,139,250,.1);border:1px solid rgba(167,139,250,.2);color:var(--purple);font-size:11px;padding:2px 8px;border-radius:20px;white-space:nowrap}
.map-link{color:var(--cyan2);font-size:12px}.map-link:hover{color:var(--cyan)}
.det-btn{background:rgba(0,200,255,.08);border:1px solid rgba(0,200,255,.2);border-radius:6px;color:var(--cyan);font-size:11px;padding:4px 10px;cursor:pointer;transition:all .15s;font-family:'DM Sans',sans-serif}
.det-btn:hover{background:rgba(0,200,255,.18)}
.fw5{font-weight:500}.fz12{font-size:12px}.fz13{font-size:13px}.fz11{font-size:11px}
.text-muted{color:var(--muted)}.text-muted2{color:var(--text2)}
.empty-row{text-align:center;color:var(--muted);padding:40px!important;font-size:13px}
.status-ok{color:var(--green);font-size:12px}
.overlay{position:fixed;inset:0;background:rgba(4,13,26,.88);z-index:200;display:flex;align-items:center;justify-content:center;padding:20px;backdrop-filter:blur(4px);animation:fo .2s ease}
@keyframes fo{from{opacity:0}to{opacity:1}}
.modal{background:var(--card);border:1px solid var(--border2);border-radius:18px;width:100%;max-width:560px;max-height:88vh;overflow-y:auto;animation:ms .25s ease}
@keyframes ms{from{opacity:0;transform:scale(.95) translateY(10px)}to{opacity:1;transform:none}}
.modal-head{padding:22px 24px 18px;border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between}
.modal-title{font-family:'Syne',sans-serif;font-size:16px;font-weight:700}
.close-btn{background:rgba(255,255,255,.06);border:none;width:30px;height:30px;border-radius:8px;color:var(--text2);font-size:18px;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:all .15s}
.close-btn:hover{background:rgba(255,77,109,.15);color:var(--red)}
.modal-body{padding:22px 24px}
.detail-row{display:flex;gap:8px;margin-bottom:14px}
.detail-label{font-size:11px;font-weight:600;color:var(--muted);text-transform:uppercase;letter-spacing:1px;min-width:90px;padding-top:1px}
.detail-val{font-size:13px;color:var(--text);flex:1;line-height:1.6}
.detail-divider{border:none;border-top:1px solid var(--border);margin:16px 0}
.no-img{background:var(--bg3);border:1px dashed var(--border2);border-radius:10px;padding:24px;text-align:center;font-size:12px;color:var(--muted)}
.export-btn{background:linear-gradient(135deg,rgba(0,229,160,.15),rgba(0,229,160,.08));border:1px solid rgba(0,229,160,.3);border-radius:7px;padding:6px 14px;color:var(--green);font-size:12px;font-weight:500;cursor:pointer;transition:all .15s;text-decoration:none}
.export-btn:hover{background:rgba(0,229,160,.2);border-color:var(--green)}
.export-btn.loading{opacity:.6;pointer-events:none}
.info-card{background:var(--card);border:1px solid var(--border);border-radius:15px;padding:22px 24px}
.guide-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}
.fb-box{background:rgba(0,200,255,.04);border:1px solid rgba(0,200,255,.15);border-radius:12px;padding:18px;margin-top:4px}
.fb-box .fb-title{font-family:'Syne',sans-serif;font-size:13px;font-weight:700;color:var(--cyan);margin-bottom:14px;display:flex;align-items:center;gap:7px}
.fb-textarea{width:100%;background:var(--bg3);border:1px solid var(--border2);border-radius:8px;padding:10px 12px;color:var(--text);font-family:'DM Sans',sans-serif;font-size:13px;resize:vertical;min-height:90px;outline:none;transition:border-color .2s}
.fb-textarea:focus{border-color:var(--cyan2)}
.fb-file-label{display:flex;align-items:center;gap:8px;cursor:pointer;background:var(--bg3);border:1px dashed var(--border2);border-radius:8px;padding:10px 14px;font-size:12px;color:var(--text2);transition:all .2s;margin-top:10px}
.fb-file-label:hover{border-color:var(--cyan2);color:var(--cyan)}
.fb-preview{max-width:100%;max-height:140px;border-radius:8px;margin-top:10px;display:none;border:1px solid var(--border2)}
.fb-send-btn{width:100%;padding:11px;background:linear-gradient(135deg,#0090c8,var(--cyan));border:none;border-radius:9px;color:#040d1a;font-family:'Syne',sans-serif;font-size:13px;font-weight:700;cursor:pointer;margin-top:12px;transition:opacity .2s}
.fb-send-btn:hover{opacity:.88}
.fb-send-btn:disabled{opacity:.5;cursor:not-allowed}
.fb-status{margin-top:10px;font-size:12px;text-align:center;border-radius:8px;padding:9px;display:none}
.fb-status.ok{background:rgba(0,229,160,.1);border:1px solid rgba(0,229,160,.25);color:var(--green);display:block}
.fb-status.err{background:rgba(255,77,109,.1);border:1px solid rgba(255,77,109,.25);color:#ff8fa3;display:block}
/* ── LiveChat ── */
.lc-layout{display:grid;grid-template-columns:300px 1fr;gap:14px;height:calc(100vh - 180px);min-height:500px}
.lc-list{background:var(--card);border:1px solid var(--border);border-radius:15px;overflow:hidden;display:flex;flex-direction:column}
.lc-list-head{padding:16px 18px;border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;flex-shrink:0}
.lc-list-body{overflow-y:auto;flex:1}
.lc-item{padding:14px 16px;border-bottom:1px solid rgba(26,51,86,.4);cursor:pointer;transition:background .15s;display:flex;align-items:flex-start;gap:10px}
.lc-item:hover{background:rgba(0,200,255,.05)}
.lc-item.active{background:rgba(0,200,255,.1);border-left:3px solid var(--cyan)}
.lc-item.closed{opacity:.5}
.lc-avatar{width:38px;height:38px;border-radius:50%;background:linear-gradient(135deg,var(--cyan2),var(--green));display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:700;color:#040d1a;flex-shrink:0}
.lc-meta{flex:1;min-width:0}
.lc-name{font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lc-preview{font-size:11px;color:var(--text2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px}
.lc-time{font-size:10px;color:var(--muted);flex-shrink:0}
.lc-unread{background:var(--cyan);color:#040d1a;font-size:10px;font-weight:700;border-radius:10px;padding:1px 6px;margin-left:4px}
.lc-chat{background:var(--card);border:1px solid var(--border);border-radius:15px;overflow:hidden;display:flex;flex-direction:column}
.lc-chat-head{padding:16px 20px;border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;flex-shrink:0}
.lc-chat-info{display:flex;align-items:center;gap:12px}
.lc-status-dot{width:8px;height:8px;border-radius:50%;background:var(--green);box-shadow:0 0 6px var(--green)}
.lc-status-dot.closed{background:var(--muted)}
.lc-msgs{flex:1;overflow-y:auto;padding:18px;display:flex;flex-direction:column;gap:10px}
.lc-msg{max-width:72%;display:flex;flex-direction:column;gap:3px}
.lc-msg.user{align-self:flex-start}
.lc-msg.admin{align-self:flex-end;align-items:flex-end}
.lc-bubble{padding:10px 14px;border-radius:14px;font-size:13px;line-height:1.55}
.lc-msg.user .lc-bubble{background:var(--bg3);border:1px solid var(--border);border-bottom-left-radius:4px}
.lc-msg.admin .lc-bubble{background:linear-gradient(135deg,rgba(0,144,200,.25),rgba(0,200,255,.15));border:1px solid rgba(0,200,255,.25);border-bottom-right-radius:4px}
.lc-msg-time{font-size:10px;color:var(--muted);padding:0 4px}
.lc-msg-sender{font-size:10px;color:var(--cyan);padding:0 4px;font-weight:600}
.lc-input-box{padding:14px 16px;border-top:1px solid var(--border);display:flex;gap:10px;align-items:center;flex-shrink:0}
.lc-input{flex:1;background:var(--bg3);border:1px solid var(--border2);border-radius:10px;padding:10px 14px;color:var(--text);font-family:'DM Sans',sans-serif;font-size:13px;outline:none;transition:border-color .2s}
.lc-input:focus{border-color:var(--cyan2)}
.lc-send-btn{background:linear-gradient(135deg,#0090c8,var(--cyan));border:none;border-radius:9px;padding:10px 18px;color:#040d1a;font-family:'Syne',sans-serif;font-size:13px;font-weight:700;cursor:pointer;transition:opacity .2s;white-space:nowrap}
.lc-send-btn:hover{opacity:.85}
.lc-send-btn:disabled{opacity:.4;cursor:not-allowed}
.lc-close-btn{background:rgba(255,77,109,.1);border:1px solid rgba(255,77,109,.2);border-radius:7px;padding:6px 12px;color:#ff8fa3;font-size:12px;cursor:pointer;transition:all .15s;font-family:'DM Sans',sans-serif}
.lc-close-btn:hover{background:rgba(255,77,109,.2)}
.lc-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;color:var(--muted);font-size:13px;gap:10px}
.lc-closed-banner{background:rgba(255,77,109,.08);border:1px solid rgba(255,77,109,.2);border-radius:8px;padding:10px 14px;font-size:12px;color:#ff8fa3;text-align:center;margin:0 16px 12px}
.lc-msg-img{max-width:220px;max-height:200px;border-radius:10px;border:1px solid var(--border2);cursor:zoom-in;display:block;transition:opacity .15s}
.lc-msg-img:hover{opacity:.88}
</style></head><body>

<div class="sb">
  <div class="sb-logo">
    <span class="ico">🏙️</span>
    <div class="name">Hallo Johor</div>
    <div class="sub">Dashboard Admin</div>
  </div>
  <div class="sb-nav">
    <div class="nav-sec">Utama</div>
    <div class="ni on" onclick="showSec('overview',this)"><span class="ic">📊</span> Overview</div>
    <div class="ni" onclick="showSec('laporan',this)"><span class="ic">📋</span> Semua Laporan</div>
    <div class="nav-sec">Manajemen</div>
    <div class="ni" onclick="showSec('livechat',this)"><span class="ic">💬</span> LiveChat <span id="lc-unread-badge" style="display:none;margin-left:auto;background:var(--red);color:#fff;font-size:10px;font-weight:700;border-radius:10px;padding:1px 7px"></span></div>
    <div class="ni" onclick="showSec('grup',this)"><span class="ic">📡</span> Grup WhatsApp</div>
    <div class="nav-sec">Info</div>
    <div class="ni" onclick="showSec('panduan',this)"><span class="ic">📖</span> Panduan</div>
  </div>
  <div class="sb-foot"><a class="logout" href="/logout">🚪 Keluar</a></div>
</div>

<div class="main">
  <div class="topbar">
    <div class="topbar-title" id="topbar-title">Overview</div>
    <div class="topbar-r">
      <div class="badge-live">Live</div>
      <button class="ref-btn" onclick="location.reload()">🔄 Refresh</button>
      <a href="/export/excel" class="export-btn" id="export-btn" onclick="startExport(this)">📊 Export Excel</a>
    </div>
  </div>

  <div class="content">

    <div class="sec on" id="sec-overview">
      <div class="sec-title">Dashboard Laporan</div>
      <div class="sec-sub">Ringkasan data pengaduan masyarakat Kecamatan Medan Johor</div>
      <div class="stats">
        <div class="sc"><span class="sc-ico">📋</span><div class="sc-lbl">Total Laporan</div><div class="sc-val">${total}</div><div class="sc-desc">Semua waktu</div></div>
        <div class="sc g"><span class="sc-ico">📅</span><div class="sc-lbl">Hari Ini</div><div class="sc-val">${today}</div><div class="sc-desc">${new Date().toLocaleDateString('id-ID',{day:'2-digit',month:'long',year:'numeric'})}</div></div>
        <div class="sc a"><span class="sc-ico">📆</span><div class="sc-lbl">Bulan Ini</div><div class="sc-val">${thisMonth}</div><div class="sc-desc">${new Date().toLocaleDateString('id-ID',{month:'long',year:'numeric'})}</div></div>
        <div class="sc p"><span class="sc-ico">💬</span><div class="sc-lbl">Grup Aktif</div><div class="sc-val">${groups.length}</div><div class="sc-desc">Grup penerima laporan</div></div>
      </div>
      <div class="charts">
        <div class="cc"><div class="cc-title">Laporan per Hari</div><div class="cc-sub">Tren 10 hari terakhir</div><canvas id="chartDay" height="110"></canvas></div>
        <div class="cc"><div class="cc-title">Per Kategori</div><div class="cc-sub">Distribusi kategori</div><canvas id="chartKat" height="160"></canvas></div>
        <div class="cc"><div class="cc-title">Per Kelurahan</div><div class="cc-sub">Distribusi wilayah</div><canvas id="chartKel" height="160"></canvas></div>
      </div>
      <div class="tc">
        <div class="tc-head">
          <div class="tc-head-l"><span class="tc-name">Laporan Terbaru</span><span class="cnt-badge">5 terakhir</span></div>
          <button class="det-btn" onclick="showSec('laporan',document.querySelectorAll('.ni')[1])">Lihat Semua →</button>
        </div>
        <div class="tbl-wrap"><table><thead><tr><th>ID</th><th>Pelapor</th><th>Kategori</th><th>Kelurahan</th><th>Waktu</th><th>Aksi</th></tr></thead><tbody>${recentRows}</tbody></table></div>
      </div>
    </div>

    <div class="sec" id="sec-laporan">
      <div class="sec-title">Semua Laporan</div>
      <div class="sec-sub">Manajemen data pengaduan masuk</div>
      <div class="tc">
        <div class="tc-head">
          <div class="tc-head-l"><span class="tc-name">Daftar Laporan</span><span class="cnt-badge">${total} total</span></div>
          <div class="filters">
            <select id="f-kat" onchange="filterTbl()"><option value="">Semua Kategori</option>${katOpts}</select>
            <select id="f-kel" onchange="filterTbl()"><option value="">Semua Kelurahan</option>${kelOpts}</select>
            <input type="text" id="f-search" placeholder="Cari nama/isi..." onkeyup="filterTbl()">
          </div>
        </div>
        <div class="tbl-wrap"><table><thead><tr><th>ID</th><th>Pelapor</th><th>Kategori</th><th>Kelurahan</th><th>Isi Laporan</th><th>Lokasi</th><th>Waktu</th><th>Aksi</th></tr></thead><tbody id="tbl-body">${rows}</tbody></table></div>
      </div>
    </div>

    <div class="sec" id="sec-livechat">
      <div class="sec-title">LiveChat</div>
      <div class="sec-sub">Layanan bantuan langsung melalui WhatsApp Web</div>
      <div class="lc-layout">
        <div class="lc-list">
          <div class="lc-list-head"><div class="fw5 fz13">Percakapan</div></div>
          <div class="lc-list-body" id="lc-session-list"></div>
        </div>
        <div class="lc-chat" id="lc-chat-area">
          <div class="lc-empty">Pilih percakapan untuk memulai chat</div>
        </div>
      </div>
    </div>

    <div class="sec" id="sec-grup">
      <div class="sec-title">Grup WhatsApp</div>
      <div class="sec-sub">Daftar grup WhatsApp yang terhubung sebagai penerima notifikasi laporan</div>
      <div class="tc" style="max-width:800px">
        <div class="tbl-wrap"><table><thead><tr><th>Nama Grup</th><th>ID Grup</th><th>Ditambahkan</th><th>Status</th></tr></thead><tbody>${groupRows}</tbody></table></div>
      </div>
    </div>

    <div class="sec" id="sec-panduan">
      <div class="sec-title">Panduan Penggunaan</div>
      <div class="sec-sub">Cara mengelola dashboard Hallo Johor</div>
      <div class="guide-grid">
        <div class="info-card">
          <div class="fw5 fz14" style="margin-bottom:10px">📊 Dashboard & Statistik</div>
          <div class="fz13 text-muted2" style="line-height:1.6">
            Halaman Overview memberikan ringkasan laporan yang masuk. Data grafik diperbarui secara real-time berdasarkan arsip laporan. Anda dapat menggunakan tombol <b>Export Excel</b> untuk mengunduh seluruh data laporan dalam format spreadsheet.
          </div>
        </div>
        <div class="info-card">
          <div class="fw5 fz14" style="margin-bottom:10px">📋 Manajemen Laporan</div>
          <div class="fz13 text-muted2" style="line-height:1.6">
            Di menu Semua Laporan, Anda bisa memfilter data berdasarkan kategori, kelurahan, atau pencarian teks. Klik tombol <b>Detail</b> untuk melihat isi lengkap laporan termasuk foto bukti yang dikirimkan warga.
          </div>
        </div>
        <div class="info-card">
          <div class="fw5 fz14" style="margin-bottom:10px">💬 LiveChat Support</div>
          <div class="fz13 text-muted2" style="line-height:1.6">
            Gunakan fitur LiveChat untuk berkomunikasi langsung dengan warga. Pesan yang Anda kirim di sini akan diteruskan ke nomor WhatsApp warga melalui sistem bot.
          </div>
        </div>
        <div class="info-card">
          <div class="fw5 fz14" style="margin-bottom:10px">📡 Notifikasi Grup</div>
          <div class="fz13 text-muted2" style="line-height:1.6">
            Setiap ada laporan masuk, sistem secara otomatis mengirimkan ringkasan ke grup-grup WhatsApp yang terdaftar. Jika ingin menambah grup, silakan hubungi pengelola bot.
          </div>
        </div>
      </div>
    </div>

  </div>
</div>

<div id="overlay" class="overlay" style="display:none" onclick="closeModal(event)">
  <div class="modal" id="modal-content"></div>
</div>

<script>
  // Navigasi Seksi
  function showSec(id, el) {
    document.querySelectorAll('.sec').forEach(s => s.classList.remove('on'));
    const target = document.getElementById('sec-' + id);
    if(target) target.classList.add('on');
    
    document.querySelectorAll('.ni').forEach(n => n.classList.remove('on'));
    if(el) el.classList.add('on');

    const titles = { 'overview':'Overview', 'laporan':'Semua Laporan', 'livechat':'LiveChat', 'grup':'Grup WhatsApp', 'panduan':'Panduan' };
    document.getElementById('topbar-title').innerText = titles[id] || 'Dashboard';
    
    if(id === 'livechat') loadLivechatSessions();
  }

  // Filter Tabel
  function filterTbl() {
    const kat = document.getElementById('f-kat').value;
    const kel = document.getElementById('f-kel').value;
    const sea = document.getElementById('f-search').value.toLowerCase();
    const rows = document.querySelectorAll('#tbl-body tr');
    rows.forEach(r => {
      const rKat = r.getAttribute('data-kat');
      const rKel = r.getAttribute('data-kel');
      const text = r.innerText.toLowerCase();
      const match = (!kat || rKat === kat) && (!kel || rKel === kel) && (text.includes(sea));
      r.style.display = match ? '' : 'none';
    });
  }

  // Modal Detail
  function showDetail(l) {
    if(typeof l === 'string') l = JSON.parse(l);
    const content = \`
      <div class="modal-head">
        <div class="modal-title">Detail Laporan #${String(l.id||0).padStart(4,'0')}</div>
        <button class="close-btn" onclick="document.getElementById('overlay').style.display='none'">×</button>
      </div>
      <div class="modal-body">
        <div class="detail-row"><div class="detail-label">Status</div><div class="detail-val"><span class="status-ok">● Menunggu Tindak Lanjut</span></div></div>
        <div class="detail-row"><div class="detail-label">Pelapor</div><div class="detail-val"><b>\${l.namaPelapor}</b> (\${(l.pelapor||'').replace('@s.whatsapp.net','')})</div></div>
        <div class="detail-row"><div class="detail-label">Waktu</div><div class="detail-val">\${new Date(l.tanggal).toLocaleString('id-ID',{day:'2-digit',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'})}</div></div>
        <div class="detail-row"><div class="detail-label">Kategori</div><div class="detail-val"><span class="kat-tag">\${l.kategori}</span></div></div>
        <div class="detail-row"><div class="detail-label">Wilayah</div><div class="detail-val">\${l.kelurahan}</div></div>
        <div class="detail-divider"></div>
        <div class="detail-row"><div class="detail-label">Isi Laporan</div><div class="detail-val" style="white-space:pre-wrap">\${l.isi}</div></div>
        <div class="detail-row"><div class="detail-label">Lokasi</div><div class="detail-val"><a class="map-link" href="https://www.google.com/maps?q=\${l.koordinat?.lat||0},\${l.koordinat?.lon||0}" target="_blank">📍 Lihat di Google Maps</a></div></div>
        <div class="detail-divider"></div>
        <div class="detail-label" style="margin-bottom:10px">Bukti Foto</div>
        \${l.fotoUrl ? \`<img src="\${l.fotoUrl}" style="width:100%;border-radius:12px;border:1px solid var(--border2)">\` : '<div class="no-img">Tidak ada lampiran foto</div>'}
        
        <div class="fb-box">
          <div class="fb-title">📝 Berikan Feedback ke Warga</div>
          <textarea id="fb-text" class="fb-textarea" placeholder="Tulis pesan tindak lanjut untuk pelapor..."></textarea>
          <label class="fb-file-label">
            <span>📷 Lampirkan Foto Tindak Lanjut (Opsional)</span>
            <input type="file" id="fb-file" hidden onchange="previewFB(this)">
          </label>
          <img id="fb-preview" class="fb-preview">
          <button id="fb-btn" class="fb-send-btn" onclick='sendFeedback("\${l.pelapor}", "\${l.id}")'>Kirim Feedback via WhatsApp</button>
          <div id="fb-status" class="fb-status"></div>
        </div>
      </div>\`;
    document.getElementById('modal-content').innerHTML = content;
    document.getElementById('overlay').style.display = 'flex';
  }

  function closeModal(e) { if(e.target.id === 'overlay') e.target.style.display = 'none'; }

  // Feedback System
  function previewFB(input) {
    const pre = document.getElementById('fb-preview');
    if(input.files && input.files[0]) {
      const reader = new FileReader();
      reader.onload = e => { pre.src = e.target.result; pre.style.display = 'block'; };
      reader.readAsDataURL(input.files[0]);
    }
  }

  async function sendFeedback(jid, lapId) {
    const text = document.getElementById('fb-text').value;
    const btn = document.getElementById('fb-btn');
    const status = document.getElementById('fb-status');
    const file = document.getElementById('fb-file').files[0];
    if(!text && !file) return alert('Pesan atau foto tidak boleh kosong!');

    btn.disabled = true;
    btn.innerText = 'Mengirim...';
    
    const formData = new FormData();
    formData.append('jid', jid);
    formData.append('lapId', lapId);
    formData.append('message', text);
    if(file) formData.append('foto', file);

    try {
      const res = await fetch('/api/feedback', { method: 'POST', body: formData });
      const data = await res.json();
      if(data.success) {
        status.className = 'fb-status ok';
        status.innerText = '✅ Feedback berhasil dikirim ke WhatsApp warga';
        document.getElementById('fb-text').value = '';
        document.getElementById('fb-file').value = '';
        document.getElementById('fb-preview').style.display = 'none';
      } else {
        throw new Error(data.error);
      }
    } catch(e) {
      status.className = 'fb-status err';
      status.innerText = '❌ Gagal: ' + e.message;
    } finally {
      btn.disabled = false;
      btn.innerText = 'Kirim Feedback via WhatsApp';
    }
  }

  // LiveChat System
  let activeSessionId = null;
  let chatPoll = null;

  async function loadLivechatSessions() {
    try {
      const res = await fetch('/api/livechat/sessions');
      const sessions = await res.json();
      const list = document.getElementById('lc-session-list');
      const badge = document.getElementById('lc-unread-badge');
      let totalUnread = 0;

      list.innerHTML = sessions.map(s => {
        totalUnread += (s.unreadCount || 0);
        return \`
          <div class="lc-item \${activeSessionId === s.id ? 'active' : ''} \${s.status === 'closed' ? 'closed' : ''}" onclick="openChat('\${s.id}')">
            <div class="lc-avatar">\${s.name.charAt(0)}</div>
            <div class="lc-meta">
              <div class="lc-name">\${s.name}</div>
              <div class="lc-preview">\${s.lastMessage || 'Memulai percakapan...'}</div>
            </div>
            <div style="text-align:right">
              <div class="lc-time">\${new Date(s.updatedAt).toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'})}</div>
              \${s.unreadCount > 0 ? \`<span class="lc-unread">\${s.unreadCount}</span>\` : ''}
            </div>
          </div>\`;
      }).join('') || '<div class="empty-row">Tidak ada percakapan</div>';

      if(totalUnread > 0) {
        badge.innerText = totalUnread;
        badge.style.display = 'inline-block';
      } else {
        badge.style.display = 'none';
      }
    } catch(e) {}
  }

  async function openChat(sid) {
    activeSessionId = sid;
    loadLivechatSessions();
    const area = document.getElementById('lc-chat-area');
    area.innerHTML = '<div class="lc-empty">Memuat pesan...</div>';
    
    try {
      const res = await fetch(\`/api/livechat/messages?id=\${sid}\`);
      const data = await res.json();
      renderChat(data.session, data.messages);
      if(chatPoll) clearInterval(chatPoll);
      chatPoll = setInterval(() => pollMessages(sid), 3000);
    } catch(e) {}
  }

  function renderChat(session, messages) {
    const area = document.getElementById('lc-chat-area');
    const msgHtml = messages.map(m => \`
      <div class="lc-msg \${m.sender === 'user' ? 'user' : 'admin'}">
        <div class="lc-bubble">
          \${m.type === 'image' ? \`<img src="\${m.text}" class="lc-msg-img" onclick="window.open('\${m.text}')">\` : m.text}
        </div>
        <div style="display:flex;gap:5px">
          \${m.sender === 'admin' ? \`<span class="lc-msg-sender">CS Admin</span>\` : ''}
          <span class="lc-msg-time">\${new Date(m.timestamp).toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'})}</span>
        </div>
      </div>\`).join('');

    area.innerHTML = \`
      <div class="lc-chat-head">
        <div class="lc-chat-info">
          <div class="lc-avatar">\${session.name.charAt(0)}</div>
          <div>
            <div class="fw5 fz14">\${session.name}</div>
            <div class="fz11 text-muted" style="display:flex;align-items:center;gap:5px">
              <span class="lc-status-dot \${session.status}"></span> \${session.status === 'open' ? 'Terhubung' : 'Selesai'}
            </div>
          </div>
        </div>
        \${session.status === 'open' ? \`<button class="lc-close-btn" onclick="closeChat('\${session.id}')">Selesaikan Chat</button>\` : ''}
      </div>
      <div class="lc-msgs" id="chat-msgs">\${msgHtml}</div>
      \${session.status === 'open' ? \`
        <div class="lc-input-box">
          <input type="text" id="chat-input" class="lc-input" placeholder="Ketik balasan..." onkeyup="if(event.key==='Enter') sendChat()">
          <button class="lc-send-btn" id="chat-send-btn" onclick="sendChat()">Kirim</button>
        </div>\` : '<div class="lc-closed-banner">Percakapan ini telah selesai</div>'}
    \`;
    const box = document.getElementById('chat-msgs');
    box.scrollTop = box.scrollHeight;
  }

  async function pollMessages(sid) {
    if(activeSessionId !== sid) return;
    try {
      const res = await fetch(\`/api/livechat/messages?id=\${sid}\`);
      const data = await res.json();
      const box = document.getElementById('chat-msgs');
      const isBottom = box.scrollHeight - box.scrollTop <= box.clientHeight + 50;
      
      const msgHtml = data.messages.map(m => \`
        <div class="lc-msg \${m.sender === 'user' ? 'user' : 'admin'}">
          <div class="lc-bubble">\${m.type === 'image' ? \`<img src="\${m.text}" class="lc-msg-img" onclick="window.open('\${m.text}')">\` : m.text}</div>
          <div style="display:flex;gap:5px">
            \${m.sender === 'admin' ? \`<span class="lc-msg-sender">CS Admin</span>\` : ''}
            <span class="lc-msg-time">\${new Date(m.timestamp).toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'})}</span>
          </div>
        </div>\`).join('');
      
      box.innerHTML = msgHtml;
      if(isBottom) box.scrollTop = box.scrollHeight;
      loadLivechatSessions();
    } catch(e) {}
  }

  async function sendChat() {
    const input = document.getElementById('chat-input');
    const msg = input.value.trim();
    if(!msg || !activeSessionId) return;
    
    input.value = '';
    try {
      await fetch('/api/livechat/send', {
        method: 'POST',
        headers: {'Content-Type':'application/json'},
        body: JSON.stringify({ id: activeSessionId, text: msg })
      });
      pollMessages(activeSessionId);
    } catch(e) {}
  }

  async function closeChat(sid) {
    if(!confirm('Selesaikan percakapan ini?')) return;
    try {
      await fetch('/api/livechat/close', {
        method: 'POST',
        headers: {'Content-Type':'application/json'},
        body: JSON.stringify({ id: sid })
      });
      openChat(sid);
    } catch(e) {}
  }

  function startExport(btn) {
    btn.classList.add('loading');
    btn.innerText = '⌛ Memproses...';
    setTimeout(() => {
      btn.classList.remove('loading');
      btn.innerText = '📊 Export Excel';
    }, 3000);
  }

  // Charting
  const chartOpt = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { display: false } },
    scales: { 
      y: { grid: { color: 'rgba(26,51,86,0.5)' }, ticks: { color: '#4a6a8a', font: { size: 10 } } },
      x: { grid: { display: false }, ticks: { color: '#4a6a8a', font: { size: 10 } } }
    }
  };

  new Chart(document.getElementById('chartDay'), {
    type: 'line',
    data: {
      labels: ${cDayL},
      datasets: [{
        data: ${cDayD},
        borderColor: '#00c8ff',
        backgroundColor: 'rgba(0,200,255,0.1)',
        fill: true,
        tension: 0.4,
        pointRadius: 4,
        pointBackgroundColor: '#00c8ff'
      }]
    },
    options: chartOpt
  });

  new Chart(document.getElementById('chartKat'), {
    type: 'bar',
    data: {
      labels: ${cKatL},
      datasets: [{
        data: ${cKatD},
        backgroundColor: ['#a78bfa','#fbbf24','#00e5a0','#00c8ff','#ff4d6d','#8facc5'],
        borderRadius: 5
      }]
    },
    options: { ...chartOpt, indexAxis: 'y' }
  });

  new Chart(document.getElementById('chartKel'), {
    type: 'doughnut',
    data: {
      labels: ${cKelL},
      datasets: [{
        data: ${cKelD},
        backgroundColor: ['#00c8ff','#00e5a0','#fbbf24','#a78bfa','#ff4d6d','#8facc5'],
        borderWidth: 0,
        hoverOffset: 10
      }]
    },
    options: { 
      responsive: true, 
      maintainAspectRatio: false, 
      plugins: { legend: { position: 'bottom', labels: { color: '#8facc5', font: { size: 10 }, padding: 15, boxWidth: 10 } } },
      cutout: '70%'
    }
  });

  // Init Polling LiveChat Unread
  setInterval(loadLivechatSessions, 10000);
</script>
</body></html>`;
};

// --- HTTP SERVER ---
const server = http.createServer(async (req, res) => {
  const url_ = new URL(req.url, `http://${req.headers.host}`);
  const path_ = url_.pathname;

  const send = (code, data, type = 'text/html') => {
    res.writeHead(code, { 'Content-Type': type });
    res.end(data);
  };

  // ── Auth Logic ──
  const cookies = parseCookies(req);
  const isAuth = validateSession(cookies.session);

  if (path_ === '/login') {
    if (req.method === 'POST') {
      const { username, password } = await parseBody(req);
      if (username === CONFIG.ADMIN_USERNAME && password === CONFIG.ADMIN_PASSWORD) {
        const token = createSession();
        res.writeHead(302, { 'Set-Cookie': `session=${token}; Path=/; HttpOnly`, 'Location': '/' });
        return res.end();
      }
      return send(200, pageLogin('Username atau Password salah!'));
    }
    return isAuth ? res.writeHead(302, { 'Location': '/' }).end() : send(200, pageLogin());
  }

  if (path_ === '/logout') {
    res.writeHead(302, { 'Set-Cookie': 'session=; Path=/; Max-Age=0', 'Location': '/login' });
    return res.end();
  }

  if (!isAuth) {
    res.writeHead(302, { 'Location': '/login' });
    return res.end();
  }

  // ── Dashboard ──
  if (path_ === '/') {
    return send(200, pageDashboard(getLaporan(), getGroups()));
  }

  // ── API Feedback ──
  if (path_ === '/api/feedback' && req.method === 'POST') {
    try {
      // Menggunakan pendekatan multipart sederhana atau parseBody jika hanya teks
      // Untuk file, di sini diasumsikan menggunakan library seperti formidable atau multer jika real
      // Namun karena script ini standalone, kita handle teks saja atau simpan base64
      const body = await parseBody(req); // Fallback parse body
      const { jid, lapId, message } = body;
      
      // Karena kita butuh handle file foto, di bot aslinya ini ditangani oleh middleware
      // Di sini kita trigger queueFeedback
      queueFeedback({
        jid,
        lapId,
        message,
        timestamp: Date.now()
      });

      return send(200, JSON.stringify({ success: true }), 'application/json');
    } catch (e) {
      return send(500, JSON.stringify({ success: false, error: e.message }), 'application/json');
    }
  }

  // ── API LiveChat ──
  if (path_ === '/api/livechat/sessions') {
    const sessions = getLivechatSessions();
    return send(200, JSON.stringify(sessions), 'application/json');
  }

  if (path_ === '/api/livechat/messages') {
    const sid = url_.searchParams.get('id');
    if (!sid) return send(400, 'ID required', 'text/plain');
    const sessions = getLivechatSessions();
    const session = sessions.find(s => s.id === sid);
    if (!session) return send(404, 'Not found', 'text/plain');
    markLivechatRead(sid);
    return send(200, JSON.stringify({ session, messages: session.messages }), 'application/json');
  }

  if (path_ === '/api/livechat/send' && req.method === 'POST') {
    const { id, text } = await parseJSONBody(req);
    if (!id || !text) return send(400, 'Missing data', 'text/plain');
    addLivechatMessage(id, 'admin', text);
    queueLivechatReply(id, text);
    return send(200, JSON.stringify({ success: true }), 'application/json');
  }

  if (path_ === '/api/livechat/close' && req.method === 'POST') {
    const { id } = await parseJSONBody(req);
    closeLivechatSessionById(id);
    return send(200, JSON.stringify({ success: true }), 'application/json');
  }

  // ── Export Excel ──
  if (path_ === '/export/excel') {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Laporan Pengaduan');
    sheet.columns = [
      { header: 'ID', key: 'id', width: 10 },
      { header: 'Tanggal', key: 'tanggal', width: 25 },
      { header: 'Nama Pelapor', key: 'nama', width: 25 },
      { header: 'WhatsApp', key: 'wa', width: 20 },
      { header: 'Kategori', key: 'kat', width: 20 },
      { header: 'Kelurahan', key: 'kel', width: 20 },
      { header: 'Isi Laporan', key: 'isi', width: 50 },
      { header: 'Koordinat', key: 'loc', width: 30 }
    ];

    getLaporan().forEach(l => {
      sheet.addRow({
        id: l.id,
        tanggal: fmtDate(l.tanggal),
        nama: l.namaPelapor,
        wa: (l.pelapor || '').replace('@s.whatsapp.net', ''),
        kat: l.kategori,
        kel: l.kelurahan,
        isi: l.isi,
        loc: `${l.koordinat?.lat},${l.koordinat?.lon}`
      });
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename=Laporan_HalloJohor.xlsx');
    await workbook.xlsx.write(res);
    return res.end();
  }

  // ── Serve Foto Laporan ──
  if (path_.startsWith('/foto-feedback/')) {
    const filename = path_.replace('/foto-feedback/', '').replace(/[^a-zA-Z0-9._-]/g, '');
    if (!filename) return send(400, 'Bad Request', 'text/plain');
    const fotoFile = path.join(FOTO_FEEDBACK_DIR, filename);
    if (!fs.existsSync(fotoFile)) return send(404, 'Foto tidak ditemukan', 'text/plain');
    const ext = filename.split('.').pop().toLowerCase();
    const mime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
    const fileBuffer = fs.readFileSync(fotoFile);
    res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'public, max-age=86400' });
    return res.end(fileBuffer);
  }

  // ── Serve foto livechat ──
  if (path_.startsWith('/foto-livechat/')) {
    const filename = path_.replace('/foto-livechat/', '').replace(/[^a-zA-Z0-9._-]/g, '');
    if (!filename) return send(400, 'Bad Request', 'text/plain');
    const fotoFile = path.join(__dirname, CONFIG.DATA_DIR, 'foto_livechat', filename);
    if (!fs.existsSync(fotoFile)) return send(404, 'Foto tidak ditemukan', 'text/plain');
    const ext = filename.split('.').pop().toLowerCase();
    const mime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
    const fileBuffer = fs.readFileSync(fotoFile);
    res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'public, max-age=86400' });
    return res.end(fileBuffer);
  }

  return send(404, '404 Not Found', 'text/plain');
});

server.listen(CONFIG.PORT, () => {
  console.log(`\n╔══════════════════════════════════════════╗`);
  console.log(`║  🌐  Dashboard Hallo Johor               ║`);
  console.log(`║  ✅  Berjalan di http://localhost:${CONFIG.PORT}   ║`);
  console.log(`║  👤  Username: ${CONFIG.ADMIN_USERNAME}                     ║`);
  console.log(`║  🔑  Password: ${CONFIG.ADMIN_PASSWORD}          ║`);
  console.log(`╚══════════════════════════════════════════╝\n`);
});
