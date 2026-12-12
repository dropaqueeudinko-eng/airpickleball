# Sistema de Propostas — passo a passo (≈10 minutos)

O site continua estático (GitHub Pages). Os dados das propostas ficam no **Supabase** (grátis).

| Endereço | Quem usa |
|---|---|
| `airpickleball.com.br/admin/` | Sócios — criam e editam propostas |
| `airpickleball.com.br/proposta/?c=...` | Cliente — link único de cada proposta |

## 1. Criar o banco
1. Entre em [supabase.com](https://supabase.com) → **New project** (guarde a senha do banco).
2. Menu **SQL Editor** → **New query** → cole o conteúdo de `supabase/setup.sql`.
3. **Antes de rodar**, troque `TROQUE-PELO-SEU-EMAIL@exemplo.com` pelo e-mail que você vai usar para entrar. → **Run**.

## 2. Criar os logins dos sócios
1. **Authentication → Users → Add user → Create new user** (e-mail + senha, marque *Auto Confirm*).
2. **Authentication → Sign In / Providers → Email**: desligue **“Allow new users to sign up”** (só sócios entram).
3. Para liberar outro sócio: crie o usuário aqui **e** adicione o e-mail no painel, aba **Sócios**.

## 3. Conectar o site
Em **Project Settings → API**, copie **Project URL** e **anon public key** e cole em `assets/proposta-config.js`:

```js
window.AIR_PROPOSTA_CONFIG = {
  supabaseUrl: 'https://xxxx.supabase.co',
  supabaseAnonKey: 'eyJ...'
};
```
A *anon key* é pública por design — quem protege os dados são as regras (RLS) do `setup.sql`.
**Nunca** cole a `service_role key`.

## 4. Publicar
```bash
bash deploy.sh
```

## Como usar
1. `/admin/` → **Nova proposta** → preencha cliente, vídeo (link do YouTube “não listado” ou envio de MP4) e itens do orçamento.
2. Marque itens como **Opcionais** para o cliente ligar/desligar e ver o total mudar.
3. Mude o status para **Enviada** → **Salvar** → **Copiar link** e mande pelo WhatsApp.
4. Acompanhe visualizações e aceites na lista. Dados da arena (fotos, números, endereço) ficam em **Dados da arena** e valem para todas as propostas.

## Observações
- Propostas em **Rascunho** não abrem pelo link.
- Visualizações de sócios logados não são contadas.
- Vídeos enviados direto têm limite de 50 MB no plano grátis; para vídeos longos use YouTube (não listado).
- Rodando local sem Supabase, o painel entra em **modo demonstração** (dados só no seu navegador).
