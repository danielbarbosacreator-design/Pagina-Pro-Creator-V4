/* Google Analytics 4 + eventos do Meta Pixel, sempre ativos (decisão de 2026-10-29: sem aviso de cookies).
   O pixel e o PageView ficam no <head> de cada página; aqui entram só ViewContent e o clique de checkout.
   InitiateCheckout e Purchase continuam com a Greenn. */
(function () {
  var GA_ID = 'G-K3W4TG5CV5';
  var META_ID = '912571467763616';
  var h = location.hostname;
  var isPreview = !h || h === 'localhost' || h === '127.0.0.1' || /claude|deploy-preview/i.test(h);

  function loadGA() {
    if (!GA_ID || window.__gaLoaded) return;
    window.__gaLoaded = true;
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
    document.head.appendChild(s);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', GA_ID, { anonymize_ip: true });
  }

  function loadMeta() {
    if (window.__metaLoaded) return;
    window.__metaLoaded = true;
    if (!window.fbq) {
      /* Página sem o pixel no <head>: carrega aqui, com um PageView só. */
      !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
      window.fbq('init', META_ID);
      window.fbq('track', 'PageView');
    }
    var planos = document.getElementById('planos');
    if (planos && 'IntersectionObserver' in window) {
      var vo = new IntersectionObserver(function (es) {
        if (es.some(function (e) { return e.isIntersecting; })) {
          window.fbq('track', 'ViewContent', { content_name: 'Planos Pro Creator', content_category: 'Planos', value: 67.90, currency: 'BRL' });
          vo.disconnect();
        }
      }, { rootMargin: "0px 0px -30% 0px" });
      vo.observe(planos);
    }
    document.querySelectorAll('[data-plan][data-value]').forEach(function (a) {
      a.addEventListener('click', function () {
        window.fbq('trackCustom', 'LandingCheckoutClick', { content_name: a.dataset.plan, cta_position: a.dataset.pcCta || '', value: Number(a.dataset.value), currency: 'BRL' });
      });
    });
    document.querySelectorAll('[data-wa-plan]').forEach(function (a) {
      a.addEventListener('click', function () {
        window.fbq('trackCustom', 'ExpansaoWhatsAppClick', { content_name: a.dataset.waPlan });
      });
    });
  }

  loadGA();
  if (!isPreview) loadMeta();
})();

/* Origem da visita → link do checkout da Greenn (central de tracking, 17/12/2026).
   A Greenn devolve no aviso de venda os parâmetros que chegam no link do checkout (saleMetas). Antes, as UTMs
   só iam para o checkout se estivessem na URL da própria página: ao trocar de página no site ou voltar outro
   dia, a venda chegava sem origem. Agora:
   - a última visita com UTM fica guardada neste navegador por 7 dias (localStorage) e é reaproveitada;
   - UTM nova sempre substitui a guardada (vale o último anúncio clicado);
   - UTM reaproveitada de outra visita vai marcada (pc_at=r e pc_age = horas desde o clique), para o painel saber;
   - sem UTM nenhuma, nada é inventado: o link leva só de onde a visita veio (pc_ref: direct, google,
     instagram, facebook, whatsapp ou o site de origem).
   Não cria identificador de pessoa nem guarda dado pessoal: só parâmetros de campanha que já vieram no link.
   Não altera oferta nem ch_id e não sobrescreve parâmetro que o link já tenha. */
(function () {
  var UTM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
  var KEY = 'pc_origem_v1', REF_KEY = 'pc_ref_v1';
  var TTL = 7 * 24 * 3600 * 1000, SAME_VISIT = 30 * 60 * 1000;
  var now = Date.now(), q;
  try { q = new URLSearchParams(location.search); } catch (e) { return; }
  function clean(v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, 200); }
  function get(store, key) { try { return window[store].getItem(key); } catch (e) { return null; } }
  function set(store, key, v) { try { window[store].setItem(key, v); } catch (e) {} }

  /* 1. De onde veio esta visita: só o nome do site de origem, guardado enquanto a aba estiver aberta. */
  function refName() {
    var host = '';
    try { host = document.referrer ? new URL(document.referrer).hostname.toLowerCase() : ''; } catch (e) {}
    if (!host) return 'direct';
    if (host === location.hostname.toLowerCase()) return '';
    host = host.replace(/^www\./, '');
    if (/instagram/.test(host)) return 'instagram';
    if (/facebook|messenger|(^|\.)fb\.(com|me)$/.test(host)) return 'facebook';
    if (/whatsapp|(^|\.)wa\.me$/.test(host)) return 'whatsapp';
    if (/android\.gm$/.test(host)) return 'gmail';
    if (/(^|\.)google\./.test(host) || /googlequicksearchbox/.test(host)) return 'google';
    return host.replace(/[^a-z0-9.\-]/g, '').slice(0, 40);
  }
  var ref = get('sessionStorage', REF_KEY);
  if (ref == null) { ref = refName(); if (ref) set('sessionStorage', REF_KEY, ref); }

  /* 2. Última visita com UTM (7 dias). */
  var rec = null;
  try { rec = JSON.parse(get('localStorage', KEY) || 'null'); } catch (e) {}
  if (rec && (typeof rec !== 'object' || typeof rec.t !== 'number' || !rec.p || typeof rec.p !== 'object' || now - rec.t > TTL || rec.t - now > 60000)) {
    rec = null;
    try { window.localStorage.removeItem(KEY); } catch (e) {}
  }
  var fresh = {}, hasFresh = false;
  UTM.forEach(function (k) { var v = clean(q.get(k)); if (v) { fresh[k] = v; hasFresh = true; } });
  var fbclid = clean(q.get('fbclid'));
  if (hasFresh) {
    rec = { t: now, lp: location.pathname.slice(0, 80), p: fresh, c: fbclid };
    set('localStorage', KEY, JSON.stringify(rec));
  } else if (fbclid) {
    /* Clique do Instagram/Facebook sem UTM: guarda só o clique; UTM guardada de outro anúncio continua valendo. */
    if (rec) rec.c = fbclid; else rec = { t: now, lp: location.pathname.slice(0, 80), p: {}, c: fbclid };
    set('localStorage', KEY, JSON.stringify(rec));
  }
  var reused = !!rec && now - rec.t > SAME_VISIT;

  /* 3. Links do checkout. */
  var links = document.querySelectorAll('a[href*="greenn.com.br"]');
  for (var i = 0; i < links.length; i++) {
    try {
      var a = links[i], u = new URL(a.href), added = false;
      if (rec) {
        UTM.forEach(function (k) {
          var v = clean(rec.p[k]);
          if (v && !u.searchParams.has(k)) { u.searchParams.set(k, v); added = true; }
        });
        if (rec.c && !u.searchParams.has('fbclid')) u.searchParams.set('fbclid', clean(rec.c));
      }
      if (added) {
        u.searchParams.set('pc_at', reused ? 'r' : 'd');
        if (reused) u.searchParams.set('pc_age', String(Math.max(0, Math.floor((now - rec.t) / 3600000))));
        if (rec.lp) u.searchParams.set('pc_lp', clean(rec.lp).slice(0, 80));
      }
      if (ref && !u.searchParams.has('pc_ref')) u.searchParams.set('pc_ref', ref);
      a.href = u.toString();
    } catch (e) {}
  }
})();
