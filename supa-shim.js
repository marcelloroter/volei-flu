// Ponte entre o app (escrito para o Claude) e o Supabase.
// Implementa window.claude.use("user" | "db" | "downloads") com Supabase Auth, Postgres e Realtime.
// Adaptado do Auditoria Internados para o Painel de Custos do Vôlei Feminino Fluminense.
(function () {
  "use strict";
  window.MODO_SUPABASE = true;
  const cfg = window.APP_CONFIG || {};
  const BUCKET = cfg.bucket || "midias";
  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  window.__sb = sb;

  // ---------- utilidades ----------
  const domPronto = new Promise(res => {
    if (document.readyState !== "loading") res();
    else document.addEventListener("DOMContentLoaded", res, { once: true });
  });
  const $ = id => document.getElementById(id);
  function mk(tag, attrs, kids) {
    const n = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (k === "text") n.textContent = v;
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v);
    });
    (kids || []).forEach(c => n.append(c));
    return n;
  }
  const estiloCampo = "border:1px solid var(--line);border-radius:8px;padding:10px 12px;width:100%;background:var(--surface)";
  const traduz = m => {
    m = String(m || "");
    if (/Invalid login/i.test(m)) return "E-mail ou senha incorretos.";
    if (/Email not confirmed/i.test(m)) return "Confirme o seu e-mail pelo link que enviamos antes de entrar.";
    if (/already registered/i.test(m)) return "Este e-mail já tem conta. Use Entrar.";
    if (/at least 6|Password should/i.test(m)) return "A senha precisa ter pelo menos 6 caracteres.";
    if (/rate limit/i.test(m)) return "Muitas tentativas. Aguarde alguns minutos.";
    return m || "Algo deu errado. Tente de novo.";
  };

  // ---------- login ----------
  let recuperando = /type=recovery/.test(location.hash);
  sb.auth.onAuthStateChange(ev => { if (ev === "PASSWORD_RECOVERY") recuperando = true; });

  const titulo = t => { const h = $("lgTitulo"); if (h) h.textContent = t; };
  const OLHO = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const OLHO_X = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18M10.6 5.1A10.9 10.9 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.1M6.6 6.6C3.9 8.4 2 12 2 12s3.6 7 10 7a10.6 10.6 0 0 0 5.4-1.5M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
  function campo(id, rotulo, tipo, auto, comOlho) {
    const inp = mk("input", { type: tipo, id, class: "lg-in", autocomplete: auto, placeholder: " ", required: "" });
    const filhos = [inp, mk("label", { for: id, text: rotulo })];
    if (comOlho) {
      const olho = mk("button", { type: "button", class: "lg-olho", "aria-label": "Mostrar senha" });
      olho.innerHTML = OLHO;
      olho.onclick = () => { const v = inp.type === "password"; inp.type = v ? "text" : "password"; olho.innerHTML = v ? OLHO_X : OLHO; olho.setAttribute("aria-label", v ? "Ocultar senha" : "Mostrar senha"); inp.focus(); };
      filhos.push(olho);
    }
    return { el: mk("div", { class: "lg-f" + (comOlho ? " com-olho" : "") }, filhos), inp };
  }
  function telaLogin() {
    return new Promise(resolve => {
      const msg = $("portaoMsg"), acao = $("portaoAcao");
      let modo = "entrar";
      const desenha = aviso => {
        acao.replaceChildren();
        const nome = campo("lgNome", "Nome completo", "text", "name");
        const email = campo("lgEmail", "E-mail", "email", "email");
        const senha = campo("lgSenha", modo === "criar" ? "Crie uma senha" : "Senha", "password", modo === "criar" ? "new-password" : "current-password", true);
        const status = mk("p", { class: "lg-st", role: "status", text: aviso || "" });
        if (aviso) status.classList.add("ok");
        const partes = [];
        if (modo !== "esqueci") {
          const aba = (t, m) => mk("button", { type: "button", role: "tab", class: "lg-tab" + (modo === m ? " on" : ""), "aria-selected": String(modo === m), text: t, onclick: () => { if (modo !== m) { modo = m; desenha(); } } });
          partes.push(mk("div", { class: "lg-tabs", role: "tablist" }, [aba("Entrar", "entrar"), aba("Criar conta", "criar")]));
        }
        if (modo === "criar") partes.push(nome.el);
        partes.push(email.el);
        if (modo !== "esqueci") partes.push(senha.el);
        if (modo === "entrar") partes.push(mk("div", { class: "lg-linha" }, [mk("button", { type: "button", class: "lg-link", text: "Esqueci a senha", onclick: () => { modo = "esqueci"; desenha(); } })]));
        const rotulo = { entrar: "Entrar", criar: "Criar minha conta", esqueci: "Enviar link" }[modo];
        const btn = mk("button", { type: "submit", class: "lg-btn" }, [mk("span", { text: rotulo }), mk("span", { class: "lg-seta", "aria-hidden": "true", text: "→" })]);
        partes.push(btn, status);
        if (modo === "esqueci") partes.push(mk("div", { class: "lg-linha centro" }, [mk("button", { type: "button", class: "lg-link", text: "← Voltar para entrar", onclick: () => { modo = "entrar"; desenha(); } })]));
        const form = mk("form", { class: "lg-form", onsubmit: async e => {
          e.preventDefault(); btn.disabled = true; status.className = "lg-st"; status.textContent = "Aguarde…";
          try {
            if (modo === "entrar") {
              const { data, error } = await sb.auth.signInWithPassword({ email: email.inp.value.trim(), password: senha.inp.value });
              if (error) throw error;
              resolve(data.session); return;
            }
            if (modo === "criar") {
              const { data, error } = await sb.auth.signUp({ email: email.inp.value.trim(), password: senha.inp.value, options: { data: { nome: nome.inp.value.trim() }, emailRedirectTo: location.origin + location.pathname } });
              if (error) throw error;
              if (data.session) { resolve(data.session); return; }
              modo = "entrar"; desenha("Conta criada! Abra o e-mail que enviamos, confirme e depois entre aqui."); return;
            }
            const { error } = await sb.auth.resetPasswordForEmail(email.inp.value.trim(), { redirectTo: location.origin + location.pathname });
            if (error) throw error;
            modo = "entrar"; desenha("Enviamos um link para o seu e-mail. Abra-o para criar a nova senha.");
          } catch (err) { status.className = "lg-st erro"; status.textContent = traduz(err.message); btn.disabled = false; }
        } }, partes);
        acao.append(form);
        titulo({ entrar: "Acesse o painel", criar: "Criar sua conta", esqueci: "Recuperar senha" }[modo]);
        msg.textContent = modo === "criar" ? "Depois de criar, o administrador libera o seu acesso." : modo === "esqueci" ? "Informe o e-mail da sua conta e enviaremos um link." : "Entre com seu e-mail e senha.";
        if (window.matchMedia("(min-width: 861px)").matches) (modo === "criar" ? nome.inp : email.inp).focus();
      };
      desenha();
    });
  }
  function telaNovaSenha() {
    return new Promise(resolve => {
      const acao = $("portaoAcao"); acao.replaceChildren();
      titulo("Nova senha");
      $("portaoMsg").textContent = "Crie a sua nova senha (mínimo de 6 caracteres).";
      const s = campo("nsSenha", "Nova senha", "password", "new-password", true);
      const status = mk("p", { class: "lg-st erro", role: "status" });
      acao.append(mk("form", { class: "lg-form", onsubmit: async e => {
        e.preventDefault();
        const { error } = await sb.auth.updateUser({ password: s.inp.value });
        if (error) { status.textContent = traduz(error.message); return; }
        recuperando = false; history.replaceState(null, "", location.pathname); resolve();
      } }, [s.el, mk("button", { type: "submit", class: "lg-btn" }, [mk("span", { text: "Salvar nova senha" }), mk("span", { class: "lg-seta", "aria-hidden": "true", text: "→" })]), status]));
      s.inp.focus();
    });
  }
  let sessaoP = null, meuPerfil = null;
  window.meuPapel = () => meuPerfil ? meuPerfil.papel : null;
  function sessao() {
    if (!sessaoP) sessaoP = (async () => {
      await domPronto;
      let { data } = await sb.auth.getSession();
      let s = data && data.session;
      if (s && recuperando) await telaNovaSenha();
      if (!s) s = await telaLogin();
      titulo("Carregando…"); $("portaoMsg").textContent = "Preparando o painel."; $("portaoAcao").replaceChildren();
      const { data: pf, error: erroPerfil } = await sb.from("perfis").select("papel,nome").eq("id", s.user.id).maybeSingle();
      if (erroPerfil) {
        titulo("Não foi possível abrir o seu perfil");
        $("portaoMsg").textContent = "O banco de dados respondeu: " + erroPerfil.message + ". Mande esta mensagem para quem cuida do sistema.";
        $("portaoAcao").replaceChildren(mk("button", { type: "button", class: "lg-btn", text: "Tentar de novo", onclick: () => location.reload() }), mk("button", { type: "button", class: "lg-link", text: "Sair desta conta", onclick: () => window.supaSair() }));
        await new Promise(() => {});
      }
      meuPerfil = pf || null;
      if (!pf || pf.papel === "pendente") {
        titulo("Aguardando liberação");
        $("portaoMsg").textContent = "Olá" + (pf && pf.nome ? ", " + pf.nome.split(" ")[0] : "") + "! Sua conta foi criada. Assim que o administrador liberar o seu acesso, é só tocar em Recarregar.";
        $("portaoAcao").replaceChildren(mk("button", { type: "button", class: "lg-btn", text: "Recarregar", onclick: () => location.reload() }), mk("button", { type: "button", class: "lg-link", text: "Sair desta conta", onclick: () => window.supaSair() }));
        await new Promise(() => {});
      }
      return s;
    })();
    return sessaoP;
  }
  window.supaSair = async () => { try { await sb.auth.signOut(); } catch (e) {} location.replace(location.pathname); };

  // ---------- user ----------
  const userApi = {
    async id() { const s = await sessao(); return s.user.id; },
    async isOwner() { await sessao(); const { data, error } = await sb.rpc("is_admin"); return !error && data === true; },
    async me() { const s = await sessao(); const m = s.user.user_metadata || {}; return { id: s.user.id, name: (meuPerfil && meuPerfil.nome) || m.nome || m.name || s.user.email, email: s.user.email }; },
    async can(nome) { await sessao(); if (nome === "data.write") return !!meuPerfil && (meuPerfil.papel === "editor" || meuPerfil.papel === "admin"); return null; },
    async canEdit() { await sessao(); return !!meuPerfil && meuPerfil.papel === "admin"; },
    async profiles(ids) {
      await sessao(); const out = {}; if (!ids || !ids.length) return out;
      const { data } = await sb.from("perfis").select("id,nome").in("id", ids);
      (data || []).forEach(p => { out[p.id] = { id: p.id, name: p.nome || "" }; });
      return out;
    }
  };

  // ---------- db (documentos no estilo coleção/id) ----------
  const separa = path => { const i = path.indexOf("/"); return [path.slice(0, i), path.slice(i + 1)]; };
  const snapDoc = (id, data) => ({ id, exists: data !== null && data !== undefined, data: () => data });
  function docRef(path) {
    const [col, id] = separa(path);
    return {
      id,
      async get() {
        await sessao();
        const { data, error } = await sb.from("docs").select("data").eq("colecao", col).eq("id", id).maybeSingle();
        if (error) throw error;
        return snapDoc(id, data ? data.data : null);
      },
      async set(valor) {
        await sessao();
        const { error } = await sb.from("docs").upsert({ colecao: col, id, data: valor, atualizado_em: new Date().toISOString() });
        if (error) throw error;
      },
      async delete() {
        await sessao();
        const { error } = await sb.from("docs").delete().eq("colecao", col).eq("id", id);
        if (error) throw error;
      },
      async acquire(op) {
        await sessao();
        const { data, error } = await sb.rpc("adquirir_trava", { p_chave: path, p_dono: (op && op.holder) || "x", p_ttl_ms: (op && op.ttlMs) || 5000 });
        if (error) throw error;
        return { acquired: data === true };
      },
      onSnapshot(cb, onErr) {
        return colRef(col)._ouvir(mapa => cb(snapDoc(id, mapa.has(id) ? mapa.get(id) : null)), onErr, id);
      }
    };
  }
  let canalN = 0;
  function colRef(col) {
    return {
      doc(id) { return docRef(col + "/" + (id || (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)))); },
      async add(valor) { const r = this.doc(); await r.set(valor); return r; },
      onSnapshot(cb, onErr) {
        return this._ouvir(mapa => cb({ docs: [...mapa.entries()].map(([id, d]) => snapDoc(id, d)), size: mapa.size }), onErr);
      },
      _ouvir(emite, onErr, soId) {
        let vivo = true, canal = null;
        const mapa = new Map();
        const carrega = async () => {
          let q = sb.from("docs").select("id,data").eq("colecao", col);
          if (soId) q = q.eq("id", soId);
          const { data, error } = await q;
          if (error) throw error;
          mapa.clear(); (data || []).forEach(r => mapa.set(r.id, r.data));
          if (vivo) emite(mapa);
        };
        (async () => {
          try {
            await sessao();
            canal = sb.channel("docs-" + col + "-" + (++canalN))
              .on("postgres_changes", { event: "*", schema: "public", table: "docs", filter: "colecao=eq." + col }, p => {
                const novo = p.new && p.new.id ? p.new : null, velho = p.old && p.old.id ? p.old : null;
                const id = (novo || velho).id;
                if (soId && id !== soId) return;
                if (p.eventType === "DELETE") mapa.delete(id); else mapa.set(id, novo.data);
                if (vivo) emite(mapa);
              })
              .subscribe(st => { if (st === "SUBSCRIBED") carrega().catch(e => onErr && onErr(e)); });
            await carrega();
          } catch (e) { if (onErr) onErr(e); }
        })();
        // recarrega ao voltar para o app (celular em segundo plano perde eventos)
        const volta = () => { if (document.visibilityState === "visible" && vivo) carrega().catch(() => {}); };
        document.addEventListener("visibilitychange", volta);
        return () => { vivo = false; document.removeEventListener("visibilitychange", volta); if (canal) sb.removeChannel(canal); };
      }
    };
  }
  const dbApi = { doc: docRef, collection: colRef };

  // ---------- assets (Supabase Storage, bucket privado) ----------
  const assetsApi = {
    async upload(file) {
      await sessao();
      const nome = file.name || "arquivo";
      const ext = (nome.match(/\.[a-z0-9]{1,6}$/i) || [""])[0].toLowerCase();
      const caminho = new Date().toISOString().slice(0, 7) + "/" + (crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(36).slice(2)) + ext;
      const { error } = await sb.storage.from(BUCKET).upload(caminho, file, { contentType: file.type || "application/octet-stream", upsert: false });
      if (error) throw error;
      return { id: caminho };
    }
  };
  // O app aponta arquivos para "/_blob/<id>". Aqui trocamos por links assinados do Storage.
  const cacheUrl = new Map();
  async function urlAssinada(caminho, baixarComo) {
    const chave = caminho + "|" + (baixarComo || "");
    const c = cacheUrl.get(chave);
    if (c && c.ate > Date.now()) return c.url;
    const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(caminho, 6 * 3600, baixarComo ? { download: baixarComo } : undefined);
    if (error) throw error;
    cacheUrl.set(chave, { url: data.signedUrl, ate: Date.now() + 5 * 3600 * 1000 });
    return data.signedUrl;
  }
  // link assinado de longa duração para enviar por WhatsApp / e-mail
  window.linkArquivo = async (caminho, dias, nome) => {
    const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(caminho, (dias || 7) * 86400, nome ? { download: nome } : undefined);
    if (error) throw error;
    return data.signedUrl;
  };
  function trocaBlob(elm, attr) {
    const v = elm.getAttribute(attr);
    if (!v || v.indexOf("/_blob/") !== 0) return;
    const caminho = decodeURIComponent(v.slice(7));
    elm.setAttribute(attr, "about:blank#carregando");
    const baixarComo = attr === "href" && elm.hasAttribute("download") ? (elm.getAttribute("download") || "arquivo") : null;
    urlAssinada(caminho, baixarComo).then(u => {
      if (elm.getAttribute(attr) === "about:blank#carregando") elm.setAttribute(attr, u);
    }).catch(() => {});
  }
  function varre(raiz) {
    if (!raiz || raiz.nodeType !== 1) return;
    [raiz, ...raiz.querySelectorAll("[src^='/_blob/'],[href^='/_blob/']")].forEach(e => {
      if (e.getAttribute && (e.getAttribute("src") || "").indexOf("/_blob/") === 0) trocaBlob(e, "src");
      if (e.getAttribute && (e.getAttribute("href") || "").indexOf("/_blob/") === 0) trocaBlob(e, "href");
    });
  }
  domPronto.then(() => {
    new MutationObserver(ms => ms.forEach(m => {
      if (m.type === "attributes") trocaBlob(m.target, m.attributeName);
      else m.addedNodes.forEach(varre);
    })).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["src", "href"] });
    varre(document.body);
  });

  // ---------- ditado (reconhecimento de voz do navegador) ----------
  function criaDitado() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return null;
    let rec = null, fParcial = () => {}, fFinal = () => {}, fEstado = () => {};
    return {
      onPartial(f) { fParcial = f; }, onFinal(f) { fFinal = f; }, onState(f) { fEstado = f; },
      start() {
        return new Promise((res, rej) => {
          rec = new SR(); rec.lang = "pt-BR"; rec.continuous = true; rec.interimResults = true;
          rec.onstart = () => { fEstado({ state: "listening" }); res(); };
          rec.onerror = e => { if (e.error === "not-allowed" || e.error === "service-not-allowed") rej(e); };
          rec.onend = () => { fEstado({ state: "idle" }); rec = null; };
          rec.onresult = ev => {
            let parcial = "";
            for (let i = ev.resultIndex; i < ev.results.length; i++) {
              const t = ev.results[i][0].transcript;
              if (ev.results[i].isFinal) fFinal({ text: t.trim() }); else parcial += t;
            }
            fParcial({ text: parcial });
          };
          try { rec.start(); } catch (e) { rej(e); }
        });
      },
      async stop() { if (rec) rec.stop(); }
    };
  }

  const downloadsApi = {
    async save({ filename, data }) {
      const blob = data instanceof Blob ? data : new Blob([data]);
      const url = URL.createObjectURL(blob);
      const a = mk("a", { href: url, download: filename || "arquivo" });
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      return { status: "saved" };
    }
  };

  window.claude = {
    async use(nome) {
      if (nome === "user") { await sessao(); return userApi; }
      if (nome === "db") { await sessao(); return dbApi; }
      if (nome === "assets") return assetsApi;
      if (nome === "downloads") return downloadsApi;
      if (nome === "dictation") { const d = criaDitado(); if (!d) throw new Error("sem ditado"); return d; }
      throw new Error("recurso indisponível: " + nome);
    }
  };

  // ---------- PWA ----------
  if ("serviceWorker" in navigator) window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
})();
