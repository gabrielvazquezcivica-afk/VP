
import { downloadContentFromMessage } from '@whiskeysockets/baileys'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'

const exec = promisify(execFile)

async function descargar(contenido, tipo) {
  const stream = await downloadContentFromMessage(contenido, tipo)
  const chunks = []

  for await (const chunk of stream) {
    chunks.push(chunk)
  }

  return Buffer.concat(chunks)
}

function obtenerMedia(msg) {
  const m = msg.message || {}
  const contexto = m.extendedTextMessage?.contextInfo
  const citado = contexto?.quotedMessage

  if (citado) {
    const imagen = citado.imageMessage
    const video = citado.videoMessage

    if (imagen) return { contenido: imagen, tipo: 'image' }
    if (video) return { contenido: video, tipo: 'video' }
  }

  if (m.imageMessage) {
    return { contenido: m.imageMessage, tipo: 'image' }
  }

  if (m.videoMessage) {
    return { contenido: m.videoMessage, tipo: 'video' }
  }

  return null
}

export async function crearSticker(msg) {
  const media = obtenerMedia(msg)

  if (!media) {
    throw new Error('NO_MEDIA')
  }

  const buffer = await descargar(media.contenido, media.tipo)
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vip-sticker-'))

  const entrada = path.join(dir, media.tipo === 'image' ? 'entrada.jpg' : 'entrada.mp4')
  const salida = path.join(dir, 'sticker.webp')

  try {
    await fs.writeFile(entrada, buffer)

    if (media.tipo === 'image') {
      await exec('ffmpeg', [
        '-y',
        '-i', entrada,
        '-vf', 'scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000',
        '-vcodec', 'libwebp',
        '-lossless', '1',
        '-preset', 'default',
        '-an',
        salida
      ])
    } else {
      await exec('ffmpeg', [
        '-y',
        '-i', entrada,
        '-t', '8',
        '-vf', 'fps=15,scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000',
        '-vcodec', 'libwebp',
        '-loop', '0',
        '-an',
        salida
      ])
    }

    return {
      buffer: await fs.readFile(salida),
      tipo: media.tipo
    }
  } finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
}
