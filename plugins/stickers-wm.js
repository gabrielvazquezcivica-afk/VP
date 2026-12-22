
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import crypto from 'node:crypto'
import webp from 'node-webpmux'

import { downloadContentFromMessage } from '@whiskeysockets/baileys'

// ─── DESENVOLVER MENSAJES ───
function unwrapMessage(message) {
    let msg = message

    while (msg) {
        const next =
            msg.ephemeralMessage?.message ||
            msg.viewOnceMessage?.message ||
            msg.viewOnceMessageV2?.message ||
            msg.viewOnceMessageV2Extension?.message ||
            msg.documentWithCaptionMessage?.message ||
            msg.audioStickerMessage?.message

        if (!next) break
        msg = next
    }

    return msg || {}
}

// ─── OBTENER STICKER Y AUDIO ───
function obtenerSticker(msg) {
    const message = unwrapMessage(msg.message)

    const context =
        message.extendedTextMessage?.contextInfo ||
        message.imageMessage?.contextInfo ||
        message.videoMessage?.contextInfo ||
        message.documentMessage?.contextInfo

    if (!context?.quotedMessage) return null

    const quoted = unwrapMessage(context.quotedMessage)

    const sticker = quoted.stickerMessage

    if (!sticker) return null

    const audio =
        sticker.audioMessage ||
        quoted.audioMessage ||
        quoted.audioStickerMessage?.audioMessage ||
        null

    console.log('[WM DETECCIÓN]', {
        sticker: Boolean(sticker),
        audio: Boolean(audio),
        camposSticker: Object.keys(sticker),
        camposAudio: audio ? Object.keys(audio) : []
    })

    return { sticker, audio }
}

// ─── CREAR EXIF ───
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

// ─── DESCARGAR MULTIMEDIA ───
async function descargar(media, tipo) {
    const stream = await downloadContentFromMessage(media, tipo)
    const chunks = []

    for await (const chunk of stream) {
        chunks.push(chunk)
    }

    return Buffer.concat(chunks)
}

// ─── COMANDO WM ───
const handler = async (sock, msg, {
    chat,
    userName,
    args
}) => {
    let input
    let output
    let audioFile

    try {
        chat = chat || msg.key.remoteJid

        const obtenido = obtenerSticker(msg)

        if (!obtenido) {
            return await sock.sendMessage(chat, {
                text: '*𝘙𝘦𝘴𝘱𝘰𝘯𝘥𝘦 𝘢 𝘶𝘯 𝘴𝘵𝘪𝘤𝘬𝘦𝘳 𝘤𝘰𝘯 .𝘸𝘮.*'
            }, { quoted: msg })
        }

        const { sticker, audio } = obtenido

        const autor = args?.length
            ? args.join(' ').trim()
            : userName || msg.pushName || 'Usuario'

        const id = crypto.randomUUID()

        await sock.sendMessage(chat, {
            react: {
                text: '🔥',
                key: msg.key
            }
        })

        // Descargar sticker
        const buffer = await descargar(sticker, 'sticker')

        // Descargar audio si existe
        if (audio) {
            const audioBuffer = await descargar(audio, 'audio')

            console.log('[WM AUDIO]', {
                mimetype: audio.mimetype,
                seconds: audio.seconds,
                fileLength: audio.fileLength,
                descargado: audioBuffer.length
            })

            if (!audioBuffer.length) {
                throw new Error('El audio está vacío.')
            }

            const mime = audio.mimetype || ''

            const extension = mime.includes('mp4')
                ? 'm4a'
                : 'ogg'

            audioFile = path.join(
                os.tmpdir(),
                `vip-audio-${id}.${extension}`
            )

            await fs.promises.writeFile(
                audioFile,
                audioBuffer
            )
        }

        input = path.join(os.tmpdir(), `vip-in-${id}.webp`)
        output = path.join(os.tmpdir(), `vip-out-${id}.webp`)

        await fs.promises.writeFile(input, buffer)

        // Modificar autor
        const img = new webp.Image()
        await img.load(input)

        img.exif = crearExif(autor)

        await img.save(output)

        const resultado = await fs.promises.readFile(output)

        // Preparar envío
        const contenido = {
            sticker: resultado
        }

        if (audioFile) {
            contenido.sound = {
                url: audioFile
            }
        }

        await sock.sendMessage(chat, contenido, {
            quoted: msg
        })

        await sock.sendMessage(chat, {
            react: {
                text: '✅',
                key: msg.key
            }
        })

    } catch (error) {
        console.error('[WM ERROR]', error)

        await sock.sendMessage(chat, {
            text: '*𝘖𝘤𝘶𝘳𝘳𝘪𝘰́ 𝘶𝘯 𝘦𝘳𝘳𝘰𝘳 𝘢𝘭 𝘦𝘥𝘪𝘵𝘢𝘳 𝘦𝘭 𝘴𝘵𝘪𝘤𝘬𝘦𝘳.*'
        }, { quoted: msg })

    } finally {
        for (const file of [input, output, audioFile]) {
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
