
const API_URL = 'https://api.evogb.org/sfw/interaction'
const API_KEY = 'evogb-R1Mofv5G'

const INTERACCIONES = {
    clap: {
        significado: 'Aplaudir',
        emoji: '👏',
        usuario: false
    },
    coffee: {
        significado: 'Tomar café',
        emoji: '☕',
        usuario: false
    },
    dance: {
        significado: 'Bailar',
        emoji: '💃',
        usuario: false
    },
    laugh: {
        significado: 'Reír',
        emoji: '😂',
        usuario: false
    },
    love: {
        significado: 'Expresar cariño',
        emoji: '❤️',
        usuario: true
    },
    sad: {
        significado: 'Estar triste',
        emoji: '😢',
        usuario: false
    },
    scared: {
        significado: 'Asustarse',
        emoji: '😨',
        usuario: false
    },
    shy: {
        significado: 'Avergonzarse',
        emoji: '☺️',
        usuario: false
    },
    sleep: {
        significado: 'Dormir',
        emoji: '😴',
        usuario: false
    },
    think: {
        significado: 'Pensar',
        emoji: '🤔',
        usuario: false
    },
    happy: {
        significado: 'Estar feliz',
        emoji: '😄',
        usuario: false
    },
    blush: {
        significado: 'Sonrojarse',
        emoji: '😊',
        usuario: false
    },
    wave: {
        significado: 'Saludar',
        emoji: '👋',
        usuario: true
    },
    smile: {
        significado: 'Sonreír',
        emoji: '😁',
        usuario: false
    },
    wink: {
        significado: 'Guiñar el ojo',
        emoji: '😉',
        usuario: true
    },
    hug: {
        significado: 'Abrazar',
        emoji: '🤗',
        usuario: true
    },
    kiss: {
        significado: 'Dar un beso',
        emoji: '😘',
        usuario: true
    },
    kisscheek: {
        significado: 'Dar un beso en la mejilla',
        emoji: '💋',
        usuario: true
    },
    kisshead: {
        significado: 'Dar un beso en la cabeza',
        emoji: '🥰',
        usuario: true
    },
    pat: {
        significado: 'Acariciar la cabeza',
        emoji: '🤲',
        usuario: true
    },
    highfive: {
        significado: 'Chocar las manos',
        emoji: '🙌',
        usuario: true
    },
    boop: {
        significado: 'Tocar la nariz',
        emoji: '👉',
        usuario: true
    },
    poke: {
        significado: 'Picar con el dedo',
        emoji: '👉',
        usuario: true
    },
    cuddle: {
        significado: 'Acurrucarse',
        emoji: '🫂',
        usuario: true
    },
    comfort: {
        significado: 'Consolar',
        emoji: '🫂',
        usuario: true
    },
    protect: {
        significado: 'Proteger',
        emoji: '🛡️',
        usuario: true
    },
    celebrate: {
        significado: 'Celebrar',
        emoji: '🎉',
        usuario: false
    },
    salute: {
        significado: 'Saludar militarmente',
        emoji: '🫡',
        usuario: true
    },
    bow: {
        significado: 'Hacer una reverencia',
        emoji: '🙇',
        usuario: false
    },
    spin: {
        significado: 'Girar',
        emoji: '🌀',
        usuario: false
    },
    pose: {
        significado: 'Posar',
        emoji: '📸',
        usuario: false
    },
    flex: {
        significado: 'Presumir fuerza',
        emoji: '💪',
        usuario: false
    },
    apologize: {
        significado: 'Disculparse',
        emoji: '🥺',
        usuario: true
    },
    facepalm: {
        significado: 'Llevarse la mano a la cara',
        emoji: '🤦',
        usuario: false
    },
    cry: {
        significado: 'Llorar',
        emoji: '😭',
        usuario: false
    },
    yawn: {
        significado: 'Bostezar',
        emoji: '🥱',
        usuario: false
    },
    sneeze: {
        significado: 'Estornudar',
        emoji: '🤧',
        usuario: false
    },
    sick: {
        significado: 'Estar enfermo',
        emoji: '🤒',
        usuario: false
    },
    study: {
        significado: 'Estudiar',
        emoji: '📚',
        usuario: false
    },
    cook: {
        significado: 'Cocinar',
        emoji: '🍳',
        usuario: false
    },
    draw: {
        significado: 'Dibujar',
        emoji: '🎨',
        usuario: false
    },
    talk: {
        significado: 'Hablar',
        emoji: '💬',
        usuario: true
    },
    sing: {
        significado: 'Cantar',
        emoji: '🎤',
        usuario: false
    },
    picnic: {
        significado: 'Hacer un picnic',
        emoji: '🧺',
        usuario: false
    },
    sharefood: {
        significado: 'Compartir comida',
        emoji: '🍱',
        usuario: true
    },
    piggyback: {
        significado: 'Llevar a alguien a caballito',
        emoji: '🐎',
        usuario: true
    },
    sniff: {
        significado: 'Olfatear',
        emoji: '👃',
        usuario: true
    },
    curious: {
        significado: 'Sentir curiosidad',
        emoji: '🧐',
        usuario: false
    },
    stare: {
        significado: 'Mirar fijamente',
        emoji: '👀',
        usuario: true
    },
    dramatic: {
        significado: 'Ser dramático',
        emoji: '🎭',
        usuario: false
    },
    bored: {
        significado: 'Estar aburrido',
        emoji: '🥱',
        usuario: false
    },
    bleh: {
        significado: 'Sacar la lengua',
        emoji: '😛',
        usuario: true
    },
    nope: {
        significado: 'Decir que no',
        emoji: '🙅',
        usuario: true
    },
    jealous: {
        significado: 'Sentir celos',
        emoji: '😒',
        usuario: true
    },
    tease: {
        significado: 'Molestar de broma',
        emoji: '😜',
        usuario: true
    },
    cringe: {
        significado: 'Sentir vergüenza ajena',
        emoji: '😬',
        usuario: false
    },
    tiptoe: {
        significado: 'Caminar de puntillas',
        emoji: '🤫',
        usuario: false
    },
    trip: {
        significado: 'Tropezar',
        emoji: '😵',
        usuario: false
    },
    jump: {
        significado: 'Saltar',
        emoji: '🦘',
        usuario: false
    },
    run: {
        significado: 'Correr',
        emoji: '🏃',
        usuario: false
    },
    walk: {
        significado: 'Caminar',
        emoji: '🚶',
        usuario: false
    },
    gaming: {
        significado: 'Jugar videojuegos',
        emoji: '🎮',
        usuario: false
    },
    call: {
        significado: 'Llamar',
        emoji: '📞',
        usuario: true
    }
}

function obtenerMensaje(m) {
    let message = m?.message || {}

    while (message.ephemeralMessage || message.documentWithCaptionMessage) {
        message =
            message.ephemeralMessage?.message ||
            message.documentWithCaptionMessage?.message ||
            {}
    }

    return message
}

const handler = async (sock, m, { chat, command } = {}) => {
    chat = chat || m.key.remoteJid
    command = (command || '').toLowerCase()

    const enviar = (contenido) =>
        sock.sendMessage(chat, contenido, { quoted: m })

    if (command === 'interacciones') {
        const lista = Object.entries(INTERACCIONES).map(([nombre, info]) => {
            const requiere = info.usuario ? ' | @usuario' : ' | Sin mención'
            return `> • .${nombre} — ${info.significado}${requiere}`
        })

        return enviar({
            text:
                '*乂 LISTA DE INTERACCIONES*\n\n' +
                lista.join('\n') +
                '\n\n> Responde a un mensaje o menciona a alguien cuando el comando lo requiera.'
        })
    }

    const info = INTERACCIONES[command]
    if (!info) return

    const message = obtenerMensaje(m)

    const contextInfo =
        message.extendedTextMessage?.contextInfo ||
        message.imageMessage?.contextInfo ||
        message.videoMessage?.contextInfo ||
        {}

    const mentions = contextInfo.mentionedJid || []
    const repliedUser = contextInfo.participant

    const target = mentions[0] || repliedUser

    if (info.usuario && !target) {
        return enviar({
            text:
                `*乂 ${command.toUpperCase()}*\n\n` +
                `> ${info.significado}\n\n` +
                `𝘋𝘦𝘣𝘦𝘴 𝘮𝘦𝘯𝘤𝘪𝘰𝘯𝘢𝘳 𝘢 𝘢𝘭𝘨𝘶𝘪𝘦𝘯 𝘰 𝘳𝘦𝘴𝘱𝘰𝘯𝘥𝘦𝘳 𝘢 𝘴𝘶 𝘮𝘦𝘯𝘴𝘢𝘫𝘦.`
        })
    }

    try {
        await sock.sendMessage(chat, {
            react: {
                text: info.emoji,
                key: m.key
            }
        })

        const response = await fetch(
            `${API_URL}?type=${encodeURIComponent(command)}`,
            {
                method: 'GET',
                headers: {
                    'x-api-key': API_KEY,
                    'Accept': 'application/json'
                }
            }
        )

        const data = await response.json()

        if (!response.ok || data.status !== true || !data.result) {
            return enviar({
                text: `*乂 ERROR*\n\n${data.message || 'No se pudo obtener la interacción.'}`
            })
        }

        return enviar({
            video: { url: data.result },
            gifPlayback: true,
            caption: `*${info.significado}*`,
            mentions: target ? [target] : []
        })

    } catch (error) {
        console.error('[INTERACCIONES]', error)

        return enviar({
            text: '*乂 ERROR*\n\nNo se pudo conectar con la API.'
        })
    }
}

handler.command = [
    ...Object.keys(INTERACCIONES),
    'interacciones'
]

handler.help = [
    ...Object.keys(INTERACCIONES)
]
handler.tags = ['anime']
handler.menu = true

export default handler
