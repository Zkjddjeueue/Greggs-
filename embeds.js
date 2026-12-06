const { EmbedBuilder } = require('discord.js');

const formatMs = ms => {
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
};

const formatDate = ts => new Date(ts).toLocaleDateString('en-GB', {
  day: '2-digit', month: 'short', year: 'numeric',
});

module.exports = {
  formatDate,
  formatMs,

  successEmbed(name, productLabel, email) {
    return new EmbedBuilder()
      .setColor(0x003087)
      .setTitle('🥐 Greggs Complaint Filed')
      .addFields(
        { name: '👤 Name Used', value: `\`${name}\``, inline: true },
        { name: '🍕 Product', value: `\`${productLabel}\``, inline: true },
        { name: '📧 Email', value: `\`${email}\``, inline: false },
        { name: '📋 Status', value: '✅ Form filled — hit **Send** manually or enable auto-submit in filler.js', inline: false },
      )
      .setFooter({ text: 'Greggs Bot • absolute olliE' })
      .setTimestamp();
  },

  cooldownEmbed(remaining) {
    return new EmbedBuilder()
      .setColor(0xFF8800)
      .setTitle('⏱️ Cooldown Active')
      .setDescription(`You're on cooldown! Come back in **${formatMs(remaining)}**.\n\n🥐 Even pastries need a rest.`)
      .setFooter({ text: 'Greggs Bot • 6h cooldown' })
      .setTimestamp();
  },

  noKeyEmbed() {
    return new EmbedBuilder()
      .setColor(0xFF0000)
      .setTitle('🔑 No Valid Key')
      .setDescription('You need a valid key to use this bot.\nAsk the owner for one, then click **Redeem Key**.')
      .setFooter({ text: 'Greggs Bot' })
      .setTimestamp();
  },

  keyGenEmbed(key, expiresAt) {
    return new EmbedBuilder()
      .setColor(0x00AA55)
      .setTitle('🔑 Key Generated')
      .addFields(
        { name: '🗝️ Key', value: `\`\`\`${key}\`\`\`` },
        { name: '📅 Expires', value: formatDate(expiresAt), inline: true },
        { name: '⏳ Duration', value: '30 days', inline: true },
      )
      .setFooter({ text: 'Share this with your client' })
      .setTimestamp();
  },

  redeemEmbed(key, expiresAt) {
    return new EmbedBuilder()
      .setColor(0x00AA55)
      .setTitle('✅ Key Redeemed!')
      .setDescription('Your key is active. Click **Send Complaint** to fire one.')
      .addFields(
        { name: '🗝️ Key', value: `\`${key}\``, inline: true },
        { name: '📅 Expires', value: formatDate(expiresAt), inline: true },
      )
      .setFooter({ text: 'Greggs Bot' })
      .setTimestamp();
  },

  keysListEmbed(keys) {
    const rows = keys.length
      ? keys.map(k =>
          `\`${k.key}\` — ${k.user_id ? `<@${k.user_id}>` : '*(unclaimed)*'} — expires ${formatDate(k.expires_at)}`
        ).join('\n')
      : 'No active keys.';
    return new EmbedBuilder()
      .setColor(0x003087)
      .setTitle('🗂️ Active Keys')
      .setDescription(rows)
      .setFooter({ text: 'Greggs Bot' })
      .setTimestamp();
  },

  expiredKeyEmbed() {
    return new EmbedBuilder()
      .setColor(0xFF0000)
      .setTitle('❌ Key Expired')
      .setDescription('That key has expired. Ask the owner for a new one.')
      .setFooter({ text: 'Greggs Bot' })
      .setTimestamp();
  },

  invalidKeyEmbed() {
    return new EmbedBuilder()
      .setColor(0xFF0000)
      .setTitle('❌ Invalid Key')
      .setDescription("That key doesn't exist. Double-check and try again.")
      .setFooter({ text: 'Greggs Bot' })
      .setTimestamp();
  },
};
