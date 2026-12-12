/* AIR Pickleball — núcleo do sistema de propostas (usado pelo painel e pela página do cliente) */
(function () {
  const cfg = window.AIR_PROPOSTA_CONFIG || {};
  const hasSB = !!(cfg.supabaseUrl && cfg.supabaseAnonKey);
  const isLocal = ['localhost', '127.0.0.1', ''].includes(location.hostname);
  const demo = !hasSB && isLocal; // modo demonstração: dados só neste navegador
  const mode = hasSB ? 'supabase' : demo ? 'demo' : 'unconfigured';

  /* ── utilidades ─────────────────────────────────────────────────────── */
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = (n) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(+n || 0);
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id' + Math.random().toString(36).slice(2) + Date.now());
  const cssUrl = (u) => `url('${String(u || '').replace(/ /g, '%20').replace(/'/g, '%27').replace(/"/g, '%22').replace(/\(/g, '%28').replace(/\)/g, '%29')}')`;
  const slugify = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  const newSlug = (name) => (slugify(name) || 'proposta') + '-' + Math.random().toString(36).slice(2, 7);
  const fmtDate = (d) => (d ? new Date(d.length === 10 ? d + 'T12:00:00' : d).toLocaleDateString('pt-BR') : '');
  const publicLink = (slug) => location.origin + '/proposta/?c=' + encodeURIComponent(slug);

  /* ── vídeo: YouTube / Vimeo / Loom / arquivo direto ─────────────────── */
  function videoEmbed(url) {
    url = (url || '').trim();
    if (!url) return null;
    let m;
    if ((m = url.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/)))
      return { type: 'iframe', src: `https://www.youtube-nocookie.com/embed/${m[1]}?rel=0&modestbranding=1`, thumb: `https://i.ytimg.com/vi/${m[1]}/hqdefault.jpg` };
    if ((m = url.match(/vimeo\.com\/(?:video\/)?(\d+)(?:\/([a-z0-9]+))?/i)))
      return { type: 'iframe', src: `https://player.vimeo.com/video/${m[1]}${m[2] ? '?h=' + m[2] : ''}` };
    if ((m = url.match(/loom\.com\/(?:share|embed)\/([a-z0-9]+)/i)))
      return { type: 'iframe', src: `https://www.loom.com/embed/${m[1]}` };
    if (/\.(mp4|webm|mov|m4v|ogg)(\?.*)?$/i.test(url) || /\/storage\/v1\/object\/public\//.test(url))
      return { type: 'file', src: url };
    return { type: 'link', src: url };
  }

  /* ── cálculo do orçamento ───────────────────────────────────────────── */
  const itemOn = (it, sel) => (it.optional ? (sel && it.id in sel ? !!sel[it.id] : !!it.default_on) : true);
  const lineTotal = (it) => (+it.qty || 0) * (+it.unit_price || 0);
  function calc(p, sel) {
    let subtotal = 0;
    (p.items || []).forEach((it) => { if (itemOn(it, sel)) subtotal += lineTotal(it); });
    const discount = subtotal * ((+p.discount_pct || 0) / 100);
    return { subtotal, discount, total: subtotal - discount };
  }

  /* ── padrões ────────────────────────────────────────────────────────── */
  const DEFAULT_ARENA = {
    headline: 'Conheça a AIR Pickleball Academy',
    description: 'Arena premium de pickleball na Vila da Saúde, em São Paulo: quadras oficiais cobertas, bar/lounge e estrutura completa para aulas, treinos de alta performance e eventos.',
    address: 'Rua Catulo da Paixão Cearense, 703 – Vila da Saúde, São Paulo',
    maps_url: 'https://www.google.com/maps/place/Air+Pickleball+Academy/@-23.6145794,-46.6300375,17z',
    whatsapp: '5511910148889',
    contact_name: 'Equipe AIR',
    instagram: 'airpickleballacademy',
    specs: [
      { label: 'Quadras oficiais cobertas', value: '4' },
      { label: 'Bar & lounge', value: 'Sim' },
      { label: 'Quadras para eventos', value: 'Sim' },
      { label: 'Avaliação no Google', value: '5,0 ★ (26)' }
    ],
    highlights: ['Aulas para todos os níveis', 'Treino de alta performance', 'Eventos e ações corporativas'],
    gallery: ['/public/quadra.jpg', '/public/idades.jpg']
  };
  const blankProposal = () => ({
    id: uid(), slug: newSlug(''), status: 'draft',
    client_name: '', client_company: '', title: 'Proposta comercial',
    message: 'Olá! Preparamos esta proposta com carinho para você. Assista ao vídeo, conheça a arena e monte o orçamento do jeito que fizer mais sentido.',
    video_url: '', cover_image: '/public/quadra.jpg',
    items: [{ id: uid(), name: 'Locação de quadra', description: '', qty: 1, unit: 'hora', unit_price: 0, optional: false, default_on: true }],
    discount_pct: 0, payment_terms: 'Pagamento via PIX, cartão ou boleto. Condições a combinar.',
    terms: '', valid_until: '', contact_name: '', contact_whatsapp: '', show_arena: true,
    views: 0, last_viewed_at: null, accepted_at: null, accepted_name: null, accepted_total: null,
    created_at: new Date().toISOString(), updated_at: new Date().toISOString()
  });

  /* ── backend: modo demonstração (localStorage) ──────────────────────── */
  const LS = { p: 'air_demo_proposals', a: 'air_demo_arena', s: 'air_demo_session' };
  const jget = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const jset = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const demoStore = {
    mode: 'demo',
    async init() {},
    async session() { return jget(LS.s, null); },
    async signIn(email) { const s = { email: email || 'demo@local' }; jset(LS.s, s); return s; },
    async signOut() { localStorage.removeItem(LS.s); },
    async list() { return jget(LS.p, []).sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || '')); },
    async save(p) {
      const all = jget(LS.p, []); p = { ...p, updated_at: new Date().toISOString() };
      const i = all.findIndex((x) => x.id === p.id); i >= 0 ? (all[i] = p) : all.push(p); jset(LS.p, all); return p;
    },
    async remove(id) { jset(LS.p, jget(LS.p, []).filter((x) => x.id !== id)); },
    async getArena() { return { ...DEFAULT_ARENA, ...jget(LS.a, {}) }; },
    async saveArena(a) { jset(LS.a, a); return a; },
    async upload(file) {
      if (file.size > 1.5 * 1024 * 1024) throw new Error('No modo demonstração, use arquivos de até 1,5 MB (no Supabase não há esse limite).');
      return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
    },
    async partners() { return []; },
    async addPartner() {}, async removePartner() {},
    async getPublic(slug, track) {
      const all = jget(LS.p, []); const p = all.find((x) => x.slug === slug && x.status !== 'draft');
      if (!p) return null;
      if (track) { p.views = (p.views || 0) + 1; p.last_viewed_at = new Date().toISOString(); jset(LS.p, all); }
      return { proposal: p, arena: await this.getArena() };
    },
    async accept(slug, name, phone, selected, total) {
      const all = jget(LS.p, []); const p = all.find((x) => x.slug === slug && x.status === 'published');
      if (!p) return false;
      Object.assign(p, { status: 'accepted', accepted_at: new Date().toISOString(), accepted_name: name, accepted_phone: phone, accepted_selection: selected, accepted_total: total });
      jset(LS.p, all); return true;
    }
  };

  /* ── backend: Supabase ──────────────────────────────────────────────── */
  let sb = null;
  const loadScript = (src) => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Falha ao carregar ' + src)); document.head.appendChild(s); });
  const sbStore = {
    mode: 'supabase',
    async init() {
      if (sb) return;
      if (!window.supabase) await loadScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js');
      sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
    },
    async session() { const { data } = await sb.auth.getSession(); return data.session ? { email: data.session.user.email } : null; },
    async signIn(email, password) {
      const { data, error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw new Error(error.message === 'Invalid login credentials' ? 'E-mail ou senha incorretos.' : error.message);
      return { email: data.user.email };
    },
    async signOut() { await sb.auth.signOut(); },
    async list() { const { data, error } = await sb.from('proposals').select('*').order('updated_at', { ascending: false }); if (error) throw error; return data; },
    async save(p) {
      const row = { ...p }; delete row.updated_at; delete row.created_at;
      if (!row.valid_until) row.valid_until = null;
      const { data, error } = await sb.from('proposals').upsert(row).select().single(); if (error) throw error; return data;
    },
    async remove(id) { const { error } = await sb.from('proposals').delete().eq('id', id); if (error) throw error; },
    async getArena() { const { data } = await sb.from('arena').select('data').eq('id', 1).maybeSingle(); return { ...DEFAULT_ARENA, ...(data?.data || {}) }; },
    async saveArena(a) { const { error } = await sb.from('arena').upsert({ id: 1, data: a, updated_at: new Date().toISOString() }); if (error) throw error; return a; },
    async upload(file) {
      const ext = (file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
      const path = `${new Date().getFullYear()}/${uid()}.${ext}`;
      const { error } = await sb.storage.from('proposals').upload(path, file, { cacheControl: '31536000', contentType: file.type });
      if (error) throw new Error(/exceeded|too large|size/i.test(error.message) ? 'Arquivo grande demais para o Supabase gratuito (limite de 50 MB). Para vídeos longos, use o link do YouTube (não listado).' : error.message);
      return sb.storage.from('proposals').getPublicUrl(path).data.publicUrl;
    },
    async partners() { const { data, error } = await sb.from('partners').select('email,created_at').order('created_at'); if (error) throw error; return data; },
    async addPartner(email) { const { error } = await sb.from('partners').insert({ email: email.trim().toLowerCase() }); if (error) throw error; },
    async removePartner(email) { const { error } = await sb.from('partners').delete().eq('email', email); if (error) throw error; },
    async getPublic(slug, track) {
      const s = await this.session(); // sócio logado olhando o link não conta como visualização
      const { data, error } = await sb.rpc('get_proposal', { p_slug: slug, p_track: !!track && !s });
      if (error) throw error; return data;
    },
    async accept(slug, name, phone, selected, total) {
      const { data, error } = await sb.rpc('accept_proposal', { p_slug: slug, p_name: name, p_phone: phone, p_selected: selected, p_total: total });
      if (error) throw error; return !!data;
    }
  };

  const store = mode === 'supabase' ? sbStore : mode === 'demo' ? demoStore : null;

  window.AirProp = { mode, store, esc, brl, uid, cssUrl, slugify, newSlug, fmtDate, publicLink, videoEmbed, calc, itemOn, lineTotal, DEFAULT_ARENA, blankProposal };
})();
