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

const RULES_TEXT = [
  '**1.** الاحترام المتبادل بين الجميع، وممنوع الإساءة أو التنمر أو الاستفزاز.',
  '**2.** ممنوع السبام أو تكرار الرسائل أو إرسال روابط مشبوهة أو إعلانات بدون إذن.',
  '**3.** الالتزام بمحتوى كل روم (الدردشة في الشات، المقاطع والصور في الرومات المخصصة).',
  '**4.** ممنوع إزعاج الآخرين في الرومات الصوتية أو استخدام برامج تشويش الصوت.',
  '**5.** الالتزام بتعليمات الإدارة، وأي مخالفة تعرضك للإجراء المناسب حسب شدتها.',
].join('\n\n');

function buildRulesEmbed(guildName) {
  return new EmbedBuilder()
    .setColor('#9b59b6')
    .setTitle(`قوانين سيرفر ${guildName}`)
    .setDescription(RULES_TEXT)
    .setFooter({ text: 'الالتزام بالقوانين يحافظ على جو السيرفر للجميع' })
    .setTimestamp();
}

client.once('clientReady', async () => {
  console.log(`Logged in as ${client.user.tag}!`);

  // يرسل القوانين تلقائياً في روم القوانين إذا كانت الروم فارغة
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
