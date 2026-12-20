export const USER_PORTAL_HTML = `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"/>
<title>LTMsav • Tài khoản &amp; Sao lưu Cloud</title>
<style>
  :root{--bg:#F2F2F7;--card:#FFFFFF;--fill:#F2F2F7;--sep:#E5E5EA;--text:#000;--dim:#8E8E93;--blue:#007AFF;--green:#34C759;--red:#FF3B30;--radius:16px}
  *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
  body{margin:0;background:var(--bg);color:var(--text);font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",Roboto,sans-serif;font-size:14px;line-height:1.45}
  .wrap{max-width:520px;margin:0 auto;padding:24px 16px 64px}
  .brand{display:flex;align-items:center;gap:10px;margin-bottom:18px}
  .brand-dot{width:38px;height:38px;border-radius:11px;background:linear-gradient(135deg,#007AFF,#5856D6);color:#fff;font-weight:700;font-size:13px;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 12px rgba(0,122,255,.22)}
  .brand h1{margin:0;font-size:20px;font-weight:700;letter-spacing:-.3px}
  .brand p{margin:0;font-size:12px;color:var(--dim)}
  .card{background:var(--card);border:0.5px solid var(--sep);border-radius:var(--radius);padding:16px;margin-bottom:12px;box-shadow:0 1px 3px rgba(0,0,0,.03)}
  .seg{display:grid;grid-template-columns:1fr 1fr;background:#E5E5EA;padding:3px;border-radius:11px;gap:2px;margin-bottom:12px}
  .seg button{border:none;background:transparent;color:var(--dim);padding:7px 12px;border-radius:9px;font-size:13px;font-weight:600;cursor:pointer}
  .seg button.active{background:var(--card);color:var(--text);box-shadow:0 1px 4px rgba(0,0,0,.08)}
  label{display:block;font-size:12px;font-weight:500;color:var(--dim);margin:10px 0 4px}
  input{width:100%;padding:10px 12px;border-radius:10px;border:0.5px solid #D1D1D6;background:var(--fill);color:var(--text);font-size:14px;outline:none}
  input:focus{border-color:var(--blue);background:#fff}
  .btn{border:none;border-radius:10px;padding:10px 14px;font-size:13px;font-weight:600;cursor:pointer;background:var(--blue);color:#fff;display:inline-flex;align-items:center;justify-content:center;gap:6px;margin-top:12px}
  .btn.sec{background:var(--fill);color:var(--text);border:0.5px solid #D1D1D6}
  .btn.danger{background:rgba(255,59,48,.12);color:var(--red)}
  .row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
  .between{justify-content:space-between}
  .pill{display:inline-block;padding:2px 9px;border-radius:999px;font-size:11px;font-weight:600;background:rgba(52,199,89,.15);color:#1E8E3E}
  .msg{font-size:13px;margin-top:10px;color:#1E8E3E;font-weight:500}.err{color:var(--red)}
  .hidden{display:none!important}
  .foot{text-align:center;font-size:12.5px;color:var(--dim);margin-top:16px}
  .foot a{color:var(--blue);text-decoration:none;font-weight:600}
</style>
</head>
<body>
<div class="wrap">
  <div class="brand">
    <div class="brand-dot">LTM</div>
    <div>
      <h1>LTMsav Cloud</h1>
      <p>Tài khoản riêng &amp; sao lưu 1-bản-mới-nhất trên Cloudflare D1</p>
    </div>
  </div>

  <div class="card">
    <div id="authBox">
      <div class="seg">
        <button id="tabLogin" class="active" type="button">Đăng nhập</button>
        <button id="tabReg" type="button">Đăng ký</button>
      </div>
      <label>Tên đăng nhập</label><input id="username" placeholder="vd: minh123"/>
      <div id="nickWrap" class="hidden"><label>Tên hiển thị</label><input id="nickname" placeholder="vd: Minh Trần"/></div>
      <label>Mật khẩu</label><input id="password" type="password" placeholder="Ít nhất 6 ký tự"/>
      <div id="emailWrap" class="hidden"><label>Email (tùy chọn)</label><input id="email" type="email"/></div>
      <button id="submitAuth" class="btn" type="button" style="width:100%">Đăng nhập</button>
    </div>

    <div id="profileBox" class="hidden">
      <div class="row between">
        <div><strong id="pNick" style="font-size:16px"></strong> <span class="pill" id="pUser"></span></div>
        <button id="btnLogout" class="btn sec" type="button" style="margin:0;padding:7px 12px">Đăng xuất</button>
      </div>
      <label>Tên hiển thị</label><input id="eNick"/>
      <label>Email</label><input id="eEmail"/>
      <label>Số điện thoại</label><input id="ePhone"/>
      <button id="btnSaveProfile" class="btn" type="button">Lưu hồ sơ</button>
    </div>
    <div id="statusMsg" class="msg"></div>
  </div>

  <div id="backupBox" class="card hidden">
    <div style="font-weight:700;font-size:15px;margin-bottom:4px">Bản sao lưu Cloud</div>
    <div id="backupInfo" style="color:var(--dim);font-size:12.5px">Đang kiểm tra...</div>
    <div class="row">
      <button id="btnDownload" class="btn" type="button">Tải bản sao lưu</button>
      <button id="btnDeleteBackup" class="btn danger" type="button">Xóa bản sao lưu</button>
    </div>
  </div>

  <div class="foot">
    <a href="/admin">Mở trang quản trị LTMsav Admin →</a>
  </div>
</div>
<script>
let mode='login',token=localStorage.getItem('ltmsav_web_token')||'';
const $=id=>document.getElementById(id);
const msg=(t,e)=>{const el=$('statusMsg');el.textContent=t;el.className='msg'+(e?' err':'');};
async function api(path,opts={}){
  const h={'Content-Type':'application/json',...(opts.headers||{})};
  if(token)h.Authorization='Bearer '+token;
  const r=await fetch(path,{...opts,headers:h});const d=await r.json().catch(()=>({}));
  if(!r.ok)throw new Error(d.error||'Lỗi '+r.status);return d;
}
function setMode(m){
  mode=m;$('nickWrap').classList.toggle('hidden',m==='login');$('emailWrap').classList.toggle('hidden',m==='login');
  $('submitAuth').textContent=m==='login'?'Đăng nhập':'Tạo tài khoản';
  $('tabLogin').classList.toggle('active',m==='login');$('tabReg').classList.toggle('active',m==='reg');
}
$('tabLogin').onclick=()=>setMode('login');$('tabReg').onclick=()=>setMode('reg');
$('submitAuth').onclick=async()=>{
  try{
    const body=mode==='login'?{username:$('username').value.trim(),password:$('password').value}:{username:$('username').value.trim(),nickname:$('nickname').value.trim(),password:$('password').value,email:$('email').value.trim()};
    const res=await api(mode==='login'?'/api/auth/login':'/api/auth/register',{method:'POST',body:JSON.stringify(body)});
    token=res.token;localStorage.setItem('ltmsav_web_token',token);msg('Thành công!');loadMe();
  }catch(e){msg(e.message,true);}
};
$('btnLogout').onclick=async()=>{try{await api('/api/auth/logout',{method:'POST'});}catch{}token='';localStorage.removeItem('ltmsav_web_token');renderSignedOut();};
$('btnSaveProfile').onclick=async()=>{try{await api('/api/me',{method:'PATCH',body:JSON.stringify({nickname:$('eNick').value,email:$('eEmail').value,phone:$('ePhone').value})});msg('Đã cập nhật hồ sơ.');loadMe();}catch(e){msg(e.message,true);}};
$('btnDownload').onclick=async()=>{try{const d=await api('/api/backup');const text=decodeURIComponent(escape(atob(d.payloadBase64)));const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));a.download='LTMsav_Cloud_Backup.json';a.click();}catch(e){msg(e.message,true);}};
$('btnDeleteBackup').onclick=async()=>{if(!confirm('Xóa bản sao lưu trên Cloud?'))return;try{await api('/api/backup',{method:'DELETE'});msg('Đã xóa backup.');loadBackup();}catch(e){msg(e.message,true);}};
function renderSignedOut(){$('authBox').classList.remove('hidden');$('profileBox').classList.add('hidden');$('backupBox').classList.add('hidden');}
async function loadBackup(){
  const m=await api('/api/backup/meta');
  $('backupInfo').textContent=m.exists?('Cập nhật: '+m.updatedAt+' • '+(Math.round((m.sizeBytes||0)/102.4)/10)+' KB • '+(m.isEncrypted?'Đã mã hóa E2E':'JSON thường')):'Chưa có bản sao lưu nào trên Cloud.';
}
async function loadMe(){
  if(!token)return renderSignedOut();
  try{
    const {user}=await api('/api/me');
    $('authBox').classList.add('hidden');$('profileBox').classList.remove('hidden');$('backupBox').classList.remove('hidden');
    $('pNick').textContent=user.nickname;$('pUser').textContent='@'+user.username;
    $('eNick').value=user.nickname||'';$('eEmail').value=user.email||'';$('ePhone').value=user.phone||'';
    await loadBackup();
  }catch{token='';localStorage.removeItem('ltmsav_web_token');renderSignedOut();}
}
loadMe();
</script>
</body>
</html>`;

export const ADMIN_PORTAL_HTML = `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"/>
<title>LTM Studio • Quản trị LTMsav</title>
<style>
  :root{--bg:#F2F2F7;--card:#FFFFFF;--fill:#F2F2F7;--sep:#E5E5EA;--text:#000;--dim:#8E8E93;--blue:#007AFF;--green:#34C759;--orange:#FF9500;--red:#FF3B30;--radius:16px}
  *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
  body{margin:0;background:var(--bg);color:var(--text);font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",Roboto,sans-serif;font-size:14px;line-height:1.45}
  .wrap{max-width:1040px;margin:0 auto;padding:18px 16px 64px}
  .topbar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:16px}
  .brand{display:flex;align-items:center;gap:10px}
  .brand-dot{width:34px;height:34px;border-radius:10px;background:linear-gradient(135deg,#007AFF,#5856D6);color:#fff;font-weight:700;font-size:13px;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 12px rgba(0,122,255,.22)}
  .brand h1{margin:0;font-size:20px;font-weight:700;letter-spacing:-.3px}
  .brand p{margin:0;font-size:12px;color:var(--dim)}
  .status-pill{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;background:var(--card);border:0.5px solid var(--sep);font-size:12px;font-weight:600;color:var(--dim)}
  .dot-ind{width:7px;height:7px;border-radius:999px;background:#C7C7CC}
  .dot-ind.on{background:var(--green)}
  .card{background:var(--card);border:0.5px solid var(--sep);border-radius:var(--radius);padding:16px;margin-bottom:12px;box-shadow:0 1px 3px rgba(0,0,0,.03)}
  .grid-4{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:12px}
  @media(max-width:740px){.grid-4{grid-template-columns:repeat(2,1fr)}}
  .stat{background:var(--card);border:0.5px solid var(--sep);border-radius:14px;padding:12px 14px}
  .stat .lbl{font-size:11.5px;color:var(--dim);font-weight:500}
  .stat .val{font-size:20px;font-weight:700;margin-top:2px;letter-spacing:-.3px}
  .row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
  .between{justify-content:space-between}
  input,select,textarea{background:var(--fill);color:var(--text);border:0.5px solid #D1D1D6;border-radius:10px;padding:9px 12px;font-size:13px;outline:none;font-family:inherit}
  input:focus,select:focus,textarea:focus{border-color:var(--blue);background:#fff}
  label.field{display:flex;flex-direction:column;gap:4px;font-size:11.5px;color:var(--dim);font-weight:500}
  .btn{border:none;border-radius:10px;padding:9px 14px;font-size:13px;font-weight:600;cursor:pointer;background:var(--blue);color:#fff;transition:.15s ease;display:inline-flex;align-items:center;justify-content:center;gap:6px}
  .btn:active{transform:scale(.97)}
  .btn.sm{padding:6px 10px;font-size:12px;border-radius:8px}
  .btn.sec{background:var(--fill);color:var(--text);border:0.5px solid #D1D1D6}
  .btn.warn{background:rgba(255,149,0,.14);color:#C96A00}
  .btn.danger{background:rgba(255,59,48,.12);color:var(--red)}
  .pill{display:inline-block;padding:2px 9px;border-radius:999px;font-size:11px;font-weight:600;background:rgba(0,122,255,.12);color:var(--blue)}
  .pill.pro{background:rgba(52,199,89,.15);color:#1E8E3E}
  .pill.free{background:var(--fill);color:var(--dim)}
  .pill.revoked{background:rgba(255,59,48,.12);color:var(--red)}
  .subtabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px}
  .subtab{padding:6px 12px;border-radius:999px;font-size:12.5px;font-weight:600;border:0.5px solid var(--sep);background:var(--card);color:var(--dim);cursor:pointer}
  .subtab.active{background:var(--blue);color:#fff;border-color:var(--blue)}
  .tbl-wrap{overflow-x:auto}
  table{width:100%;border-collapse:collapse;font-size:12.5px}
  th{font-size:11px;color:var(--dim);font-weight:600;text-transform:uppercase;padding:8px;border-bottom:0.5px solid var(--sep);text-align:left;white-space:nowrap}
  td{padding:10px 8px;border-bottom:0.5px solid var(--sep);vertical-align:middle}
  tr:last-child td{border-bottom:none}
  .toast{position:fixed;bottom:20px;left:50%;transform:translateX(-50%);background:rgba(28,28,30,.92);color:#fff;padding:10px 16px;border-radius:999px;font-size:13px;font-weight:500;box-shadow:0 8px 24px rgba(0,0,0,.18);display:none;z-index:99}
  .hidden{display:none!important}
</style>
</head>
<body>
<div class="wrap">
  <div class="topbar">
    <div class="brand">
      <div class="brand-dot">LTM</div>
      <div>
        <h1>Quản trị LTMsav</h1>
        <p>Tài khoản Cloud, Sao lưu D1 &amp; Cấu hình trực tuyến</p>
      </div>
    </div>
    <div class="status-pill"><span id="dotStatus" class="dot-ind"></span><span id="txtStatus">Chưa kết nối</span></div>
  </div>

  <div class="card row">
    <input id="adminKey" type="password" placeholder="Nhập ADMIN_SECRET (LTMsav)..." style="flex:1;min-width:200px" onkeydown="if(event.key==='Enter')connect()"/>
    <button class="btn" onclick="connect()">Kết nối</button>
    <button class="btn sec" onclick="loadAll()">Làm mới</button>
    <a class="btn sec" href="/" style="text-decoration:none">Cổng người dùng</a>
  </div>

  <div id="body" class="hidden">
    <div class="grid-4" id="stats"></div>

    <div class="subtabs">
      <button class="subtab active" onclick="showTab('users',this)">Tài khoản</button>
      <button class="subtab" onclick="showTab('config',this)">Cấu hình trực tuyến</button>
      <button class="subtab" onclick="showTab('logs',this)">Nhật ký quản trị</button>
    </div>

    <div id="tab_users">
      <div class="card">
        <div class="row between" style="margin-bottom:10px">
          <strong style="font-size:15px">Danh sách tài khoản LTMsav</strong>
          <input id="search" placeholder="Tìm username / nickname / email..." oninput="renderUsers()" style="min-width:220px"/>
        </div>
        <div class="tbl-wrap">
          <table>
            <thead><tr><th>Tài khoản</th><th>Liên hệ</th><th>Backup D1</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
            <tbody id="usersTbl"></tbody>
          </table>
        </div>
      </div>
    </div>

    <div id="tab_config" class="hidden">
      <div class="card">
        <div style="font-weight:700;font-size:15px;margin-bottom:10px">Cấu hình trực tuyến (Live Config)</div>
        <div class="row">
          <label class="field">Phiên bản mới nhất<input id="cfgVersion" placeholder="6.1.0" style="width:140px"/></label>
          <label class="field">Chế độ bảo trì
            <select id="cfgMaint" style="width:140px">
              <option value="false">Hoạt động</option>
              <option value="true">Bảo trì</option>
            </select>
          </label>
          <label class="field" style="flex:1;min-width:220px">API Giá vàng<input id="cfgGold" placeholder="https://www.vang.today/api/prices"/></label>
        </div>
        <label class="field" style="margin-top:10px">Thông báo chung (Notice Banner)<input id="cfgNotice" placeholder="Để trống nếu tắt..."/></label>

        <div style="font-weight:700;font-size:15px;margin:18px 0 10px;padding-top:14px;border-top:1px solid var(--sep)">Huấn luyện AI trực tuyến (Không cần cập nhật app)</div>
        <div class="row">
          <label class="field">Ngưỡng cảnh báo chi lớn (VND)<input id="cfgAiThreshold" type="number" placeholder="1000000" style="width:180px"/></label>
          <label class="field">Ngưỡng cảnh báo % số dư ví<input id="cfgAiDrain" type="number" placeholder="30" style="width:160px"/></label>
        </div>
        <label class="field" style="margin-top:10px">Quy tắc huấn luyện AI bổ sung (áp dụng tức thì cho mọi chế độ)<textarea id="cfgAiRules" rows="4" placeholder="VD: Luôn xưng hô thân thiện 'mình - bạn'. Không gợi ý vay nóng..." style="width:100%;padding:9px 12px;border:1px solid var(--sep);border-radius:10px;background:#fff;font-size:13px;font-family:inherit;resize:vertical"></textarea></label>
        <label class="field" style="margin-top:10px">Prompt tùy chỉnh — Chat thường (để trống = mặc định)<textarea id="cfgAiGeneral" rows="3" placeholder="Để trống để dùng prompt mặc định chuẩn Gemini..." style="width:100%;padding:9px 12px;border:1px solid var(--sep);border-radius:10px;background:#fff;font-size:13px;font-family:inherit;resize:vertical"></textarea></label>
        <label class="field" style="margin-top:10px">Prompt tùy chỉnh — Tài chính cá nhân (để trống = mặc định)<textarea id="cfgAiPersonal" rows="3" placeholder="Để trống để dùng prompt mặc định..." style="width:100%;padding:9px 12px;border:1px solid var(--sep);border-radius:10px;background:#fff;font-size:13px;font-family:inherit;resize:vertical"></textarea></label>

        <div class="row" style="margin-top:12px;justify-content:flex-end">
          <button class="btn" onclick="saveConfig()">Lưu cấu hình</button>
        </div>
      </div>
    </div>

    <div id="tab_logs" class="hidden">
      <div class="card tbl-wrap">
        <table>
          <thead><tr><th>Thời gian</th><th>Hành động</th><th>User ID</th><th>Chi tiết</th></tr></thead>
          <tbody id="logsTbl"></tbody>
        </table>
      </div>
    </div>
  </div>
</div>

<div id="toast" class="toast"></div>
<script>
const $=id=>document.getElementById(id);
let usersCache=[];
function esc(s){return String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}
function toast(m){const el=$('toast');el.textContent=m;el.style.display='block';clearTimeout(window._t);window._t=setTimeout(()=>el.style.display='none',2600);}
const getKey=()=>localStorage.getItem('ltmsav_admin_key')||'';
async function api(p,o={}){
  const r=await fetch(p,{...o,headers:{'Content-Type':'application/json','X-Admin-Key':getKey(),...(o.headers||{})}});
  const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'HTTP '+r.status);return d;
}
function showTab(t,btn){
  ['users','config','logs'].forEach(k=>$('tab_'+k).classList.toggle('hidden',k!==t));
  document.querySelectorAll('.subtab').forEach(b=>b.classList.remove('active'));
  if(btn)btn.classList.add('active');
}
function connect(){
  const k=$('adminKey').value.trim();if(!k)return;
  localStorage.setItem('ltmsav_admin_key',k);loadAll();
}
function renderUsers(){
  const q=($('search').value||'').trim().toLowerCase();
  const list=usersCache.filter(u=>!q||String(u.username||'').toLowerCase().includes(q)||String(u.nickname||'').toLowerCase().includes(q)||String(u.email||'').toLowerCase().includes(q));
  $('usersTbl').innerHTML=list.length?list.map(u=>{
    const st=u.status==='active'?'<span class="pill pro">Hoạt động</span>':'<span class="pill revoked">Đã khóa</span>';
    const bkp=u.backup_size?'<span class="pill">'+(Math.round(u.backup_size/102.4)/10)+' KB</span><br><span style="color:var(--dim);font-size:11px">'+esc(u.backup_updated_at||'')+'</span>':'<span class="pill free">Chưa có</span>';
    return '<tr><td><b>@'+esc(u.username)+'</b><br><span style="color:var(--dim);font-size:11.5px">'+esc(u.nickname)+' • #'+u.id+'</span></td><td>'+esc(u.email||'—')+'</td><td>'+bkp+'</td><td>'+st+'</td><td class="row"><button class="btn sm warn" onclick="toggleStatus('+u.id+',\\''+(u.status==='active'?'locked':'active')+'\\')">'+(u.status==='active'?'Khóa':'Mở')+'</button><button class="btn sm sec" onclick="resetPass('+u.id+',\\''+esc(u.username)+'\\')">Đổi MK</button>'+(u.backup_size?'<button class="btn sm danger" onclick="delBackup('+u.id+')">Xóa backup</button>':'')+'<button class="btn sm danger" onclick="delUser('+u.id+',\\''+esc(u.username)+'\\')">Xóa user</button></td></tr>';
  }).join(''):'<tr><td colspan="5" style="text-align:center;color:var(--dim);padding:20px">Chưa có tài khoản nào.</td></tr>';
}
async function loadAll(){
  if(!getKey())return;
  try{
    const [s,u,c,l]=await Promise.all([api('/api/admin/stats'),api('/api/admin/users'),api('/api/admin/config'),api('/api/admin/audit-logs')]);
    $('dotStatus').classList.add('on');$('txtStatus').textContent='Đã kết nối';$('body').classList.remove('hidden');
    $('stats').innerHTML=
      '<div class="stat"><div class="lbl">Tổng tài khoản</div><div class="val">'+s.users+'</div></div>'+
      '<div class="stat"><div class="lbl">Bản sao lưu (1/user)</div><div class="val" style="color:var(--blue)">'+s.backups+'</div></div>'+
      '<div class="stat"><div class="lbl">Dung lượng D1</div><div class="val" style="color:var(--green)">'+(Math.round((s.totalBackupBytes||0)/102.4)/10)+' KB</div></div>'+
      '<div class="stat"><div class="lbl">Phiên hoạt động</div><div class="val">'+s.activeSessions+'</div></div>';
    usersCache=u.users||[];renderUsers();
    $('cfgVersion').value=c.config.latest_version||'';
    $('cfgMaint').value=c.config.maintenance_mode||'false';
    $('cfgGold').value=c.config.gold_api_url||'';
    $('cfgNotice').value=c.config.notice||'';
    $('cfgAiThreshold').value=c.config.ai_expense_warning_threshold||'1000000';
    $('cfgAiDrain').value=c.config.ai_wallet_drain_percent||'30';
    $('cfgAiRules').value=c.config.ai_extra_rules||'';
    $('cfgAiGeneral').value=c.config.ai_prompt_general||'';
    $('cfgAiPersonal').value=c.config.ai_prompt_personal||'';
    $('logsTbl').innerHTML=(l.logs||[]).length?(l.logs||[]).map(x=>'<tr><td style="color:var(--dim)">'+esc(x.created_at)+'</td><td><span class="pill">'+esc(x.action)+'</span></td><td>'+(x.target_user_id||'—')+'</td><td>'+esc(x.details||'')+'</td></tr>').join(''):'<tr><td colspan="4" style="text-align:center;color:var(--dim);padding:16px">Chưa có nhật ký.</td></tr>';
  }catch(e){$('dotStatus').classList.remove('on');$('txtStatus').textContent='Lỗi kết nối';toast(e.message);}
}
async function toggleStatus(id,status){await api('/api/admin/users/'+id,{method:'PATCH',body:JSON.stringify({status})});toast('Đã cập nhật trạng thái');loadAll();}
async function resetPass(id,name){const p=prompt('Mật khẩu mới cho @'+name+' (tối thiểu 6 ký tự):');if(!p)return;await api('/api/admin/users/'+id+'/reset-password',{method:'POST',body:JSON.stringify({newPassword:p})});toast('Đã đổi mật khẩu');loadAll();}
async function delBackup(id){if(!confirm('Xóa backup của user #'+id+'?'))return;await api('/api/admin/users/'+id+'/backup',{method:'DELETE'});toast('Đã xóa backup');loadAll();}
async function delUser(id,name){if(!confirm('Xóa vĩnh viễn tài khoản @'+name+' và toàn bộ dữ liệu Cloud?'))return;await api('/api/admin/users/'+id,{method:'DELETE'});toast('Đã xóa tài khoản');loadAll();}
async function saveConfig(){
  await api('/api/admin/config',{method:'PUT',body:JSON.stringify({
    latest_version:$('cfgVersion').value.trim(),
    maintenance_mode:$('cfgMaint').value,
    gold_api_url:$('cfgGold').value.trim(),
    notice:$('cfgNotice').value.trim(),
    ai_expense_warning_threshold:String($('cfgAiThreshold').value||'1000000'),
    ai_wallet_drain_percent:String($('cfgAiDrain').value||'30'),
    ai_extra_rules:$('cfgAiRules').value.trim(),
    ai_prompt_general:$('cfgAiGeneral').value.trim(),
    ai_prompt_personal:$('cfgAiPersonal').value.trim(),
    ai_config_version:String(Date.now())
  })});
  toast('Đã lưu cấu hình & huấn luyện AI trực tuyến');loadAll();
}
$('adminKey').value=getKey();
if(getKey())loadAll();
</script>
</body>
</html>`;
