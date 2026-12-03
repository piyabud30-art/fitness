const API = (path) => `../../api/${path}`;
async function apiFetch(path, options={}) {
  const res = await fetch(API(path), {credentials:'same-origin',headers:{'Content-Type':'application/json',...(options.headers||{})},...options});
  const data = await res.json().catch(()=>({error:'Invalid server response'}));
  if(!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}
async function guard(allowed=[]) {
  const {user}=await apiFetch('auth.php?action=me');
  if(!user || (allowed.length && !allowed.includes(user.role))) { location.href='../login/login.html'; return null; }
  document.querySelectorAll('[data-user-name]').forEach(el=>el.textContent=`${user.first_name} ${user.last_name}`);
  return user;
}
async function logout(){try{await apiFetch('auth.php?action=logout')}finally{location.href='../login/login.html'}}
function showAlert(message,type='info'){const el=document.querySelector('#page-alert');if(el){el.className=`alert alert-${type}`;el.textContent=message;el.classList.remove('d-none')}}

function escapeHtml(v){return String(v??'').replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[c]));}
