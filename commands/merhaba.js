const { SlashCommandBuilder } = require('discord.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('merhaba')
        .setDescription('Kullanıcıya selam verir.'),
    async execute(interaction) {
        await interaction.reply(`Merhaba ${interaction.user}!`);
    },
};
