
const handler = async (sock, msg, { connectSubBot, getSubBot, botInfo }) => {
    const chat = msg.key.remoteJid

    // Solo responde el bot principal
    if (!botInfo.isPrincipal) return

    // El comando debe utilizarse en privado
    if (chat.endsWith('@g.us')) {
        return sock.sendMessage(chat, {
            text: 'Por seguridad, solicita tu código por privado al VIP BOT principal.'
        }, { quoted: msg })
    }

    // Obtener automáticamente el número del usuario
    const possibleJids = [
        msg.key.senderPn,
        msg.key.participantAlt,
        msg.key.remoteJidAlt,
        msg.key.participant,
        msg.key.remoteJid
    ].filter(Boolean)

    const phoneJid = possibleJids.find(jid =>
        jid.endsWith('@s.whatsapp.net') ||
        jid.endsWith('@c.us')
    )

    if (!phoneJid) {
        return sock.sendMessage(chat, {
            text: 'No pude identificar tu número de WhatsApp. Inténtalo nuevamente desde tu cuenta.'
        }, { quoted: msg })
    }

    const phone = phoneJid.split('@')[0].replace(/\D/g, '')

    if (!phone || phone.length < 8 || phone.length > 15) {
        return sock.sendMessage(chat, {
            text: 'No se pudo obtener un número válido.'
        }, { quoted: msg })
    }

    try {
        // Evitar solicitudes duplicadas
        if (getSubBot(phone)) {
            return sock.sendMessage(chat, {
                text: 'Tu número ya está registrado como sub bot.'
            }, { quoted: msg })
        }

        // Conectar el sub bot y registrar sus mensajes
        const result = await connectSubBot(phone, subSock => {
            globalThis.registerSocket?.(subSock, {
                id: phone,
                isPrincipal: false,
                isSubBot: true
            })
        })

        // Comprobar que se haya generado el código
        if (!result?.code) {
            return sock.sendMessage(chat, {
                text: 'No se pudo generar un código de vinculación. Es posible que tu sesión ya esté vinculada.'
            }, { quoted: msg })
        }

        // Primer mensaje: instrucciones
        await sock.sendMessage(chat, {
            text: `╭━━〔 🤖 VIP BOT SUB BOTS 〕━━╮

¡Estás a punto de convertirte en un sub bot!

Sigue estas instrucciones:

1. Abre WhatsApp en tu teléfono.
2. Entra en Dispositivos vinculados.
3. Selecciona Vincular un dispositivo.
4. Elige la opción de vincular con número de teléfono.
5. Introduce el código que te enviaré en el siguiente mensaje.

⚠️ Vincula únicamente tu propia cuenta y no compartas tu código con otras personas.

╰━━━━━━━━━━━━━━━━━━━━╯`
        })

        // Segundo mensaje: únicamente el código
        await sock.sendMessage(chat, {
            text: String(result.code)
        })

    } catch (error) {
        console.error('Error creando sub bot:', error)

        await sock.sendMessage(chat, {
            text: 'Ocurrió un error al generar tu código. Inténtalo nuevamente más tarde.'
        }, { quoted: msg })
    }
}

handler.command = ['code']
handler.help = ['code']
handler.tags = ['subbots']

export default handler
