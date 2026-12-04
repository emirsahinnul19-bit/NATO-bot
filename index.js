const http = require('http');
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

// Render'ın port istemesi için küçük web sunucusu
http
  .createServer((req, res) => {
    res.writeHead(200);
    res.end('Bot aktif');
  })
  .listen(process.env.PORT || 10000);

// Hiçbir hata botu kapatmasın
process.on('unhandledRejection', (err) => console.error('unhandledRejection:', err));
process.on('uncaughtException', (err) => console.error('uncaughtException:', err));

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
client.on('error', (err) => console.error('client error:', err));

const komut = new SlashCommandBuilder()
  .setName('taşı')
  .setDescription('Sunucunun en altındaki rolleri otomatik olarak en üste taşır.')
  .setDMPermission(false)
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles);

client.once('clientReady', async () => {
  try {
    const rest = new REST({ version: '10' }).setToken(TOKEN);
    await rest.put(Routes.applicationCommands(client.user.id), {
      body: [komut.toJSON()],
    });
    console.log(`${client.user.tag} aktif! Komutlar yüklendi.`);
  } catch (err) {
    console.error('Komut yükleme hatası:', err);
  }
});

client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand() || interaction.commandName !== 'taşı') return;

  // Önce hemen cevap ver (3 saniye kuralı)
  try {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  } catch (err) {
    console.error('deferReply başarısız:', err.code || err);
    return;
  }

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
      return await interaction.editReply('Taşınabilecek yeterli rol yok.');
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
    console.error('taşı hatası:', err);
    await interaction
      .editReply(
        'Bir hata oluştu. Botun rolünü rol listesinde olabildiğince yukarı çıkarıp tekrar dene.'
      )
      .catch(() => {});
  }
});

client.login(TOKEN);
