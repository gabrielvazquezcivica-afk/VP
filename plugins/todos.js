
function limpiarJid(jid = '') {
    return String(jid)
        .replace(/:\d+@/, '@')
        .trim()
}

function obtenerIds(...valores) {
    return valores
        .flat()
        .filter(Boolean)
        .map(limpiarJid)
}

function obtenerBandera(numero = '') {
    const n = String(numero).replace(/\D/g, '')

    const prefijos = [
        ['593', '🇪🇨'], ['598', '🇺🇾'], ['595', '🇵🇾'],
        ['591', '🇧🇴'], ['509', '🇭🇹'], ['507', '🇵🇦'],
        ['506', '🇨🇷'], ['505', '🇳🇮'], ['504', '🇭🇳'],
        ['503', '🇸🇻'], ['502', '🇬🇹'], ['971', '🇦🇪'],
        ['351', '🇵🇹'], ['353', '🇮🇪'], ['358', '🇫🇮'],
        ['420', '🇨🇿'], ['421', '🇸🇰'], ['380', '🇺🇦'],
        ['966', '🇸🇦'], ['962', '🇯🇴'], ['972', '🇮🇱'],
        ['880', '🇧🇩'], ['977', '🇳🇵'], ['886', '🇹🇼'],
        ['852', '🇭🇰'], ['853', '🇲🇴'], ['855', '🇰🇭'],
        ['856', '🇱🇦'], ['254', '🇰🇪'], ['234', '🇳🇬'],
        ['233', '🇬🇭'], ['212', '🇲🇦'], ['213', '🇩🇿'],
        ['216', '🇹🇳'], ['20', '🇪🇬'], ['27', '🇿🇦'],
        ['52', '🇲🇽'], ['57', '🇨🇴'], ['58', '🇻🇪'],
        ['54', '🇦🇷'], ['56', '🇨🇱'], ['51', '🇵🇪'],
        ['55', '🇧🇷'], ['53', '🇨🇺'], ['1', '🇺🇸'],
        ['44', '🇬🇧'], ['49', '🇩🇪'], ['33', '🇫🇷'],
        ['34', '🇪🇸'], ['39', '🇮🇹'], ['31', '🇳🇱'],
        ['32', '🇧🇪'], ['41', '🇨🇭'], ['43', '🇦🇹'],
        ['45', '🇩🇰'], ['46', '🇸🇪'], ['47', '🇳🇴'],
        ['48', '🇵🇱'], ['30', '🇬🇷'], ['61', '🇦🇺'],
        ['64', '🇳🇿'], ['81', '🇯🇵'], ['82', '🇰🇷'],
        ['86', '🇨🇳'], ['91', '🇮🇳'], ['62', '🇮🇩'],
        ['63', '🇵🇭'], ['66', '🇹🇭'], ['60', '🇲🇾'],
        ['65', '🇸🇬'], ['84', '🇻🇳'], ['90', '🇹🇷'],
        ['7', '🇷🇺']
    ]

    const encontrado = prefijos
        .sort((a, b) => b[0].length - a[0].length)
        .find(([prefijo]) => n.startsWith(prefijo))

    return encontrado?.[1] || '🌐'
}

const handler = async (sock, m, { chat }) => {
    chat = chat || m.key.remoteJid

    const enviar = (contenido, opciones = {}) =>
        sock.sendMessage(chat, contenido, {
            ...opciones,
            quoted: m
        })

    if (!chat?.endsWith('@g.us')) {
        return enviar({
            text: '*𝘌𝘴𝘵𝘦 𝘤𝘰𝘮𝘢𝘯𝘥𝘰 𝘴𝘰𝘭𝘰 𝘧𝘶𝘯𝘤𝘪𝘰𝘯𝘢 𝘦𝘯 𝘨𝘳𝘶𝘱𝘰𝘴.*'
        })
    }

    let metadata

    try {
        metadata = await sock.groupMetadata(chat)
    } catch (error) {
        console.error('[TODOS] Error:', error)

        return enviar({
            text: '*𝘕𝘰 𝘴𝘦 𝘱𝘶𝘥𝘰 𝘰𝘣𝘵𝘦𝘯𝘦𝘳 𝘭𝘢 𝘭𝘪𝘴𝘵𝘢 𝘥𝘦 𝘱𝘢𝘳𝘵𝘪𝘤𝘪𝘱𝘢𝘯𝘵𝘦𝘴.*'
        })
    }

    const participantes = metadata.participants || []

    // Identificar al ejecutor
    const senderIds = obtenerIds(
        m.key.participant,
        m.key.participantAlt,
        m.participant,
        m.sender,
        m.senderLid
    )

    // Identificar al bot que está ejecutando el comando
    const botIds = obtenerIds(
        sock.user?.id,
        sock.user?.jid,
        sock.user?.lid
    )

    const esBot = m.key.fromMe === true ||
        participantes.some(p => {
            const ids = obtenerIds(
                p.id,
                p.jid,
                p.lid,
                p.phoneNumber
            )

            return ids.some(id => botIds.includes(id))
        })

    // Buscar administrador
    const usuario = participantes.find(p => {
        const ids = obtenerIds(
            p.id,
            p.jid,
            p.lid,
            p.phoneNumber
        )

        return ids.some(id => senderIds.includes(id))
    })

    const esAdmin =
        usuario?.admin === 'admin' ||
        usuario?.admin === 'superadmin'

    // Permitir al bot y a los administradores
    if (!esBot && !esAdmin) {
        return enviar({
            text: '*𝘚𝘰𝘭𝘰 𝘭𝘰𝘴 𝘢𝘥𝘮𝘪𝘯𝘪𝘴𝘵𝘳𝘢𝘥𝘰𝘳𝘦𝘴 𝘱𝘶𝘦𝘥𝘦𝘯 𝘶𝘴𝘢𝘳 𝘦𝘴𝘵𝘦 𝘤𝘰𝘮𝘢𝘯𝘥𝘰.*'
        })
    }

    try {
        await sock.sendMessage(chat, {
            react: {
                text: '🔔',
                key: m.key
            }
        })
    } catch {}

    // Crear lista de menciones
    const lista = []
    const mentions = []
    const vistos = new Set()

    for (const p of participantes) {
        const jid = p.id || p.jid

        if (!jid) continue

        const id = limpiarJid(jid)

        if (vistos.has(id)) continue
        vistos.add(id)

        const numero = p.phoneNumber || p.id || p.jid || ''
        const bandera = obtenerBandera(numero)

        lista.push(
            `${bandera} ${lista.length + 1}. @${id.split('@')[0]}`
        )

        mentions.push(jid)
    }

    if (!lista.length) {
        return enviar({
            text: '*𝘕𝘰 𝘩𝘢𝘺 𝘱𝘢𝘳𝘵𝘪𝘤𝘪𝘱𝘢𝘯𝘵𝘦𝘴 𝘱𝘢𝘳𝘢 𝘮𝘦𝘯𝘤𝘪𝘰𝘯𝘢𝘳.*'
        })
    }

    const texto =
        `*𝘔𝘌𝘕𝘊𝘐𝘖́𝘕 𝘎𝘌𝘕𝘌𝘙𝘈𝘓*\n\n` +
        lista.join('\n') +
        `\n\n> ${metadata.subject || 'Grupo'}`

    try {
        await sock.sendMessage(chat, {
            text: texto,
            mentions
        }, { quoted: m })

        await sock.sendMessage(chat, {
            react: {
                text: '✅',
                key: m.key
            }
        })

    } catch (error) {
        console.error('[TODOS] Error enviando menciones:', error)

        await enviar({
            text: '*𝘕𝘰 𝘴𝘦 𝘱𝘶𝘥𝘰 𝘦𝘯𝘷𝘪𝘢𝘳 𝘭𝘢 𝘮𝘦𝘯𝘤𝘪𝘰́𝘯 𝘨𝘦𝘯𝘦𝘳𝘢𝘭.*'
        })
    }
}

handler.command = ['todos']
handler.help = ['todos']
handler.tags = ['grupo']
handler.menu = true
handler.group = true
handler.admin = true

export default handler
