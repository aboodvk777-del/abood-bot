const { Client, GatewayIntentBits, EmbedBuilder } = require('discord.js');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
  ],
});

const TOKEN = process.env.TOKEN;

// ====== إعدادات القنوات والصور ======
const WELCOME_CHANNEL_ID = '1582301615866777732';
const RULES_CHANNEL_ID = '1582301150139645982';

const THUMBNAIL_URL = '';
const BANNER_URL = 'https://i.imgur.com/0J2KZkQ.gif';

const RULES_FIELDS = [
  {
    name: '1 • الاحترام والتعامل',
    value: 'الكلام باحترام أساس وجودك هنا.\nأي إساءة أو تقليل أو استفزاز لأي شخص غير مقبول.',
  },
  {
    name: '2 • الخصوصية خط أحمر',
    value: 'ممنوع نشر صور أو معلومات أو محادثات خاصة لأي عضو.\nالخصوصية للجميع بدون استثناء.',
  },
  {
    name: '3 • المواضيع الحساسة',
    value: 'الدين والمعتقدات والآراء الشخصية ليست محل سخرية أو نقاش هجومي.\nأي تجاوز يُحسب مخالفة.',
  },
  {
    name: '4 • الإزعاج والتكرار',
    value: 'تكرار الرسائل أو الإزعاج أو التخريب ممنوع.\nالنظام موجود لراحة الأعضاء.',
  },
  {
    name: '5 • الرسائل الخاصة',
    value: 'ممنوع الإزعاج في الخاص أو الضغط على الأعضاء.\nأي تصرّف غير لائق يُحاسب عليه.',
  },
  {
    name: '6 • العقوبات',
    value: 'الالتزام بالقوانين مسؤولية الجميع.\nأي مخالفة متعمدة قد تؤدي إلى إسكات مؤقت أو إجراء مباشر.',
  },
  {
    name: '7 • الحظر النهائي',
    value: 'المخالفات الكبيرة أو المتكررة قد تؤدي إلى حظر دائم بدون إنذار.',
  },
];

const RULES_CLOSING = 'وجودك معنا يعني التزامك بهذه القوانين.\nاستمتع، تفاعل، وخلي الجو لطيف للجميع.';

function buildRulesEmbed() {
  const embed = new EmbedBuilder()
    .setColor('#e6b88a')
    .setTitle('قوانين السيرفر - اقرأها قبل التفاعل')
    .addFields(...RULES_FIELDS, {
      name: '\u200b',
      value: RULES_CLOSING,
    });

  if (THUMBNAIL_URL) embed.setThumbnail(THUMBNAIL_URL);
  if (BANNER_URL) embed.setImage(BANNER_URL);

  return embed;
}

client.once('clientReady', async () => {
  console.log(`Logged in as ${client.user.tag}!`);

  if (RULES_CHANNEL_ID) {
    try {
      const channel = await client.channels.fetch(RULES_CHANNEL_ID);
      if (channel && channel.isTextBased()) {
        const messages = await channel.messages.fetch({ limit: 5 });
        if (messages.size === 0) {
          await channel.send({ embeds: [buildRulesEmbed()] });
        }
      }
    } catch (err) {
      console.error('خطأ في إرسال القوانين تلقائياً:', err);
    }
  }
});

client.on('guildMemberAdd', async (member) => {
  const channel = member.guild.channels.cache.get(WELCOME_CHANNEL_ID);
  if (!channel) return;

  const welcomeEmbed = new EmbedBuilder()
    .setColor('#9b59b6')
    .setTitle('مرحباً بك في السيرفر')
    .setDescription(
      `أهلاً بك يا ${member} في **${member.guild.name}**\n` +
      `اقرأ القوانين في روم القوانين وابدأ الدردشة مع الشباب.`
    )
    .setThumbnail(member.user.displayAvatarURL({ size: 256 }))
    .addFields(
      { name: 'العضو رقم', value: `${member.guild.memberCount}`, inline: true },
      { name: 'الحساب', value: `${member.user.tag}`, inline: true }
    )
    .setFooter({ text: member.guild.name })
    .setTimestamp();

  await channel.send({
    content: `منور السيرفر ${member}`,
    embeds: [welcomeEmbed],
  });
});

client.on('messageCreate', async (message) => {
  if (message.author.bot) return;

  if (message.content === '!ping') {
    await message.reply('شغال 100% يا وحش! ⚡');
  } else if (message.content === '!hi') {
    await message.reply(`أهلاً ${message.author.username} 👋`);
  } else if (message.content === '!rules') {
    await message.channel.send({ embeds: [buildRulesEmbed()] });
  }
});

client.login(TOKEN);
