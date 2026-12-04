const { Client, GatewayIntentBits } = require('discord.js');
const express = require('express');

// Express Web Sunucusu (Render'ın çökmesini engeller)
const app = express();
const PORT = process.env.PORT || 3000;

app.get('/', (req, res) => {
    res.send('Bot aktif ve çalışıyor!');
});

app.listen(PORT, () => {
    console.log(`Web sunucusu ${PORT} portunda çalışıyor.`);
});

// Discord Bot İstemcisi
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

// /taşı Komutu
client.on('interactionCreate', async interaction => {
    if (!interaction.isChatInputCommand()) return;

    if (interaction.commandName === 'taşı') {
        await interaction.deferReply({ ephemeral: true });

        const guild = interaction.guild;

        try {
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

            const sortedRolesByPosition = [...roles].sort((a, b) => a.role.position - b.role.position);
            const targetRoles = [...roles].sort((a, b) => a.role.position - b.role.position).reverse();

            const positionUpdates = targetRoles.map((item, index) => ({
                role: item.role.id,
                position: sortedRolesByPosition[index].role.position
            }));

            await guild.roles.setPositions(positionUpdates);

            await interaction.editReply({ 
                content: '✅ Roller başarıyla tersine çevrildi (en alttakiler en üste taşındı).' 
            });

        } catch (error) {
            console.error('Rol taşıma hatası:', error);
            await interaction.editReply({ 
                content: `❌ Hata oluştu: \`${error.message}\`` 
            });
        }
    }
});

client.login(process.env.DISCORD_TOKEN);
                
