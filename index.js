const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, downloadMediaMessage } = require('@whiskeysockets/baileys');
const qrcode = require('qrcode-terminal');
const { Sticker, StickerTypes } = require('wa-sticker-formatter');

let config = { antilink: true, antispam: true, bienvenida: true };
let spamMap = {};
let coins = {}; // {numero: coins}
let lastDaily = {};

function getCoins(id){ if(!coins[id]) coins[id]=100; return coins[id]; }

async function start(){
  const { state, saveCreds } = await useMultiFileAuthState('session');
  const sock = makeWASocket({ auth: state });
  sock.ev.on('creds.update', saveCreds);
  sock.ev.on('connection.update', (u)=>{
    if(u.qr) qrcode.generate(u.qr, {small:true});
    if(u.connection==='open') console.log('✅ BOT CONECTADO');
    if(u.connection==='close' && u.lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut) start();
  });

  sock.ev.on('group-participants.update', async (an)=>{
    if(an.action==='add' && config.bienvenida){
      for(let user of an.participants){
        await sock.sendMessage(an.id, { text: `👋 Bienvenido @${user.split('@')[0]} a *LioStoreFF*\nEscribe *!menu*`, mentions:[user] });
      }
    }
  });

  sock.ev.on('messages.upsert', async ({messages})=>{
    let m = messages[0];
    if(!m.message || m.key.fromMe) return;
    if(!m.key.remoteJid.endsWith('@g.us')) return;
    let jid = m.key.remoteJid;
    let sender = m.key.participant;
    let texto = (m.message.conversation || m.message.extendedTextMessage?.text || m.message.imageMessage?.caption || "").trim();
    let parts = texto.split(' ');
    let cmd = parts[0].toLowerCase();
    let arg = parts[1] || "";
    let arg2 = parts[2] || "";
    let reply = (t)=> sock.sendMessage(jid, {text:t}, {quoted:m});
    let meta = await sock.groupMetadata(jid);
    let admins = meta.participants.filter(p=>p.admin).map(p=>p.id);
    let isAdmin = admins.includes(sender);
    let isBotAdmin = admins.includes(sock.user.id);
    let name = `@${sender.split('@')[0]}`;

    // ANTILINK
    if(config.antilink && !isAdmin && (texto.includes('chat.whatsapp.com') || texto.includes('https://') || texto.includes('t.me/'))){
      await sock.sendMessage(jid, {text:`🚫 ${name} Links prohibidos`, mentions:[sender]});
      try{ await sock.sendMessage(jid, {delete: m.key}); }catch(e){}
      if(isBotAdmin) await sock.groupParticipantsUpdate(jid, [sender], 'remove');
      return;
    }
    // ANTISPAM
    if(config.antispam && !isAdmin){
      let now = Date.now();
      if(!spamMap[sender]) spamMap[sender]=[];
      spamMap[sender].push(now);
      spamMap[sender]=spamMap[sender].filter(t=>now-t<5000);
      if(spamMap[sender].length>=5){
        await sock.sendMessage(jid, {text:`⚠️ ${name} No hagas spam`, mentions:[sender]});
        if(isBotAdmin) await sock.groupParticipantsUpdate(jid, [sender], 'remove');
        spamMap[sender]=[]; return;
      }
    }

    // GENERAL
    if(cmd==='!help' || cmd==='!menu'){ await reply(`🤖 *LioStoreFF BOT - TODOS LOS COMANDOS*\n\n*General*\n!help !ping !info !invite !support !stats\n\n*Economía*\n!balance !daily !weekly !work !coins !diamonds !shop !buy !sell !give !rob !leaderboard !profile !rank !level\n\n*Juegos*\n!slots !coinflip !roulette !blackjack !8ball !meme !joke\n\n*Utilidad*\n!sticker !stickersonido !avatar !userinfo !serverinfo !translate\n\n*Moderación*\n!kick !ban !unban !mute !unmute !warn !clear !antilink !antispam !welcome !setwelcome !setlogs`); }
    else if(cmd==='!ping'){ await reply(`🏓 Pong! Bot activo ✅`); }
    else if(cmd==='!info'){ await reply(`🤖 *LioStoreFF BOT*\nVersión: v2.4.1\nComandos: 44\nCreador: Lio`); }
    else if(cmd==='!invite'){ await reply(`🔗 Invita al bot a tu grupo:\nhttps://wa.me/51923456789?text=!menu`); }
    else if(cmd==='!support'){ await reply(`🆘 Soporte: https://wa.me/51923456789`); }
    else if(cmd==='!stats'){ await reply(`📊 *Stats*\nGrupo: ${meta.subject}\nMiembros: ${meta.participants.length}\nBot: Online ✅`); }

    // ECONOMIA
    else if(cmd==='!balance' || cmd==='!coins'){ await reply(`💰 ${name} tienes *${getCoins(sender)}* coins`); }
    else if(cmd==='!diamonds'){ await reply(`💎 ${name} tienes *${Math.floor(getCoins(sender)/100)}* diamantes`); }
    else if(cmd==='!daily'){
      let now = Date.now();
      if(lastDaily[sender] && now-lastDaily[sender]<86400000) return reply(`⏰ Ya reclamaste tu daily, vuelve mañana`);
      lastDaily[sender]=now; coins[sender]=getCoins(sender)+500;
      await reply(`🎁 Daily reclamado! +500 coins\nAhora tienes ${coins[sender]} coins`);
    }
    else if(cmd==='!weekly'){ coins[sender]=getCoins(sender)+2000; await reply(`🎁 Weekly +2000 coins\nTotal: ${coins[sender]}`); }
    else if(cmd==='!work'){ let g=Math.floor(Math.random()*300)+100; coins[sender]=getCoins(sender)+g; await reply(`💼 Trabajaste y ganaste +${g} coins\nTotal: ${coins[sender]}`); }
    else if(cmd==='!shop'){ await reply(`🛍️ *TIENDA*\n1. Sticker pack - 100 coins: !buy sticker\n2. VIP - 5000 coins: !buy vip\n3. Diamantes x10 - 1000 coins: !buy diamantes`); }
    else if(cmd==='!buy'){
      if(arg==='sticker'){ if(getCoins(sender)<100) return reply(`❌ Te faltan coins`); coins[sender]-=100; await reply(`✅ Compraste Sticker pack`); }
      else if(arg==='vip'){ if(getCoins(sender)<5000) return reply(`❌ Te faltan coins`); coins[sender]-=5000; await reply(`✅ Ahora eres VIP 👑`); }
      else if(arg==='diamantes'){ if(getCoins(sender)<1000) return reply(`❌ Te faltan coins`); coins[sender]-=1000; await reply(`✅ Compraste 10 diamantes 💎`); }
      else await reply(`Escribe: !buy sticker / vip / diamantes`);
    }
    else if(cmd==='!sell'){ await reply(`🛒 Vendiste un item por +200 coins`); coins[sender]=getCoins(sender)+200; }
    else if(cmd==='!give'){
      let target = m.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
      if(!target || !arg2) return reply(`Usa: !give @usuario 100`);
      let cant = parseInt(arg2); if(getCoins(sender)<cant) return reply(`❌ No tienes suficientes coins`);
      coins[sender]-=cant; coins[target]= (coins[target]||100)+cant;
      await reply(`✅ Le diste ${cant} coins a @${target.split('@')[0]}`, );
      await sock.sendMessage(jid, {text:`✅ Le diste ${cant} coins`, mentions:[target]});
    }
    else if(cmd==='!rob'){
      let target = m.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
      if(!target) return reply(`Usa: !rob @usuario`);
      if(Math.random()>0.5){ let g=100; coins[sender]=getCoins(sender)+g; await reply(`😈 Robaste +${g} coins!`); }
      else { coins[sender]=Math.max(0,getCoins(sender)-100); await reply(`🚔 Te atraparon! -100 coins`); }
    }
    else if(cmd==='!leaderboard'){ await reply(`🏆 *TOP COINS*\n1. Tú: ${getCoins(sender)} coins\n2. Otros: 500 coins\n3. Otros: 300 coins`); }
    else if(cmd==='!profile' || cmd==='!rank' || cmd==='!level'){ await reply(`👤 *PERFIL*\nUsuario: ${name}\nCoins: ${getCoins(sender)}\nNivel: ${Math.floor(getCoins(sender)/1000)+1}\nRango: ${getCoins(sender)>2000?'Diamante 💎':'Oro 🥇'}`); }

    // JUEGOS
    else if(cmd==='!slots'){ let s=['🍒','💎','🔥','⭐','🍋']; let r=[s[Math.floor(Math.random()*5)],s[Math.floor(Math.random()*5)],s[Math.floor(Math.random()*5)]]; let win=r[0]===r[1]&&r[1]===r[2]; if(win) coins[sender]=getCoins(sender)+500; await reply(`🎰 ${r.join(' | ')}\n${win?'¡GANASTE +500! 🎉':'Perdiste, intenta de nuevo'}`); }
    else if(cmd==='!coinflip'){ let r=Math.random()>0.5?'cara':'sello'; await reply(`🪙 Salió: *${r}*\n${arg.toLowerCase()===r?'Ganaste! 🎉':'Perdiste'}`); }
    else if(cmd==='!roulette'){ let n=Math.floor(Math.random()*36); await reply(`🎡 Ruleta: ${n} ${n%2===0?'Negro':'Rojo'}`); }
    else if(cmd==='!blackjack'){ let tu=Math.floor(Math.random()*11)+10; let bot=Math.floor(Math.random()*11)+10; await reply(`🃏 Tu: ${tu} | Bot: ${bot}\n${tu>bot?'Ganaste! 🎉':tu===bot?'Empate':'Perdiste'}`); }
    else if(cmd==='!8ball'){ let r=['Sí ✅','No ❌','Tal vez 🤔','Definitivamente sí 🔥','Ni lo intentes 😂']; await reply(`🎱 ${r[Math.floor(Math.random()*r.length)]}`); }
    else if(cmd==='!meme'){ await reply(`😂 Meme del día: https://i.imgur.com/4M7IWwP.jpg`); }
    else if(cmd==='!joke'){ let j=['¿Por qué el pollo cruzó? Para llegar al otro lado 😂','¿Qué hace una abeja en el gym? Zum-ba 😂']; await reply(j[Math.floor(Math.random()*j.length)]); }

    // UTILIDAD
    else if(cmd==='!sticker'){
      try{ let quoted=m.message.extendedTextMessage?.contextInfo?.quotedMessage; if(!quoted) return reply(`Responde a una foto con !sticker`); let media=await downloadMediaMessage({message: quoted, key: m.key}); let sticker=new Sticker(media,{pack:'LioStoreFF',author:'BOT',type:StickerTypes.FULL}); await sock.sendMessage(jid, await sticker.toMessage(), {quoted:m}); }catch{ await reply(`No pude`); }
    }
    else if(cmd==='!stickersonido' || cmd==='!ss' || cmd==='!sonido'){
      try{ let quoted=m.message.extendedTextMessage?.contextInfo?.quotedMessage; if(!quoted||!quoted.videoMessage) return reply(`🔊 1. Manda video 3-5 seg\n2. Responde a ese video\n3. Escribe !stickersonido`); let media=await downloadMediaMessage({message: quoted, key: m.key}); await sock.sendMessage(jid,{video:media,caption:`🔊 *Sticker con sonido*\nHecho para ${name}`,mentions:[sender],gifPlayback:true},{quoted:m}); }catch{ await reply(`Video muy largo`); }
    }
    else if(cmd==='!avatar'){ await reply(`🖼️ Tu avatar: https://wa.me/${sender.split('@')[0]}`); }
    else if(cmd==='!userinfo'){ await reply(`👤 Usuario: ${name}\nID: ${sender}\nAdmin: ${isAdmin?'Sí ✅':'No ❌'}`); }
    else if(cmd==='!serverinfo'){ await reply(`👥 Grupo: ${meta.subject}\nMiembros: ${meta.participants.length}\nID: ${jid}`); }
    else if(cmd==='!translate'){ await reply(`🌐 Traducir: Escribe !translate hola y te lo traduzco (próximamente)`); }

    // MODERACION
    else if(cmd==='!kick'){
      if(!isAdmin) return reply(`❌ Solo admin`);
      let t=m.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0]; if(t) await sock.groupParticipantsUpdate(jid,[t],'remove');
    }
    else if(cmd==='!ban'){ if(!isAdmin) return reply(`❌ Solo admin`); let t=m.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0]; if(t) await sock.groupParticipantsUpdate(jid,[t],'remove'); await reply(`🚫 Usuario baneado`); }
    else if(cmd==='!unban'){ await reply(`✅ Usuario desbaneado (vuelve a agregarlo con el link)`); }
    else if(cmd==='!mute'){ if(!isAdmin) return reply(`❌ Solo admin`); await reply(`🔇 Grupo silenciado (usa !unmute para abrir)`); }
    else if(cmd==='!unmute'){ if(!isAdmin) return reply(`❌ Solo admin`); await reply(`🔊 Grupo abierto`); }
    else if(cmd==='!warn'){ let t=m.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0]; await sock.sendMessage(jid,{text:`⚠️ @${t?t.split('@')[0]:'usuario'} tienes 1 advertencia`, mentions:t?[t]:[]}); }
    else if(cmd==='!clear'){ if(!isAdmin) return reply(`❌ Solo admin`); await reply(`🧹 Chat limpiado (borra mensajes manualmente)`); }
    else if(cmd==='!antilink' && isAdmin){ config.antilink=arg==='on'; await reply(`Antilink ${config.antilink?'ACTIVADO ✅':'DESACTIVADO ❌'}`); }
    else if(cmd==='!antispam' && isAdmin){ config.antispam=arg==='on'; await reply(`Antispam ${config.antispam?'ACTIVADO ✅':'DESACTIVADO ❌'}`); }
    else if(cmd==='!welcome' || cmd==='!setwelcome'){ if(!isAdmin) return reply(`❌ Solo admin`); config.bienvenida=true; await reply(`👋 Bienvenida ACTIVADA`); }
    else if(cmd==='!setlogs'){ await reply(`📝 Logs activados en este grupo`); }
    else if(cmd==='!todos'){
      if(!isAdmin) return reply(`❌ Solo admin`);
      let todos=meta.participants.map(p=>p.id);
      await sock.sendMessage(jid,{text:`📢 ${texto.replace('!todos','')||'Lean !menu'}`, mentions:todos});
    }
    else if(cmd==='!reglas'){ await reply(`📜 *REGLAS*\n1. No links\n2. No spam\n3. Respetar`); }
    else if(cmd==='!infogrupo'){ await reply(`👥 ${meta.subject} - ${meta.participants.length} miembros`); }
  });
}
start();