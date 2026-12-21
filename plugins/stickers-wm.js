
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import crypto from 'node:crypto'
import webp from 'node-webpmux'

import { downloadContentFromMessage } from '@whiskeysockets/baileys'

function unwrapMessage(message) {
    let msg = message

    while (msg) {
        const next =
            msg.ephemeralMessage?.message ||
            msg.viewOnceMessage?.message ||
            msg.viewOnceMessageV2?.message ||
            msg.viewOnceMessageV2Extension?.message ||
            msg.documentWithCaptionMessage?.message

        if (!next) break
        msg = next
    }

    return msg || {}
}

function obtenerSticker(msg) {
    const context =
        msg.message?.extendedTextMessage?.contextInfo ||
        msg.message?.imageMessage?.contextInfo ||
        msg.message?.videoMessage?.contextInfo

    if (!context?.quotedMessage) return null

    const quoted = unwrapMessage(context.quotedMessage)

    console.log('[TIPOS DEL MENSAJE]', Object.keys(quoted))

    const wrapper =
        quoted.audioStickerMessage?.message ||
        quoted.audioStickerMessage ||
        quoted

    const contenido = unwrapMessage(wrapper)
    const sticker = contenido.stickerMessage || quoted.stickerMessage

    console.log('[MENSAJE ORIGINAL]', Object.keys(msg.message || {}))

console.log(
    '[MENSAJE CITADO]',
    Object.keys(context.quotedMessage || {})
)

console.log(
    '[STICKER]',
    Boolean(quoted.stickerMessage)
)

console.log(
    '[AUDIO]',
    Boolean(quoted.stickerMessage?.audioMessage)
)

    return sticker || null
}

function crearExif(autor) {
    const json = Buffer.from(JSON.stringify({
        'sticker-pack-id': `vip-${crypto.randomUUID()}`,
        'sticker-pack-name': '',
        'sticker-pack-publisher': autor,
        emojis: []
    }))

    return Buffer.concat([
        Buffer.from([
            0x49, 0x49, 0x2A, 0x00,
            0x08, 0x00, 0x00, 0x00,
            0x01, 0x00,
            0x41, 0x57, 0x07, 0x00,
            json.length & 255,
            (json.length >> 8) & 255,
            (json.length >> 16) & 255,
            (json.length >> 24) & 255,
            0x16, 0x00, 0x00, 0x00
        ]),
        json
    ])
}

async function descargar(sticker) {
    const stream = await downloadContentFromMessage(
        sticker,
        'sticker'
    )

    const chunks = []

    for await (const chunk of stream) {
        chunks.push(chunk)
    }

    return Buffer.concat(chunks)
}

const handler = async (sock, msg, {
    chat,
    userName,
    args
}) => {
    let input
    let output

    try {
        const sticker = obtenerSticker(msg)

        if (!sticker) {
            return await sock.sendMessage(chat, {
                text: '*𝘙𝘦𝘴𝘱𝘰𝘯𝘥𝘦 𝘢 𝘶𝘯 𝘴𝘵𝘪𝘤𝘬𝘦𝘳 𝘤𝘰𝘯 .𝘸𝘮.*'
            }, { quoted: msg })
        }

        // Detectar stickers con audio
        const esStickerConAudio =
            sticker.isLottie === true ||
            sticker.isAnimated === true ||
            sticker.mimetype?.includes('audio')

        if (esStickerConAudio) {
            return await sock.sendMessage(chat, {
                text: '*𝘌𝘴𝘵𝘦 𝘴𝘵𝘪𝘤𝘬𝘦𝘳 𝘶𝘵𝘪𝘭𝘪𝘻𝘢 𝘶𝘯 𝘧𝘰𝘳𝘮𝘢𝘵𝘰 𝘦𝘴𝘱𝘦𝘤𝘪𝘢𝘭. 𝘕𝘰 𝘴𝘦 𝘱𝘶𝘦𝘥𝘦 𝘤𝘰𝘯𝘷𝘦𝘳𝘵𝘪𝘳 𝘥𝘪𝘳𝘦𝘤𝘵𝘢𝘮𝘦𝘯𝘵𝘦 𝘤𝘰𝘯 .𝘸𝘮.*'
            }, { quoted: msg })
        }

        const autor = args?.length
            ? args.join(' ').trim()
            : userName || msg.pushName || 'Usuario'

        await sock.sendMessage(chat, {
            react: { text: '⏳', key: msg.key }
        })

        const buffer = await descargar(sticker)

        const id = crypto.randomUUID()

        input = path.join(os.tmpdir(), `vip-in-${id}.webp`)
        output = path.join(os.tmpdir(), `vip-out-${id}.webp`)

        await fs.promises.writeFile(input, buffer)

        const img = new webp.Image()
        await img.load(input)

        img.exif = crearExif(autor)

        await img.save(output)

        const resultado = await fs.promises.readFile(output)

        await sock.sendMessage(chat, {
            sticker: resultado
        }, { quoted: msg })

        await sock.sendMessage(chat, {
            react: { text: '✅', key: msg.key }
        })

    } catch (error) {
        console.error('[WM ERROR]', error)

        await sock.sendMessage(chat, {
            text: '*𝘖𝘤𝘶𝘳𝘳𝘪𝘰́ 𝘶𝘯 𝘦𝘳𝘳𝘰𝘳 𝘢𝘭 𝘦𝘥𝘪𝘵𝘢𝘳 𝘦𝘭 𝘴𝘵𝘪𝘤𝘬𝘦𝘳.*'
        }, { quoted: msg })

    } finally {
        for (const file of [input, output]) {
            if (file) {
                try {
                    await fs.promises.unlink(file)
                } catch {}
            }
        }
    }
}

handler.command = ['wm']
handler.help = ['wm']
handler.tags = ['stickers']
handler.menu = true

export default handler
