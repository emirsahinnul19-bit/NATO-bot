const express = require('express');
const { Pool } = require('pg');
const { Client, GatewayIntentBits, Events } = require('discord.js');

const MAIN_GUILD_ID = '1422629910211592296';
const VERSION = '06-12-A';

const clean = v => String(v || '').trim().replace(/^["']|["']$/g, '');
const TOKEN = clean(process.env.DISCORD_BOT_TOKEN);
const DATABASE_URL = clean(process.env.DATABASE_URL);
const PLUS_ROLE_ID = clean(process.env.PLUS_ROLE_ID);
const PLUS_PLUS_ROLE_ID = clean(process.env.PLUS_PLUS_ROLE_ID);
const PORT = process.env.PORT || 3000;

if (!TOKEN || !DATABASE_URL || !PLUS_ROLE_ID || !PLUS_PLUS_ROLE_ID) {
  console.error('Eksik ortam değişkeni: DISCORD_BOT_TOKEN, DATABASE_URL, PLUS_ROLE_ID ve PLUS_PLUS_ROLE_ID gerekli.');
  process.exit(1);
}

const db = new Pool({ connectionString: DATABASE_URL, ssl: { rejectUnauthorized: false }, max: 3 });

const app = express();
app.get('/', (req, res) => res.send('NATO Plus botu çalışıyor. Sürüm: ' + VERSION));
app.listen(PORT, () => console.log('[WEB] Port:', PORT, 'Sürüm', VERSION));

const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers] });

const attempts = new Map();

async function dm(userId, title, body, color) {
  try {
    await db.query('INSERT INTO notifications (user_id, title, body, color) VALUES ($1,$2,$3,$4)', [userId, title, body, color]);
  } catch (e) {
    console.error('[DM kuyruğu]', e.message);
  }
}

// Süresi biten üyeliği temizler: roller alınır, özel rol silinir, takma ad oyun adına döner.
async function expire(guild, m) {
  const member = await guild.members.fetch(m.user_id).catch(() => null);
  if (member) {
    for (const id of [PLUS_ROLE_ID, PLUS_PLUS_ROLE_ID, m.role_id].filter(Boolean)) {
      if (member.roles.cache.has(id)) await member.roles.remove(id, 'NATO Plus bitti').catch(e => console.warn('[EXPIRE] Rol alınamadı:', e.message));
    }
    if (member.id !== guild.ownerId && m.mc_name && member.nickname !== m.mc_name) {
      await member.setNickname(m.mc_name, 'NATO Plus bitti').catch(e => console.warn('[EXPIRE] Takma ad:', e.message));
    }
  }
  if (m.role_id) {
    const r = guild.roles.cache.get(m.role_id);
    if (r) await r.delete('NATO Plus bitti').catch(e => console.warn('[EXPIRE] Özel rol silinemedi:', e.message));
  }
  await db.query('DELETE FROM plus_members WHERE user_id=$1', [m.user_id]);
  await dm(m.user_id, 'NATO Plus üyeliğin sona erdi', 'Üyeliğin bitti, rollerin kaldırıldı ve takma adın oyun adına döndü. İstersen siteden NATO Plus sayfasından yenileyebilirsin.', 16756736);
  console.log('[EXPIRE]', m.user_id);
}

// Üyeliği sunucuya uygular: rol, takma ad ve (Plus+ için) özel rol.
async function apply(guild, m) {
  const member = await guild.members.fetch(m.user_id).catch(() => null);
  if (!member) {
    await db.query('UPDATE plus_members SET dirty=false WHERE user_id=$1', [m.user_id]);
    return;
  }
  const want = m.tier === 'plusplus' ? PLUS_PLUS_ROLE_ID : PLUS_ROLE_ID;
  const other = m.tier === 'plusplus' ? PLUS_ROLE_ID : PLUS_PLUS_ROLE_ID;
  if (!member.roles.cache.has(want)) await member.roles.add(want, 'NATO Plus');
  if (member.roles.cache.has(other)) await member.roles.remove(other, 'NATO Plus');

  if (member.id !== guild.ownerId) {
    const desired = (m.nick ? `${m.nick} (${m.mc_name})` : m.mc_name).slice(0, 32);
    if (member.nickname !== desired) {
      await member.setNickname(desired, 'NATO Plus').catch(e => console.warn('[APPLY] Takma ad:', e.message));
    }
  }

  let roleId = m.role_id;
  if (m.tier === 'plusplus' && m.role_name) {
    const color = /^#[0-9a-f]{6}$/i.test(m.role_color || '') ? parseInt(m.role_color.slice(1), 16) : 0;
    let role = roleId && guild.roles.cache.get(roleId);
    if (role) {
      await role.edit({ name: m.role_name, color, reason: 'NATO Plus+' });
    } else {
      role = await guild.roles.create({ name: m.role_name, color, permissions: [], hoist: false, mentionable: false, reason: 'NATO Plus+' });
      roleId = role.id;
      await db.query('UPDATE plus_members SET role_id=$2 WHERE user_id=$1', [m.user_id, roleId]);
    }
    const anchor = guild.roles.cache.get(PLUS_PLUS_ROLE_ID);
    if (anchor) await role.setPosition(Math.max(1, anchor.position - 1)).catch(() => {});
    if (!member.roles.cache.has(role.id)) await member.roles.add(role, 'NATO Plus+');
  } else if (roleId) {
    const r = guild.roles.cache.get(roleId);
    if (r) await r.delete('NATO Plus: özel rol kaldırıldı').catch(() => {});
    roleId = null;
  }
  await db.query('UPDATE plus_members SET dirty=false, role_id=$2 WHERE user_id=$1', [m.user_id, roleId]);
  attempts.delete(m.user_id);
}

let busy = false;
async function tick() {
  if (busy) return;
  busy = true;
  try {
    const guild = client.guilds.cache.get(MAIN_GUILD_ID);
    if (!guild) { console.warn('[TICK] Bot ana sunucuda değil.'); return; }

    const expired = (await db.query(
      'SELECT m.*, u.mc_name FROM plus_members m LEFT JOIN users u ON u.id = m.user_id WHERE m.expires_at <= now()'
    )).rows;
    for (const m of expired) {
      try { await expire(guild, m); } catch (e) { console.error('[EXPIRE]', m.user_id, e.message); }
    }

    const dirty = (await db.query(
      'SELECT m.*, u.mc_name FROM plus_members m JOIN users u ON u.id = m.user_id WHERE m.dirty AND m.expires_at > now() LIMIT 20'
    )).rows;
    for (const m of dirty) {
      try {
        await apply(guild, m);
      } catch (e) {
        const n = (attempts.get(m.user_id) || 0) + 1;
        attempts.set(m.user_id, n);
        console.error('[APPLY]', m.user_id, e.message, `(deneme ${n})`);
        if (n >= 5) {
          await db.query('UPDATE plus_members SET dirty=false WHERE user_id=$1', [m.user_id]);
          attempts.delete(m.user_id);
          console.error('[APPLY] Vazgeçildi. Botun yetkilerini ve rol sırasını kontrol et.');
        }
      }
    }
  } catch (e) {
    if (!String(e.message).includes('does not exist')) console.error('[TICK]', e.message);
  } finally {
    busy = false;
  }
}

client.once(Events.ClientReady, () => {
  console.log(`[BOT] Giriş yapıldı: ${client.user.tag}`);
  setInterval(tick, 15000);
  tick();
});

client.on(Events.GuildMemberAdd, async (m) => {
  if (m.guild.id !== MAIN_GUILD_ID) return;
  await db.query('UPDATE plus_members SET dirty=true WHERE user_id=$1', [m.id]).catch(() => {});
});

process.on('unhandledRejection', e => console.error('[HATA]', e));
client.on(Events.Error, e => console.error('[CLIENT HATA]', e));

client.login(TOKEN);
