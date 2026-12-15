
import { sendButtons } from 'baileys-buttons'

const handler = async (sock, msg, { chat }) => {
    await sendButtons(sock, chat, {
        title: 'VIP BOT',
        text: 'Selecciona una opción:',
        footer: 'VIP PLAY',
        buttons: [
            { id: '.playaudio prueba', displayText: '🎧 AUDIO' },
            { id: '.playvideo prueba', displayText: '🎬 VIDEO' }
        ],
        quoted: msg
    })
}

handler.command = ['testbotones']
handler.help = ['testbotones']
handler.tags = ['informacion']

export default handler
