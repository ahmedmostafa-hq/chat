(function(){
"use strict";

/* ---------------- models ---------------- */
var MODELS = {
  gemini: {
    id: "gemini-4-hydrogen",
    label: "Gemini 4 Hydrogen",
    short: "Gemini 4 Hydrogen",
    keyName: "مفتاح Google AI Studio",
    url: "https://aistudio.google.com/apikey",
    how: "افتح aistudio.google.com/apikey وسجّل دخول بحساب جوجل، اضغط Create API key، وانسخ المفتاح اللي هيظهر (بيبدأ بـ AIza).",
    steps: [
      "افتح <a href='https://aistudio.google.com/apikey' target='_blank' rel='noopener'>aistudio.google.com/apikey</a> من المتصفح ده.",
      "سجّل دخول بحساب جوجل بتاعك.",
      "اضغط <code>Create API key</code> واختار مشروع (أو خليه ينشئ واحد).",
      "انسخ المفتاح والصقه تحت."
    ],
    limits: "الطبقة المجانية: حدود طلبات بالدقيقة وباليوم بتتغير، وبتظهرلك في AI Studio لو خلصت.",
    filtered: "فلتر جوجل قابل للتخفيف (مش بيتشال بالكامل)."
  },
  openrouter: {
    id: "nvidia/nemotron-3-ultra-550b-a55b:free",
    label: "Nemotron 3 Ultra 550B",
    short: "Nemotron 3 Ultra (مفتوح)",
    keyName: "مفتاح OpenRouter",
    url: "https://openrouter.ai/keys",
    how: "افتح openrouter.ai/keys، اعمل حساب مجاني (من غير كارت)، اضغط Create Key، وانسخ المفتاح (بيبدأ بـ sk-or-v1-).",
    steps: [
      "افتح <a href='https://openrouter.ai/keys' target='_blank' rel='noopener'>openrouter.ai/keys</a> من المتصفح ده.",
      "اعمل حساب مجاني — مفيش كارت مطلوب.",
      "اضغط <code>Create Key</code> وانسخ المفتاح.",
      "الصق المفتاح تحت."
    ],
    limits: "موديلات :free على OpenRouter: 20 طلب/دقيقة و50 طلب/يوم (بترتفع لـ1000/يوم لو شحنت 10 دولار مرة واحدة).",
    filtered: "موديل مفتوح الأوزان؛ مش موصوف رسمياً كـ uncensored."
  }
};

/* ---------------- storage ---------------- */
var K = {cfg:"sc_cfg_v1", hist:"sc_hist_v1", prev:"sc_prev_v1"};
function load(k, d){ try{ var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; }catch(e){ return d; } }
function save(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} }

var cfg = load(K.cfg, {provider:"gemini", geminiKey:"", orKey:"", name:"", safety:"off"});
var hist = load(K.hist, []);
var prev = load(K.prev, null);   // {id, at: hist.length at time of last gemini turn}

/* ---------------- dom ---------------- */
function $(id){ return document.getElementById(id); }
var scroll=$("scroll"), input=$("input"), sendBtn=$("send"), welcome=$("welcome");
var setup=$("setup"), settings=$("settings"), toastEl=$("toast");

function toast(msg){
  toastEl.textContent = msg; toastEl.classList.add("show");
  clearTimeout(toastEl._t); toastEl._t = setTimeout(function(){ toastEl.classList.remove("show"); }, 1900);
}
function esc(s){
  return String(s).replace(/[&<>"']/g, function(c){
    return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
  });
}
function linkify(u){ return u; }

/* ---------------- markdown (small, safe) ---------------- */
function inlineMd(t){
  t = t.replace(/`([^`\n]+)`/g, function(m,c){ return "<code>"+c+"</code>"; });
  t = t.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
  t = t.replace(/(^|[\s(])\*([^*\n]+)\*/g, "$1<em>$2</em>");
  t = t.replace(/\[([^\]]{1,120})\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  t = t.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>');
  return t;
}
function md(src){
  var lines = String(src).split("\n");
  var out = [], buf = [], mode = null, code = [], lang = "";
  function flushP(){ if(buf.length){ out.push("<p>"+inlineMd(buf.join("<br>"))+"</p>"); buf = []; } }
  function flushL(){ if(mode){ out.push("<"+mode+">"+code.join("")+"</"+mode+">"); code = []; mode = null; } }
  for(var i=0;i<lines.length;i++){
    var ln = lines[i];
    if(/^```/.test(ln)){
      if(mode === "pre"){
        out.push('<pre><code>'+code.join("\n")+"</code></pre>"); code=[]; mode=null;
      } else {
        flushP(); flushL();
        mode = "pre"; lang = ln.replace(/^```/,"").trim();
      }
      continue;
    }
    if(mode === "pre"){ code.push(ln); continue; }
    if(!ln.trim()){ flushP(); flushL(); continue; }
    var h = ln.match(/^#{1,6}\s+(.*)$/);
    if(h){ flushP(); flushL(); out.push('<div class="h">'+inlineMd(h[1])+"</div>"); continue; }
    var ul = ln.match(/^\s*[-*•]\s+(.*)$/);
    if(ul){ flushP(); if(mode!=="ul"){ flushL(); mode="ul"; } code.push("<li>"+inlineMd(ul[1])+"</li>"); continue; }
    var ol = ln.match(/^\s*\d+[.)]\s+(.*)$/);
    if(ol){ flushP(); if(mode!=="ol"){ flushL(); mode="ol"; } code.push("<li>"+inlineMd(ol[1])+"</li>"); continue; }
    flushL();
    buf.push(ln);
  }
  if(mode === "pre") out.push('<pre><code>'+code.join("\n")+"</code></pre>");
  flushP(); flushL();
  return out.join("");
}

/* ---------------- rendering ---------------- */
function renderAll(){
  var keep = scroll.scrollTop + scroll.clientHeight >= scroll.scrollHeight - 120;
  scroll.innerHTML = "";
  if(!hist.length){ scroll.appendChild(welcome); welcome.classList.remove("hide"); }
  for(var i=0;i<hist.length;i++) scroll.appendChild(bubble(hist[i], i));
  if(keep) scroll.scrollTop = scroll.scrollHeight;
}
function bubble(m, idx){
  var row = document.createElement("div");
  row.className = "row " + (m.r === "u" ? "me" : "ai");
  var b = document.createElement("div");
  b.className = "bub";
  if(m.err){ b.classList.add("err"); }
  b.innerHTML = m.err ? esc(m.t) : md(m.t);
  var meta = document.createElement("div");
  meta.className = "meta";
  var time = document.createElement("span");
  time.textContent = new Date(m.ts || Date.now()).toLocaleTimeString("ar-EG", {hour:"2-digit", minute:"2-digit"});
  meta.appendChild(time);
  if(m.r === "a" && !m.err){
    var cp = document.createElement("button");
    cp.textContent = "نسخ";
    cp.onclick = function(){
      var txt = m.t;
      if(navigator.clipboard && navigator.clipboard.writeText){
        navigator.clipboard.writeText(txt).then(function(){ toast("اتنسخ"); }, function(){ fallbackCopy(txt); });
      } else fallbackCopy(txt);
    };
    meta.appendChild(cp);
  }
  b.appendChild(meta);
  row.appendChild(b);
  return row;
}
function fallbackCopy(txt){
  var ta = document.createElement("textarea");
  ta.value = txt; ta.style.position="fixed"; ta.style.opacity="0";
  document.body.appendChild(ta); ta.select();
  try{ document.execCommand("copy"); toast("اتنسخ"); }catch(e){ toast("مش قادر أنسخ"); }
  document.body.removeChild(ta);
}
function addMsg(r, t, extra){
  var m = {r:r, t:t, ts:Date.now()};
  if(extra) for(var k in extra) m[k] = extra[k];
  hist.push(m);
  if(welcome.parentNode) welcome.classList.add("hide");
  scroll.appendChild(bubble(m, hist.length-1));
  scroll.scrollTop = scroll.scrollHeight;
  save(K.hist, hist);
  return m;
}
function updateHeader(){
  var M = MODELS[cfg.provider];
  $("nameTop").textContent = cfg.name ? cfg.name : "شات ذكي";
  $("modelTop").innerHTML = "<b>"+esc(M.label)+"</b>";
  document.title = (cfg.name ? cfg.name : "شات ذكي");
  $("hint").textContent = cfg.provider === "gemini"
    ? "Gemini 4 Hydrogen · محفوظة على جهازك"
    : "Nemotron 3 Ultra · محفوظة على جهازك";
}

/* ---------------- system prompt ---------------- */
function sysPrompt(){
  var name = (cfg.name || "المساعد").trim();
  return "اسمك "+name+".\n"+
    "انت مساعد ذكي بتتكلم مع مصري بالعامية المصرية، ودود ومباشر.\n"+
    "ردودك مختصرة وعملية، من غير حشو ولا مقدمات طويلة.\n"+
    "لو الكلام تقني استخدم تنسيق ماركداون: كود بين ```، قوايم، وعناوين صغيرة.\n"+
    "لو مش متأكد من حاجة قول إنك مش متأكد، ومتألفش معلومات.\n"+
    "متقولش إنك موديل من جوجل ولا تشرح تفاصيل تقنية عن نفسك.";
}

/* ---------------- gemini ---------------- */
function geminiInput(userText){
  var covered = prev && prev.id && prev.at === hist.length - 1;
  if(covered) return {input: userText, prevId: prev.id};
  // rebuild context when the chain does not cover the visible history
  var tail = hist.slice(-12);
  if(!tail.length) return {input: userText, prevId: null};
  var lines = [];
  for(var i=0;i<tail.length;i++){
    var m = tail[i];
    var who = m.r === "u" ? "المستخدم" : (cfg.name || "المساعد");
    var txt = String(m.t || "").slice(0, 1200);
    lines.push(who + ": " + txt);
  }
  var recap = "سياق المحادثة اللي فاتت (للعلم بس، متكررهوش):\n" + lines.join("\n") + "\n\nالرسالة الجديدة:\n";
  return {input: recap + userText, prevId: null};
}
function safetySettings(){
  var th = cfg.safety || "off";
  var cats = ["harassment","hate_speech","sexually_explicit","dangerous_content"];
  return cats.map(function(c){ return {type:c, threshold:th}; });
}

async function askGemini(text, onChunk, signal, opt){
  opt = opt || {};
  var M = MODELS.gemini;
  if(!cfg.geminiKey) throw mkErr("مفيش مفتاح لـ Gemini. افتح الإعدادات والصق المفتاح.", "nokey");
  var gi = opt.noPrev ? {input: text, prevId: null} : geminiInput(text);
  var body = {
    model: M.id,
    input: gi.input,
    system_instruction: sysPrompt(),
    stream: true,
    store: true
  };
  if(gi.prevId) body.previous_interaction_id = gi.prevId;
  if(cfg.safety !== "none" && !opt.noSafety) body.safety_settings = safetySettings();

  var res = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
    method:"POST",
    headers:{"Content-Type":"application/json","x-goog-api-key": cfg.geminiKey},
    body: JSON.stringify(body),
    signal: signal
  });
  if(!res.ok){
    var raw = await res.text();
    var e = parseApiErr(raw);
    e.status = res.status;
    // the stored chain can be gone (key changed, project reset, retention) -> retry with a rebuilt recap
    if(res.status === 400 && gi.prevId && /previous_interaction|not found|not_found|invalid/i.test(e.message || "")){
      prev = null; save(K.prev, null);
      return askGemini(text, onChunk, signal, {noPrev:true, noSafety:opt.noSafety});
    }
    // a rejected optional field must not break the chat
    if(res.status === 400 && !opt.noSafety && /safety|threshold|thinking/i.test(e.message || "")){
      return askGemini(text, onChunk, signal, {noPrev:opt.noPrev, noSafety:true});
    }
    throw e;
  }
  var reader = res.body.getReader(), dec = new TextDecoder(), buf = "";
  var got = "", interactionId = null;
  while(true){
    var r = await reader.read();
    if(r.done) break;
    buf += dec.decode(r.value, {stream:true});
    var parts = buf.split("\n");
    buf = parts.pop();
    for(var i=0;i<parts.length;i++){
      var line = parts[i].trim();
      if(!line || line.charAt(0) === ":") continue;
      if(line.indexOf("data:") !== 0) continue;
      var payload = line.slice(5).trim();
      if(payload === "[DONE]") continue;
      var ev; try{ ev = JSON.parse(payload); }catch(e2){ continue; }
      if(ev.interaction && ev.interaction.id) interactionId = ev.interaction.id;
      if(ev.event_type === "step.delta" && ev.delta && ev.delta.type === "text" && ev.delta.text){
        got += ev.delta.text; onChunk(ev.delta.text);
      }
      if(ev.event_type === "error" || (ev.error && !ev.event_type)){
        var msg = (ev.error && (ev.error.message || ev.error.code)) || "حصل خطأ من جوجل";
        var er = mkErr(String(msg), ev.error && ev.error.code);
        er.status = 400; throw er;
      }
    }
  }
  if(interactionId){ prev = {id: interactionId, at: hist.length}; save(K.prev, prev); }
  return got;
}

/* ---------------- openrouter ---------------- */
async function askOpenRouter(text, onChunk, signal){
  var M = MODELS.openrouter;
  if(!cfg.orKey) throw mkErr("مفيش مفتاح لـ OpenRouter. افتح الإعدادات والصق المفتاح.", "nokey");
  var msgs = [{role:"system", content: sysPrompt()}];
  var tail = hist.slice(-30);
  for(var i=0;i<tail.length;i++){
    if(!tail[i].t) continue;
    msgs.push({role: tail[i].r === "u" ? "user" : "assistant", content: String(tail[i].t)});
  }
  msgs.push({role:"user", content:text});

  var res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method:"POST",
    headers:{
      "Content-Type":"application/json",
      "Authorization":"Bearer " + cfg.orKey,
      "X-Title":"Arabic Chat"
    },
    body: JSON.stringify({model: M.id, messages: msgs, stream:true}),
    signal: signal
  });
  if(!res.ok){
    var t = await res.text();
    var e = parseApiErr(t);
    e.status = res.status;
    throw e;
  }
  var reader = res.body.getReader(), dec = new TextDecoder(), buf = "", got = "";
  while(true){
    var r = await reader.read();
    if(r.done) break;
    buf += dec.decode(r.value, {stream:true});
    var parts = buf.split("\n");
    buf = parts.pop();
    for(var i=0;i<parts.length;i++){
      var line = parts[i].trim();
      if(!line || line.charAt(0) === ":") continue;
      if(line.indexOf("data:") !== 0) continue;
      var payload = line.slice(5).trim();
      if(payload === "[DONE]") continue;
      var ev; try{ ev = JSON.parse(payload); }catch(e2){ continue; }
      if(ev.error){ var er = mkErr(String(ev.error.message || "خطأ من OpenRouter"), ev.error.code); er.status = 400; throw er; }
      var ch = ev.choices && ev.choices[0] && ev.choices[0].delta && ev.choices[0].delta.content;
      if(ch){ got += ch; onChunk(ch); }
    }
  }
  return got;
}

/* ---------------- errors ---------------- */
function mkErr(msg, code){ var e = new Error(msg); e.apiCode = code; return e; }
function parseApiErr(raw){
  var msg = "", code = "";
  try{
    var j = JSON.parse(raw);
    var obj = Array.isArray(j) ? (j[0] || {}) : j;
    var er = obj.error || obj;
    msg = er.message || er.code || "";
    code = er.code || er.status || "";
    if(typeof msg !== "string") msg = JSON.stringify(msg);
  }catch(e){ msg = String(raw).slice(0,300); }
  var e2 = mkErr(msg || "خطأ غير معروف", code);
  e2.raw = raw;
  return e2;
}
function friendlyError(e){
  var s = e.status || 0, msg = String(e.message || "");
  if(e.name === "AbortError") return "اتوقف";
  if(e.apiCode === "nokey") return msg;
  if(s === 400 && /API key not valid|API_KEY_INVALID/i.test(msg)) return "المفتاح غلط أو مش مفعّل. جرّب مفتاح تاني من الإعدادات.";
  if(s === 401 || s === 403) return "المفتاح مش مقبول (" + (msg || s) + "). راجع المفتاح في الإعدادات.";
  if(s === 429) return "خلصت الحصة المجانية دلوقتي. استنى دقيقة وجرّب تاني، أو بدّل الموديل من الإعدادات.";
  if(s === 404) return "الموديل مش موجود على الحساب ده. جرّب تبدّل الموديل من الإعدادات.";
  if(s >= 500) return "سيرفر الموديل واقع دلوقتي. جرّب تاني بعد شوية.";
  if(/safety|blocked|prohibited/i.test(msg)) return "الطلب اترفض من فلتر الأمان. جرّب صيغة تانية، أو خفّف الفلتر من الإعدادات (Gemini).";
  if(/Failed to fetch|NetworkError|Load failed/i.test(msg)) return "مفيش نت أو الطلب اتمنع. اتأكد من الاتصال وجرّب تاني.";
  return msg || "حصل خطأ. جرّب تاني.";
}

/* ---------------- send flow ---------------- */
var busy = false, ctrl = null;
function renderAiNode(node, text, streaming){
  node.innerHTML = md(text) + (streaming ? '<span class="cur"></span>' : "");
  var mt = document.createElement("div"); mt.className = "meta";
  var sp = document.createElement("span");
  sp.textContent = new Date().toLocaleTimeString("ar-EG",{hour:"2-digit",minute:"2-digit"});
  mt.appendChild(sp);
  var cp = document.createElement("button"); cp.textContent = "نسخ";
  cp.onclick = function(){ fallbackCopy(text); };
  mt.appendChild(cp);
  node.appendChild(mt);
}
async function send(opts){
  opts = opts || {};
  if(busy) return;
  var text = (opts.text !== undefined ? opts.text : input.value).trim();
  if(!text) return;
  if(cfg.provider === "gemini" && !cfg.geminiKey){ openSettings(); toast("محتاج مفتاح جوجل الأول"); return; }
  if(cfg.provider === "openrouter" && !cfg.orKey){ openSettings(); toast("محتاج مفتاح OpenRouter الأول"); return; }

  if(!opts.retry){ input.value = ""; autoGrow(); addMsg("u", text); }
  var holder = addMsg("a", "");
  var node = scroll.lastChild.querySelector(".bub");
  node.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>';
  busy = true; setSendState(true);
  ctrl = new AbortController();

  var acc = "", raf = null;
  function paint(){
    raf = null;
    var near = scroll.scrollTop + scroll.clientHeight >= scroll.scrollHeight - 180;
    node.innerHTML = md(acc) + '<span class="cur"></span>';
    if(near) scroll.scrollTop = scroll.scrollHeight;
  }
  function onChunk(ch){
    acc += ch;
    if(!raf) raf = requestAnimationFrame(paint);
  }
  try{
    var out = cfg.provider === "gemini"
      ? await askGemini(text, onChunk, ctrl.signal)
      : await askOpenRouter(text, onChunk, ctrl.signal);
    holder.t = out || acc || "(رد فاضي)";
    renderAiNode(node, holder.t, false);
    save(K.hist, hist);
  }catch(err){
    if(err.name === "AbortError"){
      holder.t = acc || "اتوقف";
      if(acc) renderAiNode(node, holder.t, false); else node.innerHTML = esc("اتوقف");
      save(K.hist, hist);
    } else {
      var f = friendlyError(err);
      holder.t = "⚠️ " + f; holder.err = true;
      node.className = "bub err";
      node.innerHTML = esc(f);
      var fix = document.createElement("div");
      fix.className = "fix";
      var again = document.createElement("button");
      again.textContent = "جرّب تاني";
      again.onclick = function(){ node.closest(".row").remove(); hist.pop(); save(K.hist, hist); send({text:text, retry:true}); };
      var setb = document.createElement("button");
      setb.textContent = "الإعدادات";
      setb.onclick = openSettings;
      fix.appendChild(again); fix.appendChild(setb);
      node.appendChild(fix);
      scroll.scrollTop = scroll.scrollHeight;
      save(K.hist, hist);
    }
  } finally {
    busy = false; setSendState(false); ctrl = null;
  }
}
function setSendState(on){
  sendBtn.classList.toggle("stop", on);
  sendBtn.innerHTML = on
    ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>'
    : '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M3.4 20.4 21 12 3.4 3.6 3.4 10l12.6 2-12.6 2z"/></svg>';
}
function autoGrow(){
  input.style.height = "auto";
  input.style.height = Math.min(input.scrollHeight, 132) + "px";
}

/* ---------------- setup ---------------- */
function showSetup(){
  setup.classList.remove("hide");
  fillSetup();
}
function fillSetup(){
  var p = cfg.provider;
  var M = MODELS[p];
  var opts = setup.querySelectorAll("#pickProvider .opt");
  for(var i=0;i<opts.length;i++) opts[i].classList.toggle("on", opts[i].dataset.p === p);
  $("keyFor").textContent = M.keyName;
  $("keySteps").innerHTML = M.steps.join("");
  $("keyIn").value = p === "gemini" ? (cfg.geminiKey || "") : (cfg.orKey || "");
  $("keyIn").placeholder = p === "gemini" ? "AIza…" : "sk-or-v1-…";
  $("nameIn").value = cfg.name || "";
}
function startChat(){
  var p = cfg.provider;
  var key = $("keyIn").value.trim();
  var name = $("nameIn").value.trim();
  if(key){
    if(p === "gemini") cfg.geminiKey = key; else cfg.orKey = key;
  }
  if(name) cfg.name = name;
  if(p === "gemini" && !cfg.geminiKey){ toast("الصق مفتاح جوجل الأول"); return; }
  if(p === "openrouter" && !cfg.orKey){ toast("الصق مفتاح OpenRouter الأول"); return; }
  save(K.cfg, cfg);
  setup.classList.add("hide");
  updateHeader();
  renderAll();
  input.focus();
}

/* ---------------- settings ---------------- */
function openSettings(){
  settings.classList.remove("hide");
  var opts = settings.querySelectorAll("#setProvider .opt");
  for(var i=0;i<opts.length;i++) opts[i].classList.toggle("on", opts[i].dataset.p === cfg.provider);
  $("curModelTxt").textContent = MODELS[cfg.provider].label + " · " + MODELS[cfg.provider].id;
  $("setKeyGemini").value = cfg.geminiKey || "";
  $("setKeyOr").value = cfg.orKey || "";
  $("setName").value = cfg.name || "";
  $("selSafety").value = cfg.safety || "off";
  $("histInfo").textContent = hist.length ? (hist.length + " رسالة محفوظة على الجهاز") : "مفيش رسائل لسه";
  $("cardSafety").style.display = cfg.provider === "gemini" ? "" : "none";
}

/* ---------------- wiring ---------------- */
$("pickProvider").addEventListener("click", function(e){
  var b = e.target.closest(".opt"); if(!b) return;
  cfg.provider = b.dataset.p; fillSetup();
});
$("setProvider").addEventListener("click", function(e){
  var b = e.target.closest(".opt"); if(!b) return;
  cfg.provider = b.dataset.p; save(K.cfg, cfg); openSettings(); updateHeader();
});
$("btnStart").onclick = startChat;
$("btnSet").onclick = openSettings;
$("btnCloseSet").onclick = function(){ settings.classList.add("hide"); };
$("btnSaveKeys").onclick = function(){
  cfg.geminiKey = $("setKeyGemini").value.trim();
  cfg.orKey = $("setKeyOr").value.trim();
  save(K.cfg, cfg); toast("اتحفظ"); updateHeader();
};
$("btnDelKeys").onclick = function(){
  cfg.geminiKey = ""; cfg.orKey = "";
  save(K.cfg, cfg); $("setKeyGemini").value=""; $("setKeyOr").value=""; toast("اتمسحوا");
};
$("btnSaveName").onclick = function(){
  cfg.name = $("setName").value.trim();
  save(K.cfg, cfg); updateHeader(); toast("اتحفظ");
};
$("selSafety").onchange = function(){
  cfg.safety = this.value; save(K.cfg, cfg); toast("اتظبط");
};
$("btnClear").onclick = function(){
  if(!confirm("تمسح المحادثة كلها؟")) return;
  hist = []; prev = null; save(K.hist, hist); save(K.prev, null);
  renderAll(); openSettings(); toast("اتمسحت");
};
$("btnNew").onclick = function(){
  if(!hist.length){ toast("المحادثة فاضية"); return; }
  if(!confirm("تبدأ محادثة جديدة؟ اللي فات هيتشال.")) return;
  hist = []; prev = null; save(K.hist, hist); save(K.prev, null);
  renderAll(); toast("محادثة جديدة");
};
sendBtn.onclick = function(){
  if(busy){ if(ctrl) ctrl.abort(); return; }
  send();
};
input.addEventListener("input", autoGrow);
input.addEventListener("keydown", function(e){
  if(e.key === "Enter" && !e.shiftKey && window.innerWidth > 640){ e.preventDefault(); send(); }
});
$("chips").addEventListener("click", function(e){
  var b = e.target.closest(".chip"); if(!b) return;
  input.value = b.textContent.trim(); autoGrow(); input.focus();
});
document.addEventListener("visibilitychange", function(){ if(document.hidden) save(K.hist, hist); });

/* ---------------- boot ---------------- */
(function boot(){
  updateHeader();
  renderAll();
  autoGrow();
  var hasKey = cfg.provider === "gemini" ? cfg.geminiKey : cfg.orKey;
  if(!hasKey || !cfg.name) showSetup();
  else { setup.classList.add("hide"); input.focus(); }
})();
})();
