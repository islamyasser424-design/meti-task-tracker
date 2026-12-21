/* ============ AUTH GATE & RBAC (Integrated with METI Central Dashboard & Secure Backend) ============ */
var API_BASE = window.MEEG_API_URL || localStorage.getItem("meeg_api_url") || "https://meeg-secure-api.islamyasser424.workers.dev";

if (typeof window.getAuthToken !== "function") {
  window.getAuthToken = function() {
    return sessionStorage.getItem("meeg_auth_token") || "";
  };
}
var getAuthToken = window.getAuthToken;
var _toastTimer = null;

if (typeof window.apiFetch !== "function") {
  window.apiFetch = async function(endpoint, options = {}) {
    const url = (endpoint.startsWith("http") ? endpoint : (API_BASE + endpoint));
    const headers = Object.assign({
      "Content-Type": "application/json"
    }, options.headers || {});

    const token = getAuthToken();
    if (token && !headers["Authorization"]) {
      headers["Authorization"] = "Bearer " + token;
    }

    const res = await fetch(url, Object.assign({}, options, {
      headers,
      credentials: "include"
    }));

    if (res.status === 401) {
      sessionStorage.removeItem("meti_dash_user");
      sessionStorage.removeItem("meeg_auth_token");
      if (window.top && window.top !== window) {
        window.top.location.href = "dashboard.html";
      } else {
        window.location.href = "dashboard.html";
      }
    }
    return res;
  };
}
var apiFetch = window.apiFetch;

let usersMap = {};
let usersLoaded = false, _usersPromise = null;

function getLoggedInUser() {
  try {
    const raw = sessionStorage.getItem("meti_dash_user");
    if (raw) return JSON.parse(raw);
  } catch(e) {}
  return null;
}

function getLoggedInEmail() {
  const u = getLoggedInUser();
  if (u && u.username) {
    return u.username.toLowerCase() + '@meti.internal';
  }
  return '';
}

function getUserRole(email) {
  const u = getLoggedInUser();
  return u && u.role ? u.role.toUpperCase() : 'USER';
}

function getDisplayName(email) {
  const u = getLoggedInUser();
  return u && u.full_name ? u.full_name : (u && u.username ? u.username : 'User');
}

function renderUserChip(welcome) {
  const u = getLoggedInUser();
  const chip = document.getElementById('userChip');
  if (!u || !chip) return;
  const name = u.full_name || u.username || 'User';
  const role = (u.role || '').toUpperCase();
  const nameEl = document.getElementById('userName');
  if (nameEl) nameEl.textContent = name;
  const lblEl = document.getElementById('userLabel');
  if (lblEl) lblEl.textContent = role;
  const avEl = document.getElementById('userAv');
  if (avEl) avEl.textContent = (name.charAt(0) || '?').toUpperCase();
  chip.title = `${name} · ${role}`;
  chip.style.display = 'inline-flex';
  if (welcome && typeof showToast === 'function') setTimeout(() => showToast('👋 Welcome, ' + name), 600);
}

function logoutUser() {
  try { sessionStorage.removeItem("meti_dash_user"); sessionStorage.removeItem("meeg_auth_token"); } catch(e){}
  apiFetch("/api/auth/logout", { method: "POST" }).finally(() => {
    if (window.top && window.top !== window) {
      window.top.location.href = "dashboard.html";
    } else {
      window.location.href = "dashboard.html";
    }
  });
}

function checkAuthOnLoad() {
  const u = getLoggedInUser();
  if (u && u.id && u.username) {
    return true;
  }
  if (window.top && window.top !== window) {
    window.top.location.href = "dashboard.html";
  } else {
    window.location.href = "dashboard.html";
  }
  return false;
}
/* ============ END AUTH GATE ============ */

/* ============ FORCE REFRESH ON NEW VERSION ============ */
const CURRENT_APP_VERSION = (document.querySelector('meta[name="app-version"]')||{}).content || '0';
let _versionCheckTimer = null;

function checkForNewVersion(){
  const bustUrl = window.location.href.split('#')[0] + (window.location.href.includes('?') ? '&' : '?') + '_v=' + Date.now();
  fetch(bustUrl, {cache:'no-store'})
    .then(r => r.text())
    .then(html => {
      const match = html.match(/<meta\s+name=["']app-version["']\s+content=["']([^"']+)["']/i);
      const serverVersion = match ? match[1] : null;
      if(serverVersion && serverVersion !== CURRENT_APP_VERSION){
        showReloadToast();
      }
    })
    .catch(()=>{ /* silent fail — don't disrupt the user on a network hiccup */ });
}

function showReloadToast(){
  const ex = document.querySelector('.toast'); if(ex) ex.remove();
  const t = document.createElement('div');
  t.className = 'toast';
  t.innerHTML = '🔄 A new dashboard version is available — reloading automatically...';
  document.body.appendChild(t);
  setTimeout(() => window.location.reload(), 2500);
}

function startVersionPolling(){
  if(_versionCheckTimer) clearInterval(_versionCheckTimer);
  _versionCheckTimer = setInterval(checkForNewVersion, 60000); // every minute
  document.addEventListener('visibilitychange', () => {
    if(document.visibilityState === 'visible') checkForNewVersion();
  });
}
/* ============ END FORCE REFRESH ============ */

/* splash stays until the first data load finishes (min 3.6s so the welcome animation plays fully, max 9s safety) */
function hideSplash(){
  const s=document.getElementById('splash');if(!s)return;
  const t0=Date.now(),MIN=300,MAX=3000;
  const iv=setInterval(()=>{
    const el=Date.now()-t0;
    if(el<MIN||(!window._firstDataReady&&el<MAX))return;
    clearInterval(iv);
    const f=s.querySelector('.splash-road-fill');
    if(f){const w=getComputedStyle(f).width;f.style.animation='none';f.style.width=w;void f.offsetWidth;f.style.transition='width .3s ease';f.style.width='100%';}
    setTimeout(()=>{s.classList.add('fade-out');setTimeout(()=>s.remove(),650);},400);
  },120);
}
function fillWelcome(){
  const email=getLoggedInEmail();const nm=document.getElementById('swName');
  if(!email||!nm)return;
  const name=getDisplayName(email);
  nm.innerHTML='';
  [...name].forEach((ch,i)=>{const sp=document.createElement('span');sp.textContent=ch===' '?'\u00A0':ch;sp.style.animationDelay=(1.2+i*0.06)+'s';nm.appendChild(sp);});
  const l=document.getElementById('swLabel');
  if(l){l.textContent=getUserRole(email);l.style.animationDelay=(1.4+name.length*0.06)+'s';}
}
function toggleDark(){
  if (window !== window.top || location.search.includes('embedded=1')) {
    document.documentElement.setAttribute('data-theme', 'light');
    return;
  }
  const html=document.documentElement;
  const isDark=html.getAttribute('data-theme')==='dark';
  const t=isDark?'light':'dark';
  html.setAttribute('data-theme',t);
  const btn=document.getElementById('darkBtn');
  if(btn){
    btn.classList.toggle('active',t==='dark');
    btn.innerHTML=t==='dark'?'🌙 Dark':'☀️ Light';
  }
  localStorage.setItem('meeg_theme',t);
}
let autoRefreshEnabled=(function(){try{const v=localStorage.getItem('meeg_autorefresh');return v===null?true:v==='1';}catch(e){return true;}})();
function applyAutoRefreshUI(){const btn=document.getElementById('arBtn');if(!btn)return;btn.classList.toggle('active',autoRefreshEnabled);btn.innerHTML=autoRefreshEnabled?'🔄 Auto':'⏸️ Off';}
function toggleAutoRefresh(){autoRefreshEnabled=!autoRefreshEnabled;try{localStorage.setItem('meeg_autorefresh',autoRefreshEnabled?'1':'0');}catch(e){}applyAutoRefreshUI();if(autoRefreshEnabled){if(autoRefreshTimer)clearInterval(autoRefreshTimer);autoRefreshTimer=setInterval(loadData,REFRESH_INTERVAL*1000);showToast('⏱️ Auto-refresh ON');}else{if(autoRefreshTimer)clearInterval(autoRefreshTimer);autoRefreshTimer=null;showToast('⏸️ Auto-refresh OFF');}}
function saveFilters(){try{const state={sel:Object.fromEntries(Object.entries(sel).map(([k,v])=>[k,[...v]])),selD:[...selD],selWeeks:[...selWeeks],idFilter,timeFrom,timeTo,timePreset,shifts:Object.fromEntries(Object.entries(shiftState).map(([k,v])=>[k,v.on])),activeLoc};localStorage.setItem('meeg_filters',JSON.stringify(state));}catch(e){}}
function restoreFilters(){try{const raw=localStorage.getItem('meeg_filters');if(!raw)return;const state=JSON.parse(raw);if(state.sel)Object.entries(state.sel).forEach(([k,arr])=>{if(k==='Shift')return;sel[k]=new Set(arr);}); /* the Shift dropdown was removed (the Shifts buttons cover it) — ignore any old saved value */if(state.selD)state.selD.forEach(d=>selD.add(d));if(state.selWeeks)state.selWeeks.forEach(w=>selWeeks.add(w));if(state.idFilter)idFilter=state.idFilter;if(state.timeFrom)timeFrom=state.timeFrom;if(state.timeTo)timeTo=state.timeTo;if(state.timePreset&&TIME_SHIFTS[state.timePreset])timePreset=state.timePreset;if(state.shifts)Object.entries(state.shifts).forEach(([k,on])=>{if(shiftState[k]){shiftState[k].on=on;const btn=document.getElementById('btn_'+k);if(btn){btn.classList.toggle('on',on);btn.querySelector('.dot').textContent=on?'●':'○';}}});if(state.activeLoc)activeLoc=state.activeLoc;}catch(e){}}
function animateNum(el,target,duration=900){const start=performance.now();function step(now){const p=Math.min((now-start)/duration,1);const ease=1-Math.pow(1-p,3);el.textContent=Math.round(ease*(target)).toLocaleString();if(p<1)requestAnimationFrame(step);else el.textContent=target.toLocaleString();}requestAnimationFrame(step);}
function animateAllNums(){document.querySelectorAll('[data-anim-num]').forEach(el=>{const t=parseInt(el.getAttribute('data-anim-num'));if(!isNaN(t))animateNum(el,t);});}
let cmpMode=false;
function toggleCompare(){cmpMode=!cmpMode;const bar=document.getElementById('cmpBar');const btn=document.getElementById('cmpBtn');bar.classList.toggle('visible',cmpMode);btn.classList.toggle('active',cmpMode);btn.textContent=cmpMode?'✕ Close':'⚖️ Compare';if(cmpMode)populateCmpSelects();else{const old=document.getElementById('cmpResultSection');if(old)old.remove();}}
function populateCmpSelects(){const dates=sOpts._dates||[];const weeks=window._weekList||[];const opts=['<option value="">— Select Period —</option>','<optgroup label="── Today / Yesterday ──">','Today','Yesterday'].map((l,i)=>i<2?l:`<option value="special_${l.toLowerCase()}">${l}</option>`).join('')+'</optgroup><optgroup label="── Weeks ──">'+weeks.slice(0,12).map(w=>`<option value="week_${esc(w)}">${esc(w)}</option>`).join('')+'</optgroup><optgroup label="── Dates ──">'+dates.slice(0,30).map(d=>`<option value="date_${d}">${d}${d===todayStr?' ⭐':''}</option>`).join('')+'</optgroup>';document.getElementById('cmpSelA').innerHTML=opts;document.getElementById('cmpSelB').innerHTML=opts;}
function getRowsForPeriod(val){if(!val)return[];if(val==='special_today')return rawRows.filter(r=>isRowAllowed(r)&&rDate(r)===todayStr);if(val==='special_yesterday'){const d=new Date(todayStr+'T12:00:00');d.setDate(d.getDate()-1);const yest=d.toISOString().substring(0,10);return rawRows.filter(r=>isRowAllowed(r)&&rDate(r)===yest);}if(val.startsWith('week_')){const wLabel=val.replace('week_','');const dates=(window._weekMap||{})[wLabel]||[];return rawRows.filter(r=>isRowAllowed(r)&&dates.includes(rDate(r)));}if(val.startsWith('date_')){const d=val.replace('date_','');return rawRows.filter(r=>isRowAllowed(r)&&rDate(r)===d);}return[];}
function getPeriodLabel(val){if(!val)return'—';if(val==='special_today')return'Today';if(val==='special_yesterday')return'Yesterday';if(val.startsWith('week_'))return val.replace('week_','');if(val.startsWith('date_'))return val.replace('date_','');return val;}
function runCompare(){const valA=document.getElementById('cmpSelA').value;const valB=document.getElementById('cmpSelB').value;if(!valA||!valB){showToast('⚠️ Select both periods first');return;}if(valA===valB){showToast('⚠️ Select two different periods');return;}const rowsA=getRowsForPeriod(valA);const rowsB=getRowsForPeriod(valB);const lblA=getPeriodLabel(valA);const lblB=getPeriodLabel(valB);const mIdx=hdrs.findIndex(h=>h.toLowerCase()==='modality');const qIdx=hdrs.findIndex(h=>h.toLowerCase()==='queue name');const labIdx=hdrs.findIndex(h=>h.toLowerCase()==='labeler name');const qtcIdx=hdrs.findIndex(h=>h.toLowerCase()==='qtc name');const obIdx=hdrs.findIndex(h=>h.toLowerCase()==='object count');function stats(rows){const modMap={},qMap={},labMap={},qtcMap={};let totalObj=0,objCount=0;rows.forEach(r=>{const mv=mIdx>=0?String(r[mIdx]||'').trim():'';const qv=qIdx>=0?String(r[qIdx]||'').trim():'';const lv=labIdx>=0?String(r[labIdx]||'').trim():'';const qc=qtcIdx>=0?String(r[qtcIdx]||'').trim():'';if(mv)modMap[mv]=(modMap[mv]||0)+1;if(qv)qMap[qv]=(qMap[qv]||0)+1;if(lv)labMap[lv]=(labMap[lv]||0)+1;if(qc)qtcMap[qc]=(qtcMap[qc]||0)+1;if(obIdx>=0){const n=parseFloat(String(r[obIdx]||''));if(!isNaN(n)){totalObj+=n;objCount++;}}});const topLab=Object.entries(labMap).sort((a,b)=>b[1]-a[1])[0];const topQtc=Object.entries(qtcMap).sort((a,b)=>b[1]-a[1])[0];const topMod=Object.entries(modMap).sort((a,b)=>b[1]-a[1])[0];return{total:rows.length,modMap,qMap,labMap,qtcMap,totalObj,objCount,topLab:topLab?`${topLab[0]} (${topLab[1]})`:'—',topQtc:topQtc?`${topQtc[0]} (${topQtc[1]})`:'—',topMod:topMod?`${topMod[0]} (${topMod[1]})`:'—'};}
const sA=stats(rowsA),sB=stats(rowsB);function deltaHtml(a,b){if(!b)return'';const diff=a-b;const pct=b?Math.round((diff/b)*100):0;if(diff===0)return'';const cls=diff>0?'cmp-delta-up':'cmp-delta-dn';return`<span class="cmp-delta ${cls}">${diff>0?'▲':'▼'}${Math.abs(pct)}%</span>`;}
function barRows(mapA,mapB,cA,cB){const keys=[...new Set([...Object.keys(mapA),...Object.keys(mapB)])].sort((a,b)=>(mapB[b]||0)+(mapA[b]||0)-(mapB[a]||0)-(mapA[a]||0)).slice(0,8);const mx=Math.max(...keys.map(k=>Math.max(mapA[k]||0,mapB[k]||0)),1);return keys.map(k=>{const a=mapA[k]||0,b=mapB[k]||0;return`<div class="cmp-bar-item"><div class="cmp-bar-name" title="${esc(k)}">${esc(k)}</div><div style="flex:1;display:flex;flex-direction:column;gap:2px"><div class="cmp-bar-track"><div class="cmp-bar-fill-a" style="width:${Math.round(a/mx*100)}%;background:${cA}"></div></div><div class="cmp-bar-track"><div class="cmp-bar-fill-b" style="width:${Math.round(b/mx*100)}%;background:${cB}"></div></div></div><div style="display:flex;flex-direction:column;gap:2px;min-width:28px;text-align:right"><span class="cmp-bar-num" style="color:${cA}">${a}</span><span class="cmp-bar-num" style="color:${cB}">${b}</span></div></div>`;}).join('');}
const old=document.getElementById('cmpResultSection');if(old)old.remove();const sec=document.createElement('div');sec.id='cmpResultSection';sec.className='cmp-result';
sec.innerHTML=`<div class="cmp-result-hd"><div class="cmp-result-title">⚖️ Comparison Result <span class="cmp-label cmp-label-a">A: ${esc(lblA)}</span><span style="color:var(--muted);font-size:.65rem">vs</span><span class="cmp-label cmp-label-b">B: ${esc(lblB)}</span></div><button class="btn btn-d" style="padding:3px 8px;font-size:.58rem" onclick="document.getElementById('cmpResultSection').remove()">✕ Close</button></div><div class="cmp-cols"><div class="cmp-col cmp-col-a"><div class="cmp-col-hd cmp-col-hd-a">A — ${esc(lblA)}</div><div class="cmp-stat-row"><span class="cmp-stat-label">Total Submits</span><span class="cmp-stat-val" data-anim-num="${sA.total}">${sA.total}</span></div><div class="cmp-stat-row"><span class="cmp-stat-label">Total Objects</span><span class="cmp-stat-val" data-anim-num="${sA.totalObj}">${sA.totalObj.toLocaleString()}</span></div><div class="cmp-stat-row"><span class="cmp-stat-label">Top Labeler</span><span class="cmp-stat-val" style="font-size:.62rem;font-family:var(--font)">${esc(sA.topLab)}</span></div><div class="cmp-stat-row"><span class="cmp-stat-label">Top QTC</span><span class="cmp-stat-val" style="font-size:.62rem;font-family:var(--font)">${esc(sA.topQtc)}</span></div><div class="cmp-stat-row"><span class="cmp-stat-label">Top Modality</span><span class="cmp-stat-val" style="font-size:.62rem;font-family:var(--font)">${esc(sA.topMod)}</span></div></div><div class="cmp-col"><div class="cmp-col-hd cmp-col-hd-b">B — ${esc(lblB)}</div><div class="cmp-stat-row"><span class="cmp-stat-label">Total Submits</span><span class="cmp-stat-val">${sB.total} ${deltaHtml(sB.total,sA.total)}</span></div><div class="cmp-stat-row"><span class="cmp-stat-label">Total Objects</span><span class="cmp-stat-val">${sB.totalObj.toLocaleString()} ${deltaHtml(sB.totalObj,sA.totalObj)}</span></div><div class="cmp-stat-row"><span class="cmp-stat-label">Top Labeler</span><span class="cmp-stat-val" style="font-size:.62rem;font-family:var(--font)">${esc(sB.topLab)}</span></div><div class="cmp-stat-row"><span class="cmp-stat-label">Top QTC</span><span class="cmp-stat-val" style="font-size:.62rem;font-family:var(--font)">${esc(sB.topQtc)}</span></div><div class="cmp-stat-row"><span class="cmp-stat-label">Top Modality</span><span class="cmp-stat-val" style="font-size:.62rem;font-family:var(--font)">${esc(sB.topMod)}</span></div></div></div>${Object.keys(sA.labMap).length||Object.keys(sB.labMap).length?`<div style="padding:12px 16px;border-top:1px solid var(--border)"><div style="font-size:.62rem;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:.5px;margin-bottom:8px">👤 Labeler Comparison</div>${barRows(sA.labMap,sB.labMap,'var(--cmp-a)','var(--cmp-b)')}<div style="display:flex;gap:12px;margin-top:6px;font-size:.58rem"><span style="color:var(--cmp-a)">■ A: ${esc(lblA)}</span><span style="color:var(--cmp-b)">■ B: ${esc(lblB)}</span></div></div>`:''}${Object.keys(sA.modMap).length||Object.keys(sB.modMap).length?`<div style="padding:12px 16px;border-top:1px solid var(--border)"><div style="font-size:.62rem;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:.5px;margin-bottom:8px">🔬 Modality Comparison</div>${barRows(sA.modMap,sB.modMap,'var(--cmp-a)','var(--cmp-b)')}</div>`:''}${Object.keys(sA.qMap).length||Object.keys(sB.qMap).length?`<div style="padding:12px 16px;border-top:1px solid var(--border)"><div style="font-size:.62rem;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:.5px;margin-bottom:8px">📋 Queue Comparison</div>${barRows(sA.qMap,sB.qMap,'var(--cmp-a)','var(--cmp-b)')}</div>`:''}`;
const content=document.getElementById('mainContent');content.insertBefore(sec,content.firstChild);setTimeout(animateAllNums,100);sec.scrollIntoView({behavior:'smooth',block:'start'});showToast('✅ Comparison ready!');}
const SHEET_ID = (typeof window !== 'undefined' && window.APP_CONFIG && window.APP_CONFIG.SHEET_ID) || '1UUz2m5wR-L3QEEPxGVj-YXjM3ctQK_XWaqkGg7CdMtc';
const SHEET_NAME = (typeof window !== 'undefined' && window.APP_CONFIG && window.APP_CONFIG.SHEET_NAME) || 'NEW Data Base';
const REFRESH_INTERVAL=60;
const ALL_SHIFTS=["over night","overnight","over night 12 h","morning 12 h","night","morning","over shift (m)","over shift (n)","over shift (on)","m","on","n","shift 12 h (m)","shift 12 h (n)"];
const PGSZ=75;
const SC=[{key:'Qtc Name',lbl:'QTC',ic:'🏷️'},{key:'Yubikey Email',lbl:'Email',ic:'✉️'},{key:'Labeler Name',lbl:'Labeler',ic:'👤'},{key:'Pc No',lbl:'Device',ic:'🖥️'},{key:'Modality',lbl:'Modality',ic:'🔬'},{key:'Queue Name',lbl:'Queue',ic:'📋'},{key:'Pass',lbl:'Pass',ic:'✅'}];
const shiftState={overnight:{on:false,key:"over night"},overnight12h:{on:false,key:"over night 12 h"},morning12h:{on:false,key:"morning 12 h"},night:{on:false,key:"night"},morning:{on:false,key:"morning"},overmshift:{on:false,key:"over shift (m)"},overnshift:{on:false,key:"over shift (n)"},oversonshift:{on:false,key:"over shift (on)"}};
let rawRows=[],hdrs=[],sOpts={},sIdx={},tsIdx=-1,locColIdx=-1,todayStr='';
let locations=[],activeLoc='__all__';
let sel={},selD=new Set(),selWeeks=new Set();
let idFilter='';
/* ===== TIME-OF-DAY FILTER (From → To, minutes since midnight; From later than To = overnight range) ===== */
let timeFrom='',timeTo='',timePreset='';
/* Shift presets — every room has its own window (minutes are inclusive). 102 runs 30 min later than the other rooms. */
const TIME_SHIFTS={
  M :{ic:'🌅',base:['08:00','15:45'],r102:['08:30','16:15']},
  N :{ic:'🌆',base:['16:00','23:45'],r102:['16:30','00:15']},
  ON:{ic:'🌙',base:['00:00','07:45'],r102:['00:30','08:15']}
};
function isRoom102(r){
  for(const idx of [sIdx['Location'],sIdx['Unit'],locColIdx]){
    if(idx!==undefined&&idx>=0&&/(^|\D)102(\D|$)/.test(String(r[idx]==null?'':r[idx])))return true;
  }
  return false;
}
function inWin(m,w){const a=t2m(w[0]),b=t2m(w[1]);return a<=b?(m>=a&&m<=b):(m>=a||m<=b);}
function t2m(t){const m=/^(\d{1,2}):(\d{2})$/.exec(t||'');return m?(+m[1])*60+(+m[2]):-1;}
function rMinutes(r){
  if(tsIdx<0)return -1;
  const s=String(r[tsIdx]==null?'':r[tsIdx]).trim();if(!s)return -1;
  let m=s.match(/^Date\((\d{4}),(\d{1,2}),(\d{1,2}),(\d{1,2}),(\d{1,2})/);   // Google Sheets JSON date-time
  if(m)return (+m[4])*60+(+m[5]);
  if(/^Date\(/.test(s))return -1;                                              // date only, no time
  m=s.match(/(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?\s*([AaPp][Mm])?/);            // 14:30 / 14:30:05 / 2:30 PM
  if(m){let h=+m[1];const mi=+m[2];if(h>23||mi>59)return -1;if(m[3]){const pm=m[3][0].toLowerCase()==='p';if(h===12)h=0;if(pm)h+=12;}return h*60+mi;}
  if(/^\d{4,6}\.\d+$/.test(s)){const fr=parseFloat(s)%1;return Math.round(fr*1440)%1440;}   // spreadsheet serial with a time fraction
  return -1;
}
function timeOk(r){
  if(!timeFrom&&!timeTo&&!timePreset)return true;
  const m=rMinutes(r);if(m<0)return false;
  if(timePreset){const t=TIME_SHIFTS[timePreset];return t?inWin(m,isRoom102(r)?t.r102:t.base):true;}
  const a=t2m(timeFrom),b=t2m(timeTo);
  if(a>=0&&b>=0)return a<=b?(m>=a&&m<=b):(m>=a||m<=b);
  if(a>=0)return m>=a;
  if(b>=0)return m<=b;
  return true;
}
function timeActive(){return !!(timeFrom||timeTo||timePreset);}
function timeChipLabel(){return '🕒 Time'+(timePreset?` <span class="chk-cnt">${timePreset}</span>`:((timeFrom||timeTo)?` <span class="chk-cnt">${timeFrom||'…'}–${timeTo||'…'}</span>`:''));}
function updTimeChip(){const fc=document.getElementById('fc___time');if(!fc)return;fc.className='fchip'+(timeActive()?' has-sel':'')+(openK==='__time'?' open':'');fc.innerHTML=timeChipLabel()+' <span class="chk-arr">▾</span>';}
function syncTimeInputs(){const a=document.getElementById('tmFrom'),b=document.getElementById('tmTo');if(a)a.value=timeFrom;if(b)b.value=timeTo;}
function updTimePresetBtns(){document.querySelectorAll('#dp___time .tm-presets button').forEach(b=>b.classList.toggle('on',b.dataset.tp===timePreset));}
function _timeApplied(){
  updTimeChip();updTimePresetBtns();applyAll();
  if(timeActive()&&!rawRows.some(r=>rMinutes(r)>=0))showToast('⚠️ No time-of-day found in the Timestamp column');
}
function setTime(which,v){timePreset='';if(which==='from')timeFrom=v||'';else timeTo=v||'';_timeApplied();}
function setTimePreset(k){timePreset=(timePreset===k)?'':k;timeFrom='';timeTo='';syncTimeInputs();_timeApplied();}
function clrTime(){timeFrom='';timeTo='';timePreset='';syncTimeInputs();updTimeChip();updTimePresetBtns();applyAll();}
function timeChipHtml(){
  const on=timeActive();
  return `<div class="fg" id="fg___time"><div class="fchip${on?' has-sel':''}" id="fc___time" onclick="tgDrop('__time')">${timeChipLabel()} <span class="chk-arr">▾</span></div><div class="dpanel" id="dp___time" style="min-width:250px">`
   +`<div class="tm-row"><label>From</label><input type="time" class="tm-in" id="tmFrom" value="${timeFrom}" onchange="setTime('from',this.value)"/></div>`
   +`<div class="tm-row"><label>To</label><input type="time" class="tm-in" id="tmTo" value="${timeTo}" onchange="setTime('to',this.value)"/></div>`
   +`<div class="tm-presets">${Object.keys(TIME_SHIFTS).map(k=>`<button data-tp="${k}" class="${timePreset===k?'on':''}" onclick="setTimePreset('${k}');event.stopPropagation()">${TIME_SHIFTS[k].ic} ${k}</button>`).join('')}</div>`
   +`<div class="tm-note"><b>M</b> 104·105·106·108: 08:00–15:45 · 102: 08:30–16:15<br><b>N</b> 104·105·106·108: 16:00–23:45 · 102: 16:30–00:15<br><b>ON</b> 104·105·106·108: 00:00–07:45 · 102: 00:30–08:15<br>Or pick a custom From/To above (From later than To = overnight). Rows without a time are hidden while this filter is on.</div>`
   +`<div class="dp-foot"><button onclick="clrTime();event.stopPropagation()">✕ Clear</button><button onclick="closeDr('__time');event.stopPropagation()">✓ Done</button></div></div></div>`;
}
let sortC=-1,sortDr=1,fcache=[],openK=null,locSearch={};
let autoRefreshTimer=null,_filtersRestored=false;
document.addEventListener('click',e=>{if(!e.target.closest('.fg'))closeAll();});
function toggleShift(id,btn){shiftState[id].on=!shiftState[id].on;btn.classList.toggle('on',shiftState[id].on);btn.querySelector('.dot').textContent=shiftState[id].on?'●':'○';applyAll();}
function setShiftsUI(map){Object.keys(shiftState).forEach(k=>{const on=!!(map&&map[k]);shiftState[k].on=on;const b=document.getElementById('btn_'+k);if(b){b.classList.toggle('on',on);const d=b.querySelector('.dot');if(d)d.textContent=on?'●':'○';}});}
function isRowAllowed(r){const ci=sIdx['Shift'];if(ci===undefined)return true;const sv=String(r[ci]||'').trim().toLowerCase();const anyOn=Object.values(shiftState).some(c=>c.on);if(!anyOn)return true;return Object.values(shiftState).some(c=>c.on&&sv===c.key);}
function parseCSV(text){
  const len=text.length;const rows=[];let row=[];let inQuotes=false;let fieldStart=0;let hasEscapedQuote=false;
  for(let i=0;i<len;i++){
    const code=text.charCodeAt(i);
    if(inQuotes){
      if(code===34/* " */){
        if(i+1<len&&text.charCodeAt(i+1)===34){hasEscapedQuote=true;i++;}
        else inQuotes=false;
      }
    }else{
      if(code===34/* " */){
        inQuotes=true;
      }else if(code===44/* , */){
        let field=text.slice(fieldStart,i);
        if(field.length>0&&field.charCodeAt(0)===34){
          if(field.charCodeAt(field.length-1)===34)field=field.slice(1,-1);
          if(hasEscapedQuote)field=field.replace(/""/g,'"');
        }
        row.push(field);fieldStart=i+1;hasEscapedQuote=false;
      }else if(code===10/* \n */){
        let end=i;
        if(end>fieldStart&&text.charCodeAt(end-1)===13/* \r */)end--;
        let field=text.slice(fieldStart,end);
        if(field.length>0&&field.charCodeAt(0)===34){
          if(field.charCodeAt(field.length-1)===34)field=field.slice(1,-1);
          if(hasEscapedQuote)field=field.replace(/""/g,'"');
        }
        row.push(field);rows.push(row);row=[];fieldStart=i+1;hasEscapedQuote=false;
      }
    }
  }
  if(fieldStart<len||row.length>0){
    let end=len;
    if(end>fieldStart&&text.charCodeAt(end-1)===13)end--;
    let field=text.slice(fieldStart,end);
    if(field.length>0&&field.charCodeAt(0)===34){
      if(field.charCodeAt(field.length-1)===34)field=field.slice(1,-1);
      if(hasEscapedQuote)field=field.replace(/""/g,'"');
    }
    row.push(field);rows.push(row);
  }
  return rows;
}

/* ============ DATA NORMALIZE (one place) — Modality / Pass / names are cleaned once when the sheet is loaded ============ */
function _nk(v){return String(v==null?'':v).toLowerCase().replace(/[\s_\-.]+/g,'');}
function cleanName(v){return String(v==null?'':v).replace(/\s+/g,' ').trim();}
function normMod(v){const k=_nk(v);if(!k)return '';if(k==='lidar'||k==='lidar3d'||k==='3dlidar')return 'Lidar';if(k==='laneline'||k==='lanelines'||k==='lane')return 'Lane Line';return cleanName(v);}
function normPass(v){const k=_nk(v);if(!k)return '';if(k==='fp'||k==='firstpass'||k==='1stpass')return 'FP';if(k==='qa'||k==='qapass'||k==='secondpass'||k==='2ndpass')return 'QA';return cleanName(v);}
function normRow(row){
  const m=sIdx['Modality'],p=sIdx['Pass'];
  if(m!==undefined)row[m]=normMod(row[m]);
  if(p!==undefined)row[p]=normPass(row[p]);
  ['Qtc Name','Labeler Name'].forEach(k=>{const i=sIdx[k];if(i!==undefined)row[i]=cleanName(row[i]);});
}
const MOD_PALETTE=['#e8a000','#16a34a','#7c3aed','#dc2626','#0891b2','#d97706','#f59e0b','#8b5cf6'];
function makeModColor(){const cache={};let n=0;return function(m){if(!cache[m]){const known={'Lane Line':'#f59e0b','Lidar':'#16a34a'};cache[m]=known[m]||MOD_PALETTE[n++%MOD_PALETTE.length];}return cache[m];};}

/* ============ WEB WORKER (CSV parsing off the main thread) ============ */
let _csvWorker=null,_csvJobs={},_csvJobId=0;
function _getCsvWorker(){
  if(_csvWorker!==null)return _csvWorker||null;
  try{
    const src=parseCSV.toString()+`
self.onmessage=function(e){try{const t=parseCSV(e.data.text).filter(function(r){return r&&r.length&&!(r.length===1&&String(r[0]||'').trim()==='');});self.postMessage({id:e.data.id,table:t});}catch(err){self.postMessage({id:e.data.id,error:String(err&&err.message||err)});}};`;
    const url=URL.createObjectURL(new Blob([src],{type:'text/javascript'}));
    const w=new Worker(url);
    w.onmessage=e=>{const j=_csvJobs[e.data.id];if(!j)return;delete _csvJobs[e.data.id];e.data.error?j.rej(new Error(e.data.error)):j.res(e.data.table);};
    w.onerror=()=>{_csvWorker=false;Object.values(_csvJobs).forEach(j=>j.rej(new Error('worker failed')));_csvJobs={};};
    _csvWorker=w;
  }catch(e){_csvWorker=false;}
  return _csvWorker||null;
}
function parseCSVAsync(text){
  const clean=t=>t.filter(r=>r&&r.length&&!(r.length===1&&String(r[0]||'').trim()===''));
  const w=_getCsvWorker();
  if(!w)return Promise.resolve(clean(parseCSV(text)));
  return new Promise((res,rej)=>{const id=++_csvJobId;_csvJobs[id]={res,rej};w.postMessage({id,text});})
    .catch(()=>clean(parseCSV(text)));   // any worker problem → parse on the main thread so loading never fails
}

/* ============ INDEXEDDB CACHE (last downloaded sheet → instant open, refresh in the background) ============ */
const IDB_NAME='meeg_cache',IDB_STORE='kv';
function idbOpen(){return new Promise((res,rej)=>{try{const r=indexedDB.open(IDB_NAME,1);r.onupgradeneeded=()=>r.result.createObjectStore(IDB_STORE);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);}catch(e){rej(e);}});}
function idbGet(k){return idbOpen().then(db=>new Promise((res,rej)=>{const q=db.transaction(IDB_STORE,'readonly').objectStore(IDB_STORE).get(k);q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error);})).catch(()=>undefined);}
function idbSet(k,v){return idbOpen().then(db=>new Promise((res,rej)=>{const q=db.transaction(IDB_STORE,'readwrite').objectStore(IDB_STORE).put(v,k);q.onsuccess=()=>res(true);q.onerror=()=>rej(q.error);})).catch(()=>false);}
function idbClear(){return idbOpen().then(db=>new Promise(res=>{const q=db.transaction(IDB_STORE,'readwrite').objectStore(IDB_STORE).clear();q.onsuccess=q.onerror=()=>res(true);})).catch(()=>false);}
const SHEET_GID = (typeof window !== 'undefined' && window.APP_CONFIG && window.APP_CONFIG.SHEET_GID !== undefined) ? String(window.APP_CONFIG.SHEET_GID) : '0'; // gid of the active tab

/* ============ QUALITY TAB (Export sheet import) ============ */
const EXPORT_SHEET_NAME='Export'; // the tab name where you paste the quality data inside the same Google Sheet
const QUALITY_STORE_KEY='meeg_quality_store_v1';
const QUALITY_LAST_IMPORT_KEY='meeg_quality_last_import';
const QUALITY_METRICS=['artifacts','attribute','tvaF1','totalAccuracy'];
const QUALITY_METRIC_LABELS={artifacts:'Artifacts',attribute:'Attribute',tvaF1:'TVA F1',totalAccuracy:'Total Accuracy'};
// all 8 shifts are grouped into just 3 groups based on the (M/N/ON) suffix or the name
const SHIFT_GROUP_OF={
  'morning':'Morning','morning 12 h':'Morning','over shift (m)':'Morning',
  'night':'Night','over shift (n)':'Night',
  'over night':'Overnight','over night 12 h':'Overnight','over shift (on)':'Overnight'
};
const SHIFT_GROUPS=['Morning','Night','Overnight'];
const SHIFT_GROUP_COLORS={Morning:'#e8a000',Night:'#0f8fff',Overnight:'#7c3aed',Empty:'#8a94a6'};
const SHIFT_GROUP_ICON={Morning:'🌅',Night:'🌆',Overnight:'🌙',Empty:'📭'};

let qualityStore={};
let qualityLastImport=null;
let qualityLoading=false;
/* ---- Archive spreadsheet (a SEPARATE Google Sheet with monthly tabs): old Data Base rows, used ONLY to look up an Actual ID -> person/shift.
        They are never added to rawRows, so dashboard totals/filters don't change. ---- */
const ARCHIVE_SHEET_ID = '';  // ID of the Archive spreadsheet = the long code between /d/ and /edit in its URL (must be shared "anyone with the link can view")
const ARCHIVE_TABS=['1/2','March 2026','May 2026','April 2026','June 2026','July 2026','Aug 2026','Sep 1/9 to 3/9']; // exact tab names — add every new tab here
/* ---- AUTO tab discovery (so a renamed / newly added tab needs NO code change). Fill in ONE of these two; leave both '' to use the manual ARCHIVE_TABS list above.
   1) ARCHIVE_TABS_URL : the /exec URL of a tiny Apps Script web app that returns the archive spreadsheet's tab list (script is in the chat)
   2) ARCHIVE_API_KEY  : a Google Cloud API key (Sheets API enabled, restricted to your GitHub Pages domain) — the page then asks Google directly
   Tabs are fetched by their numeric gid, so even a RENAMED tab keeps working. ARCHIVE_TABS_EXCLUDE = tab names to skip (summaries etc). ---- */
const ARCHIVE_TABS_URL = '';
const ARCHIVE_API_KEY='';
const ARCHIVE_TABS_EXCLUDE=[];
let archiveIdInfo={},archiveLoading=false,archiveLoaded=false,archiveStatus='',archiveLastKey='',archiveDone=0,archiveFetched=0,archiveTotal=0;
let archiveConflicts=[]; // Task IDs with conflicting metadata across archive tabs
let archiveBestGuessTabs=[]; // Tabs without ID column scanned with best-guess method
let archiveRemoteTabs=0,archiveFailedTabs=[],archiveFoundCount=0,archiveRerun=false,archiveOkTabs=new Set(),archiveOkKey='';
const ARCHIVE_TABS_CACHE_KEY='meeg_archive_tabs_v1';
let archiveTabList=ARCHIVE_TABS.map(n=>({name:n})),archiveTabsSource='manual list',archiveTabsResolvedAt=0,archiveLastSig='',archiveSearchedIds=new Set(),archiveSearchedSig='';
function archiveTabKey(t){return t.gid!=null&&t.gid!==''?'g'+t.gid:'n'+t.name;}
// works out WHICH tabs to search: auto-discovered (Apps Script or Sheets API) → last saved auto list → manual ARCHIVE_TABS.
// re-checked at most every 10 minutes, so a tab added during the day is picked up on the next refresh.
async function resolveArchiveTabs(){
  if(archiveTabsResolvedAt&&Date.now()-archiveTabsResolvedAt<10*60*1000)return archiveTabList;
  let list=null,src='';
  if(ARCHIVE_TABS_URL){
    try{
      const r=await fetch(ARCHIVE_TABS_URL);const j=await r.json();
      if(Array.isArray(j)&&j.length){list=j.map(x=>typeof x==='string'?{name:x}:{name:String(x.name||x.title||''),gid:x.gid!=null?x.gid:x.sheetId}).filter(x=>x.name);src='auto (Apps Script)';}
    }catch(e){console.warn('Archive tab list (Apps Script) failed: '+e.message);}
  }
  if(!list&&ARCHIVE_API_KEY){
    try{
      const r=await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${ARCHIVE_SHEET_ID}?fields=sheets.properties(sheetId,title,hidden)&key=${encodeURIComponent(ARCHIVE_API_KEY)}`);
      const j=await r.json();
      if(j.sheets&&j.sheets.length){list=j.sheets.filter(x=>!x.properties.hidden).map(x=>({name:x.properties.title,gid:x.properties.sheetId}));src='auto (Sheets API)';}
      else console.warn('Archive tab list (Sheets API) failed:',j.error&&j.error.message);
    }catch(e){console.warn('Archive tab list (Sheets API) failed: '+e.message);}
  }
  if(list){
    list=list.filter(t=>!ARCHIVE_TABS_EXCLUDE.includes(t.name));
    try{localStorage.setItem(ARCHIVE_TABS_CACHE_KEY,JSON.stringify(list));}catch(e){}
  }else if(ARCHIVE_TABS_URL||ARCHIVE_API_KEY){
    // auto-discovery is configured but failed right now — use the last list it returned rather than a stale hand-typed one
    try{const c=JSON.parse(localStorage.getItem(ARCHIVE_TABS_CACHE_KEY)||'null');if(Array.isArray(c)&&c.length){list=c;src='last saved auto list';}}catch(e){}
  }
  if(!list){list=ARCHIVE_TABS.map(n=>({name:n}));src='manual list';}
  archiveTabList=list;archiveTabsSource=src;archiveTabsResolvedAt=Date.now();
  return list;
}
// normalise an ID so "1,234,567", "1234567.0", " ABC " and "abc" all compare equal
function normId(v){
  let t=String(v==null?'':v).trim().replace(/^["']+|["']+$/g,'');
  if(/^\d(\.\d+)?e\+?\d+$/i.test(t)){
    try{const num=Number(t);if(!isNaN(num)&&isFinite(num))t=num.toFixed(0);}catch(e){}
  }
  if(/^\d{1,3}(,\d{3})+(\.0+)?$/.test(t))t=t.replace(/,/g,'');
  t=t.replace(/^(\d+)\.0+$/,'$1');
  return t.toLowerCase();
}
// overall % = 60% for "tab downloaded" + 40% for "tab searched", so the bar moves smoothly even with only a few tabs
function archivePct(){if(!archiveTotal)return 0;return Math.min(100,Math.round((archiveFetched*0.6+archiveDone*0.4)/archiveTotal*100));}
// updates the bar/percentage in place (no full re-render on every tick)
function updateArchiveBar(){
  const pc=archivePct();
  document.querySelectorAll('.arc-fill').forEach(el=>{el.style.width=pc+'%';});
  document.querySelectorAll('.arc-pct').forEach(el=>{el.textContent=pc+'%';});
  document.querySelectorAll('.arc-cnt').forEach(el=>{el.textContent=archiveDone+'/'+archiveTotal+' tabs checked';});
}
function retryArchive(){archiveLoaded=false;archiveLastKey='';archiveTabsResolvedAt=0;loadArchiveIds();}
function normHdr(x){return String(x||'').replace(/\s+/g,' ').trim().toLowerCase();}
// IDs that came in with the quality export but are NOT already in the current Data Base — the archive lookup can
// only ever help with these, so searching for just this (small) set instead of every quality row is most of the speedup
function computeUnresolvedQualityIds(){
  const idIdx=hdrs.findIndex(h=>h.toLowerCase()==='id');
  const dbIds=new Set();
  if(idIdx>=0)rawRows.forEach(r=>{const rid=String(r[idIdx]||'').trim();if(rid)dbIds.add(rid);});
  const out=new Set();
  Object.keys(qualityStore||{}).forEach(id=>{if(!dbIds.has(id))out.add(id);});
  return out;
}
// downloads ONE archive tab (by gid when known — survives renames — otherwise by name). Retries up to 3 times (Google
// throttles parallel gviz requests) and treats an HTML answer (login / error page) as a failure, not as an empty tab
async function fetchArchiveTab(tab){
  // Item A.5: Route all reads exclusively through ARCHIVE_TABS_URL proxy (service account), direct gviz fallback
  if(typeof ARCHIVE_TABS_URL !== 'undefined' && ARCHIVE_TABS_URL){
    for(let attempt=1;attempt<=2;attempt++){
      try{
        const sel=tab.gid!=null&&tab.gid!==''?`gid=${encodeURIComponent(tab.gid)}`:`tab=${encodeURIComponent(tab.name)}`;
        const scriptUrl=ARCHIVE_TABS_URL+(ARCHIVE_TABS_URL.includes('?')?'&':'?')+sel+'&format=csv';
        const r=await fetch(scriptUrl);
        if(r.ok){
          const t=await r.text();
          if(t&&!/^\s*<!?doctype|^\s*<html/i.test(t)&&t.length>5){
            return t;
          }
        }
      }catch(e){
        console.warn('ARCHIVE_TABS_URL tab read attempt '+attempt+' failed:',e.message);
      }
      if(attempt<2)await new Promise(res=>setTimeout(res,600));
    }
  }

  const sel=tab.gid!=null&&tab.gid!==''?`gid=${encodeURIComponent(tab.gid)}`:`sheet=${encodeURIComponent(tab.name)}`;
  const url=`https://docs.google.com/spreadsheets/d/${ARCHIVE_SHEET_ID}/gviz/tq?tqx=out:csv&headers=1&${sel}`;
  for(let attempt=1;attempt<=3;attempt++){
    try{
      const r=await fetch(url);
      if(r.ok){
        const t=await r.text();
        if(!/^\s*</.test(t))return t;
        console.warn('Archive tab "'+tab.name+'": got an HTML page instead of CSV (attempt '+attempt+')');
      }else console.warn('Archive tab "'+tab.name+'": HTTP '+r.status+' (attempt '+attempt+')');
    }catch(e){console.warn('Archive tab "'+tab.name+'" fetch error (attempt '+attempt+'): '+e.message);}
    if(attempt<3)await new Promise(res=>setTimeout(res,700*attempt));
  }
  return null;
}
// FILTER-PROOF read: asks the Apps Script to search the tab itself. Apps Script reads the raw cells, so a filter someone
// left switched on in the sheet can't hide rows the way it does for the gviz CSV. Returns the hits, or null if the script
// doesn't support it yet (old deployment → HTML error page) / the call failed → the caller falls back to the direct gviz read.
async function remoteScanArchiveTab(tab,remaining){
  for(let attempt=1;attempt<=2;attempt++){
    try{
      const r=await fetch(ARCHIVE_TABS_URL,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({gid:tab.gid,ids:[...remaining]})});
      const t=await r.text();
      if(/^\s*</.test(t)){console.warn('Archive tab "'+tab.name+'": script has no doPost yet (re-deploy a New version) — using direct read');return null;}
      const j=JSON.parse(t);
      if(j&&j.ok&&Array.isArray(j.hits))return j.hits;
      console.warn('Archive tab "'+tab.name+'": script said',j&&j.error);
    }catch(e){console.warn('Archive tab "'+tab.name+'" server read error (attempt '+attempt+'): '+e.message);}
    if(attempt<2)await new Promise(res=>setTimeout(res,800));
  }
  return null;
}
// searches one downloaded tab for the still-unmatched IDs; returns how many it found
function scanArchiveTab(tab,text,remainingMap,map){
  const table=parseCSV(text).filter(row=>row&&row.length&&!(row.length===1&&String(row[0]||'').trim()===''));
  if(!table.length)return 0;
  const h=table[0].map(normHdr);
  const idCols=[];h.forEach((x,i)=>{if(x==='id'||x==='task id'||x==='taskid')idCols.push(i);});
  if(!idCols.length){
    console.warn('Archive tab "'+tab.name+'": no ID / Task ID column — scanning every cell instead');
    if(!archiveBestGuessTabs.includes(tab.name)) archiveBestGuessTabs.push(tab.name);
  }
  const emI=h.findIndex(x=>x.startsWith('yubikey email')),nmI=h.indexOf('labeler name'),qtI=h.indexOf('qtc name');
  let found=0;
  for(let i=1;i<table.length;i++){
    const row=table[i];if(!row)continue;
    const hits=[];
    if(idCols.length){
      idCols.forEach(c=>{const o=remainingMap.get(normId(row[c]));if(o)hits.push(o);});
    } else {
      row.forEach(cell=>{
        const raw=String(cell==null?'':cell).trim();
        // Item A.3: Task ID pattern check (digits only, no "/", "-", ":" from dates or phones)
        if(!/^\d{6,}$/.test(raw)) return;
        const n=normId(raw);
        if(n.length>=6){const o=remainingMap.get(n);if(o)hits.push(o);}
      });
    }
    if(!hits.length)continue;
    const em=emI>=0?String(row[emI]||'').trim():'';
    const nm=nmI>=0?String(row[nmI]||'').trim():'';
    const qtc=qtI>=0?String(row[qtI]||'').trim():'';
    hits.forEach(rid=>{
      const newRec={name:nm||em||rid,email:em,qtc,group:qtcShiftGroup(qtc),src:'archive',tab:tab.name};
      // Item A.2: Conflict detection across tabs
      if(map[rid] && map[rid].src==='archive'){
        const existing=map[rid];
        const isConflict = (existing.email && newRec.email && existing.email.toLowerCase() !== newRec.email.toLowerCase()) ||
                           (existing.name && newRec.name && existing.name.toLowerCase() !== newRec.name.toLowerCase()) ||
                           (existing.qtc && newRec.qtc && existing.qtc.toLowerCase() !== newRec.qtc.toLowerCase());
        if(isConflict){
          const conflictEntry={
            id: rid,
            tabA: existing.tab || 'Previous Tab',
            tabB: tab.name,
            recA: existing,
            recB: newRec,
            warning: "This ID (" + rid + ") exists in two different tabs (" + (existing.tab||'Previous Tab') + " and " + tab.name + ") with different data — review manually"
          };
          if(!archiveConflicts.some(c=>c.id===rid && (c.tabB===tab.name || c.tabA===tab.name))){
            archiveConflicts.push(conflictEntry);
          }
          existing.hasConflict = true;
          return;
        }
      }
      map[rid]=newRec;
      found++;
    });
  }
  return found;
}

/* ---- Search From Archive: look ONE typed ID up in every archive tab (same tabs the unmatched-task lookup uses) ---- */
const archiveTabData=new Map();  // tab key -> parsed table, filled as each tab finishes loading (the dropdowns list real archive values from here)
const archiveTabCache=new Map(); // tab key -> Promise of {h,raw,rows,keys} (or null if the tab could not be read)
let _arcsToken=0;
const _arcP=new Map();      // tab key -> real progress of that tab's load: 0 waiting · .05 started · .7 downloaded · 1 parsed & indexed (or failed)
let _arcsOnProg=null;       // set by the running search so it can redraw the bar whenever a tab moves forward
function arcSet(k,v){_arcP.set(k,v);if(_arcsOnProg)_arcsOnProg();}
// at most 4 tab downloads at once (Google throttles bigger bursts); every extra one waits in line
let _arcActive=0;const _arcQ=[];
function arcSlot(k,urgent){return new Promise(res=>{const go=()=>{_arcActive++;res();};if(_arcActive<4)go();else{const e={k,go};urgent?_arcQ.unshift(e):_arcQ.push(e);}});}
function arcBoost(k){const i=_arcQ.findIndex(e=>e.k===k);if(i>0){const e=_arcQ.splice(i,1)[0];_arcQ.unshift(e);}} // a tab the user is waiting for jumps ahead of the background prefetch
function arcFree(){_arcActive--;const n=_arcQ.shift();if(n)n.go();}
// The promise itself is cached, so a second search (or the background prefetch) that asks for a tab that is still
// downloading JOINS that download instead of starting a duplicate one. A failed tab is dropped so it is retried next time.
function loadArchiveTabTable(tab,urgent){
  const k=archiveTabKey(tab);
  if(archiveTabCache.has(k)){if(urgent)arcBoost(k);return archiveTabCache.get(k);}
  arcSet(k,0);
  const p=(async()=>{
    await arcSlot(k,urgent);
    try{
      arcSet(k,.05);
      const text=await fetchArchiveTab(tab);
      if(text==null){arcSet(k,1);return null;}
      arcSet(k,.7);
      await new Promise(r=>setTimeout(r,0)); // let the page repaint before the heavy CSV parse
      const table=parseCSV(text).filter(row=>row&&row.length&&!(row.length===1&&String(row[0]||'').trim()===''));
      if(!table.length){arcSet(k,1);return null;}
      const h=table[0].map(normHdr);
      const idCols=[];h.forEach((x,i)=>{if(x==='id'||x==='task id'||x==='taskid')idCols.push(i);});
      const rows=table.slice(1);
      // normalise every ID ONCE here, so each later search is just a fast string scan (no re-parsing, no re-normalising)
      const keys=idCols.length?rows.map(row=>idCols.map(c=>normId(row[c]))):null;
      const obj={h,raw:table[0].map(x=>String(x||'').trim()),rows,keys};
      archiveTabData.set(k,obj);
      arcSet(k,1);
      arcOnTabLoaded();
      return obj;
    }finally{arcFree();}
  })();
  archiveTabCache.set(k,p);
  p.then(t=>{if(!t&&archiveTabCache.get(k)===p)archiveTabCache.delete(k);},()=>{if(archiveTabCache.get(k)===p)archiveTabCache.delete(k);});
  return p;
}
// start downloading every archive tab in the background as soon as the search window opens, so by the time the ID is typed the data is ready
function prefetchArchiveTabs(){
  resolveArchiveTabs().catch(()=>archiveTabList).then(tabs=>{window._arcTabsTotal=(tabs||[]).length;(tabs||[]).forEach(t=>{loadArchiveTabTable(t);});});
}
function openArchiveSearch(){
  const ov=document.getElementById('arcsOv');if(!ov)return;
  ov.classList.add('on');
  buildArchiveFilters();
  const inp=document.getElementById('arcsIn');
  if(idFilter&&!inp.value)inp.value=idFilter;
  inp.focus();inp.select();
  prefetchArchiveTabs();
  if(inp.value.trim().length>=3&&!document.getElementById('arcsRes').children.length)runArchiveSearch();
}
function closeArchiveSearch(){_arcsToken++;_arcsOnProg=null;if(arcOpenK)arcCloseDr(arcOpenK);const ov=document.getElementById('arcsOv');if(ov)ov.classList.remove('on');const go=document.getElementById('arcsGo');if(go)go.disabled=false;}
document.addEventListener('keydown',e=>{if(e.key==='Escape'){const ov=document.getElementById('arcsOv');if(ov&&ov.classList.contains('on'))closeArchiveSearch();}});
// ===== Archive filters: dropdowns that look & behave like the dashboard's own filter strip (same chips, panels, checkboxes, counts) =====
const ARC_FILTERS=SC.map(sc=>({key:sc.key,col:sc.key.toLowerCase(),lbl:sc.lbl,ic:sc.ic})); // QTC / Email / Labeler / Device / Modality / Queue / Pass → archive column of the same name
const ARC_KEYS=['__week','__date'].concat(ARC_FILTERS.map(f=>f.key));
const arcSel={};ARC_KEYS.forEach(k=>{arcSel[k]=new Set();});
let arcOpenK=null;
function arcIx(k){return ARC_KEYS.indexOf(k);}
function arcMeta(k){if(k==='__week')return{lbl:'Week',ic:'📅'};if(k==='__date')return{lbl:'Date',ic:'📆'};const f=ARC_FILTERS.find(x=>x.key===k);return{lbl:f.lbl,ic:f.ic};}
// per-tab helpers, computed once and kept on the table object
function arcPrep(t){
  if(t.cidx)return;
  t.cidx={};ARC_FILTERS.forEach(f=>{t.cidx[f.key]=t.h.indexOf(f.col);});
  let ts=t.h.indexOf('timestamp');if(ts<0)ts=t.h.indexOf('created at');
  t.dates=ts<0?null:t.rows.map(r=>extractDate(r[ts])||'');
  t.wks=t.dates?t.dates.map(d=>d?getWeekLabel(d):''):null;
}
function arcVal(t,i,k){
  if(k==='__date')return t.dates?t.dates[i]:'';
  if(k==='__week')return t.wks?t.wks[i]:'';
  const c=t.cidx[k];return c>=0?String(t.rows[i][c]==null?'':t.rows[i][c]).trim():'';
}
// distinct values of one filter with their row counts, with every OTHER selected filter applied (same behaviour as the dashboard dropdowns)
function arcCollect(k){
  const cnt={};
  archiveTabData.forEach(t=>{
    arcPrep(t);
    for(let i=0;i<t.rows.length;i++){
      let ok=true;
      for(const o of ARC_KEYS){if(o===k||!arcSel[o].size)continue;if(!arcSel[o].has(arcVal(t,i,o))){ok=false;break;}}
      if(!ok)continue;
      const v=arcVal(t,i,k);if(v)cnt[v]=(cnt[v]||0)+1;
    }
  });
  return cnt;
}
function buildArchiveFilters(){
  const box=document.getElementById('arcsFilters');if(!box)return;
  box.innerHTML=ARC_KEYS.map(k=>{const m=arcMeta(k),n=arcIx(k),c=arcSel[k].size;
    return `<div class="fg" id="arcs_fg_${n}"><div class="fchip${c?' has-sel':''}" id="arcs_fc_${n}" onclick="arcTgDrop('${k}')">${m.ic} ${m.lbl}${c?` <span class="chk-cnt">${c}</span>`:''} <span class="chk-arr">▾</span></div><div class="dpanel" id="arcs_dp_${n}"><input class="dp-srch" placeholder="Search ${m.lbl}…" oninput="arcDrop('${k}')" id="arcs_ds_${n}"/><div class="dp-list" id="arcs_dl_${n}"></div><div class="dp-foot"><button onclick="arcClrSl('${k}');event.stopPropagation()">✕ Clear</button><button onclick="arcDone('${k}');event.stopPropagation()">✓ Done</button></div></div></div>`;
  }).join('');
  arcOpenK=null;
}
function arcUpdChip(k){
  const fc=document.getElementById('arcs_fc_'+arcIx(k));if(!fc)return;
  const m=arcMeta(k),c=arcSel[k].size,open=fc.classList.contains('open');
  fc.className='fchip'+(c?' has-sel':'')+(open?' open':'');
  fc.innerHTML=`${m.ic} ${m.lbl}${c?` <span class="chk-cnt">${c}</span>`:''} <span class="chk-arr">▾</span>`;
}
function arcDrop(k){
  const n=arcIx(k),listEl=document.getElementById('arcs_dl_'+n);if(!listEl)return;
  const q=((document.getElementById('arcs_ds_'+n)||{}).value||'').toLowerCase();
  const cnt=arcCollect(k);let opts=Object.keys(cnt);
  arcSel[k].forEach(v=>{if(!(v in cnt)){cnt[v]=0;opts.push(v);}}); // a ticked value with no rows right now stays listed so it can be un-ticked
  if(k==='__week'||k==='__date')opts.sort().reverse();else opts.sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
  const vis=q?opts.filter(v=>v.toLowerCase().includes(q)):opts;
  window._arcVis=window._arcVis||{};window._arcVis[k]=vis;
  const loaded=archiveTabData.size,total=window._arcTabsTotal||0;
  const note=(total&&loaded<total)?`<div style="padding:8px;font-size:.6rem;color:var(--muted)">Loading archive tabs… ${loaded}/${total}</div>`:'';
  const mono=k==='__date'?' style="flex:1;font-family:var(--mono);font-size:.65rem"':' style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1"';
  listEl.innerHTML=note+(vis.map((v,i)=>{const on=arcSel[k].has(v);return`<div class="dp-item${on?' on':''}" onclick="arcTg('${k}',${i});event.stopPropagation()"><div class="dp-cb">${on?'✓':''}</div><span${mono}>${esc(v)}</span><span class="dp-cnt">${cnt[v]||0}</span></div>`;}).join('')||(note?'':'<div style="padding:8px;font-size:.62rem;color:var(--muted)">No results</div>'));
}
function arcTg(k,i){
  const v=(window._arcVis&&window._arcVis[k]||[])[i];if(v===undefined)return;
  if(arcSel[k].has(v))arcSel[k].delete(v);else arcSel[k].add(v);
  if(k==='__week'&&arcSel.__week.size){arcSel.__date.forEach(d=>{if(!arcSel.__week.has(getWeekLabel(d)))arcSel.__date.delete(d);});arcUpdChip('__date');} // same rule as the dashboard: dates follow the chosen weeks
  arcUpdChip(k);arcDrop(k);
}
function arcClrSl(k){
  arcSel[k].clear();
  if(k==='__week'){arcSel.__date.clear();arcUpdChip('__date');}
  arcUpdChip(k);arcDrop(k);
}
function arcTgDrop(k){
  if(arcOpenK&&arcOpenK!==k)arcCloseDr(arcOpenK);
  const n=arcIx(k),p=document.getElementById('arcs_dp_'+n),fc=document.getElementById('arcs_fc_'+n);if(!p)return;
  if(p.classList.contains('open')){arcCloseDr(k);return;}
  p.classList.add('open');fc.classList.add('open');arcOpenK=k;arcDrop(k);
}
function arcCloseDr(k){
  const n=arcIx(k),p=document.getElementById('arcs_dp_'+n),fc=document.getElementById('arcs_fc_'+n);
  if(p)p.classList.remove('open');if(fc)fc.classList.remove('open');if(arcOpenK===k)arcOpenK=null;
}
function arcDone(k){arcCloseDr(k);const hasAny=ARC_KEYS.some(x=>arcSel[x].size)||(document.getElementById('arcsIn')||{}).value;if(hasAny)runArchiveSearch();}
function arcOnTabLoaded(){if(arcOpenK)arcDrop(arcOpenK);}
document.addEventListener('click',e=>{if(arcOpenK&&!e.target.closest('.fg'))arcCloseDr(arcOpenK);});
function clearArchiveFilters(){
  const i=document.getElementById('arcsIn');if(i)i.value='';
  ARC_KEYS.forEach(k=>arcSel[k].clear());
  _arcsToken++;_arcsOnProg=null;window._arcHits=[];
  buildArchiveFilters();
  const res=document.getElementById('arcsRes'),st=document.getElementById('arcsSt'),pg=document.getElementById('arcsProg');
  if(res)res.innerHTML='';if(st)st.textContent='Type an ID or pick a filter, then press Search.';if(pg)pg.style.display='none';
  if(i)i.focus();
}
// archive tabs are named by month ("May 2026"), so a Date / Week filter only needs the tab(s) of that month
function arcTabMonth(name){const m=String(name||'').match(/([A-Za-z]{3,9})\W*(\d{4})/);if(!m)return null;const mm=_MONTH_NAMES[m[1].slice(0,3).toLowerCase()];return mm?m[2]+'-'+String(mm).padStart(2,'0'):null;}
function arcAddDays(d,n){const dt=new Date(d+'T12:00:00Z');dt.setUTCDate(dt.getUTCDate()+n);return dt.toISOString().substring(0,10);}
function arcMonthsFor(from,to){const set=new Set();for(let d=from;d<=to;d=arcAddDays(d,1))set.add(d.substring(0,7));return set;}
async function runArchiveSearch(){
  const st=document.getElementById('arcsSt'),res=document.getElementById('arcsRes');
  const prog=document.getElementById('arcsProg'),fill=document.getElementById('arcsFill'),pctEl=document.getElementById('arcsPct');
  const my=++_arcsToken;            // a new search ALWAYS cancels the one still running
  res.innerHTML='';
  const allHits=[];window._arcHits=allHits;   // every match (the cards only show the first 50) — used by Export
  if(arcOpenK)arcCloseDr(arcOpenK);
  const idq=normId((document.getElementById('arcsIn')||{}).value);
  const sels=ARC_KEYS.filter(k=>arcSel[k].size);       // every filter that has ticked values; they combine with AND, ticked values inside one filter with OR
  const hasOther=sels.length>0;
  const fail=msg=>{st.textContent=msg;_arcsOnProg=null;prog.style.display='none';};
  if(!idq&&!hasOther){fail('Type an ID (3+ characters) or pick at least one filter, then press Search.');return;}
  if(idq&&idq.length<3&&!hasOther){fail('Type at least 3 characters of the ID.');return;}

  // High-performance direct Turso database & archives lookup
  var apiEndpoint = window.API_BASE || "https://meeg-secure-api.islamyasser424.workers.dev";
  if (idq && idq.length >= 3) {
    try {
      st.textContent = "Searching database & archives…";
      var searchFetch = typeof window.apiFetch === "function" 
        ? window.apiFetch("/api/tasks?search=" + encodeURIComponent(idq) + "&limit=50")
        : fetch(apiEndpoint + "/api/tasks?search=" + encodeURIComponent(idq) + "&limit=50");
      var sRes = await searchFetch;
      if (sRes.ok) {
        var sData = await sRes.json();
        if (sData && sData.ok && sData.tasks && sData.tasks.length > 0) {
          if (my !== _arcsToken) return;
          prog.style.display = "none";
          st.textContent = "Found " + sData.tasks.length + " match(es) in database & archives";
          res.innerHTML = sData.tasks.map(function(t) {
            var src = t.source || "Live";
            var icon = src === "Live" ? "⚡" : "📦";
            return '<div class="arcs-card">'
              + '<span class="arcs-tab">' + icon + ' ' + esc(src) + ' · Task ID: ' + esc(t.task_id || '') + '</span>'
              + '<div class="arcs-grid">'
              + '<div class="arcs-kv"><div class="k">Timestamp</div><div class="v">' + esc(t.timestamp || '') + '</div></div>'
              + '<div class="arcs-kv"><div class="k">Shift</div><div class="v">' + esc(t.shift || '') + '</div></div>'
              + '<div class="arcs-kv"><div class="k">Unit</div><div class="v">' + esc(t.unit || '') + '</div></div>'
              + '<div class="arcs-kv"><div class="k">QTC</div><div class="v">' + esc(t.qtc_name || '') + '</div></div>'
              + '<div class="arcs-kv"><div class="k">Labeler</div><div class="v">' + esc(t.labeler_name || t.yubikey_email || '') + '</div></div>'
              + '<div class="arcs-kv"><div class="k">PC No</div><div class="v">' + esc(t.pc_no || '') + '</div></div>'
              + '<div class="arcs-kv"><div class="k">Modality</div><div class="v">' + esc(t.modality || '') + '</div></div>'
              + '<div class="arcs-kv"><div class="k">Queue</div><div class="v">' + esc(t.queue_name || '') + '</div></div>'
              + '<div class="arcs-kv"><div class="k">Pass</div><div class="v">' + esc(t.pass || '') + '</div></div>'
              + '<div class="arcs-kv"><div class="k">Objects</div><div class="v">' + esc(String(t.object_count || 0)) + '</div></div>'
              + (t.task_link ? '<div class="arcs-kv" style="grid-column:1/-1"><div class="k">Link</div><div class="v"><a href="' + esc(t.task_link) + '" target="_blank" style="color:#2563eb;text-decoration:underline;">Open Task</a></div></div>' : '')
              + '</div></div>';
          }).join('');
          return;
        }
      }
    } catch (e) {
      console.warn("Backend fast archive search error:", e);
    }
  }
  const MAX=50;let shown=0,total=0,failed=0,done=0;
  st.textContent='Searching…';prog.style.display='flex';fill.style.width='0%';pctEl.textContent='0%';
  let tabs;try{tabs=await resolveArchiveTabs();}catch(e){tabs=archiveTabList;}
  if(my!==_arcsToken)return;
  window._arcTabsTotal=tabs.length;
  // Date / Week filters: only the tabs of those months are needed (±1 day so month borders are never missed)
  let need=null;
  if(arcSel.__date.size){need=new Set();arcSel.__date.forEach(d=>arcMonthsFor(arcAddDays(d,-1),arcAddDays(d,1)).forEach(m=>need.add(m)));}
  if(arcSel.__week.size){
    const w=new Set();
    arcSel.__week.forEach(lbl=>{const mon=String(lbl).replace('Week of Mon ','');if(/^\d{4}-\d{2}-\d{2}$/.test(mon))arcMonthsFor(arcAddDays(mon,-1),arcAddDays(mon,7)).forEach(m=>w.add(m));});
    need=need?new Set([...need].filter(x=>w.has(x))):w;
  }
  if(need)tabs=tabs.filter(t=>{const m=arcTabMonth(t.name);return !m||need.has(m);});
  if(!tabs.length){fail('No archive tab covers that date / week.');return;}
  // REAL progress: every tab counts 90% for its actual load stage (waiting → downloading → downloaded → parsed) + 10% once it has been searched
  const searched=new Set();let lastPc=0,stopped=false,exactTab='',finishEarly;
  const early=new Promise(r=>{finishEarly=r;}); // resolves the moment the ID typed is found as a COMPLETE match
  const draw=()=>{
    if(my!==_arcsToken)return;
    let sum=0;tabs.forEach(t=>{const k=archiveTabKey(t);sum+=(_arcP.has(k)?_arcP.get(k):0)*0.9+(searched.has(k)?0.1:0);});
    const pc=Math.max(lastPc,Math.min(100,Math.round(sum/tabs.length*100)));lastPc=pc; // never goes backwards (e.g. when a failed tab is retried)
    fill.style.width=pc+'%';pctEl.textContent=pc+'%';
    if(searched.size<tabs.length)st.textContent='Searching… '+pc+'% · '+searched.size+'/'+tabs.length+' tabs'+(total?' · '+total+' found':'');
  };
  _arcsOnProg=draw;draw();
  const scan=async tab=>{
    const t=await loadArchiveTabTable(tab,true);
    if(my!==_arcsToken||stopped)return;
    done++;searched.add(archiveTabKey(tab));
    if(!t){failed++;}
    else{
      arcPrep(t);
      // a tab that lacks one of the filtered columns simply cannot match
      const usable=sels.every(k=>(k==='__week'||k==='__date')?!!t.dates:t.cidx[k]>=0);
      if(usable){
        for(let i=0;i<t.rows.length;i++){
          let ok=true;
          for(const k of sels){if(!arcSel[k].has(arcVal(t,i,k))){ok=false;break;}}
          if(!ok)continue;
          const row=t.rows[i];
          let isExactId=false;
          if(idq){
            let hit=false;
            if(t.keys){const ks=t.keys[i];for(let j=0;j<ks.length;j++){if(ks[j]&&ks[j].includes(idq)){hit=true;if(ks[j]===idq)isExactId=true;break;}}}
            else{for(const cell of row){if(normId(cell)===idq){hit=true;isExactId=true;break;}}}
            if(!hit)continue;
          }
          total++;allHits.push({tab:tab.name,t,i});
          if(isExactId&&!exactTab)exactTab=tab.name;
          if(shown>=MAX)continue;
          shown++;
          const kv=t.raw.map((name,c)=>{const v=String(row[c]==null?'':row[c]).trim();return v?`<div class="arcs-kv"><div class="k">${esc(name||('col '+(c+1)))}</div><div class="v">${esc(v)}</div></div>`:'';}).join('');
          const refreshedStr = (typeof archiveTabsResolvedAt !== 'undefined' && archiveTabsResolvedAt) ? new Date(archiveTabsResolvedAt).toLocaleTimeString('en-US',{timeZone:'Africa/Cairo'}) : 'Cached';
          const isBestGuess = archiveBestGuessTabs.includes(tab.name);
          const hasConflict = archiveConflicts.some(c => c.id === idq);
          const warnHtml = hasConflict ? '<div style="background:rgba(255,178,56,.15);color:var(--warning);border:1px solid rgba(255,178,56,.4);border-radius:6px;padding:3px 8px;font-size:.65rem;font-weight:700;margin-bottom:8px">⚠️ This ID exists in two different tabs with different data — review manually</div>' : '';
          const guessHtml = isBestGuess ? '<div style="background:rgba(2,132,199,.12);color:var(--accent);border:1px solid rgba(2,132,199,.3);border-radius:6px;padding:3px 8px;font-size:.65rem;font-weight:700;margin-bottom:8px">ℹ️ Scanned with best guess method — review manually</div>' : '';
          res.insertAdjacentHTML('beforeend', '<div class="arcs-card">'
            + warnHtml + guessHtml
            + '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:8px;">'
            + '<span class="arcs-tab">📦 Tab: <b>' + esc(tab.name) + '</b></span>'
            + '<span style="font-size:0.65rem;color:var(--text-soft);background:var(--bg-2);padding:2px 8px;border-radius:6px;border:1px solid var(--border);">🕒 Tab List Refreshed: ' + esc(refreshedStr) + '</span>'
            + '</div>'
            + '<div class="arcs-grid">' + kv + '</div></div>');
        }
      }
    }
    if(exactTab)finishEarly();else draw();
  };
  // the full ID was found → no need to wait for the remaining tabs (they keep loading in the background for the next search)
  await Promise.race([Promise.all(tabs.map(scan)),early]);
  if(my!==_arcsToken)return;
  stopped=true;
  _arcsOnProg=null;fill.style.width='100%';pctEl.textContent='100%';
  if(exactTab&&searched.size<tabs.length){st.textContent='Found in '+exactTab+' · '+total+' match'+(total>1?'es':'')+' · stopped early ('+searched.size+'/'+tabs.length+' tabs searched, the rest keep loading in the background)';return;}
  st.textContent=(total?total+' match'+(total>1?'es':'')+' in the archive'+(total>shown?' (showing first '+shown+')':''):'Not found in the archive')+' · '+(tabs.length-failed)+'/'+tabs.length+' tabs read'+(failed?' — '+failed+' tab(s) could not be read, press Search again to retry':'');
}
async function loadArchiveIds(){
  if(!ARCHIVE_SHEET_ID)return;
  // the "unmatched" set is only meaningful once Data Base has loaded — before that EVERY quality ID looks unmatched (that's how it searched 3292 instead of ~116).
  // onCsvData() calls this again as soon as Data Base is ready.
  if(!window._firstDataReady)return;
  if(archiveLoading){archiveRerun=true;return;} // asked again mid-search (e.g. Data Base finished loading) — run once more when this pass ends
  const remaining=computeUnresolvedQualityIds();
  if(!remaining.size){archiveStatus='';return;} // nothing unmatched — no reason to touch the archive at all
  const key=[...remaining].sort().join(',');
  archiveLoading=true;
  let tabs;try{tabs=await resolveArchiveTabs();}catch(e){tabs=archiveTabList;}
  const sig=tabs.map(archiveTabKey).join('|');
  // the tab list changed (new tab / renamed) → earlier "already searched" results don't cover it, start that bookkeeping over
  if(sig!==archiveSearchedSig){archiveSearchedIds=new Set();archiveSearchedSig=sig;}
  // every unmatched ID was already searched across ALL current tabs (e.g. Data Base refreshed and the set only shrank) → nothing new to search
  if(archiveLoaded&&![...remaining].some(id=>!archiveSearchedIds.has(id))){
    archiveLoading=false;
    archiveFoundCount=[...remaining].filter(id=>archiveIdInfo[id]).length;
    archiveStatus=archiveOkTabs.size+'/'+tabs.length+' tabs read · '+archiveFoundCount+'/'+remaining.size+' IDs found · tabs: '+archiveTabsSource+(archiveRemoteTabs?' · server read':' · direct read');
    if(activeLoc==='__quality__')renderAllSections();
    return;
  }
  if(key!==archiveOkKey){archiveOkKey=key;archiveOkTabs=new Set();} // new set of IDs → every tab must be searched again
  const remainingMap=new Map();remaining.forEach(id=>remainingMap.set(normId(id),id));
  const todo=tabs.filter(t=>!archiveOkTabs.has(archiveTabKey(t))); // a new tab / a retry only fetches what hasn't been read yet
  archiveStatus='searching…';archiveTotal=tabs.length;
  archiveDone=archiveFetched=tabs.length-todo.length;archiveFailedTabs=[];archiveRemoteTabs=0;
  if(activeLoc==='__quality__')renderAllSections();
  const map={};let idx=0;
  async function worker(){
    while(idx<todo.length){
      const tab=todo[idx++];
      // 1st choice: server-side search through the Apps Script (ignores sheet filters); 2nd: direct gviz CSV read
      let remote=null;
      if(ARCHIVE_TABS_URL&&tab.gid!=null)remote=await remoteScanArchiveTab(tab,remaining);
      if(remote){
        archiveFetched++;archiveRemoteTabs++;updateArchiveBar();
        remote.forEach(h=>{const em=String(h.email||'').trim(),nm=String(h.name||'').trim(),qtc=String(h.qtc||'').trim();
          map[h.id]={name:nm||em||h.id,email:em,qtc,group:qtcShiftGroup(qtc),src:'archive'};});
        archiveOkTabs.add(archiveTabKey(tab));
        console.info('Archive tab "'+tab.name+'" (server read): '+remote.length+' ID(s) found');
      }else{
        const text=await fetchArchiveTab(tab);
        archiveFetched++;updateArchiveBar();
        if(text===null){archiveFailedTabs.push(tab.name);archiveDone++;updateArchiveBar();continue;}
        try{
          const n=scanArchiveTab(tab,text,remainingMap,map);
          archiveOkTabs.add(archiveTabKey(tab));
          console.info('Archive tab "'+tab.name+'" (direct read): '+n+' ID(s) found');
        }catch(err){console.warn('Archive tab "'+tab.name+'" failed:',err.message);archiveFailedTabs.push(tab.name);}
      }
      archiveDone++;updateArchiveBar();
      await new Promise(r=>setTimeout(r,0)); // let the browser repaint the bar between tabs
    }
  }
  // 3 tabs at a time — all at once was getting throttled by Google, which is what made tabs fail silently
  await Promise.all(Array.from({length:Math.min(3,todo.length)},worker));
  archiveIdInfo=Object.assign({},archiveIdInfo,map);
  archiveFoundCount=[...remaining].filter(id=>archiveIdInfo[id]).length;
  archiveLoading=false;
  archiveLoaded=archiveFailedTabs.length===0; // a pass with failed tabs is NOT cached as done, so it gets retried
  archiveLastKey=key;archiveLastSig=sig;
  if(!archiveFailedTabs.length)remaining.forEach(id=>archiveSearchedIds.add(id));
  archiveStatus=archiveOkTabs.size+'/'+tabs.length+' tabs read · '+archiveFoundCount+'/'+remaining.size+' IDs found · tabs: '+archiveTabsSource+(archiveRemoteTabs?' · server read':' · direct read');
  if(activeLoc==='__quality__')renderAllSections();
  if(archiveRerun){archiveRerun=false;loadArchiveIds();}
}

// the work week runs Monday to the following Monday — this computes the label for the Monday-starting week containing a given date
function mondayOf(d){
  const dt=d?new Date(d+'T12:00:00'):new Date();
  const day=dt.getDay();
  const diff=day===0?-6:1-day;
  const mon=new Date(dt);mon.setDate(dt.getDate()+diff);
  return mon;
}
function computeQualityWeekLabel(dateStr){
  const mon=mondayOf(dateStr);
  if(isNaN(mon.getTime()))return null;
  const dd=String(mon.getDate()).padStart(2,'0');
  const monthShort=mon.toLocaleString('en-US',{month:'short'});
  return `Week of ${dd} ${monthShort}`;
}
function resetQualityWeek(){
  if(!confirm('This will clear all saved quality data and start a new week. Continue?')) return;
  qualityStore={};qualityLastImport=null;
  try{
    localStorage.removeItem(QUALITY_STORE_KEY);
    localStorage.removeItem(QUALITY_LAST_IMPORT_KEY);
  }catch(e){}
  showToast('🗑️ Quality data cleared — ready for a new week');
  if(activeLoc==='__quality__')renderAllSections();
}

function loadQualityStore(){
  try{const raw=localStorage.getItem(QUALITY_STORE_KEY);qualityStore=raw?JSON.parse(raw):{};}catch(e){qualityStore={};}
  try{const li=localStorage.getItem(QUALITY_LAST_IMPORT_KEY);qualityLastImport=li?parseInt(li):null;}catch(e){qualityLastImport=null;}
}
function saveQualityStore(){try{localStorage.setItem(QUALITY_STORE_KEY,JSON.stringify(qualityStore));}catch(e){}}

// fetches data from the "Export" tab (by name, not gid, so it works even if the tab is recreated) and merges it on top of the saved archive
function fetchQualityData(silent){
  if(qualityLoading)return;
  loadTeamsMap();
  qualityLoading=true;
  const btn=document.getElementById('qualityRefreshBtn');if(btn)btn.disabled=true;
  const url=`https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(EXPORT_SHEET_NAME)}`;
  fetch(url).then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.text();}).then(txt=>{
    const table=parseCSV(txt).filter(r=>r&&r.length&&!(r.length===1&&String(r[0]||'').trim()===''));
    qualityLoading=false;if(btn)btn.disabled=false;
    if(!table.length){if(!silent)showToast('⚠️ Export sheet is empty');return;}
    const qh=table[0].map(h=>String(h||'').trim());
    const qhLower=qh.map(h=>h.toLowerCase());
    const aidIdx=qhLower.findIndex(h=>h==='actual id');
    const adateIdx=qhLower.findIndex(h=>h==='actual date');
    const aemailIdx=(()=>{let i=qhLower.findIndex(h=>h==='actual email');if(i<0)i=qhLower.findIndex(h=>h==='yubikey email');return i;})();
    const metricIdx={artifacts:qhLower.findIndex(h=>h==='artifacts'),attribute:qhLower.findIndex(h=>h==='attribute'),tvaF1:qhLower.findIndex(h=>h==='tva f1'),totalAccuracy:qhLower.findIndex(h=>h==='total accuracy')};
    if(aidIdx<0){showToast('⚠️ "Actual ID" column not found in the Export tab');return;}
    const now=Date.now();let added=0;
    for(let ri=1;ri<table.length;ri++){
      const row=table[ri];if(!row||!row.length)continue;
      const aid=String(row[aidIdx]||'').trim();if(!aid)continue;
      const rec={importedAt:now};
      QUALITY_METRICS.forEach(m=>{const ci=metricIdx[m];rec[m]=ci>=0&&row[ci]!==undefined?String(row[ci]).trim():'';});
      // if the date can't be parsed, leave it blank rather than storing a raw string that breaks the week label later
      rec.actualDate=adateIdx>=0&&row[adateIdx]!==undefined?(extractDate(row[adateIdx])||''):'';
      rec.email=aemailIdx>=0&&row[aemailIdx]!==undefined?String(row[aemailIdx]).trim():'';
      qualityStore[aid]=rec;added++;
    }
    saveQualityStore();
    loadArchiveIds();
    qualityLastImport=now;
    try{localStorage.setItem(QUALITY_LAST_IMPORT_KEY,String(now));}catch(e){}
    if(!silent)showToast(`✅ Saved ${added} quality rows (old data kept)`);
    if(activeLoc==='__quality__')renderAllSections();
  }).catch(e=>{
    qualityLoading=false;if(btn)btn.disabled=false;
    loadArchiveIds();
    if(!silent)showToast('⚠️ Failed to load quality data: '+e.message);
  });
}
function qNum(v){const n=parseFloat(v);return isNaN(n)?null:n;}
function qPct(n){if(n===null||n===undefined||isNaN(n))return '';const v=n<=1?n*100:n;return Number(v.toFixed(1));} // same % scale as qFmt but as a plain number (for export)
function qFmt(n){if(n===null||n===undefined)return'—';return(n<=1?(n*100):n).toFixed(1)+'%';}
function accTier(n){if(n===null||n===undefined)return{c:'var(--muted)',bg:'transparent',bd:'var(--border)'};const pct=n<=1?n*100:n;if(pct>=98)return{c:'var(--success)',bg:'rgba(23,185,120,.13)',bd:'rgba(23,185,120,.4)'};if(pct>=95)return{c:'var(--warning)',bg:'rgba(255,178,56,.15)',bd:'rgba(255,178,56,.45)'};return{c:'var(--danger)',bg:'rgba(255,95,126,.15)',bd:'rgba(255,95,126,.45)'};}
// each QTC has their shift written next to their name, e.g. "Mohamed Ali (N)" = Night, "(ON)" = Overnight, "(M)" = Morning
function qtcShiftGroup(qtcName){
  if(!qtcName)return null;
  const m=String(qtcName).match(/\(([^)]+)\)\s*$/);
  if(!m)return null;
  const tag=m[1].trim().toUpperCase();
  if(tag==='N')return'Night';
  if(tag==='ON')return'Overnight';
  if(tag==='M')return'Morning';
  return null;
}
/* ============ TEAMS sheet lookup (which shift each Yubikey/flash belongs to) ============ */
const TEAMS_GID=''; // optional: paste the Teams tab's gid here (the number after gid= in the URL while you're on that tab) to read it the same way Data Base is read
const TEAMS_SHEET_NAME='Teams'; // the "Teams" tab inside the same main Google Sheet (same SHEET_ID as Data Base / Export)
const TEAMS_CACHE_KEY='meeg_teams_map_v1';
let teamsMap={};      // yubikey email (lowercase) -> shift group (Morning / Night / Overnight)
let teamsLoaded=false,teamsLoading=false,teamsDebug='',teamsUsingSnapshot=false;
let teamsTL={};      // yubikey key -> TL/QTC name (from the Teams tab, column TL/ QTC)
/* second Yubikey block in the Teams tab = "Empty" flashes (not assigned to any shift/TL). Tasks sent from these show under an Empty section. */
const TEAMS_EMPTY_CACHE_KEY='meeg_teams_empty_v1';
let teamsEmptyMap={}; // yubikey key -> 1
const TEAMS_EMPTY_SNAPSHOT={"me242305":1,"me111545":1,"me722284":1,"me693923":1,"me258506":1,"me489281":1,"me894205":1,"me140552":1,"me849316":1,"me652500":1,"me624848":1,"me175290":1,"me241887":1,"me352285":1,"me303681":1,"me610404":1,"me538539":1,"me855478":1,"me426833":1,"me490511":1,"me168885":1,"me972622":1,"me490591":1,"me240675":1,"me327985":1,"me339818":1,"me932659":1,"me515135":1,"me419607":1,"me817745":1,"me750409":1,"me440599":1,"me398242":1,"me995260":1,"me795017":1,"me489868":1,"me645567":1,"me430366":1,"me657468":1,"me255129":1,"me911179":1,"me121460":1,"me958177":1,"me182613":1,"me552432":1,"me523567":1,"me509084":1,"me598884":1,"me558420":1,"me377824":1,"me249144":1,"me832329":1,"me979832":1,"me977526":1,"me773379":1,"me587769":1,"me417767":1,"me163083":1,"me847200":1,"me309723":1,"me453581":1,"me947682":1,"me139330":1,"me791215":1,"me704639":1};
const TEAMS_TL_SNAPSHOT={"me936317":"Samer Neseim (ON)","me708281":"Samer Neseim (ON)","me585027":"Samer Neseim (ON)","me302652":"Samer Neseim (ON)","me584500":"Samer Neseim (ON)","me938197":"Samer Neseim (ON)","me121993":"Samer Neseim (ON)","me281142":"Samer Neseim (ON)","me408308":"Samer Neseim (ON)","me692665":"Samer Neseim (ON)","me635877":"Samer Neseim (ON)","me153386":"Samer Neseim (ON)","me569672":"Samer Neseim (ON)","me822230":"Samer Neseim (ON)","me622777":"Samer Neseim (ON)","me409105":"Hossam Taha (ON)","me254089":"Hossam Taha (ON)","me991360":"Hossam Taha (ON)","me583427":"Hossam Taha (ON)","me549341":"Hossam Taha (ON)","me343815":"Hossam Taha (ON)","me280574":"Hossam Taha (ON)","me990107":"Hossam Taha (ON)","me230524":"Hossam Taha (ON)","me190984":"Hossam Taha (ON)","me490776":"Hossam Taha (ON)","me179287":"Hossam Taha (ON)","me807922":"Hossam Taha (ON)","me245898":"Hossam Taha (ON)","me744279":"Hossam Taha (ON)","me495336":"Mohamed Mostafa Mohamed (ON)","me494032":"Mohamed Mostafa Mohamed (ON)","me414850":"Mohamed Mostafa Mohamed (ON)","me859876":"Mohamed Mostafa Mohamed (ON)","me149900":"Mohamed Mostafa Mohamed (ON)","me685792":"Mohamed Mostafa Mohamed (ON)","me401135":"Mohamed Mostafa Mohamed (ON)","me768010":"Mohamed Mostafa Mohamed (ON)","me469298":"Mohamed Mostafa Mohamed (ON)","me709791":"Mohamed Mostafa Mohamed (ON)","me757302":"Mohamed Mostafa Mohamed (ON)","me400778":"Mohamed Mostafa Mohamed (ON)","me530748":"Mohamed Mostafa Mohamed (ON)","me234966":"Mohamed Mostafa Mohamed (ON)","me458731":"Mohamed Mostafa Mohamed (ON)","me843428":"Shreif Hossam (ON)","me278723":"Shreif Hossam (ON)","me523604":"Shreif Hossam (ON)","me448449":"Shreif Hossam (ON)","me847778":"Shreif Hossam (ON)","me522942":"Shreif Hossam (ON)","me482338":"Shreif Hossam (ON)","me895784":"Shreif Hossam (ON)","me146187":"Shreif Hossam (ON)","me915602":"Shreif Hossam (ON)","me919015":"Shreif Hossam (ON)","me950801":"Shreif Hossam (ON)","me377370":"Shreif Hossam (ON)","me252244":"Shreif Hossam (ON)","me875260":"Shreif Hossam (ON)","me854524":"Medhat Mohamed Fathy (ON)","me982286":"Medhat Mohamed Fathy (ON)","me669130":"Medhat Mohamed Fathy (ON)","me514361":"Medhat Mohamed Fathy (ON)","me348675":"Medhat Mohamed Fathy (ON)","me987183":"Medhat Mohamed Fathy (ON)","me367140":"Medhat Mohamed Fathy (ON)","me685290":"Medhat Mohamed Fathy (ON)","me885782":"Medhat Mohamed Fathy (ON)","me131049":"Medhat Mohamed Fathy (ON)","me580262":"Medhat Mohamed Fathy (ON)","me982846":"Medhat Mohamed Fathy (ON)","me908171":"Medhat Mohamed Fathy (ON)","me938389":"Medhat Mohamed Fathy (ON)","me860670":"Medhat Mohamed Fathy (ON)","me766301":"Mohamed Zakaria (ON)","me857667":"Mohamed Zakaria (ON)","me704271":"Mohamed Zakaria (ON)","me488801":"Mohamed Zakaria (ON)","me156207":"Mohamed Zakaria (ON)","me209204":"Mohamed Zakaria (ON)","me513976":"Mohamed Zakaria (ON)","me665075":"Mohamed Zakaria (ON)","me356748":"Mohamed Zakaria (ON)","me580108":"Mohamed Zakaria (ON)","me284608":"Youssef Reda (ON)","me564403":"Youssef Reda (ON)","me406035":"Youssef Reda (ON)","me634858":"Youssef Reda (ON)","me830239":"Youssef Reda (ON)","me587476":"Youssef Reda (ON)","me698944":"Youssef Reda (ON)","me915842":"Youssef Reda (ON)","me377647":"Youssef Reda (ON)","me526137":"Youssef Reda (ON)","me948101":"Youssef Reda (ON)","me956308":"Youssef Reda (ON)","me609139":"Youssef Reda (ON)","me883614":"Mahmoud Ahmed Salama (ON)","me488521":"Mahmoud Ahmed Salama (ON)","me254598":"Mahmoud Ahmed Salama (ON)","me574304":"Mahmoud Ahmed Salama (ON)","me876494":"Mahmoud Ahmed Salama (ON)","me273053":"Mahmoud Ahmed Salama (ON)","me658751":"Mahmoud Ahmed Salama (ON)","me713374":"Mahmoud Ahmed Salama (ON)","me828374":"Mahmoud Ahmed Salama (ON)","me185927":"Mahmoud Ahmed Salama (ON)","me546133":"Mahmoud Ahmed Salama (ON)","me458595":"Mahmoud Ahmed Salama (ON)","me691276":"Mahmoud Ahmed Salama (ON)","me602118":"Mahmoud Ahmed Salama (ON)","me531861":"Mahmoud Ahmed Salama (ON)","me341488":"Ahmed Mohamed Mansour (ON)","me537673":"Ahmed Mohamed Mansour (ON)","me115452":"Ahmed Mohamed Mansour (ON)","me203410":"Ahmed Mohamed Mansour (ON)","me942178":"Ahmed Mohamed Mansour (ON)","me696785":"Ahmed Mohamed Mansour (ON)","me804806":"Ahmed Mohamed Mansour (ON)","me863734":"Ahmed Mohamed Mansour (ON)","me984629":"Ahmed Mohamed Mansour (ON)","me298421":"Ahmed Mohamed Mansour (ON)","me516957":"Ahmed Mohamed Mansour (ON)","me282312":"Ahmed Mohamed Mansour (ON)","me807720":"Ahmed Mohamed Mansour (ON)","me667855":"Ahmed Mohamed Mansour (ON)","me602712":"Ahmed Mohamed Mansour (ON)","me198035":"Eyad Mohamed (ON)","me886683":"Eyad Mohamed (ON)","me704605":"Eyad Mohamed (ON)","me308744":"Eyad Mohamed (ON)","me746673":"Eyad Mohamed (ON)","me151591":"Eyad Mohamed (ON)","me700211":"Eyad Mohamed (ON)","me903841":"Eyad Mohamed (ON)","me886972":"Eyad Mohamed (ON)","me284183":"Eyad Mohamed (ON)","me632344":"Eyad Mohamed (ON)","me282544":"Eyad Mohamed (ON)","me499073":"Eyad Mohamed (ON)","me211294":"Eyad Mohamed (ON)","me219027":"Eyad Mohamed (ON)","me141639":"Ahmed Sobhy (ON)","me462188":"Ahmed Sobhy (ON)","me201431":"Ahmed Sobhy (ON)","me937626":"Ahmed Sobhy (ON)","me957483":"Ahmed Sobhy (ON)","me864131":"Ahmed Sobhy (ON)","me392398":"Ahmed Sobhy (ON)","me674467":"Ahmed Sobhy (ON)","me367072":"Ahmed Sobhy (ON)","me195882":"Ahmed Sobhy (ON)","me336891":"Ahmed Sobhy (ON)","me404000":"Ahmed Sobhy (ON)","me860775":"Ahmed Sobhy (ON)","me168335":"Ahmed Sobhy (ON)","me151238":"Ahmed Sobhy (ON)","me244541":"Mostafa Mahmoud Mohamed (ON)","me643609":"Mostafa Mahmoud Mohamed (ON)","me302798":"Mostafa Mahmoud Mohamed (ON)","me257791":"Mostafa Mahmoud Mohamed (ON)","me590590":"Mostafa Mahmoud Mohamed (ON)","me459927":"Mostafa Mahmoud Mohamed (ON)","me167298":"Mostafa Mahmoud Mohamed (ON)","me566612":"Mostafa Mahmoud Mohamed (ON)","me435428":"Mostafa Mahmoud Mohamed (ON)","me152160":"Mostafa Mahmoud Mohamed (ON)","me644191":"Mostafa Mahmoud Mohamed (ON)","me792609":"Mostafa Mahmoud Mohamed (ON)","me595457":"Mostafa Mahmoud Mohamed (ON)","me780006":"Mostafa Mahmoud Mohamed (ON)","me937461":"Mostafa Mahmoud Mohamed (ON)","me409560":"Yehia Ayman (ON)","me759094":"Yehia Ayman (ON)","me508008":"Yehia Ayman (ON)","me189236":"Yehia Ayman (ON)","me491743":"Yehia Ayman (ON)","me790295":"Yehia Ayman (ON)","me520989":"Yehia Ayman (ON)","me984293":"Yehia Ayman (ON)","me955619":"Yehia Ayman (ON)","me300976":"Yehia Ayman (ON)","me951717":"Mahmoud Khaled Hussien (ON)","me694259":"Mahmoud Khaled Hussien (ON)","me157604":"Mahmoud Khaled Hussien (ON)","me302612":"Mahmoud Khaled Hussien (ON)","me120844":"Mahmoud Khaled Hussien (ON)","me778856":"Mahmoud Khaled Hussien (ON)","me536431":"Mahmoud Khaled Hussien (ON)","me274103":"Mahmoud Khaled Hussien (ON)","me538873":"Mahmoud Khaled Hussien (ON)","me399099":"Mahmoud Khaled Hussien (ON)","me293329":"Eslam Ashraf (ON)","me470574":"Eslam Ashraf (ON)","me635519":"Eslam Ashraf (ON)","me817922":"Eslam Ashraf (ON)","me126658":"Eslam Ashraf (ON)","me873355":"Eslam Ashraf (ON)","me573286":"Eslam Ashraf (ON)","me955766":"Eslam Ashraf (ON)","me800048":"Eslam Ashraf (ON)","me551370":"Eslam Ashraf (ON)","me175393":"Eslam Ashraf (ON)","me552123":"Eslam Ashraf (ON)","me888931":"Eslam Ashraf (ON)","me805880":"Eslam Ashraf (ON)","me338775":"Eslam Ashraf (ON)","me739820":"Amr Wael Sayed (ON)","me220632":"Amr Wael Sayed (ON)","me278441":"Amr Wael Sayed (ON)","me536774":"Amr Wael Sayed (ON)","me871011":"Amr Wael Sayed (ON)","me924577":"Amr Wael Sayed (ON)","me887964":"Amr Wael Sayed (ON)","me396481":"Amr Wael Sayed (ON)","me122461":"Amr Wael Sayed (ON)","me950527":"Amr Wael Sayed (ON)","me977169":"Amr Wael Sayed (ON)","me323610":"Amr Wael Sayed (ON)","me621292":"Amr Wael Sayed (ON)","me706982":"Amr Wael Sayed (ON)","me580869":"Amr Wael Sayed (ON)","me196787":"Mohamed Hafez (ON)","me254325":"Mohamed Hafez (ON)","me112324":"Mohamed Hafez (ON)","me547281":"Mohamed Hafez (ON)","me566300":"Mohamed Hafez (ON)","me913400":"Mohamed Hafez (ON)","me897013":"Mohamed Hafez (ON)","me983542":"Mohamed Hafez (ON)","me176948":"Mohamed Hafez (ON)","me117027":"Ahmed Nagia (ON)","me874768":"Ahmed Nagia (ON)","me568738":"Ahmed Nagia (ON)","me696298":"Ahmed Nagia (ON)","me158221":"Ahmed Nagia (ON)","me670757":"Ahmed Nagia (ON)","me585963":"Ahmed Nagia (ON)","me998315":"Ahmed Nagia (ON)","me417969":"Yousef Saad (ON)","me727144":"Yousef Saad (ON)","me534881":"Yousef Saad (ON)","me606755":"Yousef Saad (ON)","me493649":"Yousef Saad (ON)","me651000":"Yousef Saad (ON)","me581093":"Yousef Saad (ON)","me993569":"Yousef Saad (ON)","me561756":"Yousef Saad (ON)","me430226":"Yousef Fathy (ON)","me437136":"Yousef Fathy (ON)","me847066":"Yousef Fathy (ON)","me201805":"Yousef Fathy (ON)","me236265":"Mohamed Waleed Kotp (N)","me468067":"Mohamed Waleed Kotp (N)","me500944":"Mohamed Waleed Kotp (N)","me377056":"Mohamed Waleed Kotp (N)","me860203":"Mohamed Waleed Kotp (N)","me983045":"Mohamed Waleed Kotp (N)","me557362":"Mohamed Waleed Kotp (N)","me213848":"Mohamed Waleed Kotp (N)","me803892":"Mohamed Waleed Kotp (N)","me523203":"Mohamed Waleed Kotp (N)","me761868":"Mohamed Waleed Kotp (N)","me395812":"Mohamed Waleed Kotp (N)","me305418":"Mohamed Waleed Kotp (N)","me722592":"Mohamed Waleed Kotp (N)","me500995":"Mohamed Waleed Kotp (N)","me300091":"Mohamed Waleed Kotp (N)","me928676":"Ibrahim Mohamed Ibrahim (N)","me855147":"Ibrahim Mohamed Ibrahim (N)","me575971":"Ibrahim Mohamed Ibrahim (N)","me433693":"Ibrahim Mohamed Ibrahim (N)","me333441":"Ibrahim Mohamed Ibrahim (N)","me594088":"Ibrahim Mohamed Ibrahim (N)","me850117":"Ibrahim Mohamed Ibrahim (N)","me572885":"Ibrahim Mohamed Ibrahim (N)","me556222":"Ibrahim Mohamed Ibrahim (N)","me320817":"Ibrahim Mohamed Ibrahim (N)","me684411":"Ibrahim Mohamed Ibrahim (N)","me476827":"Ibrahim Mohamed Ibrahim (N)","me853578":"Ibrahim Mohamed Ibrahim (N)","me728286":"Ibrahim Mohamed Ibrahim (N)","me278532":"Ibrahim Mohamed Ibrahim (N)","me472371":"Ibrahim Mohamed Ibrahim (N)","me654014":"Mahmoud Nabil Rashed Ibrahiem (N)","me475828":"Mahmoud Nabil Rashed Ibrahiem (N)","me547568":"Mahmoud Nabil Rashed Ibrahiem (N)","me518901":"Mahmoud Nabil Rashed Ibrahiem (N)","me557875":"Mahmoud Nabil Rashed Ibrahiem (N)","me163123":"Mahmoud Nabil Rashed Ibrahiem (N)","me549183":"Mahmoud Nabil Rashed Ibrahiem (N)","me160132":"Mahmoud Nabil Rashed Ibrahiem (N)","me293091":"Mahmoud Nabil Rashed Ibrahiem (N)","me344024":"Mahmoud Nabil Rashed Ibrahiem (N)","me367084":"Mahmoud Nabil Rashed Ibrahiem (N)","me780323":"Mahmoud Nabil Rashed Ibrahiem (N)","me883876":"Mahmoud Nabil Rashed Ibrahiem (N)","me134148":"Mahmoud Nabil Rashed Ibrahiem (N)","me543115":"Mahmoud Nabil Rashed Ibrahiem (N)","me877155":"Mahmoud Nabil Rashed Ibrahiem (N)","me723807":"Abdelrahman Tarek Abdo (N)","me606183":"Abdelrahman Tarek Abdo (N)","me552999":"Abdelrahman Tarek Abdo (N)","me775991":"Abdelrahman Tarek Abdo (N)","me423687":"Abdelrahman Tarek Abdo (N)","me240746":"Abdelrahman Tarek Abdo (N)","me403203":"Abdelrahman Tarek Abdo (N)","me293722":"Abdelrahman Tarek Abdo (N)","me768082":"Abdelrahman Tarek Abdo (N)","me860212":"Abdelrahman Tarek Abdo (N)","me611310":"Abdelrahman Tarek Abdo (N)","me450596":"Abdelrahman Tarek Abdo (N)","me901913":"Abdelrahman Tarek Abdo (N)","me272197":"Abdelrahman Tarek Abdo (N)","me136390":"Abdelrahman Tarek Abdo (N)","me331288":"Abdelrahman Tarek Abdo (N)","me403741":"Osama Ashraf Ismail (N)","me194277":"Osama Ashraf Ismail (N)","me212517":"Osama Ashraf Ismail (N)","me729890":"Osama Ashraf Ismail (N)","me631351":"Osama Ashraf Ismail (N)","me145225":"Osama Ashraf Ismail (N)","me156585":"Osama Ashraf Ismail (N)","me251063":"Osama Ashraf Ismail (N)","me916701":"Osama Ashraf Ismail (N)","me705587":"Osama Ashraf Ismail (N)","me249008":"Osama Ashraf Ismail (N)","me863493":"Osama Ashraf Ismail (N)","me481467":"Osama Ashraf Ismail (N)","me853748":"Osama Ashraf Ismail (N)","me380568":"Osama Ashraf Ismail (N)","me948771":"Osama Ashraf Ismail (N)","me950233":"Yousef Ramdan (N)","me386989":"Yousef Ramdan (N)","me112596":"Yousef Ramdan (N)","me361777":"Yousef Ramdan (N)","me535203":"Yousef Ramdan (N)","me195049":"Yousef Ramdan (N)","me580595":"Yousef Ramdan (N)","me142400":"Yousef Ramdan (N)","me689416":"Yousef Ramdan (N)","me419477":"Yousef Ramdan (N)","me188944":"Yousef Ramdan (N)","me256406":"Yousef Ramdan (N)","me144872":"Yousef Ramdan (N)","me875315":"Yousef Ramdan (N)","me787504":"Ahmed Ashraf (N)","me277400":"Ahmed Ashraf (N)","me995565":"Ahmed Ashraf (N)","me964305":"Ahmed Ashraf (N)","me353534":"Ahmed Ashraf (N)","me140280":"Ahmed Ashraf (N)","me471529":"Ahmed Ashraf (N)","me910739":"Ahmed Ashraf (N)","me904720":"Ahmed Ashraf (N)","me823031":"Ahmed Ashraf (N)","me947650":"Ahmed Ashraf (N)","me964124":"Ahmed Ashraf (N)","me794818":"Ahmed Ashraf (N)","me341272":"Ahmed Ashraf (N)","me216759":"Ahmed Ashraf (N)","me690140":"Ahmed Ashraf (N)","me897551":"Abdelrahman Omar (N)","me151121":"Abdelrahman Omar (N)","me805889":"Abdelrahman Omar (N)","me176630":"Abdelrahman Omar (N)","me919608":"Abdelrahman Omar (N)","me512695":"Abdelrahman Omar (N)","me689732":"Abdelrahman Omar (N)","me384298":"Abdelrahman Omar (N)","me523563":"Abdelrahman Omar (N)","me838312":"Abdelrahman Omar (N)","me907105":"Abdelrahman Omar (N)","me424544":"Abdelrahman Omar (N)","me286716":"Abdelrahman Omar (N)","me408798":"Abdelrahman Omar (N)","me118186":"Abdelrahman Omar (N)","me118153":"Abdelrahman Omar (N)","me801398":"Toqi El Den Mohamed - QTC","me363858":"Toqi El Den Mohamed - QTC","me852017":"Toqi El Den Mohamed - QTC","me127964":"Toqi El Den Mohamed - QTC","me709386":"Toqi El Den Mohamed - QTC","me918242":"Toqi El Den Mohamed - QTC","me481059":"Toqi El Den Mohamed - QTC","me661476":"Toqi El Den Mohamed - QTC","me707442":"Toqi El Den Mohamed - QTC","me655730":"Toqi El Den Mohamed - QTC","me736064":"Toqi El Den Mohamed - QTC","me629259":"Toqi El Den Mohamed - QTC","me567072":"Toqi El Den Mohamed - QTC","me185138":"Toqi El Den Mohamed - QTC","me921569":"Toqi El Den Mohamed - QTC","me531626":"Toqi El Den Mohamed - QTC","me755082":"Mazen Mohamed - QTC","me274109":"Mazen Mohamed - QTC","me974444":"Mazen Mohamed - QTC","me590912":"Mazen Mohamed - QTC","me532861":"Mazen Mohamed - QTC","me173264":"Mazen Mohamed - QTC","me211031":"Mazen Mohamed - QTC","me334340":"Mazen Mohamed - QTC","me888655":"Mazen Mohamed - QTC","me573744":"Mazen Mohamed - QTC","me251536":"Mazen Mohamed - QTC","me947431":"Mazen Mohamed - QTC","me441769":"Mazen Mohamed - QTC","me791799":"Mazen Mohamed - QTC","me218038":"Mazen Mohamed - QTC","me126521":"Mazen Mohamed - QTC","me783356":"Mohamed Ali - QTC","me166408":"Mohamed Ali - QTC","me498908":"Mohamed Ali - QTC","me325358":"Mohamed Ali - QTC","me597620":"Mohamed Ali - QTC","me793820":"Mohamed Ali - QTC","me975378":"Mohamed Ali - QTC","me204788":"Mohamed Ali - QTC","me438641":"Mohamed Ali - QTC","me484183":"Mohamed Ali - QTC","me746198":"Mohamed Ali - QTC","me806369":"Mohamed Ali - QTC","me246565":"Mohamed Ali - QTC","me706919":"Mohamed Ali - QTC","me969409":"Mohamed Ali - QTC","me566268":"Mohamed Ali - QTC","me136477":"Awad Wagdy (N)","me783437":"Awad Wagdy (N)","me413070":"Awad Wagdy (N)","me637085":"Awad Wagdy (N)","me518242":"Awad Wagdy (N)","me848544":"Awad Wagdy (N)","me203937":"Awad Wagdy (N)","me489787":"Awad Wagdy (N)","me387757":"Awad Wagdy (N)","me453456":"Awad Wagdy (N)","me589587":"Awad Wagdy (N)","me710604":"Awad Wagdy (N)","me495658":"Awad Wagdy (N)","me838332":"Awad Wagdy (N)","me879527":"Awad Wagdy (N)","me180916":"Osama Ashraf Ismaiel Mahmoud (N)","me395086":"Osama Ashraf Ismaiel Mahmoud (N)","me321809":"Osama Ashraf Ismaiel Mahmoud (N)","me900078":"Osama Ashraf Ismaiel Mahmoud (N)","me303207":"Osama Ashraf Ismaiel Mahmoud (N)","me654625":"Osama Ashraf Ismaiel Mahmoud (N)","me284145":"Osama Ashraf Ismaiel Mahmoud (N)","me623857":"Osama Ashraf Ismaiel Mahmoud (N)","me896927":"Osama Ashraf Ismaiel Mahmoud (N)","me911034":"Osama Ashraf Ismaiel Mahmoud (N)","me454466":"Osama Ashraf Ismaiel Mahmoud (N)","me123622":"Osama Ashraf Ismaiel Mahmoud (N)","me953027":"Osama Ashraf Ismaiel Mahmoud (N)","me595310":"Osama Ashraf Ismaiel Mahmoud (N)","me530701":"Osama Ashraf Ismaiel Mahmoud (N)","me459164":"-","me887446":"-","me223085":"-","me817556":"-","me171603":"-","me878083":"-","me860717":"-","me748141":"-","me973998":"-","me760824":"-","me884593":"-","me556634":"-","me356563":"-","me253977":"-","me254291":"-","me243551":"Mazen Mohamed Mahmoud (N)","me276239":"Mazen Mohamed Mahmoud (N)","me787032":"Mazen Mohamed Mahmoud (N)","me737642":"Mazen Mohamed Mahmoud (N)","me851425":"Mazen Mohamed Mahmoud (N)","me590088":"Mazen Mohamed Mahmoud (N)","me831781":"Mazen Mohamed Mahmoud (N)","me928850":"Mazen Mohamed Mahmoud (N)","me351793":"Mazen Mohamed Mahmoud (N)","me721126":"Mazen Mohamed Mahmoud (N)","me543340":"Mazen Mohamed Mahmoud (N)","me636936":"Mazen Mohamed Mahmoud (N)","me614054":"Mazen Mohamed Mahmoud (N)","me609322":"Mazen Mohamed Mahmoud (N)","me806163":"Mazen Mohamed Mahmoud (N)","me866633":"Mazen Mohamed Mahmoud (N)","me647650":"Radwa Hassan (M)","me641511":"Radwa Hassan (M)","me850909":"Radwa Hassan (M)","me876736":"Radwa Hassan (M)","me701903":"Radwa Hassan (M)","me228771":"Radwa Hassan (M)","me767634":"Radwa Hassan (M)","me575126":"Radwa Hassan (M)","me414569":"Radwa Hassan (M)","me288970":"Radwa Hassan (M)","me198966":"Radwa Hassan (M)","me773313":"Radwa Hassan (M)","me696959":"Radwa Hassan (M)","me657812":"Radwa Hassan (M)","me178081":"Omnia Mohamed (M)","me433138":"Omnia Mohamed (M)","me175445":"Omnia Mohamed (M)","me979127":"Omnia Mohamed (M)","me459402":"Omnia Mohamed (M)","me321564":"Omnia Mohamed (M)","me554999":"Omnia Mohamed (M)","me829700":"Omnia Mohamed (M)","me334604":"Omnia Mohamed (M)","me942481":"Omnia Mohamed (M)","me303122":"Omnia Mohamed (M)","me407453":"Omnia Mohamed (M)","me920859":"Omnia Mohamed (M)","me124720":"Omnia Mohamed (M)","me708348":"Hagar Atef (M)","me941525":"Hagar Atef (M)","me718327":"Hagar Atef (M)","me344177":"Hagar Atef (M)","me291172":"Hagar Atef (M)","me367964":"Hagar Atef (M)","me637487":"Hagar Atef (M)","me590971":"Hagar Atef (M)","me463232":"Hagar Atef (M)","me762476":"Hagar Atef (M)","me976039":"Hagar Atef (M)","me141498":"Hagar Atef (M)","me949434":"Hagar Atef (M)","me425424":"Hagar Atef (M)","me133049":"Hagar Fawzy (M)","me113233":"Hagar Fawzy (M)","me183153":"Hagar Fawzy (M)","me338624":"Hagar Fawzy (M)","me579488":"Hagar Fawzy (M)","me324512":"Hagar Fawzy (M)","me497871":"Hagar Fawzy (M)","me738480":"Hagar Fawzy (M)","me199135":"Hagar Fawzy (M)","me638186":"Hagar Fawzy (M)","me315905":"Hagar Fawzy (M)","me188995":"Hagar Fawzy (M)","me826874":"Hagar Fawzy (M)","me261005":"Hagar Fawzy (M)","me863531":"Ashiry (M)","me306816":"Ashiry (M)","me900849":"Ashiry (M)","me551549":"Ashiry (M)","me703458":"Ashiry (M)","me710653":"Ashiry (M)","me135538":"Ashiry (M)","me765768":"Ashiry (M)","me107540":"Ashiry (M)","me773178":"Ashiry (M)","me975818":"Ashiry (M)","me976849":"Ashiry (M)","me174474":"Ashiry (M)","me465135":"Ashiry (M)","me919706":"Roqia Wael (M)","me736859":"Roqia Wael (M)","me250947":"Roqia Wael (M)","me917634":"Roqia Wael (M)","me340276":"Roqia Wael (M)","me323931":"Roqia Wael (M)","me925751":"Roqia Wael (M)","me438769":"Roqia Wael (M)","me886900":"Roqia Wael (M)","me151157":"Roqia Wael (M)","me342939":"Roqia Wael (M)","me153195":"Roqia Wael (M)","me558249":"Roqia Wael (M)","me157005":"Kirollos Ibrahem (M)","me697348":"Kirollos Ibrahem (M)","me598184":"Kirollos Ibrahem (M)","me734168":"Kirollos Ibrahem (M)","me670010":"Kirollos Ibrahem (M)","me146066":"Kirollos Ibrahem (M)","me826282":"Kirollos Ibrahem (M)","me402231":"Kirollos Ibrahem (M)","me537215":"Kirollos Ibrahem (M)","me650313":"Kirollos Ibrahem (M)","me326502":"Kirollos Ibrahem (M)","me199591":"Kirollos Ibrahem (M)","me769213":"Kirollos Ibrahem (M)","me461849":"Kirollos Ibrahem (M)","me656780":"Kirollos Ibrahem (M)","me261312":"Mayada Adel (M)","me126612":"Mayada Adel (M)","me307741":"Mayada Adel (M)","me839165":"Mayada Adel (M)","me704003":"Mayada Adel (M)","me831339":"Mayada Adel (M)","me334761":"Mayada Adel (M)","me775369":"Mayada Adel (M)","me464491":"Mayada Adel (M)","me705942":"Mayada Adel (M)","me351445":"Mayada Adel (M)","me764170":"Mayada Adel (M)","me672413":"Mayada Adel (M)","me523282":"Mayada Adel (M)","me714650":"Mayada Adel (M)","me133162":"Mayada Adel (M)","me246888":"Nadeen Mohey (M)","me653432":"Nadeen Mohey (M)","me376859":"Nadeen Mohey (M)","me113382":"Nadeen Mohey (M)","me919213":"Nadeen Mohey (M)","me706688":"Nadeen Mohey (M)","me526273":"Nadeen Mohey (M)","me200506":"Nadeen Mohey (M)","me788576":"Nadeen Mohey (M)","me661973":"Nadeen Mohey (M)","me543839":"Nadeen Mohey (M)","me125599":"Nadeen Mohey (M)","me413492":"Nadeen Mohey (M)","me734934":"Nadeen Mohey (M)","me991143":"Nadeen Mohey (M)","me340062":"Nadeen Mohey (M)","me127759":"Wafaa Fathy (M)","me569369":"Wafaa Fathy (M)","me416727":"Wafaa Fathy (M)","me137114":"Wafaa Fathy (M)","me625579":"Wafaa Fathy (M)","me501372":"Wafaa Fathy (M)","me873996":"Wafaa Fathy (M)","me144070":"Wafaa Fathy (M)","me170878":"Wafaa Fathy (M)","me157151":"Wafaa Fathy (M)","me612281":"Wafaa Fathy (M)","me399966":"Wafaa Fathy (M)","me538513":"Wafaa Fathy (M)","me927931":"Wafaa Fathy (M)","me721637":"Wafaa Fathy (M)","me997979":"Wafaa Fathy (M)","me139354":"Hossam Hassan (M)","me317203":"Hossam Hassan (M)","me321787":"Hossam Hassan (M)","me890852":"Hossam Hassan (M)","me176218":"Hossam Hassan (M)","me490831":"Hossam Hassan (M)","me893638":"Hossam Hassan (M)","me354640":"Hossam Hassan (M)","me584267":"Hossam Hassan (M)","me532712":"Hossam Hassan (M)","me844326":"Hossam Hassan (M)","me550862":"Hossam Hassan (M)","me136026":"Hossam Hassan (M)","me420696":"Hossam Hassan (M)","me479483":"Hossam Hassan (M)","me294263":"Hossam Hassan (M)","me702922":"Asmaa Khaled (M)","me533317":"Asmaa Khaled (M)","me382633":"Asmaa Khaled (M)","me497157":"Asmaa Khaled (M)","me196485":"Asmaa Khaled (M)","me990378":"Asmaa Khaled (M)","me469837":"Asmaa Khaled (M)","me966479":"Asmaa Khaled (M)","me799272":"Asmaa Khaled (M)","me123223":"Asmaa Khaled (M)","me784655":"Asmaa Khaled (M)","me437884":"Asmaa Khaled (M)","me114969":"Asmaa Khaled (M)","me437406":"Asmaa Khaled (M)","me996983":"Asmaa Khaled (M)","me272168":"Asmaa Khaled (M)","me322238":"Amr Salah (M)","me982269":"Amr Salah (M)","me905989":"Amr Salah (M)","me177552":"Amr Salah (M)","me261216":"Amr Salah (M)","me727726":"Amr Salah (M)","me507161":"Amr Salah (M)","me760088":"Amr Salah (M)","me105526":"Amr Salah (M)","me838792":"Amr Salah (M)","me366175":"Amr Salah (M)","me131912":"Amr Salah (M)","me862680":"Amr Salah (M)","me465249":"Amr Salah (M)","me383825":"Amr Salah (M)","me721544":"Nesma Mustafa (M)","me464756":"Nesma Mustafa (M)","me819691":"Nesma Mustafa (M)","me214731":"Nesma Mustafa (M)","me726426":"Nesma Mustafa (M)","me392473":"Nesma Mustafa (M)","me181152":"Nesma Mustafa (M)","me884641":"Nesma Mustafa (M)","me584456":"Nesma Mustafa (M)","me834698":"Nesma Mustafa (M)","me268973":"Nesma Mustafa (M)","me325383":"Nesma Mustafa (M)","me351838":"Nesma Mustafa (M)","me683796":"Nesma Mustafa (M)","me437666":"Sara Atef (M)","me136987":"Sara Atef (M)","me141514":"Sara Atef (M)","me318177":"Sara Atef (M)","me271082":"Sara Atef (M)","me996385":"Sara Atef (M)","me647724":"Sara Atef (M)","me178690":"Sara Atef (M)","me288092":"Sara Atef (M)","me170072":"Sara Atef (M)","me667408":"Sara Atef (M)","me617218":"Sara Atef (M)","me419489":"Sara Atef (M)","me756187":"Sara Atef (M)","me617513":"Sara Atef (M)","me784047":"Sara Atef (M)","me870524":"Mira Samir (M)","me912904":"Mira Samir (M)","me997373":"Mira Samir (M)","me441815":"Mira Samir (M)","me253175":"Mira Samir (M)","me182253":"Mira Samir (M)","me856212":"Mira Samir (M)","me658887":"Eman Gamal (M)","me707566":"Eman Gamal (M)","me185969":"Eman Gamal (M)","me696567":"Eman Gamal (M)","me784770":"Eman Gamal (M)","me488445":"Eman Gamal (M)","me231292":"Eman Gamal (M)","me746470":"Eman Gamal (M)","me312034":"Eman Gamal (M)","me612643":"Eman Gamal (M)","me776121":"Shimaa nasser (M)","me866327":"Shimaa nasser (M)","me256655":"Shimaa nasser (M)","me956473":"Shimaa nasser (M)","me679723":"Shimaa nasser (M)","me798435":"Shimaa nasser (M)","me133640":"Shimaa nasser (M)","me714173":"Shimaa nasser (M)","me468621":"Shimaa nasser (M)","me429369":"Shimaa nasser (M)","me955934":"Shimaa nasser (M)","me269586":"Shimaa nasser (M)","me490757":"Shimaa nasser (M)","me478021":"Shimaa nasser (M)","me598805":"Shimaa nasser (M)","me165330":"Shimaa nasser (M)","me847766":"Shimaa nasser (M)","me244583":"Eslam Ali (M)","me789284":"Eslam Ali (M)","me333121":"Eslam Ali (M)","me449912":"Eslam Ali (M)","me403437":"Eslam Ali (M)","me438907":"Eslam Ali (M)","me623310":"Eslam Ali (M)","me134492":"Eslam Ali (M)","me371456":"Mira Samir (M)","me245030":"Mira Samir (M)","me400915":"Mira Samir (M)","me719999":"Mira Samir (M)","me800534":"Mira Samir (M)","me656705":"Mira Samir (M)","me496026":"Mira Samir (M)","me149279":"Ahmed Adel (M)","me466221":"Ahmed Adel (M)","me455576":"Ahmed Adel (M)","me199824":"Ahmed Adel (M)","me146161":"Ahmed Adel (M)","me774740":"Ahmed Adel (M)","me641145":"Ahmed Adel (M)","me661944":"Ahmed Adel (M)","me919961":"Ahmed Adel (M)","me576426":"Ahmed Adel (M)","me894591":"Ahmed Adel (M)","me229615":"Ahmed Adel (M)","me754434":"Ahmed Adel (M)","me301480":"Ahmed Adel (M)","me122988":"Ahmed Adel (M)","me914528":"Ahmed Adel (M)","me972587":"Eslam Ali (M)","me858667":"Eslam Ali (M)","me644969":"Eslam Ali (M)"};
// built-in copy of the Teams tab — used ONLY when the live Teams tab can't be read (so Unmatched tasks still land on the right shift)
const TEAMS_SNAPSHOT={"me936317":"Overnight","me708281":"Overnight","me585027":"Overnight","me302652":"Overnight","me584500":"Overnight","me938197":"Overnight","me121993":"Overnight","me281142":"Overnight","me408308":"Overnight","me692665":"Overnight","me635877":"Overnight","me153386":"Overnight","me569672":"Overnight","me822230":"Overnight","me622777":"Overnight","me409105":"Overnight","me254089":"Overnight","me991360":"Overnight","me583427":"Overnight","me549341":"Overnight","me343815":"Overnight","me280574":"Overnight","me990107":"Overnight","me230524":"Overnight","me190984":"Overnight","me490776":"Overnight","me179287":"Overnight","me807922":"Overnight","me245898":"Overnight","me744279":"Overnight","me495336":"Overnight","me494032":"Overnight","me414850":"Overnight","me859876":"Overnight","me149900":"Overnight","me685792":"Overnight","me401135":"Overnight","me768010":"Overnight","me469298":"Overnight","me709791":"Overnight","me757302":"Overnight","me400778":"Overnight","me530748":"Overnight","me234966":"Overnight","me458731":"Overnight","me843428":"Overnight","me278723":"Overnight","me523604":"Overnight","me448449":"Overnight","me847778":"Overnight","me522942":"Overnight","me482338":"Overnight","me895784":"Overnight","me146187":"Overnight","me915602":"Overnight","me919015":"Overnight","me950801":"Overnight","me377370":"Overnight","me252244":"Overnight","me875260":"Overnight","me854524":"Overnight","me982286":"Overnight","me669130":"Overnight","me514361":"Overnight","me348675":"Overnight","me987183":"Overnight","me367140":"Overnight","me685290":"Overnight","me885782":"Overnight","me131049":"Overnight","me580262":"Overnight","me982846":"Overnight","me908171":"Overnight","me938389":"Overnight","me860670":"Overnight","me766301":"Overnight","me857667":"Overnight","me704271":"Overnight","me488801":"Overnight","me156207":"Overnight","me209204":"Overnight","me513976":"Overnight","me665075":"Overnight","me356748":"Overnight","me580108":"Overnight","me284608":"Overnight","me564403":"Overnight","me406035":"Overnight","me634858":"Overnight","me830239":"Overnight","me587476":"Overnight","me698944":"Overnight","me915842":"Overnight","me377647":"Overnight","me526137":"Overnight","me948101":"Overnight","me956308":"Overnight","me609139":"Overnight","me883614":"Overnight","me488521":"Overnight","me254598":"Overnight","me574304":"Overnight","me876494":"Overnight","me273053":"Overnight","me658751":"Overnight","me713374":"Overnight","me828374":"Overnight","me185927":"Overnight","me546133":"Overnight","me458595":"Overnight","me691276":"Overnight","me602118":"Overnight","me531861":"Overnight","me341488":"Overnight","me537673":"Overnight","me115452":"Overnight","me203410":"Overnight","me942178":"Overnight","me696785":"Overnight","me804806":"Overnight","me863734":"Overnight","me984629":"Overnight","me298421":"Overnight","me516957":"Overnight","me282312":"Overnight","me807720":"Overnight","me667855":"Overnight","me602712":"Overnight","me198035":"Overnight","me886683":"Overnight","me704605":"Overnight","me308744":"Overnight","me746673":"Overnight","me151591":"Overnight","me700211":"Overnight","me903841":"Overnight","me886972":"Overnight","me284183":"Overnight","me632344":"Overnight","me282544":"Overnight","me499073":"Overnight","me211294":"Overnight","me219027":"Overnight","me141639":"Overnight","me462188":"Overnight","me201431":"Overnight","me937626":"Overnight","me957483":"Overnight","me864131":"Overnight","me392398":"Overnight","me674467":"Overnight","me367072":"Overnight","me195882":"Overnight","me336891":"Overnight","me404000":"Overnight","me860775":"Overnight","me168335":"Overnight","me151238":"Overnight","me244541":"Overnight","me643609":"Overnight","me302798":"Overnight","me257791":"Overnight","me590590":"Overnight","me459927":"Overnight","me167298":"Overnight","me566612":"Overnight","me435428":"Overnight","me152160":"Overnight","me644191":"Overnight","me792609":"Overnight","me595457":"Overnight","me780006":"Overnight","me937461":"Overnight","me409560":"Overnight","me759094":"Overnight","me508008":"Overnight","me189236":"Overnight","me491743":"Overnight","me790295":"Overnight","me520989":"Overnight","me984293":"Overnight","me955619":"Overnight","me300976":"Overnight","me951717":"Overnight","me694259":"Overnight","me157604":"Overnight","me302612":"Overnight","me120844":"Overnight","me778856":"Overnight","me536431":"Overnight","me274103":"Overnight","me538873":"Overnight","me399099":"Overnight","me293329":"Overnight","me470574":"Overnight","me635519":"Overnight","me817922":"Overnight","me126658":"Overnight","me873355":"Overnight","me573286":"Overnight","me955766":"Overnight","me800048":"Overnight","me551370":"Overnight","me175393":"Overnight","me552123":"Overnight","me888931":"Overnight","me805880":"Overnight","me338775":"Overnight","me739820":"Overnight","me220632":"Overnight","me278441":"Overnight","me536774":"Overnight","me871011":"Overnight","me924577":"Overnight","me887964":"Overnight","me396481":"Overnight","me122461":"Overnight","me950527":"Overnight","me977169":"Overnight","me323610":"Overnight","me621292":"Overnight","me706982":"Overnight","me580869":"Overnight","me196787":"Overnight","me254325":"Overnight","me112324":"Overnight","me547281":"Overnight","me566300":"Overnight","me913400":"Overnight","me897013":"Overnight","me983542":"Overnight","me176948":"Overnight","me117027":"Overnight","me874768":"Overnight","me568738":"Overnight","me696298":"Overnight","me158221":"Overnight","me670757":"Overnight","me585963":"Overnight","me998315":"Overnight","me417969":"Overnight","me727144":"Overnight","me534881":"Overnight","me606755":"Overnight","me493649":"Overnight","me651000":"Overnight","me581093":"Overnight","me993569":"Overnight","me561756":"Overnight","me430226":"Overnight","me437136":"Overnight","me847066":"Overnight","me201805":"Overnight","me236265":"Night","me468067":"Night","me500944":"Night","me377056":"Night","me860203":"Night","me983045":"Night","me557362":"Night","me213848":"Night","me803892":"Night","me523203":"Night","me761868":"Night","me395812":"Night","me305418":"Night","me722592":"Night","me500995":"Night","me300091":"Night","me928676":"Night","me855147":"Night","me575971":"Night","me433693":"Night","me333441":"Night","me594088":"Night","me850117":"Night","me572885":"Night","me556222":"Night","me320817":"Night","me684411":"Night","me476827":"Night","me853578":"Night","me728286":"Night","me278532":"Night","me472371":"Night","me654014":"Night","me475828":"Night","me547568":"Night","me518901":"Night","me557875":"Night","me163123":"Night","me549183":"Night","me160132":"Night","me293091":"Night","me344024":"Night","me367084":"Night","me780323":"Night","me883876":"Night","me134148":"Night","me543115":"Night","me877155":"Night","me723807":"Night","me606183":"Night","me552999":"Night","me775991":"Night","me423687":"Night","me240746":"Night","me403203":"Night","me293722":"Night","me768082":"Night","me860212":"Night","me611310":"Night","me450596":"Night","me901913":"Night","me272197":"Night","me136390":"Night","me331288":"Night","me403741":"Night","me194277":"Night","me212517":"Night","me729890":"Night","me631351":"Night","me145225":"Night","me156585":"Night","me251063":"Night","me916701":"Night","me705587":"Night","me249008":"Night","me863493":"Night","me481467":"Night","me853748":"Night","me380568":"Night","me948771":"Night","me950233":"Night","me386989":"Night","me112596":"Night","me361777":"Night","me535203":"Night","me195049":"Night","me580595":"Night","me142400":"Night","me689416":"Night","me419477":"Night","me188944":"Night","me256406":"Night","me144872":"Night","me875315":"Night","me787504":"Night","me277400":"Night","me995565":"Night","me964305":"Night","me353534":"Night","me140280":"Night","me471529":"Night","me910739":"Night","me904720":"Night","me823031":"Night","me947650":"Night","me964124":"Night","me794818":"Night","me341272":"Night","me216759":"Night","me690140":"Night","me897551":"Night","me151121":"Night","me805889":"Night","me176630":"Night","me919608":"Night","me512695":"Night","me689732":"Night","me384298":"Night","me523563":"Night","me838312":"Night","me907105":"Night","me424544":"Night","me286716":"Night","me408798":"Night","me118186":"Night","me118153":"Night","me801398":"Night","me363858":"Night","me852017":"Night","me127964":"Night","me709386":"Night","me918242":"Night","me481059":"Night","me661476":"Night","me707442":"Night","me655730":"Night","me736064":"Night","me629259":"Night","me567072":"Night","me185138":"Night","me921569":"Night","me531626":"Night","me755082":"Night","me274109":"Night","me974444":"Night","me590912":"Night","me532861":"Night","me173264":"Night","me211031":"Night","me334340":"Night","me888655":"Night","me573744":"Night","me251536":"Night","me947431":"Night","me441769":"Night","me791799":"Night","me218038":"Night","me126521":"Night","me783356":"Night","me166408":"Night","me498908":"Night","me325358":"Night","me597620":"Night","me793820":"Night","me975378":"Night","me204788":"Night","me438641":"Night","me484183":"Night","me746198":"Night","me806369":"Night","me246565":"Night","me706919":"Night","me969409":"Night","me566268":"Night","me136477":"Night","me783437":"Night","me413070":"Night","me637085":"Night","me518242":"Night","me848544":"Night","me203937":"Night","me489787":"Night","me387757":"Night","me453456":"Night","me589587":"Night","me710604":"Night","me495658":"Night","me838332":"Night","me879527":"Night","me180916":"Night","me395086":"Night","me321809":"Night","me900078":"Night","me303207":"Night","me654625":"Night","me284145":"Night","me623857":"Night","me896927":"Night","me911034":"Night","me454466":"Night","me123622":"Night","me953027":"Night","me595310":"Night","me530701":"Night","me459164":"Night","me887446":"Night","me223085":"Night","me817556":"Night","me171603":"Night","me878083":"Night","me860717":"Night","me748141":"Night","me973998":"Night","me760824":"Night","me884593":"Night","me556634":"Night","me356563":"Night","me253977":"Night","me254291":"Night","me243551":"Night","me276239":"Night","me787032":"Night","me737642":"Night","me851425":"Night","me590088":"Night","me831781":"Night","me928850":"Night","me351793":"Night","me721126":"Night","me543340":"Night","me636936":"Night","me614054":"Night","me609322":"Night","me806163":"Night","me866633":"Night","me647650":"Morning","me641511":"Morning","me850909":"Morning","me876736":"Morning","me701903":"Morning","me228771":"Morning","me767634":"Morning","me575126":"Morning","me414569":"Morning","me288970":"Morning","me198966":"Morning","me773313":"Morning","me696959":"Morning","me657812":"Morning","me178081":"Morning","me433138":"Morning","me175445":"Morning","me979127":"Morning","me459402":"Morning","me321564":"Morning","me554999":"Morning","me829700":"Morning","me334604":"Morning","me942481":"Morning","me303122":"Morning","me407453":"Morning","me920859":"Morning","me124720":"Morning","me708348":"Morning","me941525":"Morning","me718327":"Morning","me344177":"Morning","me291172":"Morning","me367964":"Morning","me637487":"Morning","me590971":"Morning","me463232":"Morning","me762476":"Morning","me976039":"Morning","me141498":"Morning","me949434":"Morning","me425424":"Morning","me133049":"Morning","me113233":"Morning","me183153":"Morning","me338624":"Morning","me579488":"Morning","me324512":"Morning","me497871":"Morning","me738480":"Morning","me199135":"Morning","me638186":"Morning","me315905":"Morning","me188995":"Morning","me826874":"Morning","me261005":"Morning","me863531":"Morning","me306816":"Morning","me900849":"Morning","me551549":"Morning","me703458":"Morning","me710653":"Morning","me135538":"Morning","me765768":"Morning","me107540":"Morning","me773178":"Morning","me975818":"Morning","me976849":"Morning","me174474":"Morning","me465135":"Morning","me919706":"Morning","me736859":"Morning","me250947":"Morning","me917634":"Morning","me340276":"Morning","me323931":"Morning","me925751":"Morning","me438769":"Morning","me886900":"Morning","me151157":"Morning","me342939":"Morning","me153195":"Morning","me558249":"Morning","me157005":"Morning","me697348":"Morning","me598184":"Morning","me734168":"Morning","me670010":"Morning","me146066":"Morning","me826282":"Morning","me402231":"Morning","me537215":"Morning","me650313":"Morning","me326502":"Morning","me199591":"Morning","me769213":"Morning","me461849":"Morning","me656780":"Morning","me261312":"Morning","me126612":"Morning","me307741":"Morning","me839165":"Morning","me704003":"Morning","me831339":"Morning","me334761":"Morning","me775369":"Morning","me464491":"Morning","me705942":"Morning","me351445":"Morning","me764170":"Morning","me672413":"Morning","me523282":"Morning","me714650":"Morning","me133162":"Morning","me246888":"Morning","me653432":"Morning","me376859":"Morning","me113382":"Morning","me919213":"Morning","me706688":"Morning","me526273":"Morning","me200506":"Morning","me788576":"Morning","me661973":"Morning","me543839":"Morning","me125599":"Morning","me413492":"Morning","me734934":"Morning","me991143":"Morning","me340062":"Morning","me127759":"Morning","me569369":"Morning","me416727":"Morning","me137114":"Morning","me625579":"Morning","me501372":"Morning","me873996":"Morning","me144070":"Morning","me170878":"Morning","me157151":"Morning","me612281":"Morning","me399966":"Morning","me538513":"Morning","me927931":"Morning","me721637":"Morning","me997979":"Morning","me139354":"Morning","me317203":"Morning","me321787":"Morning","me890852":"Morning","me176218":"Morning","me490831":"Morning","me893638":"Morning","me354640":"Morning","me584267":"Morning","me532712":"Morning","me844326":"Morning","me550862":"Morning","me136026":"Morning","me420696":"Morning","me479483":"Morning","me294263":"Morning","me702922":"Morning","me533317":"Morning","me382633":"Morning","me497157":"Morning","me196485":"Morning","me990378":"Morning","me469837":"Morning","me966479":"Morning","me799272":"Morning","me123223":"Morning","me784655":"Morning","me437884":"Morning","me114969":"Morning","me437406":"Morning","me996983":"Morning","me272168":"Morning","me322238":"Morning","me982269":"Morning","me905989":"Morning","me177552":"Morning","me261216":"Morning","me727726":"Morning","me507161":"Morning","me760088":"Morning","me105526":"Morning","me838792":"Morning","me366175":"Morning","me131912":"Morning","me862680":"Morning","me465249":"Morning","me383825":"Morning","me721544":"Morning","me464756":"Morning","me819691":"Morning","me214731":"Morning","me726426":"Morning","me392473":"Morning","me181152":"Morning","me884641":"Morning","me584456":"Morning","me834698":"Morning","me268973":"Morning","me325383":"Morning","me351838":"Morning","me683796":"Morning","me437666":"Morning","me136987":"Morning","me141514":"Morning","me318177":"Morning","me271082":"Morning","me996385":"Morning","me647724":"Morning","me178690":"Morning","me288092":"Morning","me170072":"Morning","me667408":"Morning","me617218":"Morning","me419489":"Morning","me756187":"Morning","me617513":"Morning","me784047":"Morning","me870524":"Morning","me912904":"Morning","me997373":"Morning","me441815":"Morning","me253175":"Morning","me182253":"Morning","me856212":"Morning","me658887":"Morning","me707566":"Morning","me185969":"Morning","me696567":"Morning","me784770":"Morning","me488445":"Morning","me231292":"Morning","me746470":"Morning","me312034":"Morning","me612643":"Morning","me776121":"Morning","me866327":"Morning","me256655":"Morning","me956473":"Morning","me679723":"Morning","me798435":"Morning","me133640":"Morning","me714173":"Morning","me468621":"Morning","me429369":"Morning","me955934":"Morning","me269586":"Morning","me490757":"Morning","me478021":"Morning","me598805":"Morning","me165330":"Morning","me847766":"Morning","me244583":"Morning","me789284":"Morning","me333121":"Morning","me449912":"Morning","me403437":"Morning","me438907":"Morning","me623310":"Morning","me134492":"Morning","me371456":"Morning","me245030":"Morning","me400915":"Morning","me719999":"Morning","me800534":"Morning","me656705":"Morning","me496026":"Morning","me149279":"Morning","me466221":"Morning","me455576":"Morning","me199824":"Morning","me146161":"Morning","me774740":"Morning","me641145":"Morning","me661944":"Morning","me919961":"Morning","me576426":"Morning","me894591":"Morning","me229615":"Morning","me754434":"Morning","me301480":"Morning","me122988":"Morning","me914528":"Morning","me972587":"Morning","me858667":"Morning","me644969":"Morning"};
// turns whatever is written in the TEAMS "Shift" column into one of the 3 groups
function teamsShiftGroup(v){
  const t=String(v||'').trim().toLowerCase();
  if(!t)return null;
  if(SHIFT_GROUP_OF[t])return SHIFT_GROUP_OF[t];
  if(t==='on'||/over\s*-?\s*night|\(on\)|\bon\b/.test(t))return'Overnight';
  if(t==='m'||/morning|\(m\)|\bam\b/.test(t))return'Morning';
  if(t==='n'||/night|\(n\)|\bpm\b/.test(t))return'Night';
  return null;
}
// match on the part before "@" so tiny differences (case, spaces, domain) never break the lookup
function teamsKey(em){return String(em||'').trim().toLowerCase().split('@')[0].replace(/\s+/g,'');}
function loadTeamsMap(){
  if(teamsLoading)return;
  teamsLoading=true;
  try{const raw=localStorage.getItem(TEAMS_CACHE_KEY);if(raw&&!teamsLoaded){teamsMap=JSON.parse(raw)||{};}}catch(e){}
  try{const rawE=localStorage.getItem(TEAMS_EMPTY_CACHE_KEY);if(rawE&&!teamsLoaded){teamsEmptyMap=JSON.parse(rawE)||{};}}catch(e){}
  fetch(TEAMS_GID?`https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=csv&gid=${TEAMS_GID}`:`https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&headers=1&sheet=${encodeURIComponent(TEAMS_SHEET_NAME)}`)
    .then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.text();})
    .then(txt=>{
      const table=parseCSV(txt);
      const hi=table.findIndex(r=>r.some(c=>/yubikey/i.test(String(c||''))));
      if(hi<0)throw new Error('Yubikey column not found in TEAMS');
      const h=table[hi].map(c=>String(c||'').trim().toLowerCase().split(/\s+/).slice(0,2).join(' '));
      const ei=h.findIndex(c=>/yubikey/.test(c));
      const si=h.findIndex(c=>c==='shift'||/^shift\b/.test(c));
      const qi=h.findIndex(c=>/qtc|tl/.test(c)&&c!==h[ei]);
      if(si<0&&qi<0)throw new Error('Shift column not found in TEAMS');
      const map={};const tlMap={};
      // the Teams tab has a 2nd "Yubikey" column block (the Empty ones) — read every email under it
      const emptyMap={};
      const ei2=h.findIndex((c,ix)=>ix>ei&&/yubikey/.test(c));
      if(ei2>=0){for(let i=hi+1;i<table.length;i++){const r=table[i];if(!r)continue;const k2=teamsKey(r[ei2]);if(k2&&String(r[ei2]||'').includes('@'))emptyMap[k2]=1;}}
      for(let i=hi+1;i<table.length;i++){
        const r=table[i];if(!r)continue;
        const k=teamsKey(r[ei]);if(!k)continue;
        let g=si>=0?teamsShiftGroup(r[si]):null;
        if(!g&&qi>=0)g=qtcShiftGroup(r[qi]);
        if(g){map[k]=g;if(qi>=0&&String(r[qi]||'').trim())tlMap[k]=String(r[qi]).trim();}
      }
      teamsDebug='rows='+table.length+' | header='+h.join(' / ')+' | emailCol='+ei+' shiftCol='+si+' | sample='+JSON.stringify((table[hi+1]||[]).slice(0,4));
      // fallback: if the header-based read found nothing, scan every row — any cell with "@" is the flash, any M/N/ON/Morning/Night/Overnight cell (or a "(ON)" tag) is the shift
      if(!Object.keys(map).length){
        table.forEach(r=>{
          if(!r)return;
          const ec=r.find(c=>String(c||'').includes('@'));if(!ec)return;
          let g=null;
          for(const c of r){if(c===ec)continue;g=teamsShiftGroup(c)||qtcShiftGroup(c);if(g)break;}
          if(g)map[teamsKey(ec)]=g;
        });
        teamsDebug+=' | fallback used';
      }
      teamsUsingSnapshot=false;
      const liveCount=Object.keys(map).length;
      // live Teams tab wins wherever it has data; the built-in copy only fills Yubikeys the live read is missing
      if(liveCount<Object.keys(TEAMS_SNAPSHOT).length*0.5){
        Object.keys(TEAMS_SNAPSHOT).forEach(k=>{if(!map[k])map[k]=TEAMS_SNAPSHOT[k];});
        teamsUsingSnapshot=true;
        teamsDebug='live read only found '+liveCount+' Yubikeys | '+teamsDebug;
      }
      Object.keys(TEAMS_TL_SNAPSHOT).forEach(k=>{if(!tlMap[k])tlMap[k]=TEAMS_TL_SNAPSHOT[k];});
      teamsTL=tlMap;
      // Empty block: live read wins; built-in copy only fills in when the live tab gave nothing
      if(!Object.keys(emptyMap).length)Object.keys(TEAMS_EMPTY_SNAPSHOT).forEach(k=>{emptyMap[k]=1;});
      Object.keys(emptyMap).forEach(k=>{delete map[k];});
      teamsEmptyMap=emptyMap;
      try{localStorage.setItem(TEAMS_EMPTY_CACHE_KEY,JSON.stringify(emptyMap));}catch(e){}
      teamsMap=map;teamsLoaded=true;teamsLoading=false;
      showToast(teamsUsingSnapshot?'⚠️ Live Teams tab looks incomplete — filled from built-in copy ('+Object.keys(map).length+' Yubikeys)':'✅ Teams loaded: '+Object.keys(map).length+' Yubikeys');
      try{localStorage.setItem(TEAMS_CACHE_KEY,JSON.stringify(map));}catch(e){}
      if(activeLoc==='__quality__')renderAllSections();
    })
    .catch(e=>{teamsLoading=false;teamsDebug='error: '+e.message;if(!Object.keys(teamsEmptyMap).length)teamsEmptyMap=Object.assign({},TEAMS_EMPTY_SNAPSHOT);if(!Object.keys(teamsMap).length){teamsMap=Object.assign({},TEAMS_SNAPSHOT);teamsTL=Object.assign({},TEAMS_TL_SNAPSHOT);teamsUsingSnapshot=true;teamsLoaded=true;if(activeLoc==='__quality__')renderAllSections();}showToast('⚠️ Could not read live Teams tab ('+e.message+') — using built-in copy');});
}
function computeQualityIdInfo(){
  const emailIdx=sIdx['Yubikey Email'];const nameIdx=sIdx['Labeler Name'];const qtcIdx=hdrs.findIndex(h=>h.toLowerCase()==='qtc name');
  const idIdx=hdrs.findIndex(h=>h.toLowerCase()==='id');
  const idInfo=Object.assign({},archiveIdInfo); // Archive first — current Data Base rows below override it for the same ID
  if(idIdx<0)return idInfo;
  rawRows.forEach(r=>{
    const rid=String(r[idIdx]||'').trim();if(!rid)return;
    const em=emailIdx!==undefined?String(r[emailIdx]||'').trim():'';
    const nm=nameIdx!==undefined?String(r[nameIdx]||'').trim():'';
    const qtc=qtcIdx>=0?String(r[qtcIdx]||'').trim():'';
    const grp=qtcShiftGroup(qtc);
    idInfo[rid]={name:nm||em||rid,email:em,qtc,group:grp};
  });
  return idInfo;
}
// scans every Data Base row for a given Yubikey Email and works out which shift it shows up under most often —
// used to place an Unmatched task (no Actual ID match) on a shift when the email itself is a known, repeated labeler
function computeEmailShiftInfo(){
  const emailIdx=sIdx['Yubikey Email'];const nameIdx=sIdx['Labeler Name'];const qtcIdx=hdrs.findIndex(h=>h.toLowerCase()==='qtc name');
  const info={};
  if(emailIdx===undefined)return info;
  rawRows.forEach(r=>{
    const em=String(r[emailIdx]||'').trim();if(!em)return;
    const ek=em.toLowerCase();
    const nm=nameIdx!==undefined?String(r[nameIdx]||'').trim():'';
    const qtc=qtcIdx>=0?String(r[qtcIdx]||'').trim():'';
    const grp=qtcShiftGroup(qtc);
    if(!info[ek])info[ek]={email:em,counts:{Morning:0,Night:0,Overnight:0},names:{}};
    const e=info[ek];
    if(grp)e.counts[grp]=(e.counts[grp]||0)+1;
    if(nm)e.names[nm]=(e.names[nm]||0)+1;
  });
  Object.values(info).forEach(e=>{
    let bestGrp=null,bestC=0;
    Object.entries(e.counts).forEach(([g,n])=>{if(n>bestC){bestC=n;bestGrp=g;}});
    e.group=bestC>0?bestGrp:null;
    let bestName=null,bestNc=-1;
    Object.entries(e.names).forEach(([n,c])=>{if(c>bestNc){bestNc=c;bestName=n;}});
    e.name=bestName||e.email;
  });
  return info;
}
function renderQualitySection(mc){
  const idInfo=computeQualityIdInfo();
  window._qualityIdInfo=idInfo;
  // for an Unmatched task (Actual ID not found), fall back to whichever shift its Yubikey Email shows up under
  // most often across all of Data Base
  const emailInfo=computeEmailShiftInfo();
  const buckets={Morning:{},Night:{},Overnight:{},Empty:{}};
  window._qExport={rows:[],totShift:[],totWf:null,week:''};   // filled while rendering; used by Export on the Quality tab
  const teamAgg={};let teamSkipped=0;
  // one row per QTC (the "Qtc Name" from Data Base) — the task counts for whoever submitted it, under HIS shift
  function addToTeam(qtc,group,q){
    const norm=String(qtc||'').replace(/\s*\([^)]*\)\s*$/,'').replace(/\s+/g,' ').trim().toLowerCase();
    if(!norm)return false;
    const key=group+'||'+norm;
    if(!teamAgg[key])teamAgg[key]={tl:String(qtc).trim(),group,count:0,sum:{artifacts:0,attribute:0,tvaF1:0,totalAccuracy:0},cnt:{artifacts:0,attribute:0,tvaF1:0,totalAccuracy:0}};
    const t=teamAgg[key];t.count++;
    QUALITY_METRICS.forEach(m=>{const n=qNum(q[m]);if(n!==null){t.sum[m]+=n;t.cnt[m]++;}});
    return true;
  }
  const shiftIds={Morning:[],Night:[],Overnight:[],Empty:[],Unassigned:[]};
  let matched=0,unmatched=0,archiveHits=0;
  const unmatchedList=[];
  function addToBucket(info,q,aid){
    const grp=info.group||'Overnight';
    shiftIds[grp].push(aid);
    const key=info.email||info.name;
    if(!buckets[grp][key]){
      buckets[grp][key]={display:info.name,email:info.email||'',count:0,sum:{artifacts:0,attribute:0,tvaF1:0,totalAccuracy:0},cnt:{artifacts:0,attribute:0,tvaF1:0,totalAccuracy:0}};
    }
    const b=buckets[grp][key];b.count++;
    QUALITY_METRICS.forEach(m=>{const n=qNum(q[m]);if(n!==null){b.sum[m]+=n;b.cnt[m]++;}});
    return grp;
  }
  Object.entries(qualityStore).forEach(([aid,q])=>{
    const info=idInfo[aid];
    if(!info){
      // still no match by Actual ID — try to place it on a shift via the Yubikey Email instead
      const ek=(q.email||'').trim().toLowerCase();
      // the shift comes from where this Yubikey (flash) is listed in the TEAMS sheet — NOT from how often it repeats in Data Base
      const teamGrp=ek?teamsMap[teamsKey(ek)]:null;
      const dbName=ek&&emailInfo[ek]?emailInfo[ek].name:null;
      unmatched++;
      if(teamGrp){
        const byEmail={group:teamGrp,email:q.email,name:dbName||q.email};
        const grp=addToBucket(byEmail,q,aid);
        addToTeam(teamsTL[teamsKey(ek)]||dbName||q.email,teamGrp,q);
        // show the TL/QTC team this Yubikey belongs to in the Teams tab (not the labeler's name); drop the (M)/(N)/(ON) tag since the shift is shown separately
        const tlRaw=String(teamsTL[teamsKey(ek)]||'').trim();
        const teamLabel=(tlRaw&&tlRaw!=='-')?tlRaw.replace(/\s*\((?:ON|M|N)\)\s*$/i,'').trim():'No TL/QTC listed';
        unmatchedList.push({aid,q,resolvedGrp:grp,resolvedName:teamLabel});
      }else if(ek&&teamsEmptyMap[teamsKey(ek)]){
        // this Yubikey is listed under the Empty block in Teams — counted in its own Empty group (not in any shift / team)
        const grp=addToBucket({group:'Empty',email:q.email,name:dbName||q.email},q,aid);
        unmatchedList.push({aid,q,resolvedGrp:grp,resolvedName:'Empty Yubikey'});
      }else{
        unmatchedList.push({aid,q});
        shiftIds.Unassigned.push(aid);
      }
      return;
    }
    matched++;if(info.src==='archive')archiveHits++;
    const grp0=addToBucket(info,q,aid);
    const qtc0=info.qtc||teamsTL[teamsKey(info.email)]||info.name;
    addToTeam(qtc0,grp0,q);
  });
  // work out which week this pulled quality data belongs to, straight from the "Actual Date" column in Export
  const weekCounts={};
  Object.values(qualityStore).forEach(q=>{
    if(q.actualDate){
      const wk=computeQualityWeekLabel(q.actualDate);
      if(wk)weekCounts[wk]=(weekCounts[wk]||0)+1;
    }
  });
  let derivedWeekLbl=null,bestN=-1;
  Object.entries(weekCounts).forEach(([wk,n])=>{if(n>bestN){bestN=n;derivedWeekLbl=wk;}});
  const curWeekLbl=derivedWeekLbl||'— (no Actual Date found yet)';
  const lastImp=qualityLastImport?new Date(qualityLastImport).toLocaleString():'—';
  const toolbar=document.createElement('div');toolbar.className='sec';
  toolbar.innerHTML=`<div class="sec-hd"><span class="sec-t">📥 Import from "Export" tab</span><span class="sec-m">Last import: ${esc(lastImp)}</span></div><div style="padding:12px 16px;display:flex;gap:10px;align-items:center;flex-wrap:wrap"><span class="bdg bdg-info" style="border-color:var(--border);color:var(--primary)">📅 ${esc(curWeekLbl)}</span><button class="btn btn-c" id="qualityRefreshBtn" onclick="fetchQualityData(false)">📥 Import / Refresh Quality</button><button class="btn btn-d" onclick="resetQualityWeek()">🔄 Reset (New Week)</button><span class="ltxt" style="font-size:.6rem">The week shown above is worked out automatically from the "Actual Date" column in Export — no need to set it manually. Old data stays saved even if you clear the Export tab and add new data — hit Reset before pulling a new week's quality.</span></div>`;
  mc.appendChild(toolbar);

  /* ---- Search by ID ---- */
  const searchSec=document.createElement('div');searchSec.className='sec';
  searchSec.innerHTML=`<div class="sec-hd"><span class="sec-t">🔎 Find a task by ID</span></div><div class="ttbar"><input class="srch" id="qualityIdSearch" placeholder="🔍 Type the ID..." oninput="filterQualityById(this.value)"/><span class="rcnt" id="qualityIdCount">—</span></div><div id="qualityIdResult" style="padding:0 14px 14px"></div>`;
  mc.appendChild(searchSec);

  /* ---- Ranked table per shift: sorted by Total Accuracy, medals for top 3, color-coded by accuracy tier ---- */
  [...SHIFT_GROUPS,'Empty'].forEach(grp=>{
    if(grp==='Empty'&&!Object.keys(buckets.Empty).length)return;
    function avgOf(p,m){return p.cnt[m]?p.sum[m]/p.cnt[m]:null;}
    const people=Object.values(buckets[grp]).map(p=>({...p,accAvg:avgOf(p,'totalAccuracy')})).sort((a,b)=>{
      if(a.accAvg===null&&b.accAvg===null)return b.count-a.count;
      if(a.accAvg===null)return 1;if(b.accAvg===null)return -1;
      return b.accAvg-a.accAvg;
    });
    const col=SHIFT_GROUP_COLORS[grp];
    const groupTotalCount=people.reduce((s,p)=>s+p.count,0);
    people.forEach((p,i)=>{window._qExport.rows.push([grp,i+1,p.display,p.email||'',p.count,qPct(avgOf(p,'artifacts')),qPct(avgOf(p,'attribute')),qPct(avgOf(p,'tvaF1')),qPct(p.accAvg)]);});
    let shiftSumT=0,shiftCntT=0;people.forEach(p=>{shiftSumT+=p.sum.totalAccuracy;shiftCntT+=p.cnt.totalAccuracy;});
    const shiftAvgAcc=shiftCntT?shiftSumT/shiftCntT:null;
    const rowsHtml=people.map((p,i)=>{
      const medal=i===0?'🥇':i===1?'🥈':i===2?'🥉':`<span style="color:var(--muted);font-family:var(--mono);font-size:.55rem">#${i+1}</span>`;
      const tier=accTier(p.accAvg);
      return `<tr style="border-bottom:1px solid var(--border-light)">
        <td style="padding:6px 10px;font-size:.62rem;white-space:nowrap">${medal}</td>
        <td style="padding:6px 10px;font-size:.66rem;color:var(--text);font-weight:700;white-space:nowrap;max-width:150px;overflow:hidden;text-overflow:ellipsis">${esc(p.display)}</td>
        <td style="padding:6px 10px;font-size:.58rem;color:var(--text-soft);white-space:nowrap;max-width:150px;overflow:hidden;text-overflow:ellipsis">${p.email?esc(p.email):'—'}</td>
        <td style="padding:6px 10px;text-align:center;font-size:.64rem;font-family:var(--mono);font-weight:700">${p.count}</td>
        <td style="padding:6px 10px;text-align:center;font-size:.62rem;font-family:var(--mono);color:var(--text-soft)">${qFmt(avgOf(p,'artifacts'))}</td>
        <td style="padding:6px 10px;text-align:center;font-size:.62rem;font-family:var(--mono);color:var(--text-soft)">${qFmt(avgOf(p,'attribute'))}</td>
        <td style="padding:6px 10px;text-align:center;font-size:.62rem;font-family:var(--mono);color:var(--text-soft)">${qFmt(avgOf(p,'tvaF1'))}</td>
        <td style="padding:6px 10px;text-align:center"><span style="display:inline-block;padding:3px 10px;border-radius:10px;font-size:.66rem;font-weight:800;font-family:var(--mono);color:${tier.c};background:${tier.bg};border:1.5px solid ${tier.bd}">${qFmt(p.accAvg)}</span></td>
      </tr>`;
    }).join('');
    const sec=document.createElement('div');sec.className='sec';sec.style.borderLeft=`4px solid ${col}`;
    sec.innerHTML=`<div class="sec-hd"><span class="sec-t">${SHIFT_GROUP_ICON[grp]} ${grp==='Empty'?'Empty':grp+' Shift'}</span><span class="sec-m">${people.length} labelers · ${groupTotalCount} tasks · avg ${qFmt(shiftAvgAcc)}</span></div>${people.length?`<div style="overflow-x:auto;max-height:340px;overflow-y:auto"><table style="width:100%;border-collapse:collapse">
      <thead><tr>
        <th style="position:sticky;top:0;background:var(--elevated);font-size:.5rem;padding:7px 10px;text-align:left;border-bottom:1.5px solid var(--border);color:var(--text-soft);font-weight:700">#</th>
        <th style="position:sticky;top:0;background:var(--elevated);font-size:.5rem;padding:7px 10px;text-align:left;border-bottom:1.5px solid var(--border);color:var(--text-soft);font-weight:700">Labeler</th>
        <th style="position:sticky;top:0;background:var(--elevated);font-size:.5rem;padding:7px 10px;text-align:left;border-bottom:1.5px solid var(--border);color:var(--text-soft);font-weight:700">Email</th>
        <th style="position:sticky;top:0;background:var(--elevated);font-size:.5rem;padding:7px 10px;text-align:center;border-bottom:1.5px solid var(--border);color:var(--text-soft);font-weight:700">Tasks</th>
        <th style="position:sticky;top:0;background:var(--elevated);font-size:.5rem;padding:7px 10px;text-align:center;border-bottom:1.5px solid var(--border);color:var(--text-soft);font-weight:700">Artifacts</th>
        <th style="position:sticky;top:0;background:var(--elevated);font-size:.5rem;padding:7px 10px;text-align:center;border-bottom:1.5px solid var(--border);color:var(--text-soft);font-weight:700">Attribute</th>
        <th style="position:sticky;top:0;background:var(--elevated);font-size:.5rem;padding:7px 10px;text-align:center;border-bottom:1.5px solid var(--border);color:var(--text-soft);font-weight:700">TVA F1</th>
        <th style="position:sticky;top:0;background:var(--elevated);font-size:.5rem;padding:7px 10px;text-align:center;border-bottom:1.5px solid var(--border);color:${col};font-weight:800">Total Accuracy</th>
      </tr></thead>
      <tbody>${rowsHtml}</tbody>
    </table></div>`:`<div class="catempty">No quality data for this shift</div>`}`;
    mc.appendChild(sec);
  });

  /* ---- Tasks with no matching ID ---- */
  if(unmatchedList.length){
    const resolvedCount=unmatchedList.filter(u=>u.resolvedGrp).length;
    const umCards=unmatchedList.map(({aid,q,resolvedGrp,resolvedName})=>{
      const resBadge=!resolvedGrp?`<div class="dc-qs"><span class="qtag" style="font-weight:800">❓ ${q.email?'Not found in Teams':'No email'}</span></div>`:resolvedGrp?`<div class="dc-qs"><span class="qtag" style="background:rgba(23,185,120,.13);color:var(--success);border-color:rgba(23,185,120,.4);font-weight:800">${SHIFT_GROUP_ICON[resolvedGrp]} Counted under Team ${esc(resolvedName)} — ${esc(resolvedGrp)}</span></div>`:'';
      return `<div class="dcard" style="cursor:default;border-color:rgba(255,95,126,.5);background:rgba(255,95,126,.07)">
        <div class="dc-top"><span class="dc-pc" style="color:var(--danger)">🆔 ${esc(aid)}</span></div>
        ${q.email?`<div class="dc-meta"><span class="dc-mi">✉️</span><span class="dc-mt">${esc(q.email)}</span></div>`:''}
        <div class="dc-meta"><span class="dc-mi">🧩</span><span class="dc-mt">Artifacts: ${qFmt(qNum(q.artifacts))}</span></div>
        <div class="dc-meta"><span class="dc-mi">🏷️</span><span class="dc-mt">Attribute: ${qFmt(qNum(q.attribute))}</span></div>
        <div class="dc-meta"><span class="dc-mi">📐</span><span class="dc-mt">TVA F1: ${qFmt(qNum(q.tvaF1))}</span></div>
        <div class="dc-qs"><span class="qtag" style="background:rgba(255,95,126,.15);color:var(--danger);border-color:rgba(255,95,126,.4);font-weight:800">🎯 Total: ${qFmt(qNum(q.totalAccuracy))}</span></div>
        ${resBadge}
      </div>`;
    }).join('');
    if(archiveConflicts && archiveConflicts.length > 0){
      const confBox = document.createElement('div');
      confBox.className = 'sec';
      confBox.style.borderLeft = '4px solid var(--warning)';
      confBox.style.background = 'rgba(255,178,56,.05)';
      confBox.innerHTML = '<div class="sec-hd"><span class="sec-t" style="color:var(--warning)">⚠️ Archive Conflicts Detected</span><span class="sec-m">' + archiveConflicts.length + ' ID(s) exist in multiple tabs with conflicting data — review manually</span></div>'
        + '<div style="padding:10px 18px;font-size:.68rem;line-height:1.6">'
        + archiveConflicts.map(c => '<div style="margin-bottom:4px">• <b>Task ID ' + esc(c.id) + '</b>: Found in <b>' + esc(c.tabA) + '</b> and <b>' + esc(c.tabB) + '</b> with differing details. Please review manually.</div>').join('')
        + '</div>';
      mc.appendChild(confBox);
    }
    if(archiveBestGuessTabs && archiveBestGuessTabs.length > 0){
      const guessBox = document.createElement('div');
      guessBox.className = 'sec';
      guessBox.style.borderLeft = '4px solid var(--accent)';
      guessBox.style.background = 'rgba(2,132,199,.05)';
      guessBox.innerHTML = '<div class="sec-hd"><span class="sec-t" style="color:var(--accent)">ℹ️ Best-Guess Archive Scan Warning</span><span class="sec-m">Scanned with cell fallback</span></div>'
        + '<div style="padding:10px 18px;font-size:.68rem;line-height:1.6">The following archive tab(s) had no ID column header and were scanned using a cell-level best-guess fallback: <b>' + archiveBestGuessTabs.map(esc).join(', ') + '</b>. Matches require manual review.</div>';
      mc.appendChild(guessBox);
    }
    const umSec=document.createElement('div');umSec.className='sec';umSec.style.borderLeft='4px solid var(--danger)';
    umSec.innerHTML=`<div class="sec-hd"><span class="sec-t">🚫 Unmatched Tasks</span><span class="sec-m">${unmatchedList.length} tasks with no matching ID${archiveStatus==='searching…'?` · Searching Archive <span class="arc-bar"><span class="arc-fill" style="width:${archivePct()}%"></span></span> <b class="arc-pct">${archivePct()}%</b>`:`${archiveHits?` · ${archiveHits} found in Archive`:''}${archiveFailedTabs.length?` · ⚠️ ${archiveFailedTabs.length} archive tab(s) failed <button onclick="retryArchive()" style="margin-left:4px;padding:2px 8px;border-radius:6px;border:1px solid var(--danger);background:transparent;color:var(--danger);font-weight:800;cursor:pointer;font-size:inherit;font-family:inherit">↻ Retry</button>`:''}`}${!teamsLoaded?' · Teams loading…':''}${teamsUsingSnapshot?' · ⚠️ Teams: built-in copy':''}</span></div><div class="cgrid">${umCards}</div>`;
    mc.appendChild(umSec);
  }

  /* ---- Team sheet: one row per TL/QC, same averaging as the Shift sheet; 3 buttons filter by shift ---- */
  window._teamSheetSkipped=teamSkipped;
  window._teamSheetData=Object.values(teamAgg).map(t=>({tl:t.tl,group:t.group,count:t.count,
    art:t.cnt.artifacts?t.sum.artifacts/t.cnt.artifacts:null,att:t.cnt.attribute?t.sum.attribute/t.cnt.attribute:null,
    acc:t.cnt.totalAccuracy?t.sum.totalAccuracy/t.cnt.totalAccuracy:null,tva:t.cnt.tvaF1?t.sum.tvaF1/t.cnt.tvaF1:null}))
    .sort((a,b)=>b.count-a.count);
  const teamSec=document.createElement('div');teamSec.className='sec';
  const TS_SHORT={Morning:'M',Night:'N',Overnight:'ON'};
  const tsBtns=SHIFT_GROUPS.map(grp=>`<button type="button" id="tsBtn_${grp}" onclick="setTeamSheetShift('${grp}')" style="cursor:pointer;font-family:var(--display);font-weight:800;font-size:.62rem;padding:4px 12px;border-radius:6px;border:2px solid ${SHIFT_GROUP_COLORS[grp]};background:transparent;color:${SHIFT_GROUP_COLORS[grp]}">${SHIFT_GROUP_ICON[grp]} ${TS_SHORT[grp]}</button>`).join('');
  teamSec.innerHTML=`<div class="sec-hd"><span class="sec-t">👥 Teams</span><span style="display:flex;gap:8px;align-items:center;margin-left:12px">${tsBtns}</span><span class="sec-m" id="teamSheetMeta"></span><div class="fchip no-shot" onclick="shotTeamSheet(this)" title="High-quality screenshot of the Teams table (respects the shift filter)">📸 Screenshot</div></div><div id="teamSheetBody" style="overflow-x:auto"></div>`;
  teamSec.id='qTeamsBox';teamSec.setAttribute('data-week',curWeekLbl);
  mc.appendChild(teamSec);
  renderTeamSheet();

  /* ---- Totals at the bottom: Shift sheet + Workforce sheet tables ---- */
  const totalsSec=document.createElement('div');totalsSec.className='sec';
  const totalsWeekLbl=curWeekLbl;
  const SHIFT_SHORT={Morning:'M',Night:'N',Overnight:'ON',Empty:'Empty'};
  let wfSumA=0,wfCntA=0,wfSumB=0,wfCntB=0,wfSumF=0,wfCntF=0,wfSumT=0,wfCntT=0,wfCount=0;
  const shiftRowsHtml=[...SHIFT_GROUPS,'Empty'].filter(grp=>grp!=='Empty'||Object.keys(buckets.Empty).length).map(grp=>{
    const people=Object.values(buckets[grp]);
    const cnt=people.reduce((s,p)=>s+p.count,0);
    let sumA=0,cntA=0,sumB=0,cntB=0,sumF=0,cntF=0,sumT=0,cntT=0;
    people.forEach(p=>{sumA+=p.sum.artifacts;cntA+=p.cnt.artifacts;sumB+=p.sum.attribute;cntB+=p.cnt.attribute;sumF+=p.sum.tvaF1;cntF+=p.cnt.tvaF1;sumT+=p.sum.totalAccuracy;cntT+=p.cnt.totalAccuracy;});
    wfSumA+=sumA;wfCntA+=cntA;wfSumB+=sumB;wfCntB+=cntB;wfSumF+=sumF;wfCntF+=cntF;wfSumT+=sumT;wfCntT+=cntT;wfCount+=cnt;
    const col=SHIFT_GROUP_COLORS[grp];
    window._qExport.totShift.push([totalsWeekLbl,SHIFT_SHORT[grp],cnt,qPct(cntA?sumA/cntA:null),qPct(cntB?sumB/cntB:null),qPct(cntF?sumF/cntF:null),qPct(cntT?sumT/cntT:null)]);
    return `<tr style="border-bottom:1px solid var(--border-light)">
      <td style="padding:7px 10px;font-size:.66rem;color:var(--text-soft);white-space:nowrap">${esc(totalsWeekLbl)}</td>
      <td style="padding:7px 10px;font-size:.68rem;font-weight:800;color:${col};white-space:nowrap">${SHIFT_GROUP_ICON[grp]} ${SHIFT_SHORT[grp]}</td>
      <td style="padding:7px 10px;text-align:center;font-size:.68rem;font-family:var(--mono);font-weight:700">${cnt}</td>
      <td style="padding:7px 10px;text-align:center;font-size:.66rem;font-family:var(--mono)">${qFmt(cntA?sumA/cntA:null)}</td>
      <td style="padding:7px 10px;text-align:center;font-size:.66rem;font-family:var(--mono)">${qFmt(cntB?sumB/cntB:null)}</td>
      <td style="padding:7px 10px;text-align:center;font-size:.66rem;font-family:var(--mono)">${qFmt(cntF?sumF/cntF:null)}</td>
      <td style="padding:7px 10px;text-align:center;font-size:.72rem;font-family:var(--mono);font-weight:900;color:${col}">${qFmt(cntT?sumT/cntT:null)}</td>
    </tr>`;
  }).join('');
  /* Unmatched tasks that couldn't be pinned to a shift even via the TEAMS sheet have no shift at all, so they never
     join the Shift sheet breakdown above — but they still count as real work, so they're folded into the
     Workforce sheet totals only. Ones that WERE resolved via email already flow into wf* above through their
     shift's bucket, so skip them here to avoid counting them twice. */
  unmatchedList.forEach(({q,resolvedGrp})=>{
    if(resolvedGrp)return;
    wfCount++;
    const ua=qNum(q.artifacts);if(ua!==null){wfSumA+=ua;wfCntA++;}
    const ub=qNum(q.attribute);if(ub!==null){wfSumB+=ub;wfCntB++;}
    const uf=qNum(q.tvaF1);if(uf!==null){wfSumF+=uf;wfCntF++;}
    const ut=qNum(q.totalAccuracy);if(ut!==null){wfSumT+=ut;wfCntT++;}
  });
  window._qExport.totWf=[totalsWeekLbl,wfCount,qPct(wfCntA?wfSumA/wfCntA:null),qPct(wfCntB?wfSumB/wfCntB:null),qPct(wfCntF?wfSumF/wfCntF:null),qPct(wfCntT?wfSumT/wfCntT:null)];
  window._qExport.week=totalsWeekLbl;
  const shiftSheet=`<div style="flex:1;min-width:280px">
    <div style="text-align:center;font-family:var(--display);font-weight:800;font-size:.72rem;color:var(--text);background:var(--elevated);padding:7px;border-radius:10px 10px 0 0;border:1px solid var(--border);border-bottom:none">Shift</div>
    <div style="overflow-x:auto;border:1px solid var(--border);border-radius:0 0 10px 10px"><table style="width:100%;border-collapse:collapse">
      <thead><tr>
        <th style="background:var(--elevated);color:var(--text-soft);font-size:.52rem;padding:7px 10px;text-align:left;border-bottom:1.5px solid var(--border);font-weight:700">WEEK</th>
        <th style="background:var(--elevated);color:var(--text-soft);font-size:.52rem;padding:7px 10px;text-align:left;border-bottom:1.5px solid var(--border);font-weight:700">Shift</th>
        <th style="background:var(--elevated);color:var(--text-soft);font-size:.52rem;padding:7px 10px;text-align:center;border-bottom:1.5px solid var(--border);font-weight:700">NO. Tasks</th>
        <th style="background:var(--elevated);color:var(--text-soft);font-size:.52rem;padding:7px 10px;text-align:center;border-bottom:1.5px solid var(--border);font-weight:700">Artifacts</th>
        <th style="background:var(--elevated);color:var(--text-soft);font-size:.52rem;padding:7px 10px;text-align:center;border-bottom:1.5px solid var(--border);font-weight:700">Attribute</th>
        <th style="background:var(--elevated);color:var(--text-soft);font-size:.52rem;padding:7px 10px;text-align:center;border-bottom:1.5px solid var(--border);font-weight:700">TVA F1</th>
        <th style="background:var(--elevated);color:var(--text-soft);font-size:.52rem;padding:7px 10px;text-align:center;border-bottom:1.5px solid var(--border);font-weight:700">Total Accuracy</th>
      </tr></thead>
      <tbody>${shiftRowsHtml}</tbody>
    </table></div>
  </div>`;
  const workforceSheet=`<div style="flex:1;min-width:280px">
    <div style="text-align:center;font-family:var(--display);font-weight:800;font-size:.72rem;color:var(--text);background:var(--elevated);padding:7px;border-radius:10px 10px 0 0;border:1px solid var(--border);border-bottom:none">Workforce</div>
    <div style="overflow-x:auto;border:1px solid var(--border);border-radius:0 0 10px 10px"><table style="width:100%;border-collapse:collapse">
      <thead><tr>
        <th style="background:var(--elevated);color:var(--text-soft);font-size:.52rem;padding:7px 10px;text-align:left;border-bottom:1.5px solid var(--border);font-weight:700">WEEK</th>
        <th style="background:var(--elevated);color:var(--text-soft);font-size:.52rem;padding:7px 10px;text-align:center;border-bottom:1.5px solid var(--border);font-weight:700">Total NO. Tasks</th>
        <th style="background:var(--elevated);color:var(--text-soft);font-size:.52rem;padding:7px 10px;text-align:center;border-bottom:1.5px solid var(--border);font-weight:700">Artifacts</th>
        <th style="background:var(--elevated);color:var(--text-soft);font-size:.52rem;padding:7px 10px;text-align:center;border-bottom:1.5px solid var(--border);font-weight:700">Attribute</th>
        <th style="background:var(--elevated);color:var(--text-soft);font-size:.52rem;padding:7px 10px;text-align:center;border-bottom:1.5px solid var(--border);font-weight:700">TVA F1</th>
        <th style="background:var(--accent-light);color:var(--accent);font-size:.52rem;padding:7px 10px;text-align:center;border-bottom:1.5px solid var(--border);font-weight:800">Total Accuracy</th>
      </tr></thead>
      <tbody><tr>
        <td style="padding:7px 10px;font-size:.66rem;color:var(--text-soft);white-space:nowrap">${esc(totalsWeekLbl)}</td>
        <td style="padding:7px 10px;text-align:center;font-size:.68rem;font-family:var(--mono);font-weight:800">${wfCount}</td>
        <td style="padding:7px 10px;text-align:center;font-size:.66rem;font-family:var(--mono)">${qFmt(wfCntA?wfSumA/wfCntA:null)}</td>
        <td style="padding:7px 10px;text-align:center;font-size:.66rem;font-family:var(--mono)">${qFmt(wfCntB?wfSumB/wfCntB:null)}</td>
        <td style="padding:7px 10px;text-align:center;font-size:.66rem;font-family:var(--mono)">${qFmt(wfCntF?wfSumF/wfCntF:null)}</td>
        <td style="padding:7px 10px;text-align:center;font-size:.78rem;font-family:var(--mono);font-weight:900;color:var(--accent)">${qFmt(wfCntT?wfSumT/wfCntT:null)}</td>
      </tr></tbody>
    </table></div>
  </div>`;
  totalsSec.id='qTotalsBox';totalsSec.setAttribute('data-week',totalsWeekLbl);
  totalsSec.innerHTML=`<div class="sec-hd"><span class="sec-t">📊 Totals</span><div class="fchip no-shot" onclick="shotQualityTotals(this)" title="High-quality screenshot of Shift + Workforce">📸 Screenshot</div></div><div class="qtot-wrap" style="padding:14px 16px;display:flex;gap:16px;flex-wrap:wrap">${shiftSheet}${workforceSheet}</div>`;
  mc.appendChild(totalsSec);


  if(unmatched>0){
    const warn=document.createElement('div');warn.className='errbox';warn.style.margin='0';
    warn.innerHTML=`⚠️ ${unmatched} quality row(s) have no matching ID in Data Base or Archive (shown in the Unmatched Tasks section above). Make sure the Actual ID column in Export matches the ID column in Data Base.`;
    mc.appendChild(warn);
  }
}
let teamSheetShift=null; // null = all shifts, otherwise 'Morning' | 'Night' | 'Overnight'
function setTeamSheetShift(grp){teamSheetShift=(teamSheetShift===grp)?null:grp;renderTeamSheet();}
function renderTeamSheet(){
  const body=document.getElementById('teamSheetBody');if(!body)return;
  const SS={Morning:'M',Night:'N',Overnight:'ON'};
  SHIFT_GROUPS.forEach(g=>{
    const b=document.getElementById('tsBtn_'+g);if(!b)return;
    const on=teamSheetShift===g,c=SHIFT_GROUP_COLORS[g];
    b.style.background=on?c:'transparent';b.style.color=on?'#fff':c;
  });
  const rows=(window._teamSheetData||[]).filter(r=>!teamSheetShift||r.group===teamSheetShift);
  const meta=document.getElementById('teamSheetMeta');
  if(meta)meta.textContent=rows.length+' QTC · '+rows.reduce((a,r)=>a+r.count,0)+' tasks'+(window._teamSheetSkipped?' · '+window._teamSheetSkipped+' tasks with no QTC/Teams match':'')+(teamSheetShift?'':' · click a shift to filter');
  if(!rows.length){body.innerHTML='<div class="catempty">No quality data for this shift</div>';return;}
  const th=(t,al,extra)=>`<th style="position:sticky;top:0;background:#2b2f45;color:#fff;font-size:.56rem;padding:8px 10px;text-align:${al};font-weight:800;${extra||''}">${t}</th>`;
  const num='padding:6px 10px;text-align:center;font-size:.64rem;font-family:var(--mono)';
  const trs=rows.map(r=>{
    const c=SHIFT_GROUP_COLORS[r.group],tier=accTier(r.acc);
    return `<tr style="border-bottom:1px solid var(--border-light)">
      <td style="padding:6px 10px;font-size:.66rem;font-weight:700;white-space:nowrap;color:var(--text)">${esc(r.tl)}</td>
      <td style="padding:6px 10px;text-align:center;font-size:.66rem;font-weight:800;color:${c}">${SS[r.group]}</td>
      <td style="${num};font-weight:800">${r.count}</td>
      <td style="${num}">${qFmt(r.art)}</td>
      <td style="${num}">${qFmt(r.att)}</td>
      <td style="padding:6px 10px;text-align:center"><span style="display:inline-block;padding:3px 10px;border-radius:10px;font-size:.66rem;font-weight:800;font-family:var(--mono);color:${tier.c};background:${tier.bg};border:1.5px solid ${tier.bd}">${qFmt(r.acc)}</span></td>
      <td style="${num}">${qFmt(r.tva)}</td>
    </tr>`;
  }).join('');
  body.innerHTML=`<div style="max-height:520px;overflow-y:auto"><table style="width:100%;border-collapse:collapse"><thead><tr>${th('QTC','left')}${th('Shift by team','center')}${th('NO. Tasks','center')}${th('Artifacts','center')}${th('Attribute','center')}${th('Total Accuracy','center')}${th('TVA F1','center')}</tr></thead><tbody>${trs}</tbody></table></div>`;
}
function copyShiftIds(grp){
  const ids=(window._qualityShiftIds||{})[grp]||[];
  if(!ids.length){showToast('⚠️ No IDs to copy');return;}
  const text=ids.join('\n');
  const done=()=>showToast('✅ Copied '+ids.length+' IDs — '+(grp==='Unassigned'?'No shift':grp));
  if(navigator.clipboard&&navigator.clipboard.writeText){
    navigator.clipboard.writeText(text).then(done).catch(()=>fallbackCopy(text,done));
  }else fallbackCopy(text,done);
}
function fallbackCopy(text,done){
  const ta=document.createElement('textarea');ta.value=text;ta.style.position='fixed';ta.style.opacity='0';
  document.body.appendChild(ta);ta.select();
  try{document.execCommand('copy');done();}catch(e){showToast('⚠️ Copy failed — select the text manually');}
  ta.remove();
}
function filterQualityById(val){
  const q=(val||'').trim().toLowerCase();
  const resEl=document.getElementById('qualityIdResult');
  const cntEl=document.getElementById('qualityIdCount');
  if(!resEl)return;
  if(!q){resEl.innerHTML='';if(cntEl)cntEl.textContent='—';return;}
  const idInfo=window._qualityIdInfo||computeQualityIdInfo();
  const matches=Object.entries(qualityStore).filter(([aid])=>aid.toLowerCase().includes(q)).slice(0,30);
  if(cntEl)cntEl.textContent=matches.length+' result(s)';
  if(!matches.length){resEl.innerHTML='<div class="empty" style="padding:16px"><span>🔍</span>No task found with this ID</div>';return;}
  resEl.innerHTML=`<div class="cgrid">`+matches.map(([aid,qd])=>{
    const info=idInfo[aid];
    const grp=info?info.group:null;
    const person=info?info.name:null;
    const email=info?info.email:'';
    const qtc=info?info.qtc:'';
    const col=grp?SHIFT_GROUP_COLORS[grp]:'var(--danger)';
    return `<div class="dcard" style="cursor:default;border-color:${col}55;background:${col}0d">
      <div class="dc-top"><span class="dc-pc" style="color:${col}">🆔 ${esc(aid)}</span></div>
      ${person?`<div class="dc-meta"><span class="dc-mi">👤</span><span class="dc-mt">${esc(person)}</span></div>${email?`<div class="dc-meta"><span class="dc-mi">✉️</span><span class="dc-mt">${esc(email)}</span></div>`:''}${qtc?`<div class="dc-meta"><span class="dc-mi">🏷️</span><span class="dc-mt">${esc(qtc)}</span></div>`:''}<div class="dc-meta"><span class="dc-mi">${grp?SHIFT_GROUP_ICON[grp]:''}</span><span class="dc-mt">${esc(grp||'—')} Shift</span></div>`:`<div class="dc-meta"><span class="dc-mi">🚫</span><span class="dc-mt">Unmatched</span></div>`}
      <div class="dc-meta"><span class="dc-mi">🧩</span><span class="dc-mt">Artifacts: ${qFmt(qNum(qd.artifacts))}</span></div>
      <div class="dc-meta"><span class="dc-mi">🏷️</span><span class="dc-mt">Attribute: ${qFmt(qNum(qd.attribute))}</span></div>
      <div class="dc-meta"><span class="dc-mi">📐</span><span class="dc-mt">TVA F1: ${qFmt(qNum(qd.tvaF1))}</span></div>
      <div class="dc-qs"><span class="qtag" style="background:${col}22;color:${col};border-color:${col}55;font-weight:800">🎯 Total: ${qFmt(qNum(qd.totalAccuracy))}</span></div>
    </div>`;
  }).join('')+`</div>`;
}
loadQualityStore();
loadTeamsMap();
/* ============ END QUALITY TAB ============ */

/* ===== PATCH #5: smart auto-refresh — skip re-render if data unchanged ===== */
let _lastCsvHash='';
function simpleHash(s){let h=0;for(let i=0;i<s.length;i++){h=(h<<5)-h+s.charCodeAt(i);h|=0;}return h;}

/* ===== PATCH #3: loading overlay only on first load, sync-bar handles refresh feedback ===== */
let _cacheTried=false;
function loadData(){

  setSyncActive(true);setTrafficLight('yellow');

  const b=document.getElementById('refreshBtn');if(b)b.disabled=true;

  const mc=document.getElementById('mainContent');



  // FAST PATH: Instant boot from IndexedDB cache (< 50ms)
  if(!_cacheTried && rawRows.length===0){
    _cacheTried=true;
    try {
      idbGet('meti_dataset_cache_v2').then(cached=>{
        const tbl=cached?.table||(Array.isArray(cached)?cached:null);
        if(tbl&&tbl.length>1&&rawRows.length===0){
          onCsvTable(tbl);
          setSyncActive(true);
        } else {
          idbGet('meeg_analytics_table').then(cachedTable=>{
            if(cachedTable&&Array.isArray(cachedTable)&&cachedTable.length>1&&rawRows.length===0){
              onCsvTable(cachedTable);
              setSyncActive(true);
            }
          }).catch(()=>{});
        }
      }).catch(()=>{});
    }catch(e){}
  }



  if(mc && rawRows.length===0){

    mc.innerHTML=`<div class="loader"><div class="spin"></div><span class="ltxt">Loading data from Google Sheet…</span></div>`;

  }



  if (typeof window !== 'undefined' && window.SheetsDataService && typeof window.SheetsDataService.loadWithSWR === 'function') {
    window.SheetsDataService.loadWithSWR({
      sheetId: SHEET_ID,
      gid: SHEET_GID,
      onData: function(payload, meta) {
        if (payload && payload.canonicalTable && payload.canonicalTable.length > 1) {
          onCsvTable(payload.canonicalTable);
          lastUpdateTs = payload.syncedAt || Date.now();
          updateRelativeTime();
          setTrafficLight(meta && meta.fromCache && meta.stale ? 'yellow' : 'green');
        }
      }
    }).then(() => {
      setSyncActive(false); if(b)b.disabled=false;
    }).catch(err => {
      setSyncActive(false); setTrafficLight('red'); if(b)b.disabled=false;
      if(rawRows.length>0){showToast('⚠️ Could not refresh — showing last loaded data');}
      else showErr('Failed to load Google Sheet: '+err.message);
    });
    return;
  }

  const base = 'https://docs.google.com/spreadsheets/d/' + SHEET_ID;
  const cacheBust = '&_cb=' + Date.now();
  const urls = [
    base + '/gviz/tq?tqx=out:csv&headers=1&gid=' + (SHEET_GID || '1394210016') + cacheBust,
    base + '/export?format=csv&gid=' + (SHEET_GID || '1394210016') + cacheBust
  ];



  let promise = Promise.reject();

  urls.forEach(u => {

    promise = promise.catch(() => fetch(u, { cache: 'no-store' }).then(r => {

      if(!r.ok) throw new Error('HTTP ' + r.status);

      return r.text();

    }));

  });



  promise.then(csv => {

    onCsvData(csv, false);

  }).catch(err => {

    setSyncActive(false);setTrafficLight('red');if(b)b.disabled=false;

    if(rawRows.length>0){showToast('⚠️ Could not refresh — showing last loaded data');}

    else showErr('Failed to load Google Sheet: '+err.message);

  });

}

function onCsvData(text,fromCache){
  if(!fromCache){const b=document.getElementById('refreshBtn');if(b)b.disabled=false;setSyncActive(false);}
  const newHash=simpleHash(text);
  if(newHash===_lastCsvHash && rawRows.length>0){
    /* PATCH #5: data hasn't actually changed — skip the full rebuild, just refresh the "updated" timestamp */
    lastUpdateTs=Date.now();updateRelativeTime();setTrafficLight('green');
    if(autoRefreshTimer)clearInterval(autoRefreshTimer);autoRefreshTimer=null;
    if(autoRefreshEnabled)autoRefreshTimer=setInterval(function() {
      if (document.visibilityState === "visible" && !window._anQuotaBlocked) {
        loadData();
      }
    }, REFRESH_INTERVAL*1000);
    return;
  }
  _lastCsvHash=newHash;
  parseCSVAsync(text).then(t=>{onCsvTable(t);if(fromCache){setTrafficLight('yellow');showToast('⚡ Showing saved data — updating…');}}).catch(e=>showErr('Parse failed: '+e.message));
}
function cairoToday(){try{return new Date().toLocaleDateString('en-CA',{timeZone:'Africa/Cairo'});}catch(e){const n=new Date();return n.getFullYear()+'-'+String(n.getMonth()+1).padStart(2,'0')+'-'+String(n.getDate()).padStart(2,'0');}}
function onCsvTable(table){
  if(!table.length){showErr('No data returned.');return;}
  hdrs=table[0].map(h=>String(h||'').trim());
  const hClean=hdrs.map(h=>h.toLowerCase().replace(/\s+/g, ' '));
  sIdx={};
  const findCol = (...names) => {
    for (const name of names) {
      const n = name.toLowerCase();
      const exact = hClean.indexOf(n);
      if (exact >= 0) return exact;
      const sub = hClean.findIndex(h => h.includes(n));
      if (sub >= 0) return sub;
    }
    return -1;
  };
  const colMappings = {
    "Shift": ["shift"],
    "Unit": ["unit", "floor"],
    "Qtc Name": ["qtc name", "qtc", "supervisor"],
    "Yubikey Email": ["yubikey email", "yubikey", "email"],
    "Labeler Name": ["labeler name", "labeler"],
    "Pc No": ["pc no", "pc no.", "pc", "device"],
    "Modality": ["modality"],
    "Queue Name": ["queue name", "queue"],
    "Location": ["location", "unit", "floor"],
    "Pass": ["pass", "fp & qa", "fp/qa", "stage"]
  };
  Object.keys(colMappings).forEach(name => {
    const i = findCol(...colMappings[name]);
    if (i >= 0) sIdx[name] = i;
  });
  tsIdx = findCol('timestamp', 'created at', 'date');
  locColIdx = sIdx['Location'] !== undefined ? sIdx['Location'] : findCol('location', 'unit', 'floor', 'site');

  const sci=sIdx['Shift'];
  const shiftSet=new Set(ALL_SHIFTS);
  const numCols=hdrs.length;
  rawRows=[];
  for(let ri=1;ri<table.length;ri++){
    const row=table[ri];
    if(!row||!row.length)continue;
    if(row.length===1&&String(row[0]||'').trim()==='')continue;
    if(tsIdx >= 0 && (!row[tsIdx] || !String(row[tsIdx]).trim())) continue;
    if(sci!==undefined){
      const rawSv=String(row[sci]||'').trim();
      const sv=rawSv.toLowerCase();
      if(sv && !shiftSet.has(sv))continue;
      if (sv === 'm') row[sci] = 'Morning';
      else if (sv === 'on') row[sci] = 'Over Night';
      else if (sv === 'n') row[sci] = 'Night';
    }
    while(row.length<numCols)row.push('');
    normRow(row);
    rawRows.push(row);
  }

  const sKeys=["Shift","Unit","Qtc Name","Yubikey Email","Labeler Name","Pc No","Modality","Queue Name","Location","Pass"];
  const colSets={};
  sKeys.forEach(name=>{if(sIdx[name]!==undefined)colSets[name]=new Set();});
  const dateSet=new Set();
  const locSet=new Set();
  const sKeysLen=sKeys.length;
  const sKeyColIdx=sKeys.map(k=>sIdx[k]);

  for(let i=0;i<rawRows.length;i++){
    const r=rawRows[i];
    for(let k=0;k<sKeysLen;k++){
      const ci=sKeyColIdx[k];
      if(ci!==undefined){
        const v=String(r[ci]||'').trim();
        if(v)colSets[sKeys[k]].add(v);
      }
    }
    if(tsIdx>=0){
      const d=extractDate(r[tsIdx]);
      if(d)dateSet.add(d);
    }
    if(locColIdx>=0){
      const v=String(r[locColIdx]||'').trim();
      if(v)locSet.add(v);
    }
  }

  sOpts={};
  sKeys.forEach(name=>{if(colSets[name])sOpts[name]=[...colSets[name]].sort();});
  sOpts['_dates']=[...dateSet].sort().reverse();
  locations=[...locSet].sort();

  todayStr=cairoToday();
  const todayLabelEl=document.getElementById('todayLabel');if(todayLabelEl)todayLabelEl.textContent=todayStr;
  lastUpdateTs=Date.now();
  updateRelativeTime();
  setTrafficLight('green');
  window._firstDataReady=true;
  window.rawRows=rawRows;
  window.hdrs=hdrs;
  const totalBadgeEl=document.getElementById('totalBadge');if(totalBadgeEl)totalBadgeEl.textContent=rawRows.length+' rows';
  SC.forEach(s=>{if(!sel[s.key])sel[s.key]=new Set();});
  if(!_filtersRestored){restoreFilters();_filtersRestored=true;}
  buildStrip();
  buildTabs();
  applyAll();
  if(autoRefreshTimer)clearInterval(autoRefreshTimer);
  autoRefreshTimer=null;
  if(autoRefreshEnabled)autoRefreshTimer=setInterval(loadData,REFRESH_INTERVAL*1000);
  applyAutoRefreshUI();
  if(cmpMode)populateCmpSelects();
  try{loadArchiveIds();}catch(e){}
  try{
    idbSet('meeg_analytics_table',table);
    idbSet('meti_dataset_cache_v2',{v:(typeof AUTH_VER!=='undefined'?AUTH_VER:'1'),timestamp:Date.now(),table});
  }catch(e){}
}
const _MONTH_NAMES={jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12};
const _dateCache=new Map();
function extractDate(v){
  if(!v)return null;const s=String(v).trim();if(!s)return null;
  const cached=_dateCache.get(s);
  if(cached!==undefined)return cached;

  let res=null;
  // Fast path 1: YYYY-MM-DD
  if(s.length>=10&&s.charCodeAt(4)===45&&s.charCodeAt(7)===45){
    const y=s.slice(0,4),m=s.slice(5,7),d=s.slice(8,10);
    if(!isNaN(y)&&!isNaN(m)&&!isNaN(d))res=y+'-'+m+'-'+d;
  }
  // Fast path 2: MM/DD/YYYY or M/D/YYYY
  if(!res&&s.indexOf('/')>0){
    const s1=s.indexOf('/'),s2=s.indexOf('/',s1+1);
    if(s2>s1){
      const p1=s.slice(0,s1),p2=s.slice(s1+1,s2);
      let s3=s.indexOf(' ',s2+1);if(s3<0)s3=s.length;
      const yr=s.slice(s2+1,s3);
      if(yr.length===4&&!isNaN(yr)&&!isNaN(p1)&&!isNaN(p2)){
        res=yr+'-'+(p1.length===1?'0'+p1:p1)+'-'+(p2.length===1?'0'+p2:p2);
      }
    }
  }
  if(!res){
    if(/^\d{4}-\d{2}-\d{2}/.test(s))res=s.substring(0,10);
    else {
      let m=s.match(/^Date\((\d{4}),(\d{1,2}),(\d{1,2})/);
      if(m)res=m[1]+'-'+String(+m[2]+1).padStart(2,'0')+'-'+m[3].padStart(2,'0');
      else {
        m=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
        if(m)res=m[3]+'-'+m[1].padStart(2,'0')+'-'+m[2].padStart(2,'0');
        else {
          m=s.match(/^(\d{1,2})[.\-](\d{1,2})[.\-](\d{4})/);
          if(m)res=m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0');
          else {
            m=s.match(/^(\d{1,2})[\s-]([A-Za-z]{3,9})[\s-](\d{4})/);
            if(m){const mm=_MONTH_NAMES[m[2].slice(0,3).toLowerCase()];if(mm)res=m[3]+'-'+String(mm).padStart(2,'0')+'-'+m[1].padStart(2,'0');}
            else {
              m=s.match(/^([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})/);
              if(m){const mm=_MONTH_NAMES[m[1].slice(0,3).toLowerCase()];if(mm)res=m[3]+'-'+String(mm).padStart(2,'0')+'-'+m[2].padStart(2,'0');}
              else if(/^\d{4,6}(\.\d+)?$/.test(s)){
                const serial=parseFloat(s);
                if(!isNaN(serial)){const dt=new Date(Date.UTC(1899,11,30)+serial*86400000);if(!isNaN(dt.getTime()))res=dt.toISOString().substring(0,10);}
              } else {
                const generic=new Date(s);
                if(!isNaN(generic.getTime()))res=generic.getFullYear()+'-'+String(generic.getMonth()+1).padStart(2,'0')+'-'+String(generic.getDate()).padStart(2,'0');
              }
            }
          }
        }
      }
    }
  }
  if(_dateCache.size<10000)_dateCache.set(s,res);
  return res;
}
function rDate(r){if(tsIdx<0)return'';const v=String(r[tsIdx]||'').trim();return extractDate(v)||'';}
function _now(){const n=new Date();return n.getFullYear()+'-'+String(n.getMonth()+1).padStart(2,'0')+'-'+String(n.getDate()).padStart(2,'0')+' '+String(n.getHours()).padStart(2,'0')+':'+String(n.getMinutes()).padStart(2,'0');}
let lastUpdateTs=null;
function updateRelativeTime(){const el=document.getElementById('lastUpdated');if(!el||!lastUpdateTs)return;const diff=Math.floor((Date.now()-lastUpdateTs)/1000);let txt;if(diff<10)txt='just now';else if(diff<60)txt=diff+'s ago';else if(diff<3600)txt=Math.floor(diff/60)+'m ago';else txt=Math.floor(diff/3600)+'h ago';el.textContent=txt;}
setInterval(updateRelativeTime,10000);
window.addEventListener('scroll',()=>{const b=document.getElementById('scrollTopBtn');if(!b)return;b.classList.toggle('show',window.scrollY>400);});
function setSyncActive(v){const b=document.getElementById('syncBar');if(b)b.classList.toggle('active',v);}
function setTrafficLight(state){['tlRed','tlYellow','tlGreen'].forEach(id=>{const el=document.getElementById(id);if(el)el.classList.remove('active');});const map={red:'tlRed',yellow:'tlYellow',green:'tlGreen'};const el=document.getElementById(map[state]);if(el)el.classList.add('active');}
function getMondayStr(d){if(!d||!d.match(/^\d{4}-\d{2}-\d{2}$/))return'';const dt=new Date(d+'T12:00:00');const day=dt.getDay();const diff=day===0?-6:1-day;const mon=new Date(dt);mon.setDate(dt.getDate()+diff);return mon.toISOString().substring(0,10);}
function getWeekLabel(d){const m=getMondayStr(d);return m?'Week of Mon '+m:d;}
function buildStrip(){const s=document.getElementById('fstrip');const dates=sOpts._dates||[];let h='';if(dates.length){window._weekList=[];const weekMap={};dates.forEach(d=>{const lbl=getWeekLabel(d);if(!weekMap[lbl]){weekMap[lbl]=[];window._weekList.push(lbl);}weekMap[lbl].push(d);});window._weekList.sort().reverse();window._weekMap=weekMap;const wCnt=selWeeks.size;h+=`<div class="fg" id="fg___week"><div class="fchip${wCnt?' has-sel':''}" id="fc___week" onclick="tgDrop('__week')">📅 Week${wCnt?` <span class="chk-cnt">${wCnt}</span>`:''} <span class="chk-arr">▾</span></div><div class="dpanel" id="dp___week">${window._weekList.length>5?`<input class="dp-srch" placeholder="Search week…" oninput="rdropWeek()" id="ds___week"/>`:''}<div class="dp-list" id="dl___week"></div><div class="dp-foot"><button onclick="clrWeeks();event.stopPropagation()">✕ Clear</button><button onclick="closeDr('__week');event.stopPropagation()">✓ Done</button></div></div></div>`;const dCnt=selD.size;h+=`<div class="fg" id="fg___date"><div class="fchip${dCnt?' has-sel':''}" id="fc___date" onclick="tgDrop('__date')">📆 Date${dCnt?` <span class="chk-cnt">${dCnt}</span>`:''} <span class="chk-arr">▾</span></div><div class="dpanel calendar-panel" id="dp___date" onclick="event.stopPropagation()"><div class="cal-top"><button class="cal-preset" onclick="calToday()">Today</button><span class="cal-hint">Select a day or date range</span></div><div class="cal-columns" id="dl___date"></div><div class="cal-actions"><button onclick="calCancel()">Cancel</button><button class="cal-apply" onclick="calApply()">Apply</button></div></div></div>`;h+=timeChipHtml();if(SC.some(c=>(sOpts[c.key]||[]).length))h+=`<div class="fsep"></div>`;}
h+=`<div class="id-filter-box"><input class="id-filter-input" id="idFilterInput" placeholder="🔎 ID…" value="${esc(idFilter)}" oninput="setIdFilter(this.value)"/>${idFilter?`<span class="id-filter-x" onclick="setIdFilter('');document.getElementById('idFilterInput').value=''">✕</span>`:''}<div class="fchip arc-search-btn" title="Search this ID in the Archive" onclick="openArchiveSearch()">📦 Archive</div></div><div class="fsep"></div>`;
SC.forEach(sc=>{const opts=sOpts[sc.key];if(!opts||!opts.length)return;const cnt=(sel[sc.key]||new Set()).size;h+=`<div class="fg" id="fg_${sid(sc.key)}"><div class="fchip${cnt?' has-sel':''}" id="fc_${sid(sc.key)}" onclick="tgDrop('${sc.key}')">${sc.ic} ${sc.lbl}${cnt?` <span class="chk-cnt">${cnt}</span>`:''} <span class="chk-arr">▾</span></div><div class="dpanel" id="dp_${sid(sc.key)}">${opts.length>7?`<input class="dp-srch" placeholder="Search ${sc.lbl}…" oninput="rdrop('${sc.key}')" id="ds_${sid(sc.key)}"/>`:''}<div class="dp-list" id="dl_${sid(sc.key)}"></div><div class="dp-foot"><button onclick="clrSl('${sc.key}');event.stopPropagation()">✕ Clear</button><button onclick="closeDr('${sc.key}');event.stopPropagation()">✓ Done</button></div></div></div>`;});s.innerHTML=h;injectPresets();rdropWeek();rdropDate();SC.forEach(sc=>rdrop(sc.key));}
function rdropWeek(){const listEl=document.getElementById('dl___week');if(!listEl)return;const q=(document.getElementById('ds___week')||{}).value||'';const weeks=window._weekList||[];const vis=q?weeks.filter(w=>w.toLowerCase().includes(q.toLowerCase())):weeks;listEl.innerHTML=vis.map(w=>{const on=selWeeks.has(w);const cnt=((window._weekMap||{})[w]||[]).reduce((s,d)=>s+rawRows.filter(r=>isRowAllowed(r)&&rDate(r)===d).length,0);return`<div class="dp-item${on?' on':''}" onclick="tgWeek('${esc(w)}');event.stopPropagation()"><div class="dp-cb">${on?'✓':''}</div><span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(w)}</span><span class="dp-cnt">${cnt}</span></div>`;}).join('')||'<div style="padding:8px;font-size:.62rem;color:var(--muted)">No results</div>';}
/* Dual-month range calendar: picker dates remain drafts until Apply. */
let calStart='',calEnd='',calMonthA='',calMonthB='',calNextEnd=false;
function calMonthKey(date){return date.slice(0,7);}
function calShiftMonth(month,offset){
  const parts=month.split('-').map(Number);
  const d=new Date(Date.UTC(parts[0],parts[1]-1+offset,1));
  return d.toISOString().slice(0,7);
}
function calInitialize(){
  const chosen=[...selD].sort();
  calStart=chosen[0]||'';calEnd=chosen[chosen.length-1]||calStart;
  calNextEnd=false;
  const base=calMonthKey(calStart||todayStr||new Date().toISOString().slice(0,10));
  calMonthA=base;calMonthB=calMonthKey(calEnd||base);
  if(calMonthB<calMonthA)calMonthB=calMonthA;
  rdropDate();
}
function calNav(side,delta){if(side==='a')calMonthA=calShiftMonth(calMonthA,delta);else calMonthB=calShiftMonth(calMonthB,delta);rdropDate();}
function calChoose(d){
  if(!calStart||calNextEnd){calStart=d;calEnd=d;calNextEnd=false;}
  else if(d<calStart){calEnd=calStart;calStart=d;calNextEnd=true;}
  else{calEnd=d;calNextEnd=true;}
  rdropDate();
}
function calToday(){
  const d=todayStr||new Date().toISOString().slice(0,10);
  calStart=d;calEnd=d;calMonthA=calMonthB=calMonthKey(d);calNextEnd=false;rdropDate();
}
function calCancel(){closeDr('__date');}
function calApply(){
  selD.clear();selWeeks.clear();
  if(calStart){
    const lo=calStart,hi=calEnd||lo;
    const matched=(sOpts._dates||[]).filter(d=>d>=lo&&d<=hi);
    if(lo===hi)selD.add(lo);
    else matched.forEach(d=>selD.add(d));
  }
  updDateChip();updWeekChip();rdropWeek();closeDr('__date');applyAll();
}
function calDrawMonth(month,side){
  const parts=month.split('-').map(Number),year=parts[0],m=parts[1]-1;
  const first=new Date(Date.UTC(year,m,1));
  const offset=first.getUTCDay();
  const count=new Date(Date.UTC(year,m+1,0)).getUTCDate();
  const title=first.toLocaleDateString('en-US',{month:'short',year:'numeric',timeZone:'UTC'}).toUpperCase();
  let html='<section class="cal-month"><div class="cal-month-head"><span>'+ (side==='a'?'Start Date':'End Date') +'</span></div>'+
    '<div class="cal-nav"><button aria-label="Previous month" onclick="calNav(\''+side+'\',-1)">‹</button><strong>'+title+'</strong><button aria-label="Next month" onclick="calNav(\''+side+'\',1)">›</button></div>'+
    '<div class="cal-weekdays">'+['S','M','T','W','T','F','S'].map(x=>'<span>'+x+'</span>').join('')+'</div><div class="cal-days">';
  for(let n=0;n<offset;n++)html+='<span></span>';
  for(let n=1;n<=count;n++){
    const day=month+'-'+String(n).padStart(2,'0');
    const picked=day===calStart||day===calEnd,inside=calStart&&calEnd&&day>calStart&&day<calEnd;
    html+='<button type="button" class="cal-day'+(picked?' selected':'')+(inside?' in-range':'')+(day===todayStr?' is-today':'')+'" aria-label="'+day+'" aria-pressed="'+(!!picked)+'" onclick="calChoose(\''+day+'\')">'+n+'</button>';
  }
  return html+'</div></section>';
}
function rdropDate(){
  const el=document.getElementById('dl___date');if(!el)return;
  if(!calMonthA){calInitialize();return;}
  el.innerHTML=calDrawMonth(calMonthA,'a')+calDrawMonth(calMonthB,'b');
}
function tgWeek(w){if(selWeeks.has(w))selWeeks.delete(w);else selWeeks.add(w);if(selWeeks.size)selD.forEach(d=>{if(!selWeeks.has(getWeekLabel(d)))selD.delete(d);});updWeekChip();rdropWeek();rdropDate();applyAll();}
function tgDate(d){if(selD.has(d))selD.delete(d);else selD.add(d);updDateChip();rdropDate();applyAll();}
function clrWeeks(){selWeeks.clear();selD.clear();updWeekChip();updDateChip();rdropWeek();rdropDate();applyAll();}
function clrDates(){selD.clear();updDateChip();rdropDate();applyAll();}
function updWeekChip(){const fc=document.getElementById('fc___week');if(!fc)return;const cnt=selWeeks.size;fc.className='fchip'+(cnt?' has-sel':'');fc.innerHTML=`📅 Week${cnt?` <span class="chk-cnt">${cnt}</span>`:''} <span class="chk-arr">▾</span>`;}
function updDateChip(){const fc=document.getElementById('fc___date');if(!fc)return;const cnt=selD.size;fc.className='fchip'+(cnt?' has-sel':'');fc.innerHTML=`📆 Date${cnt?` <span class="chk-cnt">${cnt}</span>`:''} <span class="chk-arr">▾</span>`;}
function tgDrop(k){if(openK&&openK!==k)closeDr(openK);const pid=k==='__week'?'dp___week':k==='__date'?'dp___date':k==='__time'?'dp___time':'dp_'+sid(k);const cid=k==='__week'?'fc___week':k==='__date'?'fc___date':k==='__time'?'fc___time':'fc_'+sid(k);const p=document.getElementById(pid),fc=document.getElementById(cid);if(!p)return;if(p.classList.contains('open'))closeDr(k);else{p.classList.add('open');fc.classList.add('open');openK=k;if(k==='__week')rdropWeek();else if(k==='__date')calInitialize();else rdrop(k);}}
function closeDr(k){const pid=k==='__week'?'dp___week':k==='__date'?'dp___date':k==='__time'?'dp___time':'dp_'+sid(k);const cid=k==='__week'?'fc___week':k==='__date'?'fc___date':k==='__time'?'fc___time':'fc_'+sid(k);const p=document.getElementById(pid),fc=document.getElementById(cid);if(p)p.classList.remove('open');if(fc)fc.classList.remove('open');if(openK===k)openK=null;}
function closeAll(){if(openK)closeDr(openK);}
function rdrop(k){const listEl=document.getElementById('dl_'+sid(k));if(!listEl)return;const q=(document.getElementById('ds_'+sid(k))||{}).value||'';const opts=sOpts[k]||[],vis=q?opts.filter(v=>v.toLowerCase().includes(q.toLowerCase())):opts;const ss=sel[k]||new Set(),cm=cntFor(k);listEl.innerHTML=vis.map(v=>{const on=ss.has(v);return`<div class="dp-item${on?' on':''}" onclick="tgVal('${k}','${esc(v)}');event.stopPropagation()"><div class="dp-cb">${on?'✓':''}</div><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1">${esc(v)}</span><span class="dp-cnt">${cm[v]||0}</span></div>`;}).join('')||'<div style="padding:8px;font-size:.62rem;color:var(--muted)">No results</div>';}
function updChip(k){const fc=document.getElementById('fc_'+sid(k));if(!fc)return;const ss=sel[k]||new Set(),cnt=ss.size;const sc=SC.find(s=>s.key===k);fc.className='fchip'+(cnt?' has-sel':'');fc.innerHTML=`${sc?sc.ic:''} ${sc?sc.lbl:k}${cnt?` <span class="chk-cnt">${cnt}</span>`:''} <span class="chk-arr">▾</span>`;}
function cntFor(tk){const f=rawRows.filter(r=>{if(!isRowAllowed(r))return false;if(selWeeks.size){const wl=getWeekLabel(rDate(r));if(!selWeeks.has(wl))return false;}if(tk!=='_dates'&&selD.size&&!selD.has(rDate(r)))return false;if(!timeOk(r))return false;for(const[k,ss]of Object.entries(sel)){if(k===tk||!ss.size)continue;const ci=sIdx[k];if(ci===undefined)continue;if(!ss.has(String(r[ci]||'').trim()))return false;}return true;});const m={};f.forEach(r=>{let v;if(tk==='_dates'){v=rDate(r);}else{const ci=sIdx[tk];v=ci!==undefined?String(r[ci]||'').trim():'';}if(v)m[v]=(m[v]||0)+1;});return m;}
function tgVal(k,v){if(!sel[k])sel[k]=new Set();if(sel[k].has(v))sel[k].delete(v);else sel[k].add(v);rdrop(k);updChip(k);SC.forEach(sc=>{if(sc.key!==k)rdrop(sc.key);});applyAll();}
function clrSl(k){if(sel[k])sel[k].clear();rdrop(k);updChip(k);applyAll();}

/* ===== PATCH #4: Clear All with Undo toast ===== */
let _lastClearedState=null;
function clearAll(){
  _lastClearedState={
    sel:Object.fromEntries(Object.entries(sel).map(([k,v])=>[k,[...v]])),
    selD:[...selD],
    selWeeks:[...selWeeks],
    idFilter,
    timeFrom,timeTo,timePreset,
    shifts:Object.fromEntries(Object.entries(shiftState).map(([k,v])=>[k,v.on]))
  };
  setShiftsUI(null);
  selD.clear();selWeeks.clear();idFilter='';timeFrom='';timeTo='';timePreset='';Object.keys(sel).forEach(k=>sel[k].clear());
  document.querySelectorAll('.dp-srch').forEach(e=>e.value='');
  locSearch={};saveFilters();buildStrip();applyAll();
  showToastUndo('🗑️ All filters cleared','↩️ Undo',undoClearAll);
}
function undoClearAll(){
  if(!_lastClearedState)return;
  Object.entries(_lastClearedState.sel).forEach(([k,arr])=>{sel[k]=new Set(arr);});
  selD=new Set(_lastClearedState.selD);
  selWeeks=new Set(_lastClearedState.selWeeks);
  idFilter=_lastClearedState.idFilter;
  timeFrom=_lastClearedState.timeFrom||'';timeTo=_lastClearedState.timeTo||'';timePreset=_lastClearedState.timePreset||'';
  setShiftsUI(_lastClearedState.shifts);
  const idInput=document.getElementById('idFilterInput');if(idInput)idInput.value=idFilter;
  saveFilters();buildStrip();applyAll();
  showToast('↩️ Filters restored');
}

/* ===== PATCH #1: debounce the ID search input ===== */
let _idFilterDebounce=null;
function setIdFilter(v){
  clearTimeout(_idFilterDebounce);
  _idFilterDebounce=setTimeout(()=>{
    idFilter=v.trim();
    saveFilters();
    applyAll();
  },300);
}
function applyAll(){const idIdx=hdrs.findIndex(h=>h.toLowerCase()==='id');const idQ=idFilter.toLowerCase();window.fcache=fcache; fcache=rawRows.filter(r=>{if(!isRowAllowed(r))return false;if(selWeeks.size){const wl=getWeekLabel(rDate(r));if(!selWeeks.has(wl))return false;}if(selD.size&&!selD.has(rDate(r)))return false;if(!timeOk(r))return false;if(idQ&&idIdx>=0&&!String(r[idIdx]||'').toLowerCase().includes(idQ))return false;for(const[k,ss]of Object.entries(sel)){if(!ss.size)continue;const ci=sIdx[k];if(ci===undefined)continue;if(!ss.has(String(r[ci]||'').trim()))return false;}return true;});window.fcache=fcache; saveFilters();updPills();updPresets();buildTabs();renderAllSections();}
function updPills(){const w=document.getElementById('pillsRow');const ps=[];let any=false;if(idFilter){any=true;ps.push(`<span class="pill">🔎 ID: ${esc(idFilter)} <span class="pill-x" onclick="setIdFilter('');const i=document.getElementById('idFilterInput');if(i)i.value='';">✕</span></span>`);}selWeeks.forEach(wk=>{any=true;ps.push(`<span class="pill">📅 ${esc(wk)} <span class="pill-x" onclick="tgWeek('${esc(wk)}')">✕</span></span>`);});selD.forEach(d=>{any=true;ps.push(`<span class="pill">${d===todayStr?'🗓️ '+d+' ⭐':'🗓️ '+d} <span class="pill-x" onclick="tgDate('${d}')">✕</span></span>`);});if(timeActive()){any=true;ps.push(`<span class="pill">🕒 ${timePreset?timePreset+' shift':(timeFrom||'…')+' → '+(timeTo||'…')} <span class="pill-x" onclick="clrTime()">✕</span></span>`);}for(const[k,ss]of Object.entries(sel)){ss.forEach(v=>{any=true;const sc=SC.find(s=>s.key===k);ps.push(`<span class="pill">${sc?sc.ic:''} ${esc(v)} <span class="pill-x" onclick="tgVal('${esc(k)}','${esc(v)}')">✕</span></span>`);});}w.innerHTML=any?ps.join('')+`<button class="clr-btn" onclick="clearAll()">✕ Clear All</button>`:'<span class="pill pill-all">All Data — No Filters Active</span>';}

/* ===== PATCH #2: race-condition-safe tab switching (token guard) ===== */
let _tabRenderToken=0;
function buildTabs(){const c=document.getElementById('locTabs');const _sl=c.scrollLeft,_first=!c.dataset.built;let h=`<div class="loc-tab loc-all-tab${activeLoc==='__all__'?' act':''}" data-loc="__all__" onclick="switchTab('__all__')">🌐 All <span class="tab-cnt">${fcache.length}</span></div>`;h+=`<div class="loc-tab loc-all-tab${activeLoc==='__totalsubmit__'?' act':''}" data-loc="__totalsubmit__" onclick="switchTab('__totalsubmit__')">📊 Total Submit</div>`;h+=`<div class="loc-tab loc-all-tab${activeLoc==='__topperf__'?' act':''}" data-loc="__topperf__" onclick="switchTab('__topperf__')">🏆 Top Performers</div>`;h+=`<div class="loc-tab loc-all-tab${activeLoc==='__quality__'?' act':''}" data-loc="__quality__" onclick="switchTab('__quality__')">🎯 Quality</div>`;locations.forEach(loc=>{const cnt=fcache.filter(r=>locColIdx>=0?String(r[locColIdx]||'').trim()===loc:true).length;h+=`<div class="loc-tab${activeLoc===loc?' act':''}" data-loc="${esc(loc)}" onclick="switchTab('${esc(loc)}')">📍 ${esc(loc)} <span class="tab-cnt">${cnt}</span></div>`;});c.innerHTML=h;c.dataset.built='1';c.scrollLeft=_sl;if(_first)centerActiveTab(false);}
function centerActiveTab(smooth){const c=document.getElementById('locTabs'),a=c&&c.querySelector('.loc-tab.act');if(!a)return;const x=Math.max(0,a.offsetLeft-(c.clientWidth-a.offsetWidth)/2);if(smooth&&c.scrollTo)c.scrollTo({left:x,behavior:'smooth'});else c.scrollLeft=x;}
function switchTab(loc){
  activeLoc=loc;
  const myToken=++_tabRenderToken;
  document.querySelectorAll('.loc-tab').forEach(el=>{el.classList.toggle('act',el.dataset.loc===loc);});
  centerActiveTab(true);
  if(loc==='__totalsubmit__'||loc==='__topperf__'||loc==='__quality__'){
    const mc=document.getElementById('mainContent');
    mc.innerHTML=`<div class="loader"><svg style="width:44px;height:44px" viewBox="0 0 64 40" xmlns="http://www.w3.org/2000/svg"><path d="M6 26 Q4 26 4 22 L6 18 Q10 12 20 11 L26 6 Q30 3 38 3 L46 6 Q52 8 56 14 L60 18 Q62 20 62 22 L62 26 Z" fill="#dfe6ea" stroke="#7a9dae" stroke-width="1.5"/><path d="M22 11 L28 6 Q31 4 37 4 L44 6 Q48 8 51 12 L52 14 L22 14 Z" fill="#3c6478" opacity=".6"/><circle cx="16" cy="27" r="6" fill="#3c6478"/><circle cx="50" cy="27" r="6" fill="#3c6478"/></svg><span class="ltxt">Loading leaderboard…</span></div>`;
    setTimeout(()=>{ if(myToken===_tabRenderToken) renderAllSections(); },180);
  }else{
    renderAllSections();
  }
}
function sid(k){return k.replace(/[\s()]/g,'_');}
function renderAllSections(){const mc=document.getElementById('mainContent');const cmpRes=document.getElementById('cmpResultSection');if(activeLoc==='__quality__'){mc.innerHTML='';if(cmpRes)mc.appendChild(cmpRes);renderQualitySection(mc);return;}if(fcache.length===0&&rawRows.length===0){mc.innerHTML=`<div style="text-align:center;padding:60px 20px;color:var(--muted)"><svg style="width:52px;height:52px;margin:0 auto 12px;display:block" viewBox="0 0 64 40" xmlns="http://www.w3.org/2000/svg"><path d="M6 26 Q4 26 4 22 L6 18 Q10 12 20 11 L26 6 Q30 3 38 3 L46 6 Q52 8 56 14 L60 18 Q62 20 62 22 L62 26 Z" fill="#dfe6ea" stroke="#7a9dae" stroke-width="1.5"/><path d="M22 11 L28 6 Q31 4 37 4 L44 6 Q48 8 51 12 L52 14 L22 14 Z" fill="#3c6478" opacity=".6"/><circle cx="16" cy="27" r="6" fill="#3c6478"/><circle cx="50" cy="27" r="6" fill="#3c6478"/></svg><div style="font-size:.85rem;font-weight:700;color:var(--text);margin-bottom:6px">No data found — the car's still on its way 🛣️</div><button class="btn" style="margin-top:10px" onclick="loadData()">↻ Retry</button></div>`;return;}if(fcache.length===0&&rawRows.length>0){mc.innerHTML=`<div style="text-align:center;padding:60px 20px;color:var(--muted)"><svg style="width:52px;height:52px;margin:0 auto 12px;display:block" viewBox="0 0 64 40" xmlns="http://www.w3.org/2000/svg"><path d="M6 26 Q4 26 4 22 L6 18 Q10 12 20 11 L26 6 Q30 3 38 3 L46 6 Q52 8 56 14 L60 18 Q62 20 62 22 L62 26 Z" fill="#dfe6ea" stroke="#7a9dae" stroke-width="1.5"/><path d="M22 11 L28 6 Q31 4 37 4 L44 6 Q48 8 51 12 L52 14 L22 14 Z" fill="#3c6478" opacity=".6"/><circle cx="16" cy="27" r="6" fill="#3c6478"/><circle cx="50" cy="27" r="6" fill="#3c6478"/></svg><div style="font-size:.85rem;font-weight:700;color:var(--text);margin-bottom:6px">No rows match current filters — wrong turn 🚧</div><div style="font-size:.7rem;margin-bottom:12px">${rawRows.length} total rows loaded.</div><button class="btn" onclick="clearAll()">✕ Clear all filters</button></div>`;return;}if(activeLoc==='__totalsubmit__'){mc.innerHTML='';if(cmpRes)mc.appendChild(cmpRes);renderTotalSubmitSection(mc);return;}if(activeLoc==='__topperf__'){mc.innerHTML='';if(cmpRes)mc.appendChild(cmpRes);renderTopPerformersSection(mc);return;}const locsToRender=activeLoc==='__all__'?locations:[activeLoc];mc.innerHTML='';if(cmpRes)mc.appendChild(cmpRes);if(locations.length===0||locColIdx<0){const wrap=document.createElement('div');wrap.className='loc-section visible';mc.appendChild(wrap);renderLocSection(wrap,null,fcache);return;}locsToRender.forEach(loc=>{const locRows=fcache.filter(r=>String(r[locColIdx]||'').trim()===loc);const wrap=document.createElement('div');wrap.className='loc-section visible';mc.appendChild(wrap);renderLocSection(wrap,loc,locRows);});}
function buildSpeedometer(pct,color){
  pct=Math.max(0,Math.min(100,Math.round(pct)));
  const angle=-90+(pct/100)*180,rad=angle*Math.PI/180,cx=40,cy=40,r=30;
  const nx=cx+r*0.7*Math.sin(rad),ny=cy-r*0.7*Math.cos(rad);
  return `<svg viewBox="0 0 80 46" style="width:64px;height:38px"><path d="M8 40 A32 32 0 0 1 72 40" fill="none" stroke="var(--border)" stroke-width="6" stroke-linecap="round"/><path d="M8 40 A32 32 0 0 1 72 40" fill="none" stroke="${color}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${pct*1.005},1000"/><line x1="${cx}" y1="${cy}" x2="${nx}" y2="${ny}" stroke="${color}" stroke-width="2.5" stroke-linecap="round"/><circle cx="${cx}" cy="${cy}" r="3" fill="${color}"/></svg><div style="font-family:var(--mono);font-weight:800;font-size:.62rem;color:${color};margin-top:-4px">${pct}%</div>`;
}
function renderTotalSubmitSection(mc){
  const rows=fcache;
  const qIdx=hdrs.findIndex(h=>h.toLowerCase()==='queue name');
  const mIdx=hdrs.findIndex(h=>h.toLowerCase()==='modality');
  const passIdx=hdrs.findIndex(h=>h.toLowerCase()==='pass');
  const pcIdx=sIdx['Pc No'];
  const qMap={},qDetailMap={};
  rows.forEach(r=>{
    const qv=qIdx>=0?String(r[qIdx]||'').trim():'';
    const mv=mIdx>=0?String(r[mIdx]||'').trim():'';
    const pv=passIdx>=0?String(r[passIdx]||'').trim():'';
    if(!qv)return;
    qMap[qv]=(qMap[qv]||0)+1;
    if(mv&&pv){
      if(!qDetailMap[qv])qDetailMap[qv]={};
      if(!qDetailMap[qv][mv])qDetailMap[qv][mv]={};
      qDetailMap[qv][mv][pv]=(qDetailMap[qv][mv][pv]||0)+1;
    }
  });
  const allMods=[...new Set(rows.map(r=>mIdx>=0?String(r[mIdx]||'').trim():'').filter(Boolean))].sort();
  const allPasses=[...new Set(rows.map(r=>passIdx>=0?String(r[passIdx]||'').trim():'').filter(Boolean))].sort();
  const modColor=makeModColor();
  allMods.forEach(m=>modColor(m));

  const grandTotal=Object.values(qMap).reduce((a,b)=>a+b,0);
  const header=document.createElement('div');
  header.className='loc-hdr';
  const coveragePct=rawRows.length?Math.round(rows.length/rawRows.length*100):0;
  header.innerHTML=`<div class="loc-hdr-name">📊 Total Submit — All Queues</div><div class="loc-stats"><div class="loc-stat"><div class="sv anim-num" data-anim-num="${grandTotal}">0</div><div class="sl">Total Submits</div></div><div class="loc-stat"><div class="sv anim-num" data-anim-num="${Object.keys(qMap).length}">0</div><div class="sl">Queues</div></div><div class="loc-stat" style="display:flex;flex-direction:column;align-items:center">${buildSpeedometer(coveragePct,'#0b6fd1')}<div class="sl">Coverage</div></div></div>`;
  mc.appendChild(header);
  setTimeout(animateAllNums,50);

  function mkGroupedThead(nl){
    const mh=allMods.map(m=>{const col=modColor(m);const sp=allPasses.length||1;return `<th colspan="${sp}" style="background:var(--elevated);color:${col};font-size:.55rem;padding:5px 8px;text-align:center;border-bottom:1px solid var(--border);border-left:2px solid ${col}30;font-weight:700;white-space:nowrap">${esc(m)}</th>`;}).join('');
    const ph=allMods.map(m=>{const col=modColor(m);return allPasses.map((pv,pi)=>`<th style="background:var(--elevated);color:${col};font-size:.52rem;padding:4px 6px;text-align:center;border-bottom:1.5px solid var(--border);${pi===0?'border-left:2px solid '+col+'30;':''}font-weight:600;white-space:nowrap;opacity:.85">${esc(pv)}</th>`).join('');}).join('');
    return `<thead><tr><th rowspan="2" style="background:var(--elevated);color:var(--text-soft);font-size:.55rem;padding:7px 10px;text-align:left;border-bottom:1.5px solid var(--border);font-weight:700;vertical-align:bottom;white-space:nowrap">${nl}</th>${mh}<th rowspan="2" style="background:var(--elevated);color:var(--text-soft);font-size:.55rem;padding:7px 10px;text-align:right;border-bottom:1.5px solid var(--border);font-weight:700;vertical-align:bottom">Total</th></tr><tr>${ph}</tr></thead>`;
  }
  function mkGroupedCells(d){
    return allMods.map(m=>{const col=modColor(m);return allPasses.map((pv,pi)=>{const c=(d[m]||{})[pv]||0;return `<td style="padding:4px 6px;text-align:center;font-size:.65rem;font-weight:${c?'700':'400'};color:${c?col:'var(--muted)'};font-family:var(--mono);${pi===0?'border-left:2px solid '+col+'20;':''}">${c||'—'}</td>`;}).join('');}).join('');
  }
  function mkGroupedFootCells(maps){
    return allMods.map(m=>{const col=modColor(m);return allPasses.map((pv,pi)=>{const t=maps.reduce((s,d)=>s+((d[m]||{})[pv]||0),0);return `<td style="padding:5px 6px;text-align:center;font-size:.65rem;font-weight:800;color:${t?col:'var(--muted)'};font-family:var(--mono);${pi===0?'border-left:2px solid '+col+'20;':''}">${t||'—'}</td>`;}).join('');}).join('');
  }

  const queues=Object.keys(qMap).sort((a,b)=>qMap[b]-qMap[a]);
  const bodyRows=queues.map(q=>{
    const total=qMap[q];
    const pct=grandTotal?Math.round(total/grandTotal*100):0;
    const cells=mkGroupedCells(qDetailMap[q]||{});
    return `<tr style="border-bottom:1px solid var(--border-light)"><td style="padding:6px 10px;color:var(--text);font-size:.68rem;font-weight:600;white-space:nowrap">${esc(q)}</td>${cells}<td style="padding:6px 10px;text-align:right"><div style="display:flex;align-items:center;gap:5px;justify-content:flex-end"><div style="width:60px;height:4px;background:var(--border);border-radius:2px;overflow:hidden"><div style="width:${pct}%;height:100%;background:var(--accent);border-radius:2px"></div></div><span style="font-size:.7rem;font-family:var(--mono);color:var(--accent);font-weight:800;min-width:28px;text-align:right">${total}</span></div></td></tr>`;
  }).join('');
  const footCells=mkGroupedFootCells(Object.values(qDetailMap));

  const sec=document.createElement('div');
  sec.className='sec';
  sec.innerHTML=`<div class="sec-hd"><span class="sec-t">📊 Total Submit — Queue Breakdown (Modality × Pass)</span><span class="sec-m">${queues.length} queues · ${grandTotal} total</span></div><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:.68rem">${mkGroupedThead('Queue')}<tbody>${bodyRows||`<tr><td colspan="99" style="text-align:center;padding:22px;color:var(--muted)">No queue data.</td></tr>`}</tbody><tfoot><tr style="border-top:1px solid var(--border);background:var(--elevated)"><td style="padding:8px 10px;font-size:.72rem;font-weight:800;color:var(--text)">🏆 Grand Total (All Rooms)</td>${footCells}<td style="padding:8px 10px;text-align:right;font-size:.75rem;font-weight:900;color:var(--accent);font-family:var(--mono)">${grandTotal}</td></tr></tfoot></table></div>`;
  mc.appendChild(sec);

  if(locColIdx>=0){
    const uMap={},uDetailMap={};
    rows.forEach(r=>{
      const uv=String(r[locColIdx]||'').trim();
      const mv=mIdx>=0?String(r[mIdx]||'').trim():'';
      const pv=passIdx>=0?String(r[passIdx]||'').trim():'';
      if(!uv)return;
      uMap[uv]=(uMap[uv]||0)+1;
      if(mv&&pv){
        if(!uDetailMap[uv])uDetailMap[uv]={};
        if(!uDetailMap[uv][mv])uDetailMap[uv][mv]={};
        uDetailMap[uv][mv][pv]=(uDetailMap[uv][mv][pv]||0)+1;
      }
    });
    const units=Object.keys(uMap).sort((a,b)=>uMap[b]-uMap[a]);
    const uGrandTotal=Object.values(uMap).reduce((a,b)=>a+b,0);
    const uBodyRows=units.map(u=>{
      const total=uMap[u];
      const pct=uGrandTotal?Math.round(total/uGrandTotal*100):0;
      const cells=mkGroupedCells(uDetailMap[u]||{});
      return `<tr style="border-bottom:1px solid var(--border-light)"><td style="padding:6px 10px;color:var(--text);font-size:.68rem;font-weight:600;white-space:nowrap">📍 ${esc(u)}</td>${cells}<td style="padding:6px 10px;text-align:right"><div style="display:flex;align-items:center;gap:5px;justify-content:flex-end"><div style="width:60px;height:4px;background:var(--border);border-radius:2px;overflow:hidden"><div style="width:${pct}%;height:100%;background:var(--accent);border-radius:2px"></div></div><span style="font-size:.7rem;font-family:var(--mono);color:var(--accent);font-weight:800;min-width:28px;text-align:right">${total}</span></div></td></tr>`;
    }).join('');
    const uFootCells=mkGroupedFootCells(Object.values(uDetailMap));
    const uSec=document.createElement('div');
    uSec.className='sec';
    uSec.innerHTML=`<div class="sec-hd"><span class="sec-t">🏭 Total Submit — Unit Breakdown (Modality × Pass)</span><span class="sec-m">${units.length} units · ${uGrandTotal} total</span></div><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:.68rem">${mkGroupedThead('Unit')}<tbody>${uBodyRows||`<tr><td colspan="99" style="text-align:center;padding:22px;color:var(--muted)">No unit data.</td></tr>`}</tbody><tfoot><tr style="border-top:1px solid var(--border);background:var(--elevated)"><td style="padding:8px 10px;font-size:.72rem;font-weight:800;color:var(--text)">🏆 Grand Total (All Units)</td>${uFootCells}<td style="padding:8px 10px;text-align:right;font-size:.75rem;font-weight:900;color:var(--accent);font-family:var(--mono)">${uGrandTotal}</td></tr></tfoot></table></div>`;
    mc.appendChild(uSec);
  }
}
function renderTopPerformersSection(mc){
  const rows=fcache;
  const qtcIdx=hdrs.findIndex(h=>h.toLowerCase()==='qtc name');
  const labIdx=hdrs.findIndex(h=>h.toLowerCase()==='labeler name');
  const header=document.createElement('div');
  header.className='loc-hdr';
  header.innerHTML=`<div class="loc-hdr-name">🏆 Top Performers — QTC &amp; Labeler</div><div class="loc-stats"><div class="loc-stat"><div class="sv anim-num" data-anim-num="${rows.length}">0</div><div class="sl">Rows Counted</div></div></div>`;
  mc.appendChild(header);
  setTimeout(animateAllNums,50);
  renderTopQtcTotalSection(mc,rows,qtcIdx);
  renderTopLabelerTotalSection(mc,rows,labIdx);
}
function renderTopTotalSection(mc,rows,nameIdx,cfg){
  if(nameIdx<0)return;
  const mIdx=hdrs.findIndex(h=>h.toLowerCase()==='modality');
  const passIdx=hdrs.findIndex(h=>h.toLowerCase()==='pass');
  const nameMap={},detailMap={};
  rows.forEach(r=>{
    const name=String(r[nameIdx]||'').trim();if(!name)return;
    const mv=mIdx>=0?String(r[mIdx]||'').trim():'';
    const pv=passIdx>=0?String(r[passIdx]||'').trim():'';
    nameMap[name]=(nameMap[name]||0)+1;
    if(mv&&pv){
      if(!detailMap[name])detailMap[name]={};
      if(!detailMap[name][mv])detailMap[name][mv]={};
      detailMap[name][mv][pv]=(detailMap[name][mv][pv]||0)+1;
    }
  });
  const allMods=[...new Set(rows.map(r=>mIdx>=0?String(r[mIdx]||'').trim():'').filter(Boolean))].sort();
  const allPasses=[...new Set(rows.map(r=>passIdx>=0?String(r[passIdx]||'').trim():'').filter(Boolean))].sort();
  const modColor=makeModColor();
  allMods.forEach(m=>modColor(m));
  const sorted=Object.entries(nameMap).sort((a,b)=>b[1]-a[1]);
  const grandTotal=sorted.reduce((s,[,c])=>s+c,0);
  if(!sorted.length)return;
  function mkThead(){
    const mh=allMods.map(m=>{const col=modColor(m);const sp=allPasses.length||1;return `<th colspan="${sp}" style="position:sticky;top:0;z-index:3;background:var(--elevated);color:${col};font-size:.55rem;padding:5px 8px;text-align:center;border-bottom:1px solid var(--border);border-left:2px solid ${col}30;font-weight:700;white-space:nowrap">${esc(m)}</th>`;}).join('');
    const ph=allMods.map(m=>{const col=modColor(m);return allPasses.map((pv,pi)=>`<th style="position:sticky;top:24px;z-index:3;background:var(--elevated);color:${col};font-size:.52rem;padding:4px 6px;text-align:center;border-bottom:1.5px solid var(--border);${pi===0?'border-left:2px solid '+col+'30;':''}font-weight:600;white-space:nowrap;opacity:.85">${esc(pv)}</th>`).join('');}).join('');
    return `<thead><tr><th rowspan="2" style="position:sticky;top:0;z-index:4;background:var(--elevated);color:var(--text-soft);font-size:.55rem;padding:7px 10px;text-align:left;border-bottom:1.5px solid var(--border);font-weight:700;vertical-align:bottom;white-space:nowrap">${cfg.label}</th>${mh}<th rowspan="2" style="position:sticky;top:0;z-index:4;background:var(--elevated);color:var(--text-soft);font-size:.55rem;padding:7px 10px;text-align:right;border-bottom:1.5px solid var(--border);font-weight:700;vertical-align:bottom">Total</th></tr><tr>${ph}</tr></thead>`;
  }
  function mkCells(d){
    return allMods.map(m=>{const col=modColor(m);return allPasses.map((pv,pi)=>{const c=(d[m]||{})[pv]||0;return `<td style="padding:4px 6px;text-align:center;font-size:.65rem;font-weight:${c?'700':'400'};color:${c?col:'var(--muted)'};font-family:var(--mono);${pi===0?'border-left:2px solid '+col+'20;':''}">${c||'—'}</td>`;}).join('');}).join('');
  }
  function mkFoot(){
    return allMods.map(m=>{const col=modColor(m);return allPasses.map((pv,pi)=>{const t=Object.values(detailMap).reduce((s,d)=>s+((d[m]||{})[pv]||0),0);return `<td style="padding:5px 6px;text-align:center;font-size:.65rem;font-weight:800;color:${t?col:'var(--muted)'};font-family:var(--mono);${pi===0?'border-left:2px solid '+col+'20;':''}">${t||'—'}</td>`;}).join('');}).join('');
  }

  const top3=sorted.slice(0,3);
  const podiumHtml=buildPodium(top3,'var(--accent)');

  const rest=sorted.slice(3);
  const max=sorted.length?sorted[0][1]:0;
  const bodyRows=rest.map(([name,total],i)=>{
    const rank=i+4;
    const pct=max?Math.round(total/max*100):0;
    const cells=mkCells(detailMap[name]||{});
    return `<tr style="border-bottom:1px solid var(--border-light)"><td style="padding:6px 10px;color:var(--text);font-size:.68rem;font-weight:600;white-space:nowrap"><div style="display:flex;align-items:center;gap:5px"><span style="color:var(--muted);font-family:var(--mono);font-size:.52rem;min-width:20px">#${rank}</span>${esc(name)}</div></td>${cells}<td style="padding:6px 10px;text-align:right"><div style="display:flex;align-items:center;gap:5px;justify-content:flex-end"><div style="width:60px;height:4px;background:var(--border);border-radius:2px;overflow:hidden"><div style="width:${pct}%;height:100%;background:var(--accent);border-radius:2px"></div></div><span style="font-size:.7rem;font-family:var(--mono);color:var(--accent);font-weight:800;min-width:28px;text-align:right">${total}</span></div></td></tr>`;
  }).join('');
  const footCells=mkFoot();

  const sec=document.createElement('div');
  sec.className='sec';
  sec.innerHTML=`<div class="sec-hd"><span class="sec-t">${cfg.icon} Top ${cfg.title} — Total Submit (All Modality × Pass)</span><span class="sec-m">${sorted.length} ${cfg.plural} · ${grandTotal} total<span class="fchip no-shot" style="margin-left:8px" onclick="shotTopPerf('${cfg.kind}',this)" title="Screenshot split by Lidar / Lane Line × FP / QA">📸 Screenshot</span></span></div>
  ${podiumHtml}
  ${rest.length?`<div style="overflow-x:auto;max-height:360px;overflow-y:auto"><table style="width:100%;border-collapse:collapse;font-size:.68rem">${mkThead()}<tbody>${bodyRows}</tbody><tfoot><tr style="border-top:1px solid var(--border);background:var(--elevated)"><td style="padding:8px 10px;font-size:.72rem;font-weight:800;color:var(--text)">🏆 Grand Total</td>${footCells}<td style="padding:8px 10px;text-align:right;font-size:.75rem;font-weight:900;color:var(--accent);font-family:var(--mono)">${grandTotal}</td></tr></tfoot></table></div>`:''}`;
  mc.appendChild(sec);
}
function renderTopQtcTotalSection(mc,rows,idx){renderTopTotalSection(mc,rows,idx,{label:'QTC',plural:'QTC',icon:'🏷️',title:'QTC',kind:'qtc'});}
function renderTopLabelerTotalSection(mc,rows,idx){renderTopTotalSection(mc,rows,idx,{label:'Labeler',plural:'Labelers',icon:'👤',title:'Labeler',kind:'labeler'});}
function buildPodium(sorted,col){
  const top3=[sorted[0]||null,sorted[1]||null,sorted[2]||null];
  const fourth=sorted[3]||null;
  const order=[1,0,2];
  const ranks=[2,1,3];
  const heights=[52,72,38];
  const medals=['🥈','🥇','🥉'];
  const podiumHtml=`<div class="podium">${order.map((idx,pos)=>{
    const item=top3[idx];
    const h=heights[pos];
    if(!item){
      return `<div class="podium-item podium-empty"><span class="podium-medal">${medals[pos]}</span><span class="podium-name">—</span><span class="podium-val">0</span><div class="podium-bar" style="height:${h}px;background:${col}22;border:2px dashed ${col}44;border-bottom:none;">${ranks[pos]}</div></div>`;
    }
    const[name,val]=item;
    return `<div class="podium-item"><span class="podium-medal">${medals[pos]}</span><span class="podium-name" title="${esc(name)}">${esc(name)}</span><span class="podium-val" style="color:${col}">${val}</span><div class="podium-bar" style="height:${h}px;background:linear-gradient(180deg,${col}cc,${col}88);border:2px solid ${col};border-bottom:none;">${ranks[pos]}</div></div>`;
  }).join('')}</div>`;
  const restHtml=fourth?`<div class="catrow podium-rest"><span class="catname">🏅 ${esc(fourth[0])}</span><div class="catbar"><div class="catbar-fill" style="width:${top3[0]?Math.round(fourth[1]/top3[0][1]*100):0}%;background:${col}"></div></div><span class="catval" style="color:${col}">${fourth[1]}</span></div>`:'';
  return podiumHtml+restHtml;
}
function renderTopCategoryCards(mc,icon,title,rows,nameIdx){
  if(nameIdx<0)return;
  const mIdx=hdrs.findIndex(h=>h.toLowerCase()==='modality');
  const passIdx=hdrs.findIndex(h=>h.toLowerCase()==='pass');
  const CATS=[
    {mod:'Lane Line',pass:'FP',modLbl:'Lane Line',ic:'🛣️',col:'var(--success)'},
    {mod:'Lane Line',pass:'QA',modLbl:'Lane Line',ic:'🛣️',col:'var(--warning)'},
    {mod:'Lidar',pass:'FP',modLbl:'Lidar',ic:'📡',col:'var(--accent)'},
    {mod:'Lidar',pass:'QA',modLbl:'Lidar',ic:'📡',col:'#8b5cf6'}
  ];
  const catMaps=CATS.map(c=>({...c,map:{}}));
  rows.forEach(r=>{
    const name=String(r[nameIdx]||'').trim();
    const mv=mIdx>=0?String(r[mIdx]||'').trim():'';
    const pv=passIdx>=0?String(r[passIdx]||'').trim():'';
    if(!name||!mv||!pv)return;
    const cm=catMaps.find(c=>c.mod===mv&&c.pass===pv);
    if(cm)cm.map[name]=(cm.map[name]||0)+1;
  });
  const cardsHtml=catMaps.map(c=>{
    const sorted=Object.entries(c.map).sort((a,b)=>b[1]-a[1]).slice(0,4);
    const total=sorted.reduce((s,[,v])=>s+v,0);
    const inner=sorted.length?buildPodium(sorted,c.col):`<div class="catempty">No data</div>`;
    return `<div class="catcard" style="border-top-color:${c.col}"><div class="catcard-hd"><span class="cc-ic">${c.ic}</span><span class="cc-lbl">${esc(c.modLbl)}</span><span class="cc-badge" style="background:${c.col}22;color:${c.col};border:1.5px solid ${c.col}55">${esc(c.pass)}</span><span class="cc-cnt">${total} total</span></div>${inner}</div>`;
  }).join('');
  const sec=document.createElement('div');
  sec.className='sec';
  sec.innerHTML=`<div class="sec-hd"><span class="sec-t">${icon} ${title}</span><span class="sec-m">Top 4 per category</span></div><div class="catgrid">${cardsHtml}</div>`;
  mc.appendChild(sec);
}
function renderLocSection(wrap,locName,rows){
  const pi=sIdx['Pc No'],qi=hdrs.findIndex(h=>h.toLowerCase()==='queue name'),li=hdrs.findIndex(h=>h.toLowerCase()==='labeler name');
  const ds=new Set(),qs=new Set(),ls=new Set();
  rows.forEach(r=>{if(pi!==undefined)ds.add(String(r[pi]||'').trim());if(qi>=0)qs.add(String(r[qi]||'').trim());if(li>=0)ls.add(String(r[li]||'').trim());});
  ds.delete('');qs.delete('');ls.delete('');const locKey=locName||'all';
  const hdrDiv=document.createElement('div');hdrDiv.className='loc-hdr';
  hdrDiv.innerHTML=`<div class="loc-hdr-name">${locName?'📍 '+esc(locName):'🌐 All Locations'}</div><div class="loc-stats"><div class="loc-stat"><div class="sv anim-num" data-anim-num="${rows.length}">0</div><div class="sl">Total Rows</div></div><div class="loc-stat"><div class="sv anim-num" data-anim-num="${ds.size}">0</div><div class="sl">Devices</div></div><div class="loc-stat"><div class="sv anim-num" data-anim-num="${qs.size}">0</div><div class="sl">Queues</div></div><div class="loc-stat"><div class="sv anim-num" data-anim-num="${ls.size}">0</div><div class="sl">Labelers</div></div></div>`;
  wrap.appendChild(hdrDiv);setTimeout(animateAllNums,50);
  const devSec=document.createElement('div');devSec.className='sec';
  devSec.innerHTML=`<div class="sec-hd"><span class="sec-t">🖥️ Device Submit Counts</span><span class="sec-m" id="devMeta_${sid(locKey)}">—</span></div><div id="cgrid_${sid(locKey)}" class="cgrid"></div>`;
  wrap.appendChild(devSec);renderCards(locKey,rows);
  const tblSec=document.createElement('div');tblSec.className='sec';
  tblSec.innerHTML=`<div class="sec-hd"><span class="sec-t">📋 Row Detail</span><span class="sec-m" id="tblMeta_${sid(locKey)}">—</span></div><div class="ttbar"><input class="srch" id="srch_${sid(locKey)}" placeholder="🔍  Search…" oninput="locSrch('${locKey}',this.value)"/><span class="rcnt" id="rc_${sid(locKey)}">0 rows</span></div><div class="tbl-w" id="tbl_${sid(locKey)}"></div><div class="pgbar" id="pg_${sid(locKey)}" style="display:none"></div>`;
  wrap.appendChild(tblSec);renderLocTable(locKey,rows,0);
  const qIdx=hdrs.findIndex(h=>h.toLowerCase()==='queue name');
  const mIdx=hdrs.findIndex(h=>h.toLowerCase()==='modality');
  const passIdx=hdrs.findIndex(h=>h.toLowerCase()==='pass');
  const obIdx=hdrs.findIndex(h=>h.toLowerCase()==='object count');
  const qMap={},qDetailMap={},modPassMap={};
  let totalObjects=0,objRowCount=0;
  const modColor=makeModColor();
  rows.forEach(r=>{const qv=qIdx>=0?String(r[qIdx]||'').trim():'';const mv=mIdx>=0?String(r[mIdx]||'').trim():'';const pv=passIdx>=0?String(r[passIdx]||'').trim():'';if(qv)qMap[qv]=(qMap[qv]||0)+1;if(qv&&mv&&pv){if(!qDetailMap[qv])qDetailMap[qv]={};if(!qDetailMap[qv][mv])qDetailMap[qv][mv]={};qDetailMap[qv][mv][pv]=(qDetailMap[qv][mv][pv]||0)+1;}if(mv&&pv){const k=mv+' — '+pv;modPassMap[k]=(modPassMap[k]||0)+1;}if(obIdx>=0){const n=parseFloat(String(r[obIdx]||''));if(!isNaN(n)){totalObjects+=n;objRowCount++;}}});
  const allMods=[...new Set(rows.map(r=>mIdx>=0?String(r[mIdx]||'').trim():'').filter(Boolean))].sort();
  const allPasses=[...new Set(rows.map(r=>passIdx>=0?String(r[passIdx]||'').trim():'').filter(Boolean))].sort();
  allMods.forEach(m=>modColor(m));
  function mkGroupedThead(nl){const mh=allMods.map(m=>{const col=modColor(m);const sp=allPasses.length||1;return`<th colspan="${sp}" style="background:var(--elevated);color:${col};font-size:.55rem;padding:5px 8px;text-align:center;border-bottom:1px solid var(--border);border-left:2px solid ${col}30;font-weight:700;white-space:nowrap">${esc(m)}</th>`;}).join('');const ph=allMods.map(m=>{const col=modColor(m);return allPasses.map((pv,pi)=>`<th style="background:var(--elevated);color:${col};font-size:.52rem;padding:4px 6px;text-align:center;border-bottom:1.5px solid var(--border);${pi===0?'border-left:2px solid '+col+'30;':''}font-weight:600;white-space:nowrap;opacity:.85">${esc(pv)}</th>`).join('');}).join('');return`<thead><tr><th rowspan="2" style="background:var(--elevated);color:var(--text-soft);font-size:.55rem;padding:7px 10px;text-align:left;border-bottom:1.5px solid var(--border);font-weight:700;vertical-align:bottom;white-space:nowrap">${nl}</th>${mh}<th rowspan="2" style="background:var(--elevated);color:var(--text-soft);font-size:.55rem;padding:7px 10px;text-align:right;border-bottom:1.5px solid var(--border);font-weight:700;vertical-align:bottom">Total</th></tr><tr>${ph}</tr></thead>`;}
  function mkGroupedCells(d){return allMods.map(m=>{const col=modColor(m);return allPasses.map((pv,pi)=>{const c=(d[m]||{})[pv]||0;return`<td style="padding:4px 6px;text-align:center;font-size:.65rem;font-weight:${c?'700':'400'};color:${c?col:'var(--muted)'};font-family:var(--mono);${pi===0?'border-left:2px solid '+col+'20;':''}">${c||'—'}</td>`;}).join('');}).join('');}
  function mkGroupedFootCells(maps){return allMods.map(m=>{const col=modColor(m);return allPasses.map((pv,pi)=>{const t=maps.reduce((s,d)=>s+((d[m]||{})[pv]||0),0);return`<td style="padding:5px 6px;text-align:center;font-size:.65rem;font-weight:800;color:${t?col:'var(--muted)'};font-family:var(--mono);${pi===0?'border-left:2px solid '+col+'20;':''}">${t||'—'}</td>`;}).join('');}).join('');}
  const mkQueueSummary=()=>{const queues=Object.keys(qMap).sort();if(!queues.length)return null;const grandTotal=Object.values(qMap).reduce((a,b)=>a+b,0);const subRows=queues.map(q=>{const total=qMap[q];const pct=grandTotal?Math.round(total/grandTotal*100):0;const cells=mkGroupedCells(qDetailMap[q]||{});return`<tr style="border-bottom:1px solid var(--border-light)"><td style="padding:6px 10px;color:var(--text);font-size:.68rem;font-weight:600;white-space:nowrap">${esc(q)}</td>${cells}<td style="padding:6px 10px;text-align:right"><div style="display:flex;align-items:center;gap:5px;justify-content:flex-end"><div style="width:50px;height:3px;background:var(--border);border-radius:2px;overflow:hidden"><div style="width:${pct}%;height:100%;background:var(--accent);border-radius:2px"></div></div><span style="font-size:.68rem;font-family:var(--mono);color:var(--accent);font-weight:700;min-width:24px;text-align:right">${total}</span></div></td></tr>`;}).join('');const footCells=mkGroupedFootCells(Object.values(qDetailMap));const sec=document.createElement('div');sec.className='sec';sec.innerHTML=`<div class="sec-hd"><span class="sec-t">📋 Queue — Total Submits</span><span class="sec-m">${queues.length} queues · ${grandTotal} total</span></div><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:.68rem">${mkGroupedThead('Queue')}<tbody>${subRows}</tbody><tfoot><tr style="border-top:1px solid var(--border)"><td style="padding:6px 10px;font-size:.68rem;font-weight:700;color:var(--text-soft)">Total</td>${footCells}<td style="padding:6px 10px;text-align:right;font-size:.68rem;font-weight:800;color:var(--accent);font-family:var(--mono)">${grandTotal}</td></tr></tfoot></table></div>`;return sec;};
  const mkSummary=(icon,title,dataMap)=>{if(!Object.keys(dataMap).length)return null;const sorted=Object.entries(dataMap).sort((a,b)=>b[1]-a[1]);const total=sorted.reduce((s,[,c])=>s+c,0);const rows2=sorted.map(([k,c])=>{const pct=total?Math.round(c/total*100):0;return`<tr><td style="padding:6px 10px;color:var(--text);font-size:.65rem;max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(k)}</td><td style="padding:6px 10px;text-align:right"><div style="display:flex;align-items:center;gap:5px;justify-content:flex-end"><div style="width:70px;height:4px;background:var(--border);border-radius:2px;overflow:hidden"><div style="width:${pct}%;height:100%;background:var(--primary);border-radius:2px"></div></div><span style="font-size:.65rem;font-family:var(--mono);color:var(--primary);min-width:26px;text-align:right;font-weight:700">${c}</span><span style="font-size:.55rem;color:var(--muted);min-width:28px;text-align:right">${pct}%</span></div></td></tr>`;}).join('');const sec=document.createElement('div');sec.className='sec';sec.innerHTML=`<div class="sec-hd"><span class="sec-t">${icon} ${title}</span><span class="sec-m">${sorted.length} values · ${total} total</span></div><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:.65rem"><thead><tr><th style="position:sticky;top:0;background:var(--elevated);color:var(--text-soft);text-transform:uppercase;font-size:.52rem;padding:7px 10px;text-align:left;border-bottom:1.5px solid var(--border);font-weight:700">${title}</th><th style="position:sticky;top:0;background:var(--elevated);color:var(--text-soft);text-transform:uppercase;font-size:.52rem;padding:7px 10px;text-align:right;border-bottom:1.5px solid var(--border);font-weight:700">Submits</th></tr></thead><tbody>${rows2}</tbody><tfoot><tr style="border-top:1px solid var(--border-light)"><td style="padding:6px 10px;font-size:.65rem;font-weight:700;color:var(--text-soft)">Total</td><td style="padding:6px 10px;text-align:right;font-size:.65rem;font-weight:800;color:var(--accent);font-family:var(--mono)">${total}</td></tr></tfoot></table></div>`;return sec;};
  const summaryWrap=document.createElement('div');summaryWrap.style.cssText='display:grid;grid-template-columns:1fr;gap:12px';
  const qSec=mkQueueSummary();const modPassSec=mkSummary('✅','Modality & Pass',modPassMap);
  if(qSec)summaryWrap.appendChild(qSec);if(modPassSec)summaryWrap.appendChild(modPassSec);
  if(obIdx>=0&&objRowCount>0){const objCard=document.createElement('div');objCard.className='sec';objCard.innerHTML=`<div class="sec-hd"><span class="sec-t">🔢 Object Count</span><span class="sec-m">${objRowCount} tasks</span></div><div style="padding:16px 14px;display:flex;align-items:center;gap:16px"><div style="flex:1"><div style="font-size:.52rem;color:var(--muted);text-transform:uppercase;letter-spacing:.6px;margin-bottom:4px;font-weight:700">Total Objects</div><div class="anim-num" data-anim-num="${totalObjects}" style="font-size:1.8rem;font-weight:800;color:var(--accent);font-family:var(--mono);letter-spacing:-1px">0</div><div style="font-size:.55rem;color:var(--muted);margin-top:2px">Across ${objRowCount} tasks</div></div><div style="text-align:right"><div style="font-size:.52rem;color:var(--muted);text-transform:uppercase;letter-spacing:.6px;margin-bottom:4px;font-weight:700">Avg / Task</div><div style="font-size:1.1rem;font-weight:700;color:var(--primary);font-family:var(--mono)">${(totalObjects/objRowCount).toFixed(1)}</div></div></div>`;summaryWrap.appendChild(objCard);setTimeout(animateAllNums,100);}
  if(summaryWrap.children.length)wrap.appendChild(summaryWrap);
  const qtcIdx=hdrs.findIndex(h=>h.toLowerCase()==='qtc name');
  const labIdx=hdrs.findIndex(h=>h.toLowerCase()==='labeler name');
  const qtcMap={},labMap={},qtcDetailMap={},labDetailMap={};
  rows.forEach(r=>{const mv=mIdx>=0?String(r[mIdx]||'').trim():'';const pv=passIdx>=0?String(r[passIdx]||'').trim():'';if(qtcIdx>=0){const qtc=String(r[qtcIdx]||'').trim();if(qtc){qtcMap[qtc]=(qtcMap[qtc]||0)+1;if(mv&&pv){if(!qtcDetailMap[qtc])qtcDetailMap[qtc]={};if(!qtcDetailMap[qtc][mv])qtcDetailMap[qtc][mv]={};qtcDetailMap[qtc][mv][pv]=(qtcDetailMap[qtc][mv][pv]||0)+1;}}}if(labIdx>=0){const lab=String(r[labIdx]||'').trim();if(lab){labMap[lab]=(labMap[lab]||0)+1;if(mv&&pv){if(!labDetailMap[lab])labDetailMap[lab]={};if(!labDetailMap[lab][mv])labDetailMap[lab][mv]={};labDetailMap[lab][mv][pv]=(labDetailMap[lab][mv][pv]||0)+1;}}}});
  const FIXED_FILTERS=[{label:'All',mod:'All',pass:'All'},{label:'Lane Line — FP',mod:'Lane Line',pass:'FP'},{label:'Lane Line — QA',mod:'Lane Line',pass:'QA'},{label:'Lidar — FP',mod:'Lidar',pass:'FP'},{label:'Lidar — QA',mod:'Lidar',pass:'QA'}];
  const FILTER_COLORS={'Lane Line':'#f59e0b','Lidar':'#16a34a','All':'var(--info)'};
  function mkPersonTable(icon,title,nameLabel,dataMap,detailMap,tableId){
    const sorted=Object.entries(dataMap).sort((a,b)=>b[1]-a[1]);if(!sorted.length)return null;
    const sec=document.createElement('div');sec.className='sec';
    const filterBar=document.createElement('div');filterBar.className='sec-hd';filterBar.style.cssText='flex-direction:column;align-items:flex-start;gap:8px;';
    const chips=FIXED_FILTERS.map((f,fi)=>{
      const col=FILTER_COLORS[f.mod]||'var(--info)';const isAll=f.mod==='All';
      const baseStyle=isAll?`border-color:rgba(37,99,235,.3);color:var(--info);background:rgba(37,99,235,.08);`:`border-color:${col}44;color:${col};background:${col}11;`;
      const onStyle=isAll?`border-color:rgba(37,99,235,.7);background:rgba(37,99,235,.18);font-weight:800;`:`border-color:${col};background:${col}22;font-weight:800;`;
      return`<button class="mod-chip" data-fi="${fi}" style="${baseStyle}" data-base="${baseStyle}" data-on="${onStyle}" onclick="filterPersonTable('${tableId}',${fi});event.stopPropagation();">${esc(f.label)}</button>`;
    }).join('');
    filterBar.innerHTML=`<div style="display:flex;align-items:center;justify-content:space-between;width:100%;flex-wrap:wrap;gap:4px"><span class="sec-t">${icon} ${title}</span><span class="sec-m" id="meta_${tableId}">${sorted.length} ${nameLabel} · ${Object.values(dataMap).reduce((a,b)=>a+b,0)} total</span></div><div class="mod-filter-bar" style="padding:0;border:none;background:transparent;gap:5px;">${chips}</div>`;
    sec.appendChild(filterBar);
    const tableWrap=document.createElement('div');tableWrap.id='wrap_'+tableId;tableWrap.style.cssText='overflow-x:auto;max-height:360px;overflow-y:auto;-webkit-overflow-scrolling:touch;';
    sec.appendChild(tableWrap);
    window['_ptData_'+tableId]={sorted,dataMap,detailMap,nameLabel,allMods,allPasses,modColor,mkGroupedThead,mkGroupedCells,mkGroupedFootCells};
    let savedIdx=0;try{savedIdx=parseInt(localStorage.getItem('meeg_ptf_'+tableId))||0;}catch(e){}
    renderPersonTable(tableId,savedIdx);
    return sec;
  }
  function renderPersonTable(tableId,filterIdx){
    const d=window['_ptData_'+tableId];if(!d)return;
    const{sorted,detailMap,nameLabel}=d;
    const wrap=document.getElementById('wrap_'+tableId);if(!wrap)return;
    const f=FIXED_FILTERS[filterIdx]||FIXED_FILTERS[0];
    const isAll=f.mod==='All';
    window['_ptFilter_'+tableId]=filterIdx;
    try{localStorage.setItem('meeg_ptf_'+tableId,filterIdx);}catch(e){}
    const _chipSec=wrap.closest('.sec');
    if(_chipSec){_chipSec.querySelectorAll('[data-fi]').forEach(b=>{const isOn=parseInt(b.dataset.fi)===filterIdx;b.classList.toggle('on',isOn);b.style.cssText=b.dataset.base+(isOn?b.dataset.on:'');});}
    let filteredSorted;
    if(isAll){filteredSorted=sorted.map(([name,total])=>[name,total,null]);}
    else{filteredSorted=sorted.map(([name])=>{const passMap=(detailMap[name]||{})[f.mod]||{};const val=passMap[f.pass]||0;return[name,val,passMap];}).filter(([,t])=>t>0).sort((a,b)=>b[1]-a[1]);}
    const grandTotal=filteredSorted.reduce((s,[,c])=>s+c,0);
    const max=filteredSorted.length?filteredSorted[0][1]:0;
    const metaEl=document.getElementById('meta_'+tableId);
    if(metaEl)metaEl.textContent=`${filteredSorted.length} ${nameLabel} · ${grandTotal} total`;
    if(!filteredSorted.length){wrap.innerHTML='<div class="empty"><span>🔍</span>No data for this filter.</div>';return;}
    const col=isAll?'var(--primary)':FILTER_COLORS[f.mod]||'var(--primary)';
    let thead;
    if(isAll){thead=d.mkGroupedThead(nameLabel);}
    else{const selectedPass=f.pass;thead=`<thead><tr><th style="background:var(--elevated);color:var(--text-soft);font-size:.52rem;padding:6px 8px;text-align:left;border-bottom:1.5px solid var(--border);font-weight:700;white-space:nowrap">${nameLabel}</th><th style="background:var(--elevated);color:${col};font-size:.55rem;padding:5px 8px;text-align:center;border-bottom:1.5px solid var(--border);border-left:2px solid ${col}40;font-weight:800;white-space:nowrap">${esc(f.mod)} — ${esc(selectedPass)}</th><th style="background:var(--elevated);color:var(--text-soft);font-size:.52rem;padding:6px 8px;text-align:right;border-bottom:1.5px solid var(--border);font-weight:700">Total</th></tr></thead>`;}
    const bodyRows=filteredSorted.map(([name,total,passMap],i)=>{
      const pct=max?Math.round(total/max*100):0;
      const medal=i===0?'🥇':i===1?'🥈':i===2?'🥉':`<span style='color:var(--muted);font-family:var(--mono);font-size:.52rem'>#${i+1}</span>`;
      let subCells='';
      if(isAll){subCells=d.mkGroupedCells(detailMap[name]||{});}
      else{const c=(passMap||{})[f.pass]||0;subCells=`<td style="padding:4px 8px;text-align:center;font-size:.7rem;font-weight:${c?'800':'400'};color:${c?col:'var(--muted)'};font-family:var(--mono);border-left:2px solid ${col}20;background:${c?col+'10':'transparent'}">${c||'—'}</td>`;}
      return`<tr style="border-bottom:1px solid var(--border-light)"><td style="padding:5px 8px;font-size:.6rem;color:var(--text);white-space:nowrap"><div style="display:flex;align-items:center;gap:4px"><span style="min-width:16px">${medal}</span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:130px">${esc(name)}</span></div></td>${subCells}<td style="padding:5px 8px;text-align:right"><div style="display:flex;align-items:center;gap:4px;justify-content:flex-end"><div style="width:44px;height:3px;background:var(--border);border-radius:2px;overflow:hidden"><div style="width:${pct}%;height:100%;background:${col};border-radius:2px"></div></div><span style="font-size:.65rem;font-family:var(--mono);color:${col};font-weight:700;min-width:22px;text-align:right">${total}</span></div></td></tr>`;
    }).join('');
    let footCells='';
    if(isAll){footCells=d.mkGroupedFootCells(Object.values(detailMap));}
    else{const t=filteredSorted.reduce((s,[,v])=>s+v,0);footCells=`<td style="padding:5px 8px;text-align:center;font-size:.65rem;font-weight:800;color:${t?col:'var(--muted)'};font-family:var(--mono);border-left:2px solid ${col}20">${t||'—'}</td>`;}
    wrap.innerHTML=`<table style="width:100%;border-collapse:collapse;font-size:.65rem">${thead}<tbody>${bodyRows}</tbody><tfoot><tr style="border-top:1px solid var(--border)"><td style="padding:5px 8px;font-size:.62rem;font-weight:700;color:var(--text-soft)">Total</td>${footCells}<td style="padding:5px 8px;text-align:right;font-size:.65rem;font-weight:800;color:${col};font-family:var(--mono)">${grandTotal}</td></tr></tfoot></table>`;
  }
  window.filterPersonTable=function(tableId,filterIdx){renderPersonTable(tableId,filterIdx);};
  const qtcSec=mkPersonTable('🏷️','Top QTC — Most Submits','QTCs',qtcMap,qtcDetailMap,'qtc_'+sid(locKey));
  const labSec=mkPersonTable('👤','Top Labeler — Most Submits','Labelers',labMap,labDetailMap,'lab_'+sid(locKey));
  if(qtcSec)wrap.appendChild(qtcSec);if(labSec)wrap.appendChild(labSec);
}
function renderCards(locKey,rows){
  const g=document.getElementById('cgrid_'+sid(locKey));const metaEl=document.getElementById('devMeta_'+sid(locKey));
  const pi=sIdx['Pc No'],qi=hdrs.findIndex(h=>h.toLowerCase()==='queue name');
  const ei=hdrs.findIndex(h=>h.toLowerCase()==='yubikey email'),ni=hdrs.findIndex(h=>h.toLowerCase()==='labeler name');
  if(!g)return;
  if(pi===undefined){g.innerHTML='<div class="empty"><span>🖥️</span>"Pc No" column not found.</div>';return;}
  const map={};
  rows.forEach(r=>{
    const pcRaw=String(r[pi]||'').trim();if(!pcRaw)return;
    const pc=pcRaw;const q=qi>=0?String(r[qi]||''):'—';
    const em=ei>=0?String(r[ei]||''):'';const nm=ni>=0?String(r[ni]||''):'';
    const pcNorm=pc.toUpperCase().replace(/[\s\-_.]/g,'');
    const cardType=pcNorm.startsWith('QTC')?'qtc':pcNorm.startsWith('SL')?'sl':pcNorm.startsWith('SV')?'sv':'device';
    const mapKey=cardType!=='device'?pc+'|'+(em||nm||'—'):pc;
    if(!map[mapKey])map[mapKey]={pc,em,nm,total:0,queues:{},cardType};
    map[mapKey].total++;map[mapKey].queues[q]=(map[mapKey].queues[q]||0)+1;
  });
  const sorted=Object.values(map).sort((a,b)=>{
    if((a.cardType!=='device')!==(b.cardType!=='device'))return a.cardType!=='device'?1:-1;
    const na=parseFloat(a.pc),nb=parseFloat(b.pc);if(!isNaN(na)&&!isNaN(nb))return na-nb;
    return String(a.pc).localeCompare(String(b.pc),undefined,{numeric:true});
  });
  if(metaEl)metaEl.textContent=`${sorted.length} device${sorted.length!==1?'s':''}`;
  if(!sorted.length){g.innerHTML='<div class="empty"><span>🌙</span>No data.</div>';return;}
  const pcs=sel['Pc No']||new Set();
  g.innerHTML=sorted.map((d,i)=>{
    const tags=Object.entries(d.queues).sort((a,b)=>b[1]-a[1]).map(([q,c])=>`<span class="qtag">${esc(q)}: ${c}</span>`).join('');
    const cardCls=d.cardType==='qtc'?' qtc-card':d.cardType==='sl'?' sl-card':d.cardType==='sv'?' sv-card':'';
    const badgeIcon=d.cardType==='qtc'?'🏷️':d.cardType==='sl'?'🛡️':d.cardType==='sv'?'🧭':'';
    const label=d.cardType==='device'?'C-'+esc(d.pc):esc(d.pc);
    const badge=d.cardType!=='device'?`<span class="dc-badge">${badgeIcon} ${d.cardType.toUpperCase()}</span>`:'';
    return`<div class="dcard${pcs.has(d.pc)?' sel':''}${cardCls}" style="animation-delay:${Math.min(i*.03,.4)}s" onclick="tgVal('Pc No','${esc(d.pc)}')">
      <div class="dc-top"><span class="dc-pc">${label}${badge}</span><span class="dc-cnt">${d.total}</span></div>
      <div class="dc-meta"><span class="dc-mi">👤</span><span class="dc-mt">${esc(d.nm)||'—'}</span></div>
      <div class="dc-meta"><span class="dc-mi">✉</span><span class="dc-mt">${esc(d.em)||'—'}</span></div>
      <div class="dc-qs">${tags||'<span class="qtag">—</span>'}</div>
    </div>`;
  }).join('');
}

/* ===== PATCH #1: debounce table search (locSrch) ===== */
let _srchDebounce={};
function locSrch(locKey,val){
  if(!locSearch)locSearch={};
  clearTimeout(_srchDebounce[locKey]);
  _srchDebounce[locKey]=setTimeout(()=>{
    locSearch[locKey]=val;
    renderLocTable(locKey,getLocRows(locKey),0);
  },250);
}
function getLocRows(locKey){if(locKey==='all'||locColIdx<0)return fcache;return fcache.filter(r=>String(r[locColIdx]||'').trim()===locKey);}
function renderLocTable(locKey,baseRows,pg){const tblEl=document.getElementById('tbl_'+sid(locKey)),pgEl=document.getElementById('pg_'+sid(locKey));const rcEl=document.getElementById('rc_'+sid(locKey)),metaEl=document.getElementById('tblMeta_'+sid(locKey));if(!tblEl)return;const q=(locSearch[locKey]||'').toLowerCase().trim();let rows=q?baseRows.filter(r=>r.some(c=>String(c??'').toLowerCase().includes(q))):baseRows;if(sortC>=0)rows=[...rows].sort((a,b)=>String(a[sortC]??'').localeCompare(String(b[sortC]??''),undefined,{numeric:true})*sortDr);if(rcEl)rcEl.textContent=`${rows.length} row${rows.length!==1?'s':''}`;if(metaEl)metaEl.textContent=`${rows.length} rows shown`;const tp=Math.max(1,Math.ceil(rows.length/PGSZ));const cp=Math.min(pg,tp-1);const st=cp*PGSZ,en=Math.min(st+PGSZ,rows.length),pr=rows.slice(st,en);const hl=hdrs.map(h=>h.toLowerCase());const linkIdx=hl.findIndex(h=>h==='task link'||h==='link');const objIdx=hl.findIndex(h=>h==='object count');const hiddenCols=new Set(linkIdx>=0&&objIdx>=0?[objIdx]:[]);const thArr=[];hdrs.forEach((h,i)=>{if(hiddenCols.has(i))return;if(!h||h==='—')return;const cls=i===sortC?(sortDr===1?'sa':'sd'):'';thArr.push(`<th class="${cls}" data-ci="${i}">${esc(h)}</th>`);if(i===linkIdx&&objIdx>=0)thArr.push(`<th style="background:var(--elevated);color:var(--text-soft);text-transform:uppercase;font-size:.52rem;padding:6px 8px;border-bottom:1.5px solid var(--border);font-weight:700;white-space:nowrap">Objects</th>`);});const trs=pr.map(r=>{const cells=[];r.forEach((c,ci)=>{if(hiddenCols.has(ci))return;if(!hdrs[ci]||hdrs[ci]==='—')return;const h=hl[ci]||'';let v=c===null||c===undefined?'':String(c);if((h==='task link'||h==='link')&&v.startsWith('http'))v=`<a href="${esc(v)}" target="_blank" rel="noopener">🔗</a>`;else if(h==='queue name'&&v)v=`<span class="tdq">${esc(v)}</span>`;else if(h==='shift'&&v)v=`<span class="tds">${esc(v)}</span>`;else v=esc(v);cells.push(`<td title="${esc(String(c??''))}">${v}</td>`);if(ci===linkIdx&&objIdx>=0){const objVal=String(r[objIdx]??'').trim();const num=parseFloat(objVal);const disp=!isNaN(num)?`<span style="font-family:var(--mono);font-weight:700;color:var(--accent);font-size:.65rem">${num.toLocaleString()}</span>`:`<span style="color:var(--muted);font-size:.62rem">—</span>`;cells.push(`<td style="white-space:nowrap;text-align:right">${disp}</td>`);}});return`<tr>${cells.join('')}</tr>`;}).join('')||`<tr><td colspan="${thArr.length}" style="text-align:center;padding:22px;color:var(--muted)">No rows match.</td></tr>`;window['baseRows_'+sid(locKey)]=baseRows;tblEl.innerHTML=`<table><thead><tr>${thArr.join('')}</tr></thead><tbody>${trs}</tbody></table>`;tblEl.querySelectorAll('thead th[data-ci]').forEach(th=>{const ci=parseInt(th.dataset.ci);th.onclick=()=>srtBy(ci,locKey,baseRows);});if(!pgEl)return;if(tp<=1){pgEl.style.display='none';return;}pgEl.style.display='flex';let pgH=`<button class="pg-btn" onclick="renderLocTable('${locKey}',window['baseRows_${sid(locKey)}'],${cp-1})" ${cp===0?'disabled':''}>‹</button>`;const lo=Math.max(0,cp-2),hi=Math.min(tp-1,cp+2);if(lo>0)pgH+=`<button class="pg-btn" onclick="renderLocTable('${locKey}',window['baseRows_${sid(locKey)}'],0)">1</button>${lo>1?'<span style="color:var(--muted);padding:0 2px;font-size:.58rem">…</span>':''}`;for(let p=lo;p<=hi;p++)pgH+=`<button class="pg-btn${p===cp?' act':''}" onclick="renderLocTable('${locKey}',window['baseRows_${sid(locKey)}'],${p})">${p+1}</button>`;if(hi<tp-1)pgH+=`${hi<tp-2?'<span style="color:var(--muted);padding:0 2px;font-size:.58rem">…</span>':''}<button class="pg-btn" onclick="renderLocTable('${locKey}',window['baseRows_${sid(locKey)}'],${tp-1})">${tp}</button>`;pgH+=`<button class="pg-btn" onclick="renderLocTable('${locKey}',window['baseRows_${sid(locKey)}'],${cp+1})" ${cp===tp-1?'disabled':''}>›</button>`;pgH+=`<span class="pg-inf">${st+1}–${en} / ${rows.length}</span>`;const roadPct=tp>1?Math.round(cp/(tp-1)*100):0;pgH+=`<div class="pg-road"><div class="pg-road-line"></div><div class="pg-road-car" style="left:${roadPct}%">◆</div></div>`;pgEl.innerHTML=pgH;}
function srtBy(ci,locKey,baseRows){if(sortC===ci)sortDr*=-1;else{sortC=ci;sortDr=1;}renderLocTable(locKey,baseRows,0);}
_toastTimer=null;
function showToast(msg){const ex=document.querySelector('.toast');if(ex)ex.remove();if(_toastTimer)clearTimeout(_toastTimer);const t=document.createElement('div');t.className='toast';t.textContent=msg;document.body.appendChild(t);_toastTimer=setTimeout(()=>{t.style.opacity='0';t.style.transform='translateY(10px)';t.style.transition='all .3s';setTimeout(()=>t.remove(),300);},3000);}

/* ===== PATCH #4 (helper): toast with an inline action button (used by Undo Clear All) ===== */
function showToastUndo(msg,actionLabel,actionFn){
  const ex=document.querySelector('.toast');if(ex)ex.remove();if(_toastTimer)clearTimeout(_toastTimer);
  const t=document.createElement('div');t.className='toast';
  const label=document.createElement('span');label.textContent=msg;
  const btn=document.createElement('button');
  btn.textContent=actionLabel;
  btn.style.cssText='margin-left:8px;background:rgba(4,32,43,.15);border:none;border-radius:8px;padding:3px 8px;font-weight:800;cursor:pointer;color:inherit;font-family:inherit;font-size:inherit;';
  btn.onclick=()=>{actionFn();t.remove();};
  t.appendChild(label);t.appendChild(btn);
  document.body.appendChild(t);
  _toastTimer=setTimeout(()=>{t.style.opacity='0';t.style.transform='translateY(10px)';t.style.transition='all .3s';setTimeout(()=>t.remove(),300);},5000);
}
function showErr(msg){document.getElementById('mainContent').innerHTML=`<div class="errbox">⚠️ ${esc(msg)}<div style="margin-top:12px"><button class="btn" onclick="loadData()">↻ Retry</button></div></div>`;document.getElementById('fstrip').innerHTML=`<div style="padding:10px 16px;font-size:.68rem;color:var(--danger)">${esc(msg)}</div>`;document.getElementById('locTabs').innerHTML='';}
function esc(s){return String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}
function shootWebScrollTop(){
  const btn=document.getElementById('scrollTopBtn');
  if(!btn)return;
  const rect=btn.getBoundingClientRect();
  const cx=rect.left+rect.width/2;
  const web=document.createElement('div');
  web.className='web-line';
  web.style.left=(cx-1)+'px';
  web.style.bottom=(window.innerHeight-rect.top)+'px';
  web.style.height='0px';
  document.body.appendChild(web);
  btn.style.transform='scale(.82) rotate(-8deg)';
  requestAnimationFrame(()=>{
    web.style.height=Math.max(rect.top-10,10)+'px';
  });
  setTimeout(()=>{ window.scrollTo({top:0,behavior:'smooth'}); btn.style.transform=''; },140);
  setTimeout(()=>{ web.remove(); },520);
}
function startApp(){
  renderUserChip(false);
  const splash = document.getElementById('splash');
  if (splash) hideSplash();
  const isUnified = !!document.getElementById('mainSidebar');
  if (!isUnified) {
    const isEmbedded = (window !== window.top || location.search.includes('embedded=1'));
    const savedTheme = isEmbedded ? 'light' : (localStorage.getItem('meeg_theme') || 'light');
    document.documentElement.setAttribute('data-theme', savedTheme);
  }
  const btn = document.getElementById('darkBtn');
  if (btn) {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    btn.classList.toggle('active', isDark);
    btn.innerHTML = isDark ? '🌙 Dark' : '☀️ Light';
  }
  applyAutoRefreshUI();
  loadData();
  startVersionPolling();
  fetchQualityData(true);
  startUsersWatch();
}

window.addEventListener('load', async () => {
  const splash = document.getElementById('splash');
  const isUnified = !!document.getElementById('mainSidebar');

  function renderAccessDenied() {
    if (isUnified) {
      console.warn("Analytics: access denied or unauthorized");
      return;
    }
    if (splash && splash.parentNode) splash.remove();
    document.body.innerHTML = `
      <div style="display:flex; flex-direction:column; align-items:center; justify-content:center; min-height:100vh; background:#0f172a; color:#f8fafc; font-family:system-ui, -apple-system, sans-serif; text-align:center; padding:24px;">
        <div style="font-size:3.5rem; margin-bottom:16px;">🔒</div>
        <h2 style="font-size:1.6rem; margin-bottom:10px; font-weight:700; color:#fff;">Access Restricted</h2>
        <p style="color:#94a3b8; max-width:440px; font-size:0.95rem; line-height:1.6; margin-bottom:24px;">
          This intelligence workspace contains operational analytics and is restricted to authorized team members.
        </p>
        <a href="dashboard.html" style="background:#0d9488; color:#fff; padding:12px 28px; border-radius:8px; text-decoration:none; font-weight:600; font-size:0.95rem; box-shadow:0 4px 14px rgba(13,148,136,0.35); transition:all 0.2s;">
          ⬅ Return to Dashboard
        </a>
      </div>
    `;
  }

  try {
    let user = window._currentUser;
    if (!user) {
      try {
        const stored = sessionStorage.getItem("meti_dash_user");
        if (stored) user = JSON.parse(stored);
      } catch(e){}
    }

    if (!user) {
      const res = await apiFetch("/api/me");
      if (!res.ok) {
        if (!isUnified) renderAccessDenied();
        return;
      }
      const data = await res.json();
      if (!data.ok || !data.user) {
        if (!isUnified) renderAccessDenied();
        return;
      }
      user = data.user;
      sessionStorage.setItem("meti_dash_user", JSON.stringify(user));
    }

    const adminEmail = (user.username || 'admin').toLowerCase() + '@meti.internal';
    usersMap[adminEmail] = {
      name: user.full_name || user.username || 'Admin',
      role: (user.role || '').toUpperCase()
    };
    usersLoaded = true;
    startApp();
  } catch(e) {
    console.warn("Analytics start error:", e);
    if (!isUnified) renderAccessDenied();
  }
});

/* =====================================================================
   EXPORT (CSV / Excel) · SHARE LINK (filters in the URL) · QUALITY SCREENSHOT
   ===================================================================== */
const EXT_LIBS={
  xlsx:{url:'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js',ok:()=>typeof XLSX!=='undefined'},
  h2c:{url:'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',ok:()=>typeof html2canvas!=='undefined'}
};
const _libP={};
// loaded on demand only (the first time an Excel export / screenshot is used) so the page itself stays light
function loadLib(key){
  const L=EXT_LIBS[key];if(L.ok())return Promise.resolve();
  if(_libP[key])return _libP[key];
  _libP[key]=new Promise((res,rej)=>{
    const sc=document.createElement('script');sc.src=L.url;sc.async=true;
    const to=setTimeout(()=>{delete _libP[key];rej(new Error('timeout'));},20000);
    sc.onload=()=>{clearTimeout(to);L.ok()?res():(delete _libP[key],rej(new Error('lib missing')));};
    sc.onerror=()=>{clearTimeout(to);delete _libP[key];rej(new Error('load failed'));};
    document.head.appendChild(sc);
  });
  return _libP[key];
}
function downloadBlob(blob,name){
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;
  document.body.appendChild(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},1500);
}
function expStamp(){const n=new Date(),p=x=>String(x).padStart(2,'0');return n.getFullYear()+'-'+p(n.getMonth()+1)+'-'+p(n.getDate())+'_'+p(n.getHours())+p(n.getMinutes());}
function expSafe(s){return String(s||'').replace(/[^\w\u0600-\u06FF.\-]+/g,'_').replace(/^_+|_+$/g,'');}


/* ============ QUICK DATE PRESETS ============ */
function _addDays(d,n){const dt=new Date(d+'T12:00:00');dt.setDate(dt.getDate()+n);return dt.toISOString().substring(0,10);}
function presetDefs(){const t=todayStr||cairoToday();return{today:{d:[t]},yesterday:{d:[_addDays(t,-1)]},thisweek:{w:[getWeekLabel(t)]},lastweek:{w:[getWeekLabel(_addDays(t,-7))]}};}
function presetActive(k){const df=presetDefs()[k];if(!df)return false;if(df.d)return selWeeks.size===0&&selD.size===1&&selD.has(df.d[0]);return selD.size===0&&selWeeks.size===1&&selWeeks.has(df.w[0]);}
function setPreset(k){
  const df=presetDefs()[k];if(!df)return;
  const was=presetActive(k);
  selD.clear();selWeeks.clear();
  if(!was){(df.d||[]).forEach(x=>selD.add(x));(df.w||[]).forEach(x=>selWeeks.add(x));}
  updWeekChip();updDateChip();rdropWeek();rdropDate();applyAll();
}
function injectPresets(){
  const s=document.getElementById('fstrip');if(!s||!(sOpts._dates||[]).length)return;
  const d=document.createElement('div');d.className='presets';
  d.innerHTML=[['today','Today'],['yesterday','Yesterday'],['thisweek','This week'],['lastweek','Last week']].map(([k,l])=>`<span class="preset${presetActive(k)?' on':''}" data-p="${k}" onclick="setPreset('${k}')">${l}</span>`).join('')+'<span class="fsep"></span>';
  s.insertBefore(d,s.firstChild);
}
function updPresets(){document.querySelectorAll('#fstrip .preset').forEach(el=>el.classList.toggle('on',presetActive(el.dataset.p)));}

/* ============ KEYBOARD SHORTCUTS ============ */
document.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  
  if(e.key==='Escape'){if(openK)closeAll();return;}
  const t=e.target,typing=t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.tagName==='SELECT'||t.isContentEditable);
  if(typing)return;
  const ov=document.getElementById('arcsOv');if(ov&&ov.classList.contains('on'))return;
  const k=e.key.toLowerCase();
  if(k==='/'){e.preventDefault();const el=document.getElementById('idFilterInput')||document.querySelector('.srch');if(el){el.focus();el.select&&el.select();}else{tgDrop('__date');const i=document.getElementById('ds___date');if(i)i.focus();}}
  else if(k==='r'){const b=document.getElementById('refreshBtn');if(b&&!b.disabled)loadData();}
  else if(k==='t')setPreset('today');
  else if(k==='y')setPreset('yesterday');
  else if(k==='w')setPreset('thisweek');
  else if(k==='?')showToast('⌨️  /  search · R  refresh · T  today · Y  yesterday · W  this week · Esc  close menus');
});

/* ---------- SCREENSHOT of the Quality "Totals" (Shift + Workforce) — rendered off-screen at high resolution ---------- */
async function shotQualityTotals(btn){
  const src=document.getElementById('qTotalsBox');
  if(!src){showToast('⚠️ Nothing to capture');return;}
  const old=btn?btn.innerHTML:'';
  if(btn){btn.innerHTML='⏳ Rendering…';btn.style.pointerEvents='none';}
  let stage=null;
  try{
    await loadLib('h2c');
    if(document.fonts&&document.fonts.ready)await document.fonts.ready;
    const bg=(getComputedStyle(document.documentElement).getPropertyValue('--bg')||'').trim()||'#eef2f7';
    stage=document.createElement('div');stage.className='shot-stage';stage.style.background=bg;
    stage.innerHTML=`<div class="shot-head"><div class="shot-title">📊 MEEG Quality — Shift &amp; Workforce</div><div class="shot-sub">${esc(src.getAttribute('data-week')||'')} · ${esc(new Date().toLocaleString())}</div></div>`;
    const clone=src.cloneNode(true);clone.removeAttribute('id');
    clone.querySelectorAll('.no-shot').forEach(e=>e.remove());
    stage.appendChild(clone);
    document.body.appendChild(stage);
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    const scale=Math.min(5,Math.max(3,(window.devicePixelRatio||1)*2));   // 3×–5× — sharp enough to zoom into
    const canvas=await html2canvas(stage,{scale,backgroundColor:bg,useCORS:true,logging:false,scrollX:0,scrollY:0,
      onclone:d=>{const s=d.querySelector('.shot-stage');if(s){s.style.left='0';s.style.top='0';}}});
    const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));
    if(!blob)throw new Error('empty image');
    const wk=(src.getAttribute('data-week')||'').replace('Week of Mon ','wk_');
    downloadBlob(blob,'MEEG_Quality_Totals_'+expSafe(wk)+(wk?'_':'')+expStamp()+'.png');
    let copied=false;
    try{if(navigator.clipboard&&window.ClipboardItem){await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);copied=true;}}catch(e){}
    showToast(copied?'📸 Screenshot saved & copied to clipboard':'📸 Screenshot saved');
  }catch(e){
    showToast('⚠️ Screenshot failed'+(e&&e.message?' — '+e.message:''));
  }finally{
    if(stage)stage.remove();
    if(btn){btn.innerHTML=old;btn.style.pointerEvents='';}
  }
}

/* ---------- SCREENSHOT of the Quality "👥 Teams" table — full table (no scroll limit), follows the M / N / ON filter ---------- */
async function shotTeamSheet(btn){
  const src=document.getElementById('qTeamsBox');
  if(!src||!(window._teamSheetData||[]).length){showToast('⚠️ Nothing to capture');return;}
  const old=btn?btn.innerHTML:'';
  if(btn){btn.innerHTML='⏳ Rendering…';btn.style.pointerEvents='none';}
  let stage=null;
  try{
    await loadLib('h2c');
    if(document.fonts&&document.fonts.ready)await document.fonts.ready;
    const bg=(getComputedStyle(document.documentElement).getPropertyValue('--bg')||'').trim()||'#eef2f7';
    const SN={Morning:'Morning',Night:'Night',Overnight:'Overnight'};
    const filt=teamSheetShift?SN[teamSheetShift]:'All shifts';
    stage=document.createElement('div');stage.className='shot-stage';stage.style.background=bg;stage.style.width='900px';
    stage.innerHTML=`<div class="shot-head"><div class="shot-title">👥 MEEG Quality — Teams (${esc(filt)})</div><div class="shot-sub">${esc(src.getAttribute('data-week')||'')} · ${esc(new Date().toLocaleString())}</div></div>`;
    const clone=src.cloneNode(true);clone.removeAttribute('id');
    clone.querySelectorAll('.no-shot').forEach(e=>e.remove());
    clone.querySelectorAll('button').forEach(e=>e.remove());   // M / N / ON filter buttons aren't needed in the image
    // show EVERY row: drop the scroll box + sticky headers
    clone.querySelectorAll('div').forEach(d=>{if(d.style.maxHeight){d.style.maxHeight='none';d.style.overflow='visible';}if(d.style.overflowX){d.style.overflowX='visible';}});
    clone.querySelectorAll('th').forEach(t=>{t.style.position='static';});
    stage.appendChild(clone);
    document.body.appendChild(stage);
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    const scale=Math.min(4,Math.max(3,(window.devicePixelRatio||1)*2));
    const canvas=await html2canvas(stage,{scale,backgroundColor:bg,useCORS:true,logging:false,scrollX:0,scrollY:0,
      onclone:d=>{const x=d.querySelector('.shot-stage');if(x){x.style.left='0';x.style.top='0';}}});
    const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));
    if(!blob)throw new Error('empty image');
    const wk=(src.getAttribute('data-week')||'').replace('Week of Mon ','wk_');
    downloadBlob(blob,'MEEG_Quality_Teams_'+(teamSheetShift?teamSheetShift+'_':'')+expSafe(wk)+(wk?'_':'')+expStamp()+'.png');
    let copied=false;
    try{if(navigator.clipboard&&window.ClipboardItem){await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);copied=true;}}catch(e){}
    showToast(copied?'📸 Screenshot saved & copied to clipboard':'📸 Screenshot saved');
  }catch(e){
    showToast('⚠️ Screenshot failed'+(e&&e.message?' — '+e.message:''));
  }finally{
    if(stage)stage.remove();
    if(btn){btn.innerHTML=old;btn.style.pointerEvents='';}
  }
}

/* ---------- SCREENSHOT of Top QTC / Top Labelers — split into Lidar FP · Lidar QA · Lane Line FP · Lane Line QA ---------- */
async function shotTopPerf(kind,btn){
  const isQ=kind==='qtc';
  const nameIdx=hdrs.findIndex(h=>h.toLowerCase()===(isQ?'qtc name':'labeler name'));
  const mIdx=hdrs.findIndex(h=>h.toLowerCase()==='modality');
  const pIdx=hdrs.findIndex(h=>h.toLowerCase()==='pass');
  if(nameIdx<0||mIdx<0||pIdx<0){showToast('⚠️ Missing columns for this screenshot');return;}
  const CATS=[{mod:'Lidar',pass:'FP',ic:'📡',col:'#16a34a'},{mod:'Lidar',pass:'QA',ic:'📡',col:'#8b5cf6'},{mod:'Lane Line',pass:'FP',ic:'🛣️',col:'#f59e0b'},{mod:'Lane Line',pass:'QA',ic:'🛣️',col:'#0891b2'}];
  const maps=CATS.map(()=>({}));
  fcache.forEach(r=>{
    const n=String(r[nameIdx]||'').trim(),m=String(r[mIdx]||'').trim(),pv=String(r[pIdx]||'').trim();
    if(!n)return;
    const i=CATS.findIndex(c=>c.mod.toLowerCase()===m.toLowerCase()&&c.pass.toLowerCase()===pv.toLowerCase());
    if(i>=0)maps[i][n]=(maps[i][n]||0)+1;
  });
  const old=btn?btn.innerHTML:'';
  if(btn){btn.innerHTML='⏳ Rendering…';btn.style.pointerEvents='none';}
  let stage=null;
  try{
    await loadLib('h2c');
    if(document.fonts&&document.fonts.ready)await document.fonts.ready;
    const bg=(getComputedStyle(document.documentElement).getPropertyValue('--bg')||'').trim()||'#eef2f7';
    const LIMIT=10,medals=['🥇','🥈','🥉'];
    const cards=CATS.map((c,i)=>{
      const sorted=Object.entries(maps[i]).sort((a,b)=>b[1]-a[1]);
      const total=sorted.reduce((t,[,v])=>t+v,0),max=sorted.length?sorted[0][1]:0;
      const rowsH=sorted.slice(0,LIMIT).map(([n,v],k)=>`<div style="display:flex;align-items:center;gap:8px;padding:5px 0;border-bottom:1px solid var(--border-light)"><span style="width:26px;text-align:center;font-size:.8rem;color:var(--muted);font-family:var(--mono)">${k<3?medals[k]:'#'+(k+1)}</span><span style="flex:1;min-width:0;font-size:.74rem;font-weight:700;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(n)}</span><div style="width:90px;height:6px;background:var(--border);border-radius:3px;overflow:hidden"><div style="width:${max?Math.round(v/max*100):0}%;height:100%;background:${c.col}"></div></div><span style="width:42px;text-align:right;font-size:.8rem;font-weight:800;color:${c.col};font-family:var(--mono)">${v}</span></div>`).join('');
      return `<div style="background:var(--card);border:1px solid var(--border);border-top:4px solid ${c.col};border-radius:10px;padding:12px 14px;min-width:0"><div style="display:flex;align-items:center;gap:8px;margin-bottom:8px"><span style="font-size:1.1rem">${c.ic}</span><span style="font-weight:800;font-size:.9rem;color:var(--text)">${c.mod}</span><span style="background:${c.col}22;color:${c.col};border:1.5px solid ${c.col}66;border-radius:6px;padding:1px 8px;font-size:.7rem;font-weight:800">${c.pass}</span><span style="margin-left:auto;font-family:var(--mono);font-size:.68rem;color:var(--muted)">${sorted.length} · ${total} total</span></div>${rowsH||'<div style="padding:18px 0;text-align:center;color:var(--muted);font-size:.72rem">No data</div>'}</div>`;
    }).join('');
    const wk=selWeeks.size===1?[...selWeeks][0]:(selD.size===1?[...selD][0]:'');
    stage=document.createElement('div');stage.className='shot-stage';stage.style.background=bg;stage.style.width='980px';
    stage.innerHTML=`<div class="shot-head"><div class="shot-title">${isQ?'🏷️ Top QTC':'👤 Top Labelers'} — Lidar &amp; Lane Line · FP / QA</div><div class="shot-sub">${esc(wk)}${wk?' · ':''}${esc(new Date().toLocaleString())} · Top ${LIMIT} per category</div></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">${cards}</div>`;
    document.body.appendChild(stage);
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    const scale=Math.min(4,Math.max(2.5,(window.devicePixelRatio||1)*2));
    const canvas=await html2canvas(stage,{scale,backgroundColor:bg,useCORS:true,logging:false,scrollX:0,scrollY:0,
      onclone:d=>{const x=d.querySelector('.shot-stage');if(x){x.style.left='0';x.style.top='0';}}});
    const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));
    if(!blob)throw new Error('empty image');
    downloadBlob(blob,'MEEG_Top_'+(isQ?'QTC':'Labelers')+'_'+expSafe(wk)+(wk?'_':'')+expStamp()+'.png');
    let copied=false;
    try{if(navigator.clipboard&&window.ClipboardItem){await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);copied=true;}}catch(e){}
    showToast(copied?'📸 Screenshot saved & copied to clipboard':'📸 Screenshot saved');
  }catch(e){
    showToast('⚠️ Screenshot failed'+(e&&e.message?' — '+e.message:''));
  }finally{
    if(stage)stage.remove();
    if(btn){btn.innerHTML=old;btn.style.pointerEvents='';}
  }
}

document.addEventListener("visibilitychange", function() {
  if (document.visibilityState === "visible" && autoRefreshEnabled && !window._anQuotaBlocked) {
    if (Date.now() - (window._anLastFetchTime || 0) >= (typeof REFRESH_INTERVAL !== "undefined" ? REFRESH_INTERVAL : 60) * 1000) {
      if (typeof loadData === "function") loadData();
    }
  }
});
