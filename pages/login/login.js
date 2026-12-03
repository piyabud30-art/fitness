/* Login behavior is implemented in this page-specific file. */
document.querySelector('#login-form')?.addEventListener('submit',async e=>{
 e.preventDefault();const form=new FormData(e.currentTarget);
 try{const data=await apiFetch('auth.php?action=login',{method:'POST',body:JSON.stringify({role:form.get('role'),identity:form.get('identity'),password:form.get('password')})});
 const routes={admin:'../admin/dashboard.html',member:'../member/profile.html',trainer:'../trainer/class-report.html'};location.href=routes[data.user.role];
 }catch(err){showAlert(err.message,'danger')}
});
