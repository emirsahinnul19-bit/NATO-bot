import os
import discord
from discord import app_commands
from discord.ext import commands

TOKEN = os.getenv("DISCORD_TOKEN")
# İstersen direkt yazabilirsin: TOKEN = "buraya_token"

intents = discord.Intents.default()
bot = commands.Bot(command_prefix="!", intents=intents)


@bot.event
async def on_ready():
    await bot.tree.sync()
    print(f"{bot.user} aktif! Slash komutlar senkronize edildi.")


@bot.tree.command(name="taşı", description="Sunucunun en altındaki rolleri otomatik olarak en üste taşır.")
@app_commands.guild_only()
@app_commands.checks.has_permissions(manage_roles=True)
@app_commands.checks.bot_has_permissions(manage_roles=True)
async def tasi(interaction: discord.Interaction):
    await interaction.response.defer(ephemeral=True)

    guild = interaction.guild
    bot_top_role = guild.me.top_role

    # Taşınabilir roller: @everyone değil, bot/entegrasyon rolü değil, botun rolünden aşağıda
    movable = sorted(
        (r for r in guild.roles
         if not r.is_default() and not r.managed and r < bot_top_role),
        key=lambda r: r.position,
    )

    if len(movable) < 2:
        return await interaction.followup.send("Taşınabilecek yeterli rol yok.", ephemeral=True)

    # En alttaki roller en üste, en üsttekiler en alta geçer (sıra tamamen tersine döner)
    new_order = list(reversed(movable))

    # Mevcut pozisyon numaralarını yeniden kullan
    slots = sorted(r.position for r in movable)
    new_positions = {role: slots[i] for i, role in enumerate(new_order)}

    try:
        # Sadece pozisyon değişir; rol silinmez, izinlere dokunulmaz
        await guild.edit_role_positions(
            positions=new_positions,
            reason=f"/taşı komutu - {interaction.user}",
        )
    except discord.Forbidden:
        return await interaction.followup.send(
            "Yetkim yetmedi. Botun rolünü rol listesinde olabildiğince yukarı çıkar.",
            ephemeral=True,
        )
    except discord.HTTPException as e:
        return await interaction.followup.send(f"Bir hata oluştu: {e}", ephemeral=True)

    await interaction.followup.send(
        f"✅ {len(movable)} rolün sırası değiştirildi, en alttakiler en üste taşındı.\n"
        "Hiçbir rol silinmedi, izinler aynen korundu.",
        ephemeral=True,
    )


@tasi.error
async def tasi_error(interaction: discord.Interaction, error: app_commands.AppCommandError):
    if isinstance(error, app_commands.MissingPermissions):
        msg = "Bu komutu kullanmak için **Rolleri Yönet** iznine sahip olmalısın."
    elif isinstance(error, app_commands.BotMissingPermissions):
        msg = "Benim **Rolleri Yönet** iznim yok."
    else:
        msg = f"Beklenmeyen hata: {error}"

    if interaction.response.is_done():
        await interaction.followup.send(msg, ephemeral=True)
    else:
        await interaction.response.send_message(msg, ephemeral=True)


bot.run(TOKEN)
