(function(){
"use strict";

/* ---------------- providers ----------------
   flm / qwen / gptoss = keyless (no signup, no key, nothing to set up)
   gemini / openrouter = optional upgrade with the user's own key
------------------------------------------------ */
var PROVIDERS = {
  flm: {
    label: "سريع · مجاني", short: "سريع", keyless: true, type: "openai",
    url: "https://flm.stonech.at/v1/chat/completions", model: "auto", maxTokens: 2048,
    note: "من غير مفتاح · ٦٠ رسالة في الدقيقة · ٢٠ ألف في اليوم"
  },
  kilo: {
    label: "Nemotron 3 Ultra · مجاني", short: "Nemotron", keyless: true, type: "openai",
    url: "https://ai-gateway.kilo.ai/api/v1/chat/completions",
    model: "nvidia/nemotron-3-ultra-550b-a55b:free", maxTokens: 2000,
    note: "من غير مفتاح · موديل 550B · ٢٠٠ رسالة في الساعة"
  },
  gemini: {
    label: "Gemini · بمفتاحك", short: "Gemini", keyless: false, type: "gemini",
    id: "gemini-4-hydrogen",
    note: "بمفتاح مجاني من Google AI Studio · مفتاحك عندك"
  },
  openrouter: {
    label: "OpenRouter · بمفتاحك", short: "OpenRouter", keyless: false, type: "openrouter",
    id: "nvidia/nemotron-3-ultra-550b-a55b:free",
    note: "بمفتاح مجاني من OpenRouter · موديلات أكتر وحصة أعلى"
  }
};
var KEYLESS = ["flm", "kilo"];

/* ---------------- storage ---------------- */
var K = {cfg:"sc_cfg_v1", hist:"sc_hist_v1", prev:"sc_prev_v1"};
function load(k, d){ try{ var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; }catch(e){ return d; } }
function save(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} }

var cfg = load(K.cfg, {provider:"flm", geminiKey:"", orKey:"", name:"", safety:"off"});
var hist = load(K.hist, []);
var prev = load(K.prev, null);

/* ---------------- dom ---------------- */
function $(id){ return document.getElementById(id); }
var scroll=$("scroll"), input=$("input"), sendBtn=$("send"), welcome=$("welcome");
var settings=$("settings"), toastEl=$("toast");

function toast(msg){
  toastEl.textContent = msg; toastEl.classList.add("show");
  clearTimeout(toastEl._t); toastEl._t = setTimeout(function(){ toastEl.classList.remove("show"); }, 2100);
}
function esc(s){
  return String(s).replace(/[&<>"']/g, function(c){
    return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
  });
}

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
  var out = [], buf = [], mode = null, code = [];
  function flushP(){ if(buf.length){ out.push("<p>"+inlineMd(buf.join("<br>"))+"</p>"); buf = []; } }
  function flushL(){ if(mode){ out.push("<"+mode+">"+code.join("")+"</"+mode+">"); code = []; mode = null; } }
  for(var i=0;i<lines.length;i++){
    var ln = lines[i];
    if(/^```/.test(ln)){
      if(mode === "pre"){ out.push('<pre><code>'+code.join("\n")+"</code></pre>"); code=[]; mode=null; }
      else { flushP(); flushL(); mode = "pre"; }
      continue;
    }
    if(mode === "pre"){ code.push(ln); continue; }
    if(!ln.trim()){ flushP(); flushL(); continue; }
    var h = ln.match(/^#{1,6}\s+(.*)$/);
    if(h){ flushP(); flushL(); out.push('<div class="h">'+inlineMd(h[1])+"</div>"); continue; }
    var ul = ln.match(/^\s*[-*•]\s+(.*)$/);
    if(ul){ flushP(); if(mode!=="ul"){ flushL(); mode="ul"; } code.push("<li>"+inlineMd(ul[1])+"</li>"); continue; }
    var ol = ln.match(/^\s*[0-9\u0660-\u0669]+[.)]\s+(.*)$/);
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
function bubble(m){
  var row = document.createElement("div");
  row.className = "row " + (m.r === "u" ? "me" : "ai");
  var b = document.createElement("div");
  b.className = "bub";
  if(m.err){ b.classList.add("err"); }
  b.innerHTML = m.err ? esc(m.t) : md(m.t);
  b.appendChild(metaRow(m));
  row.appendChild(b);
  return row;
}
function metaRow(m){
  var meta = document.createElement("div");
  meta.className = "meta";
  var time = document.createElement("span");
  time.textContent = new Date(m.ts || Date.now()).toLocaleTimeString("ar-EG", {hour:"2-digit", minute:"2-digit"});
  meta.appendChild(time);
  if(m.via){
    var v = document.createElement("span");
    v.className = "via";
    v.textContent = m.via;
    meta.appendChild(v);
  }
  if(m.r === "a" && !m.err && m.t){
    var cp = document.createElement("button");
    cp.textContent = "نسخ";
    cp.onclick = function(){
      if(navigator.clipboard && navigator.clipboard.writeText){
        navigator.clipboard.writeText(m.t).then(function(){ toast("اتنسخ"); }, function(){ fallbackCopy(m.t); });
      } else fallbackCopy(m.t);
    };
    meta.appendChild(cp);
  }
  return meta;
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
  scroll.appendChild(bubble(m));
  scroll.scrollTop = scroll.scrollHeight;
  save(K.hist, hist);
  return m;
}
function updateHeader(){
  var P = PROVIDERS[cfg.provider] || PROVIDERS.flm;
  $("nameTop").textContent = cfg.name ? cfg.name : "شات ذكي";
  $("modelTop").innerHTML = "<b>"+esc(P.label)+"</b>";
  document.title = (cfg.name ? cfg.name : "شات ذكي");
  $("hint").textContent = (P.keyless ? "مجاني من غير مفتاح" : "بمفتاحك") + " · المحادثة محفوظة على جهازك";
}

/* ---------------- system prompt ---------------- */
function sysPrompt(){
  var name = (cfg.name || "المساعد").trim();
  return "اسمك "+name+".\n"+
    "انت مساعد ذكي بتتكلم مع مصري بالعامية المصرية، ودود ومباشر.\n"+
    "ردودك مختصرة وعملية، من غير حشو ولا مقدمات طويلة.\n"+
    "لو الكلام تقني استخدم تنسيق ماركداون: كود بين ```، قوايم، وعناوين صغيرة.\n"+
    "لو مش متأكد من حاجة قول إنك مش متأكد، ومتألفش معلومات.\n"+
    "متقولش إنك موديل من شركة معينة ولا تشرح تفاصيل تقنية عن نفسك.";
}

/* ---------------- context for openai-style providers ---------------- */
function buildMessages(){
  var msgs = [{role:"system", content: sysPrompt()}];
  var tail = hist.slice(-20), budget = 14000, picked = [];
  for(var i=tail.length-1;i>=0;i--){
    var m = tail[i];
    if(!m.t || m.err) continue;
    var body = String(m.t);
    if(body.length > 2000) body = body.slice(0,2000);
    if(budget - body.length < 0 && picked.length) break;
    budget -= body.length;
    picked.unshift({role: m.r === "u" ? "user" : "assistant", content: body});
  }
  return msgs.concat(picked);
}

/* ---------------- errors ---------------- */
function apiErr(status, msg, retryAfter){
  var e = new Error(msg || "خطأ");
  e.status = status || 0;
  e.retryAfter = retryAfter || 0;
  return e;
}
function msgOf(er){
  if(!er) return "";
  if(typeof er === "string") return er;
  return er.message || er.code || JSON.stringify(er).slice(0,200);
}
function parseErrBody(raw, status, hdrRetry){
  var msg = "", retry = hdrRetry || 0;
  try{
    var j = JSON.parse(raw);
    var er = j.error || j;
    msg = msgOf(er);
    if(!retry && (er.retry_after || j.retry_after)) retry = Number(er.retry_after || j.retry_after) || 0;
    if(!retry && /retry in (\d+)/i.test(msg)) retry = Number(msg.match(/retry in (\d+)/i)[1]) || 0;
    if(!retry && /retry after (\d+)/i.test(msg)) retry = Number(msg.match(/retry after (\d+)/i)[1]) || 0;
  }catch(e){ msg = String(raw).slice(0,200); }
  return apiErr(status, msg, retry);
}
function friendlyError(e){
  var s = e.status || 0, msg = String(e.message || "");
  if(e.name === "AbortError") return "اتوقف";
  if(e.apiCode === "nokey") return msg;
  if(s === 400 && /API key not valid|API_KEY_INVALID/i.test(msg)) return "المفتاح غلط أو مش مفعّل. راجع مفتاحك من الإعدادات.";
  if(s === 401 || s === 403) return "المفتاح مش مقبول. راجع مفتاحك من الإعدادات.";
  if(s === 429 || s === 402) return "السيرفر المجاني مزحوم دلوقتي. استنى شوية وجرّب تاني، أو بدّل الموديل من الإعدادات.";
  if(s === 404) return "الموديل مش متاح دلوقتي على المزوّد. بدّل الموديل من الإعدادات.";
  if(s >= 500) return "سيرفر الموديل واقع دلوقتي. جرّب تاني بعد شوية.";
  if(/safety|blocked|prohibited/i.test(msg)) return "الطلب اترفض من فلتر الأمان. جرّب صيغة تانية.";
  if(/Failed to fetch|NetworkError|Load failed|network/i.test(msg)) return "مفيش نت أو الطلب اتمنع. اتأكد من الاتصال وجرّب تاني.";
  return msg || "حصل خطأ. جرّب تاني.";
}
function isRetryable(e){
  if(e.name === "AbortError") return false;
  var s = e.status || 0;
  return s === 0 || s === 402 || s === 408 || s === 429 || s >= 500;
}

/* ---------------- streaming ----------------
   one reader for every OpenAI-style SSE stream
------------------------------------------------ */
async function readChunk(reader, ms){
  var t = null;
  var timer = new Promise(function(_, rej){
    t = setTimeout(function(){ rej(apiErr(408, "السيرفر مش بيرسل حاجة")); }, ms);
  });
  try{
    var r = await Promise.race([reader.read(), timer]);
    clearTimeout(t);
    return r;
  }catch(e){ clearTimeout(t); throw e; }
}
async function readSSE(res, onChunk, onActivity){
  var reader = res.body.getReader(), dec = new TextDecoder(), buf = "", got = "";
  try{
    while(true){
      var r = await readChunk(reader, 20000);   // a silent stream is a stalled stream
      if(r.done) break;
      buf += dec.decode(r.value, {stream:true});
      var parts = buf.split("\n");
      buf = parts.pop();
      for(var i=0;i<parts.length;i++){
        var line = parts[i].trim();
        if(!line || line.charAt(0) === ":") continue;
        if(line.indexOf("data:") !== 0) continue;
        var payload = line.slice(5).trim();
        if(payload === "[DONE]"){ try{ await reader.cancel(); }catch(e3){} return got; }
        var ev; try{ ev = JSON.parse(payload); }catch(e2){ continue; }
        if(ev.error) throw apiErr(400, msgOf(ev.error));
        var d = ev.choices && ev.choices[0] && ev.choices[0].delta;
        if(d && (d.content || d.reasoning)){
          if(onActivity) onActivity();     // real progress, not a keep-alive
          var ch = d.content;
          if(typeof ch === "string" && ch){ got += ch; onChunk(ch); }
        }
      }
    }
  }catch(e){
    if(e.name === "AbortError") throw e;
    if(got) return got;          // keep what already arrived
    throw e;
  }
  return got;
}

/* ---------------- keyless providers ---------------- */
async function askOpenAI(pid, onChunk, signal, onActivity){
  var P = PROVIDERS[pid];
  var body = {model: P.model, messages: buildMessages(), stream: true, temperature: 0.7};
  if(P.maxTokens) body.max_tokens = P.maxTokens;

  // a provider that accepts the connection but never answers must not hang the chat
  var own = new AbortController(), connectTimer = null, onParentAbort = null;
  if(signal){
    if(signal.aborted) own.abort();
    else { onParentAbort = function(){ own.abort(); }; signal.addEventListener("abort", onParentAbort); }
  }
  connectTimer = setTimeout(function(){ own.abort(); }, 25000);
  function clearConnect(){
    clearTimeout(connectTimer);
    if(signal && onParentAbort) signal.removeEventListener("abort", onParentAbort);
  }
  var res;
  try{
    res = await fetch(P.url, {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify(body),
      signal: own.signal
    });
  }catch(e){
    clearConnect();
    if(e.name === "AbortError" && !(signal && signal.aborted)) throw apiErr(408, "السيرفر مش بيرد");
    throw e;
  }
  clearConnect();
  var ct = (res.headers.get("content-type") || "");
  if(!res.ok){
    var raw = await res.text();
    throw parseErrBody(raw, res.status, res.headers.get("retry-after"));
  }
  if(ct.indexOf("event-stream") < 0){
    // provider ignored stream:true and sent one complete answer
    var raw2 = await res.text();
    var j; try{ j = JSON.parse(raw2); }catch(e){ throw apiErr(500, String(raw2).slice(0,200)); }
    if(j.error) throw apiErr(res.status || 400, msgOf(j.error));
    var c = j.choices && j.choices[0] && ((j.choices[0].message && j.choices[0].message.content) || j.choices[0].text);
    if(!c) throw apiErr(500, "رد فاضي من السيرفر");
    onChunk(c);
    return c;
  }
  var got = await readSSE(res, onChunk, onActivity);
  if(!got) throw apiErr(500, "رد فاضي من السيرفر");
  return got;
}

/* fall back through the other keyless providers when one is busy or down */
async function askKeyless(onChunk, signal, onUsed, onActivity){
  var order = [cfg.provider].concat(KEYLESS.filter(function(x){ return x !== cfg.provider; }));
  var lastErr = null;
  for(var i=0;i<order.length;i++){
    var acc = "";
    try{
      var out = await askOpenAI(order[i], function(ch){ acc += ch; onChunk(ch); }, signal, onActivity);
      onUsed(order[i]);
      return out;
    }catch(e){
      if(e.name === "AbortError") throw e;
      if(acc) throw e;               // partial answer already on screen: keep it
      lastErr = e;
      if(!isRetryable(e)) throw e;
    }
  }
  throw lastErr;
}

/* ---------------- gemini (optional key) ---------------- */
function geminiInput(userText){
  var covered = prev && prev.id && prev.at === hist.length - 1;
  if(covered) return {input: userText, prevId: prev.id};
  var tail = hist.slice(-12);
  var lines = [];
  for(var i=0;i<tail.length;i++){
    var m = tail[i];
    if(!m.t || m.err) continue;
    lines.push((m.r === "u" ? "المستخدم" : (cfg.name || "المساعد")) + ": " + String(m.t).slice(0,1200));
  }
  if(!lines.length) return {input: userText, prevId: null};
  return {input: "سياق المحادثة اللي فاتت (للعلم بس، متكررهوش):\n" + lines.join("\n") + "\n\nالرسالة الجديدة:\n" + userText, prevId: null};
}
function safetySettings(){
  var th = cfg.safety || "off";
  return ["harassment","hate_speech","sexually_explicit","dangerous_content"].map(function(c){
    return {type:c, threshold:th};
  });
}
async function askGemini(text, onChunk, signal, opt){
  opt = opt || {};
  if(!cfg.geminiKey) throw apiErr(401, "مفيش مفتاح لـ Gemini. افتح الإعدادات والصق المفتاح.", 0);
  var gi = opt.noPrev ? {input: text, prevId: null} : geminiInput(text);
  var body = {model: PROVIDERS.gemini.id, input: gi.input, system_instruction: sysPrompt(), stream: true, store: true};
  if(gi.prevId) body.previous_interaction_id = gi.prevId;
  if(cfg.safety !== "none" && !opt.noSafety) body.safety_settings = safetySettings();

  var res = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
    method: "POST",
    headers: {"Content-Type": "application/json", "x-goog-api-key": cfg.geminiKey},
    body: JSON.stringify(body),
    signal: signal
  });
  if(!res.ok){
    var raw = await res.text();
    var e = parseErrBody(raw, res.status, res.headers.get("retry-after"));
    if(res.status === 400 && gi.prevId && /previous_interaction|not found|not_found|invalid/i.test(e.message || "")){
      prev = null; save(K.prev, null);
      return askGemini(text, onChunk, signal, {noPrev:true, noSafety:opt.noSafety});
    }
    if(res.status === 400 && !opt.noSafety && /safety|threshold|thinking/i.test(e.message || "")){
      return askGemini(text, onChunk, signal, {noPrev:opt.noPrev, noSafety:true});
    }
    throw e;
  }
  var reader = res.body.getReader(), dec = new TextDecoder(), buf = "", got = "", interactionId = null;
  while(true){
    var r = await reader.read();
    if(r.done) break;
    buf += dec.decode(r.value, {stream:true});
    var parts = buf.split("\n");
    buf = parts.pop();
    for(var i=0;i<parts.length;i++){
      var line = parts[i].trim();
      if(!line || line.charAt(0) === ":" || line.indexOf("data:") !== 0) continue;
      var payload = line.slice(5).trim();
      if(payload === "[DONE]") continue;
      var ev; try{ ev = JSON.parse(payload); }catch(e2){ continue; }
      if(ev.interaction && ev.interaction.id) interactionId = ev.interaction.id;
      if(ev.event_type === "step.delta" && ev.delta && ev.delta.type === "text" && ev.delta.text){
        got += ev.delta.text; onChunk(ev.delta.text);
      }
      if(ev.event_type === "error" || (ev.error && !ev.event_type)){
        throw apiErr(400, msgOf(ev.error) || "حصل خطأ من جوجل");
      }
    }
  }
  if(interactionId){ prev = {id: interactionId, at: hist.length}; save(K.prev, prev); }
  return got;
}

/* ---------------- openrouter (optional key) ---------------- */
async function askOpenRouter(text, onChunk, signal){
  if(!cfg.orKey) throw apiErr(401, "مفيش مفتاح لـ OpenRouter. افتح الإعدادات والصق المفتاح.", 0);
  var msgs = buildMessages();
  var res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {"Content-Type": "application/json", "Authorization": "Bearer " + cfg.orKey, "X-Title": "Arabic Chat"},
    body: JSON.stringify({model: PROVIDERS.openrouter.id, messages: msgs, stream: true}),
    signal: signal
  });
  if(!res.ok){
    var raw = await res.text();
    throw parseErrBody(raw, res.status, res.headers.get("retry-after"));
  }
  var ct = (res.headers.get("content-type") || "");
  if(ct.indexOf("event-stream") < 0){
    var j = await res.json();
    if(j.error) throw apiErr(res.status, msgOf(j.error));
    var c = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
    if(!c) throw apiErr(500, "رد فاضي من السيرفر");
    onChunk(c); return c;
  }
  var got = await readSSE(res, onChunk);
  if(!got) throw apiErr(500, "رد فاضي من السيرفر");
  return got;
}

/* ---------------- send flow ---------------- */
var busy = false, ctrl = null, pendingTimer = null, pendingLeft = 0, pendingCtx = null;

function renderAiNode(node, text, streaming, via){
  node.innerHTML = md(text) + (streaming ? '<span class="cur"></span>' : "");
  node.appendChild(metaRow({r:"a", t:text, ts:Date.now(), via:via}));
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
function stopAll(){
  if(pendingTimer){
    clearTimeout(pendingTimer); pendingTimer = null;
    var ctx = pendingCtx; pendingCtx = null;
    if(ctx){
      delete ctx.holder.pending;
      ctx.holder.t = "اتوقف"; ctx.holder.err = false;
      ctx.node.className = "bub";
      ctx.node.innerHTML = esc("اتوقف");
      save(K.hist, hist);
    }
    busy = false; setSendState(false);
    return;
  }
  if(ctrl) ctrl.abort();
}

async function runTurn(holder, node, text, opts){
  opts = opts || {};
  busy = true; setSendState(true);
  ctrl = new AbortController();
  var acc = "", raf = null, used = PROVIDERS[cfg.provider].short, done = false, finished = false;
  var lastAct = Date.now(), watch = null;

  function stopPaint(){
    done = true;
    if(raf){ cancelAnimationFrame(raf); raf = null; }
  }
  function clearWatch(){ if(watch){ clearInterval(watch); watch = null; } }
  function paint(){
    raf = null;
    if(done) return;
    var near = scroll.scrollTop + scroll.clientHeight >= scroll.scrollHeight - 180;
    node.innerHTML = md(acc) + '<span class="cur"></span>';
    if(near) scroll.scrollTop = scroll.scrollHeight;
  }
  function activity(){ lastAct = Date.now(); }
  function onChunk(ch){
    acc += ch; activity();
    if(!raf) raf = requestAnimationFrame(paint);
  }
  // some free providers keep the stream open after the last token:
  // when nothing arrives for a while and we already have the text, finish with it
  function finalize(txt){
    if(finished) return;
    finished = true;
    clearWatch(); stopPaint();
    holder.t = txt; holder.via = used;
    delete holder.pending;
    renderAiNode(node, txt, false, used);
    save(K.hist, hist);
    busy = false; setSendState(false);
    if(ctrl){ try{ ctrl.abort(); }catch(e){} ctrl = null; }
  }
  if(PROVIDERS[cfg.provider].keyless){
    watch = setInterval(function(){
      if(acc && Date.now() - lastAct > 6000) finalize(acc);
    }, 1000);
  }

  try{
    var out;
    if(cfg.provider === "gemini") out = await askGemini(text, onChunk, ctrl.signal);
    else if(cfg.provider === "openrouter") out = await askOpenRouter(text, onChunk, ctrl.signal);
    else out = await askKeyless(onChunk, ctrl.signal, function(pid){ used = PROVIDERS[pid].short; }, activity);

    finalize(out || acc || "(رد فاضي)");
  }catch(err){
    if(finished) return;
    clearWatch();
    if(err.name === "AbortError"){
      stopPaint();
      holder.t = acc || "اتوقف";
      if(acc) renderAiNode(node, holder.t, false, used);
      else node.innerHTML = esc("اتوقف");
      save(K.hist, hist);
      busy = false; setSendState(false); ctrl = null;
      return;
    }
    // a short rate-limit wait: show a countdown and send again by itself
    var wait = Number(err.retryAfter || 0);
    if(!acc && !opts.rateRetried && (err.status === 429 || err.status === 402) && wait > 0 && wait <= 30){
      ctrl = null;
      startCountdown(node, holder, text, opts, wait);
      return;
    }
    stopPaint();
    var f = friendlyError(err);
    holder.t = "⚠️ " + f; holder.err = true;
    delete holder.pending;
    node.className = "bub err";
    node.innerHTML = esc(f);
    var fix = document.createElement("div");
    fix.className = "fix";
    var again = document.createElement("button");
    again.textContent = "جرّب تاني";
    again.onclick = function(){
      node.closest(".row").remove(); hist.pop(); save(K.hist, hist);
      runTurn(holder, node, text, {rateRetried:true});
      hist.push(holder); save(K.hist, hist);
      scroll.appendChild(bubble(holder));
    };
    var setb = document.createElement("button");
    setb.textContent = "بدّل الموديل";
    setb.onclick = openSettings;
    fix.appendChild(again); fix.appendChild(setb);
    node.appendChild(fix);
    scroll.scrollTop = scroll.scrollHeight;
    save(K.hist, hist);
    busy = false; setSendState(false); ctrl = null;
  }
}

function startCountdown(node, holder, text, opts, secs){
  pendingLeft = Math.max(1, Math.round(secs));
  holder.pending = true;
  pendingCtx = {node:node, holder:holder};
  busy = true; setSendState(true);
  function tick(){
    node.innerHTML = '<div class="notice">⏳ السيرفر المجاني مشغول — هبعت تاني بعد <b>'+pendingLeft+'</b> ثانية</div>';
    scroll.scrollTop = scroll.scrollHeight;
    if(pendingLeft <= 0){
      pendingTimer = null;
      delete holder.pending;
      node.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>';
      runTurn(holder, node, text, {rateRetried:true});
      return;
    }
    pendingLeft--;
    pendingTimer = setTimeout(tick, 1000);
  }
  tick();
}

async function send(opts){
  opts = opts || {};
  if(busy) return;
  var text = (opts.text !== undefined ? opts.text : input.value).trim();
  if(!text) return;

  var P = PROVIDERS[cfg.provider];
  if(!P.keyless){
    var key = cfg.provider === "gemini" ? cfg.geminiKey : cfg.orKey;
    if(!key){ openSettings(); toast("الموديل ده محتاج مفتاح — أو سيبك من المجاني"); return; }
  }

  if(!opts.retry){ input.value = ""; autoGrow(); addMsg("u", text); }
  var holder = addMsg("a", "");
  var node = scroll.lastChild.querySelector(".bub");
  node.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>';
  await runTurn(holder, node, text, opts);
}

/* ---------------- settings ---------------- */
function providerOptions(){
  var box = $("setProvider");
  box.innerHTML = "";
  Object.keys(PROVIDERS).forEach(function(pid){
    var P = PROVIDERS[pid];
    var b = document.createElement("button");
    b.className = "opt" + (pid === cfg.provider ? " on" : "");
    b.dataset.p = pid;
    b.innerHTML = '<span class="dot"></span><span class="t"><b>'+esc(P.label)+
      '<span class="tag '+(P.keyless ? "free" : "paid")+'">'+(P.keyless ? "من غير مفتاح" : "بمفتاح")+'</span></b>'+
      '<span>'+esc(P.note)+'</span></span>';
    box.appendChild(b);
  });
}
function openSettings(){
  settings.classList.remove("hide");
  providerOptions();
  $("setKeyGemini").value = cfg.geminiKey || "";
  $("setKeyOr").value = cfg.orKey || "";
  $("setName").value = cfg.name || "";
  $("selSafety").value = cfg.safety || "off";
  $("histInfo").textContent = hist.length ? (hist.length + " رسالة محفوظة على الجهاز") : "مفيش رسائل لسه";
  $("cardSafety").style.display = cfg.provider === "gemini" ? "" : "none";
}

/* ---------------- wiring ---------------- */
$("setProvider").addEventListener("click", function(e){
  var b = e.target.closest(".opt"); if(!b) return;
  var pid = b.dataset.p;
  cfg.provider = pid;
  if(!PROVIDERS[pid].keyless){
    var key = pid === "gemini" ? cfg.geminiKey : cfg.orKey;
    if(!key){ toast("الصق المفتاح تحت الأول، أو اختار موديل مجاني"); }
  }
  save(K.cfg, cfg); providerOptions(); updateHeader();
  $("cardSafety").style.display = cfg.provider === "gemini" ? "" : "none";
});
$("btnSet").onclick = openSettings;
$("modelTop").onclick = openSettings;
$("btnCloseSet").onclick = function(){ settings.classList.add("hide"); };
$("btnSaveKeys").onclick = function(){
  cfg.geminiKey = $("setKeyGemini").value.trim();
  cfg.orKey = $("setKeyOr").value.trim();
  save(K.cfg, cfg); toast("اتحفظ"); updateHeader();
};
$("btnDelKeys").onclick = function(){
  cfg.geminiKey = ""; cfg.orKey = "";
  if(!PROVIDERS[cfg.provider].keyless) cfg.provider = "flm";
  save(K.cfg, cfg);
  $("setKeyGemini").value=""; $("setKeyOr").value="";
  providerOptions(); updateHeader(); toast("اتمسحوا");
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
  if(busy){ stopAll(); return; }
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
  // migrate anything older: unknown provider, or a key provider with no key
  if(!PROVIDERS[cfg.provider]) cfg.provider = "flm";
  var P = PROVIDERS[cfg.provider];
  if(!P.keyless){
    var key = cfg.provider === "gemini" ? cfg.geminiKey : cfg.orKey;
    if(!key) cfg.provider = "flm";
  }
  save(K.cfg, cfg);
  updateHeader();
  renderAll();
  autoGrow();
  input.focus();
})();
})();
