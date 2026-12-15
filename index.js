const fs = require('fs');
const path = require('path');
const { Client, GatewayIntentBits, EmbedBuilder } = require('discord.js');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildVoiceStates,
  ],
});

const TOKEN = process.env.TOKEN;

// ====== إعدادات القنوات والصور والرانك ======
const WELCOME_CHANNEL_ID = '1582301615866777732';
const RULES_CHANNEL_ID = '1582301150139645982';
const RANK_CHANNEL_ID = '1582339468109680853';
const COMMANDS_CHANNEL_ID = '1582301429580693595';

// ربط كل مستوى بآيدي الرتبة الخاصة فيه
const LEVEL_ROLES = {
  1: '1582339863951319120',
  5: '1582339925062328330',
  10: '1582339972550238268',
  15: '1582339993077031012',
  20: '1582340018431860778',
  25: '1582340038279041074',
  30: '1582340060244873326',
  35: '1582340097523847309',
  40: '1582340123788451881',
};

const XP_PER_MESSAGE = 15;
const VOICE_XP_PER_MINUTE = 10;
const COOLDOWN_MS = 30 * 1000; // 30 ثانية بين كل كسب نقاط كتابية
const DATA_FILE = path.join(__dirname, 'levels.json');
const cooldowns = new Map();
const voiceSessions = new Map(); // key: `${guildId}:${userId}` -> { guildId, userId, joinedAt, channelId }

function loadLevels() {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      fs.writeFileSync(DATA_FILE, JSON.stringify({}, null, 2));
    }
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch {
    return {};
  }
}

function saveLevels(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

function ensureUserRecord(levelsData, guildId, userId) {
  levelsData[guildId] ??= {};
  levelsData[guildId][userId] ??= {
    xp: 0,
    textXp: 0,
    voiceXp: 0,
    level: 1,
  };
  const record = levelsData[guildId][userId];
  record.textXp ??= record.xp || 0;
  record.voiceXp ??= 0;
  record.xp = record.textXp + record.voiceXp;
  record.level ??= getLevelFromXp(record.xp);
  return record;
}

// تدرج معقول: سهل حتى لفل 10، ثم أصعب تدريجياً دون تعجيز
function getXpForLevel(level) {
  if (level <= 1) return 0;
  if (level <= 10) {
    return (level - 1) * 120;
  }
  const baseAtTen = 9 * 120; // 1080 XP
  const extraLevels = level - 10;
  return baseAtTen + extraLevels * 120 + (extraLevels * (extraLevels + 1) * 25) / 2;
}

function getLevelFromXp(xp) {
  let level = 1;
  while (getXpForLevel(level + 1) <= xp) {
    level++;
  }
  return level;
}

async function assignMilestoneRoles(member, newLevel) {
  const milestonesToCheck = [1];
  for (let lvl = 5; lvl <= newLevel; lvl += 5) {
    milestonesToCheck.push(lvl);
  }

  for (const lvl of milestonesToCheck) {
    if (lvl > newLevel) continue;
    const roleId = LEVEL_ROLES[lvl];
    if (!roleId) continue;

    const role = member.guild.roles.cache.get(roleId);
    if (!role) continue;

    if (!member.roles.cache.has(role.id)) {
      try {
        await member.roles.add(role);
      } catch (err) {
        console.error(`فشل إعطاء رتبة المستوى ${lvl}:`, err);
      }
    }
  }
}

async function handleLevelUpNotifications(guild, user, member, oldLevel, newLevel) {
  if (newLevel <= oldLevel) return;

  if (member) {
    await assignMilestoneRoles(member, newLevel);
  }

  const targetChannel = RANK_CHANNEL_ID
    ? guild.channels.cache.get(RANK_CHANNEL_ID)
    : null;

  if (targetChannel && targetChannel.isTextBased()) {
    const milestoneNote = newLevel === 1 || newLevel % 5 === 0 ? ' وحصلت على رتبة جديدة!' : '';
    await targetChannel.send(
      `🎉 ${user}، زدت لفل ووصلت إلى **المستوى ${newLevel}**${milestoneNote}`
    );
  }
}

function flushVoiceSessionXp(key, now = Date.now()) {
  const session = voiceSessions.get(key);
  if (!session) return;

  const elapsedMinutes = Math.floor((now - session.joinedAt) / 60000);
  if (elapsedMinutes <= 0) return;

  session.joinedAt += elapsedMinutes * 60000;
  const gainedVoiceXp = elapsedMinutes * VOICE_XP_PER_MINUTE;

  const levelsData = loadLevels();
  const record = ensureUserRecord(levelsData, session.guildId, session.userId);
  const oldLevel = record.level;

  record.voiceXp += gainedVoiceXp;
  record.xp = record.textXp + record.voiceXp;
  const newLevel = getLevelFromXp(record.xp);
  record.level = newLevel;

  saveLevels(levelsData);

  if (newLevel > oldLevel) {
    const guild = client.guilds.cache.get(session.guildId);
    if (guild) {
      const member = guild.members.cache.get(session.userId);
      const user = member?.user;
      if (user) {
        handleLevelUpNotifications(guild, user, member, oldLevel, newLevel).catch((err) =>
          console.error('خطأ في إشعار لفل الصوت:', err)
        );
      }
    }
  }
}

function buildTopEmbed(guild, guildLevels) {
  const entries = Object.entries(guildLevels || {}).map(([userId, info]) => {
    const textXp = info.textXp ?? info.xp ?? 0;
    const voiceXp = info.voiceXp ?? 0;
    return {
      userId,
      textXp,
      voiceXp,
      totalXp: info.xp ?? textXp + voiceXp,
    };
  });

  const topText = [...entries]
    .sort((a, b) => b.textXp - a.textXp)
    .slice(0, 5);

  const topVoice = [...entries]
    .sort((a, b) => b.voiceXp - a.voiceXp)
    .slice(0, 5);

  const textLines =
    topText.length > 0
      ? topText
          .map((item, idx) => `**#${idx + 1} |** <@${item.userId}> — **${item.textXp} XP**`)
          .join('\n')
      : 'لا يوجد تفاعل كتابي بعد.';

  const voiceLines =
    topVoice.length > 0
      ? topVoice
          .map((item, idx) => `**#${idx + 1} |** <@${item.userId}> — **${item.voiceXp} XP**`)
          .join('\n')
      : 'لا يوجد تفاعل صوتي بعد.';

  return new EmbedBuilder()
    .setColor('#9b00ff')
    .setTitle('📋 لائحة متصدرين نقاط السيرفر')
    .addFields(
      {
        name: '💬 أعلى 5 كتابياً',
        value: textLines,
        inline: true,
      },
      {
        name: '🎙️ أعلى 5 صوتياً',
        value: voiceLines,
        inline: true,
      }
    )
    .setFooter({ text: guild.name })
    .setTimestamp();
}

function isAllowedInCommandsChannel(message) {
  if (!COMMANDS_CHANNEL_ID) {
    return true;
  }
  return message.channel.id === COMMANDS_CHANNEL_ID;
}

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
    .setColor('#c88a4b')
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

  setInterval(() => {
    const now = Date.now();
    for (const key of voiceSessions.keys()) {
      flushVoiceSessionXp(key, now);
    }
  }, 60 * 1000);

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

client.on('voiceStateUpdate', (oldState, newState) => {
  const member = newState.member || oldState.member;
  if (!member || member.user.bot) return;

  const guildId = member.guild.id;
  const userId = member.id;
  const key = `${guildId}:${userId}`;
  const now = Date.now();

  const wasEligible = Boolean(oldState.channelId) && !oldState.selfMute && !oldState.selfDeaf;
  const isEligible = Boolean(newState.channelId) && !newState.selfMute && !newState.selfDeaf;

  if (wasEligible && !isEligible) {
    flushVoiceSessionXp(key, now);
    voiceSessions.delete(key);
  } else if (!wasEligible && isEligible) {
    voiceSessions.set(key, {
      guildId,
      userId,
      channelId: newState.channelId,
      joinedAt: now,
    });
  } else if (wasEligible && isEligible && oldState.channelId !== newState.channelId) {
    flushVoiceSessionXp(key, now);
    voiceSessions.set(key, {
      guildId,
      userId,
      channelId: newState.channelId,
      joinedAt: now,
    });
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
  if (message.author.bot || !message.guild) return;

  const content = message.content.trim().toLowerCase();

  if (content === '!ping') {
    await message.reply('شغال 100% يا وحش! ⚡');
    return;
  }

  if (content === '!hi') {
    await message.reply(`أهلاً ${message.author.username} 👋`);
    return;
  }

  if (content === '!rules') {
    await message.channel.send({ embeds: [buildRulesEmbed()] });
    return;
  }

  const levelsData = loadLevels();
  const guildId = message.guild.id;
  const userId = message.author.id;
  const userInfo = ensureUserRecord(levelsData, guildId, userId);

  if (content === '!rank') {
    if (!isAllowedInCommandsChannel(message)) return;
    const nextLevelXp = getXpForLevel(userInfo.level + 1);
    await message.reply(
      `المستوى: **${userInfo.level}** | الإجمالي: **${userInfo.xp} / ${nextLevelXp} XP** (كتابة: ${userInfo.textXp} | صوت: ${userInfo.voiceXp})`
    );
    return;
  }

  if (content === '!top') {
    if (!isAllowedInCommandsChannel(message)) return;
    await message.channel.send({ embeds: [buildTopEmbed(message.guild, levelsData[guildId])] });
    return;
  }

  const cooldownKey = `${guildId}:${userId}`;
  const now = Date.now();
  const lastGain = cooldowns.get(cooldownKey) || 0;

  if (now - lastGain >= COOLDOWN_MS) {
    cooldowns.set(cooldownKey, now);

    const oldLevel = userInfo.level;
    userInfo.textXp += XP_PER_MESSAGE;
    userInfo.xp = userInfo.textXp + userInfo.voiceXp;
    const newLevel = getLevelFromXp(userInfo.xp);
    userInfo.level = newLevel;

    saveLevels(levelsData);

    if (newLevel > oldLevel) {
      await handleLevelUpNotifications(message.guild, message.author, message.member, oldLevel, newLevel);
    }
  }
});

client.login(TOKEN);
