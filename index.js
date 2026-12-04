const { Client, GatewayIntentBits } = require('discord.js');
const express = require('express');

// --- 1. EXPRESS WEB SUNUCUSU (Render'ın çökmesini önler) ---
const app = express();
const PORT = process.env.PORT || 3000;

app.get('/', (req, res) => {
    res.send('Bot aktif ve çalışıyor!');
});

app.listen(PORT, () => {
    console.log(`Web sunucusu ${PORT} portunda başarıyla çalışıyor.`);
});

// --- 2. DISCORD BOT İSTEMCİSİ VE İNTENTS ---
const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildRoles
    ]
});

client.once('ready', () => {
    console.log(`Bot başarıyla giriş yaptı: ${client.user.tag}`);
});

// --- 3. /TAŞI KOMUTU MANTIĞI ---
client.on('interactionCreate', async interaction => {
    if (!interaction.isChatInputCommand()) return;

    if (interaction.commandName === 'taşı') {
        // Komutun zaman aşımına uğramaması için bekletme yanıtı gönder (sadece komutu yazana görünür)
        await interaction.deferReply({ ephemeral: true });

        const guild = interaction.guild;

        try {
            // Yönetilebilir rolleri filtrele (@everyone ve botun kendi rolünden üst/eşit yetkideki roller hariç)
            const roles = guild.roles.cache
                .filter(role => role.id !== guild.id && role.editable)
                .sort((a, b) => b.position - a.position)
                .map(role => ({
                    role: role,
                    position: role.position
                }));

            if (roles.length < 2) {
                return interaction.editReply({ 
                    content: '❌ Taşınabilecek yeterli rol bulunamadı veya botun rolü yeterince üst sırada değil.' 
                });
            }

            // Sıralamayı tersine çevirmek için pozisyon hesaplamaları
            const sortedRolesByPosition = [...roles].sort((a, b) => a.role.position - b.role.position);
            const targetRoles = [...roles].sort((a, b) => a.role.position - b.role.position).reverse();

            const positionUpdates = targetRoles.map((item, index) => ({
                role: item.role.id,
                position: sortedRolesByPosition[index].role.position
            }));

            // Toplu pozisyon güncellemesi (roller silinmez, izinler bozulmaz)
            await guild.roles.setPositions(positionUpdates);

            await interaction.editReply({ 
                content: '✅ Roller başarıyla tersine çevrildi (en alttakiler en üste taşındı). Hiçbir rol silinmedi ve izinler korundu!' 
            });

        } catch (error) {
            console.error('Rol taşıma hatası:', error);
            await interaction.editReply({ 
                content: `❌ Roller taşınırken bir hata oluştu: \`${error.message}\`. Botun rolünün sunucu ayarlarında en üstte olduğundan emin olun.` 
            });
        }
    }
});

// --- 4. BOTU BAŞLAT ---
// Render panelindeki "Environment" kısmına DISCORD_TOKEN eklediğinden emin ol.
client.login(process.env.DISCORD_TOKEN);
