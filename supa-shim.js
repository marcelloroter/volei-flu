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

  function telaLogin() {
    return new Promise(resolve => {
      const msg = $("portaoMsg"), acao = $("portaoAcao");
      let modo = "entrar";
      const desenha = aviso => {
        acao.replaceChildren();
        const email = mk("input", { type: "email", id: "lgEmail", autocomplete: "email", placeholder: "seu@email.com", style: estiloCampo });
        const senha = mk("input", { type: "password", id: "lgSenha", autocomplete: modo === "criar" ? "new-password" : "current-password", placeholder: "Senha", style: estiloCampo });
        const nome = mk("input", { type: "text", id: "lgNome", autocomplete: "name", placeholder: "Seu nome completo", style: estiloCampo });
        const status = mk("p", { class: "ajuda", role: "status", text: aviso || "" });
        const campos = [];
        if (modo === "criar") campos.push(mk("div", { class: "campo" }, [mk("label", { for: "lgNome", text: "Nome" }), nome]));
        campos.push(mk("div", { class: "campo", style: "margin-top:8px" }, [mk("label", { for: "lgEmail", text: "E-mail" }), email]));
        if (modo !== "esqueci") {
          senha.style.paddingRight = "64px";
          const olho = mk("button", { type: "button", "aria-label": "Mostrar senha", style: "position:absolute;right:6px;top:50%;transform:translateY(-50%);border:0;background:none;color:var(--vd,#0e6b47);font-weight:600;cursor:pointer;padding:6px 8px", text: "Ver", onclick: () => { const v = senha.type === "password"; senha.type = v ? "text" : "password"; olho.textContent = v ? "Ocultar" : "Ver"; olho.setAttribute("aria-label", v ? "Ocultar senha" : "Mostrar senha"); } });
          campos.push(mk("div", { class: "campo", style: "margin-top:8px" }, [mk("label", { for: "lgSenha", text: "Senha" }), mk("div", { style: "position:relative" }, [senha, olho])]));
        }
        const rotulo = { entrar: "Entrar", criar: "Criar conta", esqueci: "Enviar link para nova senha" }[modo];
        const btn = mk("button", { type: "submit", class: "btn primary", style: "margin-top:12px;width:100%", text: rotulo });
        const form = mk("form", { onsubmit: async e => {
          e.preventDefault(); btn.disabled = true; status.textContent = "Aguarde…";
          try {
            if (modo === "entrar") {
              const { data, error } = await sb.auth.signInWithPassword({ email: email.value.trim(), password: senha.value });
              if (error) throw error;
              resolve(data.session); return;
            }
            if (modo === "criar") {
              const { data, error } = await sb.auth.signUp({ email: email.value.trim(), password: senha.value, options: { data: { nome: nome.value.trim() }, emailRedirectTo: location.origin + location.pathname } });
              if (error) throw error;
              if (data.session) { resolve(data.session); return; }
              modo = "entrar"; desenha("Conta criada. Abra o e-mail que enviamos, confirme e depois entre aqui."); return;
            }
            const { error } = await sb.auth.resetPasswordForEmail(email.value.trim(), { redirectTo: location.origin + location.pathname });
            if (error) throw error;
            modo = "entrar"; desenha("Enviamos um link para o seu e-mail. Abra-o para criar a nova senha.");
          } catch (err) { status.textContent = traduz(err.message); btn.disabled = false; }
        } }, [...campos, btn, status]);
        const link = (t, m) => mk("button", { type: "button", class: "btn ghost", style: "padding:6px 4px", text: t, onclick: () => { modo = m; desenha(); } });
        const links = mk("div", { style: "display:flex;justify-content:space-between;flex-wrap:wrap;gap:4px;margin-top:4px" },
          modo === "entrar" ? [link("Criar conta", "criar"), link("Esqueci a senha", "esqueci")] : [link("Já tenho conta: entrar", "entrar")]);
        acao.append(form, links);
        msg.textContent = modo === "criar" ? "Crie a sua conta. Depois o administrador libera o seu perfil." : modo === "esqueci" ? "Informe o e-mail da sua conta." : "Entre com o seu e-mail e senha.";
        (modo === "criar" ? nome : email).focus();
      };
      desenha();
    });
  }
  function telaNovaSenha() {
    return new Promise(resolve => {
      const acao = $("portaoAcao"); acao.replaceChildren();
      $("portaoMsg").textContent = "Crie a sua nova senha.";
      const s = mk("input", { type: "password", id: "nsSenha", autocomplete: "new-password", placeholder: "Nova senha (mínimo 6 caracteres)", style: estiloCampo });
      const status = mk("p", { class: "ajuda", role: "status" });
      acao.append(mk("form", { onsubmit: async e => {
        e.preventDefault();
        const { error } = await sb.auth.updateUser({ password: s.value });
        if (error) { status.textContent = traduz(error.message); return; }
        recuperando = false; history.replaceState(null, "", location.pathname); resolve();
      } }, [mk("div", { class: "campo" }, [mk("label", { for: "nsSenha", text: "Nova senha" }), s]), mk("button", { type: "submit", class: "btn primary", style: "margin-top:12px;width:100%", text: "Salvar nova senha" }), status]));
      s.focus();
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
      $("portaoMsg").textContent = "Carregando…"; $("portaoAcao").replaceChildren();
      const { data: pf } = await sb.from("perfis").select("papel,nome").eq("id", s.user.id).maybeSingle();
      meuPerfil = pf || null;
      if (!pf || pf.papel === "pendente") {
        $("portaoMsg").textContent = "Olá" + (pf && pf.nome ? ", " + pf.nome : "") + "! Sua conta foi criada e está aguardando o administrador liberar o acesso. Assim que for liberada, é só recarregar esta página.";
        $("portaoAcao").replaceChildren(mk("button", { type: "button", class: "btn", text: "Recarregar", onclick: () => location.reload() }), mk("button", { type: "button", class: "btn ghost", text: "Sair", onclick: () => window.supaSair() }));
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
