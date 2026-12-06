require('dotenv').config();
const {
  Client,
  GatewayIntentBits,
  AttachmentBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} = require('discord.js');
const db = require('./db');
const { fillGreggs } = require('./filler');
const { formatDate, formatMs } = require('./embeds');

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

const OWNER_ID = '1213584764158615674';
const COOLDOWN_MS = 6 * 60 * 60 * 1000;
const KEY_DURATION_MS = 30 * 24 * 60 * 60 * 1000;

function generateKey() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const seg = () => Array.from({ length: 4 }, () =>
    chars[Math.floor(Math.random() * chars.length)]
  ).join('');
  return `GGS-${seg()}-${seg()}-${seg()}`;
}

function buildPanel() {
  const embed = new EmbedBuilder()
    .setColor(0x003087)
    .setTitle('🥐 Greggs UK — Complaint Tool')
    .setDescription(
      '🔑 **Redeem Key** — activate your access with a key\n' +
      '📝 **Send Complaint** — fire an auto-written complaint to Greggs UK\n' +
      '📋 **My History** — view your last 5 sent complaints\n\n' +
      'Admin buttons below are visible to all but only the admin can use them.\n' +
      'All responses are private — only you see your results.\n\n' +
      '**Greggs UK Complaint Bot**'
    )
    .setFooter({ text: 'Greggs Bot • absolute olliE' })
    .setTimestamp();

  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('btn_redeem')
      .setLabel('Redeem Key')
      .setEmoji('🔑')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId('btn_complain')
      .setLabel('Send Complaint')
      .setEmoji('📝')
      .setStyle(ButtonStyle.Success),
  );

  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('btn_history')
      .setLabel('My History')
      .setEmoji('📋')
      .setStyle(ButtonStyle.Secondary),
  );

  const row3 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('btn_genkey')
      .setLabel('Generate Key')
      .setEmoji('➕')
      .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId('btn_resetcd')
      .setLabel('Reset Cooldown')
      .setEmoji('🔄')
      .setStyle(ButtonStyle.Danger),
  );

  const row4 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('btn_recent')
      .setLabel('Recent Emails')
      .setEmoji('📨')
      .setStyle(ButtonStyle.Danger),
  );

  return { embed, components: [row1, row2, row3, row4] };
}

client.once('ready', () => {
  console.log(`🥐 Greggs bot online as ${client.user.tag}`);
});

client.on('interactionCreate', async interaction => {
  const userId = interaction.user.id;
  const isOwner = userId === OWNER_ID;

  if (interaction.isChatInputCommand() && interaction.commandName === 'panel') {
    const { embed, components } = buildPanel();
    return interaction.reply({ embeds: [embed], components });
  }

  if (interaction.isButton()) {
    const id = interaction.customId;

    if (id === 'btn_redeem') {
      const modal = new ModalBuilder()
        .setCustomId('modal_redeem')
        .setTitle('🔑 Redeem Access Key');
      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('key_input')
            .setLabel('Enter your key (GGS-XXXX-XXXX-XXXX)')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('GGS-XXXX-XXXX-XXXX')
            .setRequired(true)
        )
      );
      return interaction.showModal(modal);
    }

    if (id === 'btn_complain') {
      if (!isOwner && !db.hasValidKey(userId)) {
        return interaction.reply({
          embeds: [new EmbedBuilder()
            .setColor(0xFF0000)
            .setTitle('🔑 No Valid Key')
            .setDescription('You need a valid key to use this bot.\nClick **Redeem Key** and enter your key first.')
            .setFooter({ text: 'Greggs Bot' })
          ],
          ephemeral: true,
        });
      }

      if (!isOwner) {
        const last = db.getCooldown(userId);
        if (last) {
          const remaining = COOLDOWN_MS - (Date.now() - last);
          if (remaining > 0) {
            return interaction.reply({
              embeds: [new EmbedBuilder()
                .setColor(0xFF8800)
                .setTitle('⏱️ Cooldown Active')
                .setDescription(`You're on cooldown! Come back in **${formatMs(remaining)}**.\n\n🥐 Even pastries need a rest.`)
                .setFooter({ text: 'Greggs Bot • 6h cooldown' })
              ],
              ephemeral: true,
            });
          }
        }
      }

      const modal = new ModalBuilder()
        .setCustomId('modal_complain')
        .setTitle('📝 Send Greggs Complaint');
      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('email_input')
            .setLabel('Your email address')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('you@gmail.com')
            .setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('product_input')
            .setLabel('Product — type marg or sau')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('marg')
            .setRequired(false)
        )
      );
      return interaction.showModal(modal);
    }

    if (id === 'btn_history') {
      const history = db.getHistory(userId);
      if (!history.length) {
        return interaction.reply({
          embeds: [new EmbedBuilder()
            .setColor(0x003087)
            .setTitle('📋 My History')
            .setDescription('No complaints sent yet. Hit **Send Complaint** to fire one.')
            .setFooter({ text: 'Greggs Bot' })
          ],
          ephemeral: true,
        });
      }
      const rows = history.map((h, i) =>
        `**${i + 1}.** \`${h.product_label}\` — \`${h.email}\` — ${formatDate(h.sent_at)}`
      ).join('\n');
      return interaction.reply({
        embeds: [new EmbedBuilder()
          .setColor(0x003087)
          .setTitle('📋 My Last 5 Complaints')
          .setDescription(rows)
          .setFooter({ text: 'Greggs Bot' })
          .setTimestamp()
        ],
        ephemeral: true,
      });
    }

    if (id === 'btn_genkey') {
      if (!isOwner) return interaction.reply({ content: '🚫 Owner only.', ephemeral: true });
      const key = generateKey();
      const expiresAt = Date.now() + KEY_DURATION_MS;
      db.insertKey(key, expiresAt);
      return interaction.reply({
        embeds: [new EmbedBuilder()
          .setColor(0x00AA55)
          .setTitle('🔑 Key Generated')
          .addFields(
            { name: '🗝️ Key', value: `\`\`\`${key}\`\`\`` },
            { name: '📅 Expires', value: formatDate(expiresAt), inline: true },
            { name: '⏳ Duration', value: '30 days', inline: true },
          )
          .setFooter({ text: 'Share this with your client' })
          .setTimestamp()
        ],
        ephemeral: true,
      });
    }

    if (id === 'btn_resetcd') {
      if (!isOwner) return interaction.reply({ content: '🚫 Owner only.', ephemeral: true });
      const modal = new ModalBuilder()
        .setCustomId('modal_resetcd')
        .setTitle('🔄 Reset Cooldown');
      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('userid_input')
            .setLabel('User ID to reset')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('123456789012345678')
            .setRequired(true)
        )
      );
      return interaction.showModal(modal);
    }

    if (id === 'btn_recent') {
      if (!isOwner) return interaction.reply({ content: '🚫 Owner only.', ephemeral: true });
      db.purgeExpired();
      const recent = db.getRecentEmails();
      const rows = recent.length
        ? recent.map(r =>
            `\`${r.email}\` — \`${r.product_label}\` — <@${r.user_id}> — ${formatDate(r.sent_at)}`
          ).join('\n')
        : 'No complaints fired yet.';
      return interaction.reply({
        embeds: [new EmbedBuilder()
          .setColor(0x003087)
          .setTitle('📨 Recent Complaint Emails')
          .setDescription(rows)
          .setFooter({ text: 'Greggs Bot' })
          .setTimestamp()
        ],
        ephemeral: true,
      });
    }
  }

  if (interaction.isModalSubmit()) {
    const id = interaction.customId;

    if (id === 'modal_redeem') {
      const key = interaction.fields.getTextInputValue('key_input').trim().toUpperCase();
      const entry = db.getKey(key);
      if (!entry) {
        return interaction.reply({
          embeds: [new EmbedBuilder()
            .setColor(0xFF0000)
            .setTitle('❌ Invalid Key')
            .setDescription("That key doesn't exist.")
          ],
          ephemeral: true,
        });
      }
      if (Date.now() > entry.expires_at) {
        db.deleteKey(key);
        return interaction.reply({
          embeds: [new EmbedBuilder()
            .setColor(0xFF0000)
            .setTitle('❌ Key Expired')
            .setDescription('That key has expired. Ask the owner for a new one.')
          ],
          ephemeral: true,
        });
      }
      if (entry.user_id && entry.user_id !== userId) {
        return interaction.reply({ content: '❌ Key already claimed by someone else.', ephemeral: true });
      }
      db.claimKey(key, userId);
      return interaction.reply({
        embeds: [new EmbedBuilder()
          .setColor(0x00AA55)
          .setTitle('✅ Key Redeemed!')
          .setDescription('Your key is active. Click **Send Complaint** to fire one.')
          .addFields(
            { name: '🗝️ Key', value: `\`${key}\``, inline: true },
            { name: '📅 Expires', value: formatDate(entry.expires_at), inline: true },
          )
          .setFooter({ text: 'Greggs Bot' })
          .setTimestamp()
        ],
        ephemeral: true,
      });
    }

    if (id === 'modal_complain') {
      const email = interaction.fields.getTextInputValue('email_input').trim();
      const productRaw = interaction.fields.getTextInputValue('product_input').trim().toLowerCase() || 'marg';
      const product = productRaw.startsWith('sau') ? 'sau' : 'marg';
      const productLabel = product === 'marg' ? 'Margherita Pizza' : 'Sausage Roll';

      if (!isOwner) db.setCooldown(userId);

      await interaction.reply({
        content: '🥐 cooking the Greggs form, give it a sec...',
        ephemeral: true,
      });

      try {
        const result = await fillGreggs(email, product);
        db.addHistory(userId, email, productLabel);

        const imgBuffer = Buffer.from(result.screenshot, 'base64');
        const attachment = new AttachmentBuilder(imgBuffer, { name: 'greggs-form.png' });
        const afterBuffer = Buffer.from(result.afterShot, 'base64');
        const afterAttachment = new AttachmentBuilder(afterBuffer, { name: 'greggs-after.png' });

        // log intercepted API calls
        if (result.intercepted && result.intercepted.length) {
          console.log('[API CALLS]', JSON.stringify(result.intercepted, null, 2));
        }

        await interaction.editReply({
          content: '',
          embeds: [new EmbedBuilder()
            .setColor(result.submitted ? 0x00AA55 : 0xFF8800)
            .setTitle('🥐 Greggs Complaint Filed')
            .addFields(
              { name: '👤 Name Used', value: `\`${result.name}\``, inline: true },
              { name: '🍕 Product', value: `\`${result.product}\``, inline: true },
              { name: '📧 Email', value: `\`${email}\``, inline: false },
              { name: '📋 Status', value: result.submitted
                  ? '✅ Complaint submitted successfully'
                  : '⚠️ Form filled — check greggs-after.png to see result',
                inline: false
              },
            )
            .setFooter({ text: 'Greggs Bot • absolute olliE' })
            .setTimestamp()
          ],
          files: [attachment, afterAttachment],
        });
      } catch (err) {
        console.error('[GreggBot error]', err);
        const reply = { content: `❌ bot error: \`${err.message}\`` };
        if (err.debugShot) {
          const buf = Buffer.from(err.debugShot, 'base64');
          reply.files = [new AttachmentBuilder(buf, { name: 'debug.png' })];
        }
        await interaction.editReply(reply);
      }
    }

    if (id === 'modal_resetcd') {
      const targetId = interaction.fields.getTextInputValue('userid_input').trim();
      db.resetCooldown(targetId);
      return interaction.reply({
        embeds: [new EmbedBuilder()
          .setColor(0x00AA55)
          .setTitle('🔄 Cooldown Reset')
          .setDescription(`Cooldown cleared for <@${targetId}>. They can fire immediately.`)
          .setFooter({ text: 'Greggs Bot' })
        ],
        ephemeral: true,
      });
    }
  }
});

client.login(process.env.DISCORD_TOKEN);
