
const handler = async (sock, m, { chat }) => {
  const reaccion = async (emoji) => {
    await sock.sendMessage(chat, {
      react: {
        text: emoji,
        key: m.key
      }
    }).catch(() => {})
  }

  try {
    if (!chat.endsWith('@g.us')) {
      await reaccion('❌')
      return sock.sendMessage(chat, {
        text: '*𝘌𝘴𝘵𝘦 𝘤𝘰𝘮𝘢𝘯𝘥𝘰 𝘴𝘰𝘭𝘰 𝘧𝘶𝘯𝘤𝘪𝘰𝘯𝘢 𝘦𝘯 𝘨𝘳𝘶𝘱𝘰𝘴.*'
      }, { quoted: m })
    }

    const metadata = await sock.groupMetadata(chat)
    const participantes = metadata.participants || []

    const limpiarJid = jid => jid?.split(':')[0]

    const buscarParticipante = (jid) => {
      const limpio = limpiarJid(jid)

      return participantes.find(p =>
        limpiarJid(p.id) === limpio ||
        limpiarJid(p.jid) === limpio ||
        limpiarJid(p.lid) === limpio
      )
    }

    const sender = m.key.participant || m.key.remoteJid
    const actor = buscarParticipante(sender)

    if (!actor?.admin) {
      await reaccion('❌')
      return sock.sendMessage(chat, {
        text: '*𝘚𝘰𝘭𝘰 𝘭𝘰𝘴 𝘢𝘥𝘮𝘪𝘯𝘪𝘴𝘵𝘳𝘢𝘥𝘰𝘳𝘦𝘴 𝘱𝘶𝘦𝘥𝘦𝘯 𝘶𝘴𝘢𝘳 𝘦𝘴𝘵𝘦 𝘤𝘰𝘮𝘢𝘯𝘥𝘰.*'
      }, { quoted: m })
    }

    const botIds = [
  sock.user?.id,
  sock.user?.lid
].filter(Boolean)

const bot = participantes.find(p => {
  const ids = [
    p.id,
    p.jid,
    p.lid
  ].filter(Boolean)

  return ids.some(id =>
    botIds.some(botId =>
      limpiarJid(id) === limpiarJid(botId)
    )
  )
})

if (!bot?.admin) {
      await reaccion('❌')
      return sock.sendMessage(chat, {
        text: '*𝘕𝘦𝘤𝘦𝘴𝘪𝘵𝘰 𝘴𝘦𝘳 𝘢𝘥𝘮𝘪𝘯 𝘱𝘢𝘳𝘢 𝘳𝘦𝘢𝘭𝘪𝘻𝘢𝘳 𝘦𝘴𝘵𝘢 𝘢𝘤𝘤𝘪𝘰́𝘯.*'
      }, { quoted: m })
    }

    const contexto = m.message?.extendedTextMessage?.contextInfo ||
      m.message?.imageMessage?.contextInfo ||
      m.message?.videoMessage?.contextInfo ||
      m.message?.documentMessage?.contextInfo

    const objetivos = new Set()

    for (const jid of contexto?.mentionedJid || []) {
      const participante = buscarParticipante(jid)
      if (participante) objetivos.add(participante.id)
    }

    if (contexto?.participant) {
      const participante = buscarParticipante(contexto.participant)
      if (participante) objetivos.add(participante.id)
    }

    if (!objetivos.size) {
      await reaccion('❌')
      return sock.sendMessage(chat, {
        text: '*𝘔𝘦𝘯𝘤𝘪𝘰𝘯𝘢 𝘢 𝘶𝘯 𝘶𝘴𝘶𝘢𝘳𝘪𝘰 𝘰 𝘳𝘦𝘴𝘱𝘰𝘯𝘥𝘦 𝘢 𝘴𝘶 𝘮𝘦𝘯𝘴𝘢𝘫𝘦.*'
      }, { quoted: m })
    }

    const accion = handler.command.includes('promote')
      ? 'promote'
      : 'demote'

    const procesados = []
    const fallidos = []

    await reaccion('⏳')

    for (const jid of objetivos) {
      const participante = buscarParticipante(jid)

      if (!participante) {
        fallidos.push(jid)
        continue
      }

      if (accion === 'promote' && participante.admin) {
        fallidos.push(jid)
        continue
      }

      if (accion === 'demote' && !participante.admin) {
        fallidos.push(jid)
        continue
      }

      try {
        await sock.groupParticipantsUpdate(chat, [jid], accion)
        procesados.push(jid)
      } catch {
        fallidos.push(jid)
      }
    }

    if (procesados.length) {
      const esUno = procesados.length === 1
      const verbo = accion === 'promote' ? '𝘢𝘩𝘰𝘳𝘢 𝘦𝘴 𝘢𝘥𝘮𝘪𝘯𝘪𝘴𝘵𝘳𝘢𝘥𝘰𝘳' : '𝘺𝘢 𝘯𝘰 𝘦𝘴 𝘢𝘥𝘮𝘪𝘯𝘪𝘴𝘵𝘳𝘢𝘥𝘰𝘳'

      const texto = esUno
        ? `@${procesados[0].split('@')[0]} ${verbo}.`
        : `${accion === 'promote' ? '𝘚𝘦 𝘢𝘴𝘪𝘨𝘯𝘰́ 𝘤𝘰𝘮𝘰 𝘢𝘥𝘮𝘪𝘯𝘪𝘴𝘵𝘳𝘢𝘥𝘰𝘳𝘦𝘴 𝘢:' : '𝘚𝘦 𝘳𝘦𝘵𝘪𝘳𝘰́ 𝘦𝘭 𝘢𝘥𝘮𝘪𝘯 𝘢:'}\n\n${procesados.map((jid, i) => `${i + 1}. @${jid.split('@')[0]}`).join('\n')}`

      await sock.sendMessage(chat, {
        text: `*${texto}*`,
        mentions: procesados
      }, { quoted: m })
    }

    if (fallidos.length) {
      await sock.sendMessage(chat, {
        text: `*𝘕𝘰 𝘴𝘦 𝘱𝘶𝘥𝘰 𝘱𝘳𝘰𝘤𝘦𝘴𝘢𝘳 𝘢:*\n${fallidos.map((jid, i) => `${i + 1}. @${jid.split('@')[0]}`).join('\n')}`,
        mentions: fallidos
      }, { quoted: m })
    }

    await reaccion(procesados.length ? '✅' : '❌')

  } catch (error) {
    console.error('[PROMOTE/DEMOTE]', error)
    await reaccion('❌')
    await sock.sendMessage(chat, {
      text: '*𝘖𝘤𝘶𝘳𝘳𝘪𝘰́ 𝘶𝘯 𝘦𝘳𝘳𝘰𝘳 𝘢𝘭 𝘮𝘰𝘥𝘪𝘧𝘪𝘤𝘢𝘳 𝘭𝘰𝘴 𝘱𝘦𝘳𝘮𝘪𝘴𝘰𝘴.*'
    }, { quoted: m })
  }
}

handler.command = ['promote', 'demote']
handler.help = ['promote', 'demote']
handler.tags = ['grupo']
handler.menu = true
handler.group = true
handler.admin = true

export default handler
