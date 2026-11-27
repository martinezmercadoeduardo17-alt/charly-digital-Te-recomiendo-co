(() => {
  const $ = (s) => document.querySelector(s);
  const cfg = window.CHARLY_CONFIG || {};
  const configured = cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY &&
    !cfg.SUPABASE_URL.includes("PEGA_AQUI") && !cfg.SUPABASE_ANON_KEY.includes("PEGA_AQUI");
  let supabase = null, sessionUser = null, profile = null, selected = null, customers = [], visits = [], rewards = [];
  const services = ["Rotación de llantas","Parche","Inyección","Cambio de llanta","Compra de llanta","Sellado"];
  const show = (id) => $(id).classList.remove("hidden");
  const hide = (id) => $(id).classList.add("hidden");
  const msg = (id, text, error=false) => { const el=$(id); el.textContent=text; el.classList.toggle("error",error); };
  const toast = (text) => { const el=$("#toast"); el.textContent=text; el.classList.add("show"); setTimeout(()=>el.classList.remove("show"),2600); };
  const safe = (v="") => String(v).replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const isAdmin = () => sessionUser?.app_metadata?.role === "admin";
  const fmt = (d) => new Date(d).toLocaleDateString("es-MX",{day:"2-digit",month:"short",year:"numeric"});
  function switchTab(tab){
    document.querySelectorAll(".tab").forEach(b=>b.classList.toggle("active",b.dataset.tab===tab));
    $("#loginForm").classList.toggle("hidden",tab!=="login");
    $("#registerForm").classList.toggle("hidden",tab!=="register");
    msg("#authMessage","");
  }
  document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>switchTab(b.dataset.tab)));
  function resetViews(){["#authView","#customerView","#adminView"].forEach(hide);show("#setupNotice");hide("#logoutBtn");}
  function renderStamps(count){
    $("#stampCount").innerHTML=`${count} <small>/ 4 SELLOS</small>`;
    $("#stampGrid").innerHTML=[1,2,3,4].map(n=>`<div class="stamp ${n<=count?"filled":""}"><div><b>${n<=count?"✓":String(n).padStart(2,"0")}</b><br>${n<=count?"COMPLETADO":"VISITA"}</div></div>`).join("");
  }
  async function loadCustomer(){
    const {data:p,error}=await supabase.from("profiles").select("*").eq("id",sessionUser.id).single();
    if(error) throw error; profile=p;
    const [{data:v,error:ve},{data:r,error:re}]=await Promise.all([
      supabase.from("visits").select("*").eq("customer_id",sessionUser.id).order("created_at",{ascending:false}),
      supabase.from("rewards").select("*").eq("customer_id",sessionUser.id).order("created_at",{ascending:false})
    ]);
    if(ve) throw ve;if(re) throw re;visits=v||[];rewards=r||[];
    $("#customerName").textContent=p.full_name.split(" ")[0]||"cliente";
    $("#memberCode").textContent=`SOCIO CH-${sessionUser.id.slice(0,6).toUpperCase()}`;
    renderStamps(p.current_stamps);
    const pending=rewards.find(x=>x.status==="pending");
    if(pending){$("#rewardTitle").textContent="¡Premio desbloqueado!";$("#rewardDescription").textContent="Un sushi o ramen acompañado de una soda en Drive Back Coffee, primera sucursal.";$("#rewardStatus").textContent=`Folio ${pending.code} · Pendiente de canje`;}
    else{$("#rewardTitle").textContent="Sigue acumulando";$("#rewardDescription").textContent="Al completar cuatro visitas válidas desbloqueas un premio de Drive Back Coffee.";$("#rewardStatus").textContent=`Te ${4-p.current_stamps===1?"falta":"faltan"} ${4-p.current_stamps} ${4-p.current_stamps===1?"sello":"sellos"} para tu recompensa.`;}
    $("#customerHistory").innerHTML=visits.length?visits.map(v=>`<div class="history-row"><span>${safe((v.services||[]).join(", "))}</span><b>${fmt(v.created_at)}</b></div>`).join(""):'<p class="muted">Todavía no tienes visitas registradas.</p>';
  }
  async function loadAdmin(){
    const [{data:c,error:ce},{data:v,error:ve},{data:r,error:re}]=await Promise.all([
      supabase.from("profiles").select("*").order("created_at",{ascending:false}),
      supabase.from("visits").select("id"),
      supabase.from("rewards").select("*").eq("status","pending").order("created_at",{ascending:false})
    ]);
    if(ce)throw ce;if(ve)throw ve;if(re)throw re;
    customers=c||[];$("#statCustomers").textContent=customers.length;$("#statStamps").textContent=v?.length||0;$("#statRewards").textContent=r?.length||0;
    rewards=r||[];renderCustomerList();renderRewards();
    const url=location.href.split("#")[0];$("#qrcode").innerHTML="";if(window.QRCode)new QRCode($("#qrcode"),{text:url,width:110,height:110});
  }
  function renderCustomerList(){
    const term=$("#customerSearch").value.toLowerCase();
    const filtered=customers.filter(c=>[c.full_name,c.phone,c.email].join(" ").toLowerCase().includes(term));
    $("#customerList").innerHTML=filtered.length?filtered.map(c=>`<button class="customer-item ${selected?.id===c.id?"selected":""}" data-id="${c.id}"><strong>${safe(c.full_name)}</strong><span>${safe(c.phone)} · ${c.current_stamps}/4 sellos</span></button>`).join(""):'<p class="muted">No se encontraron clientes.</p>';
    document.querySelectorAll(".customer-item").forEach(b=>b.addEventListener("click",()=>selectCustomer(b.dataset.id)));
  }
  function selectCustomer(id){
    selected=customers.find(c=>c.id===id);$("#selectedCustomer").innerHTML=`<strong>${safe(selected.full_name)}</strong><br>${safe(selected.phone)} · ${selected.current_stamps}/4 sellos`;
    $("#awardBtn").disabled=false;renderCustomerList();
  }
  function renderRewards(){
    $("#rewardsList").innerHTML=rewards.length?rewards.map(r=>{const c=customers.find(x=>x.id===r.customer_id);return `<div class="reward-row"><div><strong>${safe(c?.full_name||"Cliente")}</strong><small>${safe(r.code)} · Drive Back Coffee · ${fmt(r.created_at)}</small></div><button class="btn btn-secondary redeem" data-id="${r.id}">Marcar canjeado</button></div>`}).join(""):'<p class="muted">No hay premios pendientes de canje.</p>';
    document.querySelectorAll(".redeem").forEach(b=>b.addEventListener("click",()=>redeem(b.dataset.id)));
  }
  async function redeem(id){
    if(!confirm("¿Confirmas que este premio ya fue entregado/canjeado?"))return;
    const {error}=await supabase.rpc("redeem_reward",{p_reward_id:id});if(error){toast(error.message);return;}
    toast("Premio marcado como canjeado.");await loadAdmin();
  }
  async function awardStamp(e){
    e.preventDefault();if(!selected)return;
    const chosen=[...document.querySelectorAll('input[name="service"]:checked')].map(x=>x.value);
    if(!chosen.length){msg("#adminMessage","Selecciona al menos un servicio participante.",true);return;}
    $("#awardBtn").disabled=true;
    const {data,error}=await supabase.rpc("award_visit",{p_customer_id:selected.id,p_services:chosen});
    $("#awardBtn").disabled=false;
    if(error){msg("#adminMessage",error.message,true);return;}
    msg("#adminMessage",data?.reward_code?`Visita registrada. ¡Premio desbloqueado! Folio ${data.reward_code}`:"Visita registrada: se otorgó un sello.");
    document.querySelectorAll('input[name="service"]').forEach(x=>x.checked=false);
    await loadAdmin();selected=customers.find(c=>c.id===selected.id);selectCustomer(selected.id);
    const customer=customers.find(c=>c.id===selected.id);
    if(customer?.phone && customer?.whatsapp_consent){
      const text=data?.reward_code
        ?`¡Hola ${customer.full_name}! 🎉 Completaste tus 4 sellos de Vulcanizadora Charly. Ganaste un sushi o ramen acompañado de una soda en Drive Back Coffee (primera sucursal). Tu folio es ${data.reward_code}. Presenta este mensaje al canjearlo. ¡Gracias por tu preferencia!`
        :`¡Hola ${customer.full_name}! Gracias por visitar Vulcanizadora Charly. Ya registramos un sello en tu tarjeta digital. ¡Sigue acumulando!`;
      const phone=customer.phone.replace(/\D/g,"");
      const wa=phone.startsWith("52")?phone:`52${phone}`;
      if(confirm("¿Quieres abrir WhatsApp con el mensaje preparado para este cliente?"))window.open(`https://wa.me/${wa}?text=${encodeURIComponent(text)}`,"_blank","noopener");
    }
  }
  async function redeemUnused(){/* reserved */}
  $("#stampForm").addEventListener("submit",awardStamp);
  $("#customerSearch").addEventListener("input",renderCustomerList);
  $("#copyUrl").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(location.href.split("#")[0]);toast("Enlace copiado.");}catch{toast("Copia la dirección desde la barra del navegador.");}});
  $("#logoutBtn").addEventListener("click",async()=>{await supabase.auth.signOut();location.reload();});
  $("#loginForm").addEventListener("submit",async e=>{
    e.preventDefault();const f=new FormData(e.currentTarget);msg("#authMessage","Entrando…");
    const {error}=await supabase.auth.signInWithPassword({email:f.get("email"),password:f.get("password")});
    if(error)msg("#authMessage",error.message,true);
  });
  $("#registerForm").addEventListener("submit",async e=>{
    e.preventDefault();const f=new FormData(e.currentTarget);msg("#authMessage","Creando tu cuenta…");
    const {data,error}=await supabase.auth.signUp({email:f.get("email"),password:f.get("password"),options:{data:{full_name:f.get("name"),phone:f.get("phone"),whatsapp_consent:f.get("consent")==="on"}}});
    if(error){msg("#authMessage",error.message,true);return;}
    if(!data.session)msg("#authMessage","Cuenta creada. Revisa tu correo para confirmar tu registro y después inicia sesión.");
  });
  async function onSession(user){
    sessionUser=user;
    if(!user){hide("#customerView");hide("#adminView");hide("#logoutBtn");show("#authView");return;}
    hide("#setupNotice");hide("#authView");show("#logoutBtn");
    try{
      if(isAdmin()){hide("#customerView");show("#adminView");await loadAdmin();}
      else{hide("#adminView");show("#customerView");await loadCustomer();}
    }catch(err){toast("No se pudo cargar la cuenta: "+err.message);console.error(err);}
  }
  $("#year").textContent=new Date().getFullYear();
  if(!configured){resetViews();return;}
  hide("#setupNotice");$("#connection").innerHTML="<i></i> Conectando…";
  try{
    supabase=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
    $("#connection").classList.add("online");$("#connection").innerHTML="<i></i> Conectado";
    const {data:{session}}=await supabase.auth.getSession();await onSession(session?.user||null);
    supabase.auth.onAuthStateChange((_event,s)=>{onSession(s?.user||null);});
  }catch(err){resetViews();msg("#authMessage",err.message,true);}
})();