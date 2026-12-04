const { Client, GatewayIntentBits } = require('discord.js');
const express = require('express');

// Express sunucusu (Render'ın kapanmasını önler)
const app = express();
const PORT = process.env.PORT || 3000;

app.get('/', (req, res) => {
    res.send('Bot aktif!');
});

app.listen(PORT, () => {
    console.log(`Port dinleniyor: ${PORT}`);
});

// Discord Bot
const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildRoles
    ]
});

client.once('ready', () => {
    console.log(`Giriş yapıldı: ${client.user.tag}`);
});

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
                    content: '❌ Yeterli rol bulunamadı veya botun rolü aşağıda kaldı.' 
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
                content: '✅ Roller başarıyla tersine çevrildi!' 
            });

        } catch (error) {
            console.error(error);
            await interaction.editReply({ 
                content: `❌ Hata: \`${error.message}\`` 
            });
        }
    }
});

client.login(process.env.DISCORD_TOKEN);
