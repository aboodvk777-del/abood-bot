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

// ====== إعدادات القنوات والرسائل ======
const WELCOME_CHANNEL_ID = '1582301615866777732';
const RULES_CHANNEL_ID = '1582301150139645982';

// حط روابط الصور هنا إذا حاب تضيفها (أو اتركها فاضية '')
const THUMBNAIL_URL = '';
const BANNER_URL = '';

const RULES_TEXT = [
  '**1. الاحترام والتعامل**\nالكلام باحترام أساس وجودك هنا.\nأي إساءة، تقليل، أو استفزاز لأي شخص غير مقبول.',
  '**2. الخصوصية خط أحمر**\nممنوع نشر صور، معلومات، أو محادثات خاصة لأي عضو.\nالخصوصية للجميع بدون استثناء.',
  '**3. المواضيع الحساسة**\nالدين، المعتقدات، والآراء الشخصية ليست محل سخرية أو نقاش هجومي.\nأي تجاوز يُحسب مخالفة.',
  '**4. الإزعاج (Spam)**\nتكرار الرسائل، الإزعاج، أو التخريب ممنوع.\nالنظام موجود لراحة الأعضاء.',
  '**5. الرسائل الخاصة**\nممنوع الإزعاج في الخاص أو الضغط على الأعضاء.\nأي تصرّف غير لائق يُحاسب عليه.',
  '**6. العقوبات**\nالالتزام بالقوانين مسؤولية الجميع.\nأي مخالفة متعمدة قد تؤدي إلى Timeout أو إجراء مباشر.',
  '**7. الحظر النهائي**\nالمخالفات الكبيرة أو المتكررة قد تؤدي إلى Ban دائم بدون إنذار.',
  'وجودك معنا يعني التزامك بهذه القوانين.\nاستمتع، تفاعل، وخلي الجو لطيف للجميع.',
].join('\n\n');

function buildRulesEmbed(guildName) {
  const embed = new EmbedBuilder()
    .setColor('#ff0000')
    .setTitle('قوانين السيرفر - اقرأها قبل التفاعل')
    .setDescription(RULES_TEXT)
    .setFooter({ text: guildName })
    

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
          await channel.send({ embeds: [buildRulesEmbed(channel.guild.name)] });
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
    await message.channel.send({ embeds: [buildRulesEmbed(message.guild.name)] });
  }
});

client.login(TOKEN);
