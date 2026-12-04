const {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  SlashCommandBuilder,
  PermissionFlagsBits,
  MessageFlags,
} = require('discord.js');

const TOKEN = process.env.DISCORD_TOKEN;

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

const komut = new SlashCommandBuilder()
  .setName('taşı')
  .setDescription('Sunucunun en altındaki rolleri otomatik olarak en üste taşır.')
  .setDMPermission(false)
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles);

client.once('ready', async () => {
  const rest = new REST({ version: '10' }).setToken(TOKEN);
  await rest.put(Routes.applicationCommands(client.user.id), {
    body: [komut.toJSON()],
  });
  console.log(`${client.user.tag} aktif! Komutlar yüklendi.`);
});

client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand() || interaction.commandName !== 'taşı') return;

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  try {
    const guild = interaction.guild;
    const me = await guild.members.fetchMe();
    await guild.roles.fetch();

    const botTop = me.roles.highest;

    // @everyone, bot/entegrasyon rolleri ve botun üstündeki roller hariç
    const movable = [...guild.roles.cache.values()]
      .filter((r) => r.id !== guild.id && !r.managed && r.position < botTop.position)
      .sort((a, b) => a.position - b.position);

    if (movable.length < 2) {
      return interaction.editReply('Taşınabilecek yeterli rol yok.');
    }

    // Sıra tamamen tersine döner: en alttakiler en üste çıkar
    const reversed = [...movable].reverse();
    const slots = movable.map((r) => r.position);

    // Sadece pozisyon değişir; rol silinmez, izinlere dokunulmaz
    const updates = reversed.map((role, i) => ({
      role: role.id,
      position: slots[i],
    }));

    await guild.roles.setPositions(updates);

    await interaction.editReply(
      `✅ ${movable.length} rolün sırası değiştirildi, en alttakiler en üste taşındı.\nHiçbir rol silinmedi, izinler korundu.`
    );
  } catch (err) {
    console.error(err);
    await interaction.editReply(
      'Bir hata oluştu. Botun rolünü rol listesinde olabildiğince yukarı çıkarıp tekrar dene.'
    );
  }
});

client.login(TOKEN);
