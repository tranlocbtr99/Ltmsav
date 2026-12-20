export const USER_PORTAL_HTML = `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>LTMsav — Tài khoản & Sao lưu Cloud</title>
<style>
  :root{--bg:#0b1019;--card:#131b2b;--border:#243049;--text:#f1f5f9;--muted:#94a3b8;--accent:#10b981;--danger:#ef4444;}
  *{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,sans-serif;background:var(--bg);color:var(--text);padding:20px}
  .wrap{max-width:520px;margin:0 auto}.card{background:var(--card);border:1px solid var(--border);border-radius:18px;padding:20px;margin-bottom:14px}
  h1{margin:0 0 4px;font-size:22px}p.sub{margin:0 0 16px;color:var(--muted);font-size:13px}
  label{display:block;font-size:12px;color:var(--muted);margin:10px 0 4px}
  input{width:100%;padding:10px 12px;border-radius:10px;border:1px solid var(--border);background:#0f1623;color:var(--text);font-size:14px}
  button{cursor:pointer;border:0;border-radius:10px;padding:10px 14px;font-weight:600;font-size:13px;background:var(--accent);color:#042f2e;margin-top:12px}
  button.sec{background:#1e293b;color:var(--text)}button.danger{background:var(--danger);color:#fff}
  .row{display:flex;gap:8px;flex-wrap:wrap}.msg{font-size:13px;margin-top:10px;color:#34d399}.err{color:#f87171}
  .hidden{display:none}.badge{display:inline-block;padding:2px 8px;border-radius:999px;background:#064e3b;color:#6ee7b7;font-size:11px}
</style>
</head>
<body>
<div class="wrap">
  <div class="card">
    <h1>LTMsav Account</h1>
    <p class="sub">Quản lý tài khoản & bản sao lưu Cloud (độc lập Google — tự xóa bản cũ, chỉ giữ 1 bản mới nhất)</p>
    <div id="authBox">
      <div class="row">
        <button id="tabLogin" type="button">Đăng nhập</button>
        <button id="tabReg" type="button" class="sec">Đăng ký</button>
      </div>
      <label>Tên đăng nhập</label><input id="username" placeholder="vd: minh123"/>
      <div id="nickWrap" class="hidden"><label>Tên hiển thị</label><input id="nickname" placeholder="vd: Minh Trần"/></div>
      <label>Mật khẩu</label><input id="password" type="password" placeholder="Ít nhất 6 ký tự"/>
      <div id="emailWrap" class="hidden"><label>Email (tùy chọn)</label><input id="email" type="email"/></div>
      <button id="submitAuth" type="button">Đăng nhập</button>
    </div>
    <div id="profileBox" class="hidden">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <div><strong id="pNick"></strong> <span class="badge" id="pUser"></span></div>
        <button id="btnLogout" type="button" class="sec" style="margin:0">Đăng xuất</button>
      </div>
      <label>Tên hiển thị</label><input id="eNick"/>
      <label>Email</label><input id="eEmail"/>
      <label>Số điện thoại</label><input id="ePhone"/>
      <div class="row"><button id="btnSaveProfile" type="button">Lưu hồ sơ</button></div>
    </div>
    <div id="statusMsg" class="msg"></div>
  </div>

  <div id="backupBox" class="card hidden">
    <h2 style="margin:0 0 6px;font-size:16px">Bản sao lưu Cloud (1-Latest Policy)</h2>
    <p class="sub" id="backupInfo">Đang kiểm tra...</p>
    <div class="row">
      <button id="btnDownload" type="button">Tải bản sao lưu</button>
      <button id="btnDeleteBackup" type="button" class="danger">Xóa bản sao lưu</button>
    </div>
  </div>
  <p class="sub" style="text-align:center"><a href="/admin" style="color:#60a5fa">Trang quản trị viên (/admin)</a></p>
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
  $('tabLogin').className=m==='login'?'':'sec';$('tabReg').className=m==='reg'?'':'sec';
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
  $('backupInfo').textContent=m.exists?('Cập nhật: '+m.updatedAt+' • '+Math.round((m.sizeBytes||0)/1024*10)/10+' KB • '+(m.isEncrypted?'Đã mã hóa E2E':'JSON thường')):'Chưa có bản sao lưu nào trên Cloud.';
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
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>LTMsav Admin Dashboard</title>
<style>
  :root{--bg:#090d16;--card:#111827;--border:#1f2937;--text:#f8fafc;--muted:#94a3b8;--accent:#3b82f6;--danger:#ef4444;}
  *{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,sans-serif;background:var(--bg);color:var(--text);padding:20px}
  .wrap{max-width:960px;margin:0 auto}.card{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:16px;margin-bottom:14px}
  .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px}.stat{background:#0f172a;padding:12px;border-radius:10px}
  .stat strong{display:block;font-size:22px}.stat span{color:var(--muted);font-size:12px}
  input{padding:8px 10px;border-radius:8px;border:1px solid var(--border);background:#0f172a;color:var(--text)}
  button{cursor:pointer;border:0;border-radius:8px;padding:7px 12px;background:var(--accent);color:#fff;font-weight:600;font-size:12px}
  button.d{background:var(--danger)}table{width:100%;border-collapse:collapse;font-size:13px}
  th,td{text-align:left;padding:8px;border-bottom:1px solid var(--border)}
</style>
</head>
<body>
<div class="wrap">
  <div class="card" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
    <strong style="margin-right:auto">LTMsav Admin</strong>
    <input id="key" type="password" placeholder="X-Admin-Key (ADMIN_SECRET)"/>
    <button id="btnLoad" type="button">Đăng nhập / Tải lại</button>
  </div>
  <div class="card"><div class="grid" id="stats"></div></div>
  <div class="card">
    <h3 style="margin:0 0 8px">Danh sách tài khoản</h3>
    <div style="overflow:auto"><table><thead><tr><th>ID</th><th>User</th><th>Nickname</th><th>Backup</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody id="rows"></tbody></table></div>
  </div>
</div>
<script>
const $=id=>document.getElementById(id);
const key=()=>sessionStorage.getItem('ltmsav_admin_key')||'';
async function api(p,o={}){
  const r=await fetch(p,{...o,headers:{'Content-Type':'application/json','X-Admin-Key':key(),...(o.headers||{})}});
  const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Lỗi '+r.status);return d;
}
async function load(){
  try{
    const s=await api('/api/admin/stats');
    $('stats').innerHTML=\`<div class="stat"><strong>\${s.users}</strong><span>Người dùng</span></div><div class="stat"><strong>\${s.backups}</strong><span>Bản sao lưu (1/user)</span></div><div class="stat"><strong>\${Math.round((s.totalBackupBytes||0)/1024)} KB</strong><span>Dung lượng backup</span></div><div class="stat"><strong>\${s.activeSessions}</strong><span>Phiên hoạt động</span></div>\`;
    const u=await api('/api/admin/users');
    $('rows').innerHTML=u.users.map(x=>\`<tr><td>\${x.id}</td><td>@\${x.username}</td><td>\${x.nickname}</td><td>\${x.backup_size?Math.round(x.backup_size/1024)+' KB':'—'}</td><td>\${x.status}</td><td><button onclick="toggleUser(\${x.id},'\${x.status==='active'?'locked':'active'}')">\${x.status==='active'?'Khóa':'Mở'}</button> <button class="d" onclick="delBackup(\${x.id})">Xóa backup</button></td></tr>\`).join('');
  }catch(e){alert(e.message);}
}
window.toggleUser=async(id,status)=>{await api('/api/admin/users/'+id,{method:'PATCH',body:JSON.stringify({status})});load();};
window.delBackup=async(id)=>{if(!confirm('Xóa backup của user #'+id+'?'))return;await api('/api/admin/users/'+id+'/backup',{method:'DELETE'});load();};
$('btnLoad').onclick=()=>{sessionStorage.setItem('ltmsav_admin_key',$('key').value.trim());load();};
if(key()){$('key').value=key();load();}
</script>
</body>
</html>`;
