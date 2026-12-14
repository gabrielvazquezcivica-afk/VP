
import { normalizePhone } from '../subbots/connection.js'

const handler = async (sock, msg, { connectSubBot, getSubBot, botInfo }) => {
    const chat = msg.key.remoteJid

    if (!botInfo?.isPrincipal) return

    if (!chat.endsWith('@g.us')) {
        return sock.sendMessage(chat, {
            text: '❌ Este comando solamente puede utilizarse desde un grupo.'
        }, { quoted: msg })
    }

    const body =
        msg.message?.conversation ||
        msg.message?.extendedTextMessage?.text ||
        ''

    const args = body.trim().split(/\s+/)
    args.shift()

    const phone = normalizePhone(args.join(''))

    if (!phone || phone.length < 8 || phone.length > 15) {
        return sock.sendMessage(chat, {
            text: '❌ Número inválido.\n\nEjemplo: .code +52 123 456 7890'
        }, { quoted: msg })
    }

    if (getSubBot(phone)) {
        return sock.sendMessage(chat, {
            text: '⚠️ Ese número ya está conectado como sub bot.'
        }, { quoted: msg })
    }

    try {
        const result = await connectSubBot(phone, subSock => {
            globalThis.registerSocket?.(subSock, {
                id: phone,
                isPrincipal: false,
                isSubBot: true
            })
        })

        if (!result?.code) {
            return sock.sendMessage(chat, {
                text: '❌ No se pudo generar el código de vinculación.'
            }, { quoted: msg })
        }

        // Primer mensaje: instrucciones
        await sock.sendMessage(chat, {
            text: `╭━━〔 🤖 VIP BOT SUB 〕━━╮

¡Estás a punto de vincular tu cuenta!

Sigue estos pasos:

1. Abre WhatsApp en el teléfono del número indicado.
2. Entra en Dispositivos vinculados.
3. Selecciona Vincular un dispositivo.
4. Elige Vincular con número de teléfono.
5. Espera el siguiente mensaje para recibir tu código.

📱 Número: ${phone}

⚠️ Utiliza únicamente una cuenta propia o autorizada.

╰━━━━━━━━━━━━━━━━━━━━╯`
        }, { quoted: msg })

        // Segundo mensaje: código
        await sock.sendMessage(chat, {
            text: String(result.code)
        })

    } catch (error) {
        console.error('[VIP BOT CODE]', error)

        await sock.sendMessage(chat, {
            text: `❌ No se pudo generar el código.\n\nMotivo: ${error.message}`
        }, { quoted: msg })
    }
}

handler.command = ['code']
handler.help = ['code <número>']
handler.tags = ['subbots']

export default handler
