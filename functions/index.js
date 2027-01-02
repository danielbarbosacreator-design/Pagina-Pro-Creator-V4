/* Teste A/B da página inicial: atual (/) x nova (/v2/).
   Só roda em "/" (ver _routes.json). Divide apenas visitas que chegam de anúncio ou link com
   campanha (UTM ou fbclid); Google, acesso direto e robôs continuam vendo a página atual.
   - A escolha fica no cookie pc_ab por 30 dias: a mesma pessoa vê sempre a mesma página.
   - A nova abre por redirecionamento 302 para /v2/ com a URL inteira (UTM e fbclid), então
     pc_lp, pc_pg e as visitas por página continuam separados sem mexer nas páginas.
   Para desligar: LIGADO = false. Todo mundo volta para a atual, inclusive quem já tinha o cookie. */
const LIGADO = true;
const FATIA_NOVA = 0.5;

const COOKIE = 'pc_ab';
const TRINTA_DIAS = 30 * 24 * 3600;
const PARAMS = ['fbclid', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
const ROBOS = /bot|crawl|spider|slurp|facebookexternalhit|facebookcatalog|meta-external|whatsapp|preview|lighthouse|headless/i;

export async function onRequest(context) {
  const { request } = context;
  try {
    if (!LIGADO || request.method !== 'GET') return context.next();
    if (ROBOS.test(request.headers.get('User-Agent') || '')) return context.next();

    const url = new URL(request.url);
    const salvo = (request.headers.get('Cookie') || '').match(/(?:^|;\s*)pc_ab=(atual|nova)(?:;|$)/);
    let pagina = salvo && salvo[1];
    if (!pagina) {
      if (!PARAMS.some((p) => url.searchParams.get(p))) return context.next();
      pagina = Math.random() < FATIA_NOVA ? 'nova' : 'atual';
    }
    const cookie = `${COOKIE}=${pagina}; Path=/; Max-Age=${TRINTA_DIAS}; SameSite=Lax; Secure; HttpOnly`;

    if (pagina === 'nova') {
      return new Response(null, {
        status: 302,
        headers: { Location: '/v2/' + url.search, 'Set-Cookie': cookie, 'Cache-Control': 'private, no-store' },
      });
    }
    const resposta = await context.next();
    const copia = new Response(resposta.body, resposta);
    if (!salvo) copia.headers.append('Set-Cookie', cookie);
    return copia;
  } catch (e) {
    return context.next(); // qualquer falha: página atual
  }
}
