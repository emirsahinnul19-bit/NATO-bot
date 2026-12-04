const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('taşı')
        .setDescription('Sunucudaki rolleri izinlerini bozmadan tersine çevirerek en alttakileri üste taşır.')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles), // Sadece "Rolleri Yönet" yetkisi olanlar kullanabilir

    async execute(interaction) {
        // Komutun uzun sürebilme ihtimaline karşı botu beklet (ephemeral: true sadece komutu yazana göründüğünü belirtir)
        await interaction.deferReply({ ephemeral: true });

        const guild = interaction.guild;

        try {
            // 1. Yönetilebilir rolleri filtrele (@everyone ve botun kendi rolünden üst/eşit yetkideki roller taşınamaz)
            // Guild.roles.cache verilerini doğrudan değiştirmemek için .map ile nesne dizisine kopyalıyoruz.
            const roles = guild.roles.cache
                .filter(role => role.id !== guild.id && role.editable) // @everyone ve botun yetkisini aşanları hariç tut
                .sort((a, b) => b.position - a.position) // Mevcut sıralamaya göre sırala
                .map(role => ({
                    role: role,
                    position: role.position
                }));

            if (roles.length < 2) {
                return interaction.editReply({ 
                    content: '❌ Taşınabilecek yeterli rol bulunamadı veya botun yetkisi rollerin üstünde değil.' 
                });
            }

            // 2. Rolleri tersine çevirmek için pozisyonları hazırlıyoruz
            // Discord'da pozisyon dizisi oluştururken en düşükten en yükseğe veya tersi mantıkla güncellenir.
            // Burada basitçe mevcut rollerin pozisyon listesini alıp ters sıralama dizisi kuruyoruz:
            
            // Botun pozisyon güncelleyebilmesi için Discord.js'in guild.roles.setPositions metodunu kullanabiliriz.
            // Bu metot toplu güncelleme (bulk position update) yapar, böylece roller silinmez veya izinleri sıfırlanmaz.
            
            // Mevcut rolleri ID'ye göre değil, doğrudan nesne olarak Discord API'ye position dizisi şeklinde veriyoruz:
            const currentPositions = roles.map(r => ({
                role: r.role.id,
                position: r.role.position
            }));

            // Pozisyonları tersine çevirme mantığı (En alttakileri en üste getirmek için):
            // Pozisyon dizisini alıp tam tersi sırayla rollerin ID'leri ve yeni hedef pozisyonları eşleştirilir.
            const sortedRolesByPosition = [...roles].sort((a, b) => a.role.position - b.role.position);
            const targetRoles = [...roles].sort((a, b) => b.role.position - b.role.position).reverse();

            const positionUpdates = targetRoles.map((item, index) => ({
                role: item.role.id,
                position: sortedRolesByPosition[index].role.position
            }));

            // 3. Toplu pozisyon güncellemesini uygula
            await guild.roles.setPositions(positionUpdates);

            await interaction.editReply({ 
                content: '✅ Roller başarıyla tersine çevrildi (en alttakiler en üste taşındı). Roller silinmedi ve hiçbir izin bozulmadı!' 
            });

        } catch (error) {
            console.error('Rol taşıma hatası:', error);
            await interaction.editReply({ 
                content: `❌ Roller taşınırken bir hata oluştu: \`${error.message}\`. Botun rolünün taşınacak rollerden daha üstte olduğundan emin olun.` 
            });
        }
    },
};
                
