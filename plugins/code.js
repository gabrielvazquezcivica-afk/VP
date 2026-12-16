
import { startSubBot } from '../lib/subbots.js'
import { sendCopyButtons } from 'baileys-buttons'

function normalizePhone(input = '') {
    return String(input).replace(/\D/g, '')
}

const handler = async (sock, msg, {
    botInfo,
    args,
    chat,
    isGroup
}) => {
    if (!botInfo?.isPrincipal) return

    if (!isGroup) {
        return sock.sendMessage(chat, {
            text: '❌ Este comando solamente funciona en grupos.'
        }, { quoted: msg })
    }

    const phone = normalizePhone(args?.join(' '))

    if (!phone || !/^\d{8,15}$/.test(phone)) {
        return sock.sendMessage(chat, {
            text:
                '❌ Número inválido.\n\n' +
                'Ejemplos:\n' +
                '.code 5211234567890\n' +
                '.code +52 1 123 456 7890\n' +
                '.code 521-123-456-7890'
        }, { quoted: msg })
    }

    const react = async emoji => {
        try {
            await sock.sendMessage(chat, {
                react: {
                    text: emoji,
                    key: msg.key
                }
            })
        } catch {}
    }

    try {
        await react('🔎')

        const result = await startSubBot(phone, (subSock, id) => {
            globalThis.registerSocket?.(subSock, {
                id,
                isPrincipal: false,
                isSubBot: true
            })
        })

        const code = result.code

        await sendCopyButtons(sock, chat, {
            text:
                '╭━━〔 *VINCULACIÓN VIP BOT* 〕━━╮\n' +
                '┃\n' +
                '┃ 📱 Se ha solicitado un código.\n' +
                '┃\n' +
                '┃ 1. Abre WhatsApp en el teléfono.\n' +
                '┃ 2. Entra en Dispositivos vinculados.\n' +
                '┃ 3. Selecciona Vincular dispositivo.\n' +
                '┃ 4. Elige Vincular con número de teléfono.\n' +
                '┃ 5. Introduce el siguiente código:\n' +
                '┃\n' +
                `┃ 🔑 *${code}*\n` +
                '┃\n' +
                '┃ ⏳ Completa la vinculación antes de que expire.\n' +
                '╰━━━━━━━━━━━━━━━━━━━━╯',
            buttons: [
                {
                    displayText: 'Copiar código 📋',
                    copyCode: code
                }
            ]
        })

        await react('✅')

    } catch (error) {
        console.error('[VIP BOT CODE]', error)

        await react('❌')

        await sock.sendMessage(chat, {
            text: `❌ No se pudo generar el código.\n\n${error.message}`
        }, { quoted: msg })
    }
}

handler.command = ['code']
handler.help = ['code <número>']
handler.tags = ['subbots']

export default handler
