
import "./settings.js";
import handler from '#handler';
import events from '#events';

import makeWASocket, {
  Browsers,
  makeCacheableSignalKeyStore,
  useMultiFileAuthState,
  fetchLatestBaileysVersion,
  jidDecode,
  DisconnectReason
} from 'baileys';

import pino from "pino";
import qrcode from "qrcode-terminal";
import chalk from "chalk";
import fs from "fs";
import path from "path";

import { connect } from './lib/connection.js';

// Plugins
const plugins = new Map();
globalThis.plugins = plugins;

// Subbots: ahora se administran desde plugins/code.js
const subBots = globalThis.subBots ||= new Map();

const PREFIX = '.';

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function getMessageText(message) {
  if (!message) return '';

  return (
    message.conversation ||
    message.extendedTextMessage?.text ||
    message.imageMessage?.caption ||
    message.videoMessage?.caption ||
    message.documentMessage?.caption ||
    message.buttonsResponseMessage?.selectedButtonId ||
    message.templateButtonReplyMessage?.selectedId ||
    message.listResponseMessage?.singleSelectReply?.selectedRowId ||
    message.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson ||
    ''
  );
}

function decodeJid(jid = '') {
  if (!jid) return jid;

  if (jid.includes(':')) {
    const decoded = jidDecode(jid);
    return decoded?.user && decoded?.server
      ? `${decoded.user}@${decoded.server}`
      : jid;
  }

  return jid;
}

async function loadPlugins() {
  const pluginsDir = path.resolve('./plugins');

  if (!fs.existsSync(pluginsDir)) {
    fs.mkdirSync(pluginsDir, { recursive: true });
  }

  async function scan(dir) {
    const files = fs.readdirSync(dir, { withFileTypes: true });

    for (const file of files) {
      const fullPath = path.join(dir, file.name);

      if (file.isDirectory()) {
        await scan(fullPath);
        continue;
      }

      if (
        !file.isFile() ||
        !/\.(js|mjs)$/i.test(file.name) ||
        file.name.endsWith('.disabled.js')
      ) continue;

      try {
        const fileUrl = `${pathToFileURL(fullPath).href}?update=${Date.now()}`;
        const imported = await import(fileUrl);

        const plugin = imported.default || imported.Handler || imported.handler;

        if (typeof plugin !== 'function') continue;

        const commands = plugin.command || plugin.help || [];

        for (const command of commands) {
          if (typeof command !== 'string') continue;

          plugins.set(command.toLowerCase(), plugin);
        }

        console.log(
          chalk.green('[PLUGIN]'),
          chalk.white(file.name),
          chalk.gray(`(${commands.join(', ')})`)
        );
      } catch (error) {
        console.log(
          chalk.red(`[PLUGIN ERROR] ${file.name}:`),
          error.message
        );
      }
    }
  }

  const { pathToFileURL } = await import('node:url');
  await scan(pluginsDir);

  console.log(
    chalk.green(`\n[PLUGINS] ${plugins.size} comandos cargados.\n`)
  );
}

async function handleMessages(sock, update, botInfo = {}) {
  try {
    const messages = update.messages || [];

    for (const msg of messages) {
      if (!msg.message || msg.key.fromMe) continue;

      const chat = msg.key.remoteJid;
      if (!chat || chat === 'status@broadcast') continue;

      const text = getMessageText(msg.message).trim();

      // Solo procesa comandos con prefijo
      if (!text.startsWith(PREFIX)) continue;

      const args = text.slice(PREFIX.length).trim().split(/\s+/);
      const command = (args.shift() || '').toLowerCase();
      const commandText = args.join(' ');

      if (!command) continue;

      const sender = decodeJid(
        msg.key.participant || msg.key.remoteJid
      );

      const isGroup = chat.endsWith('@g.us');
      const userName =
        msg.pushName ||
        sender.split('@')[0];

      let groupName = 'Chat privado';

      if (isGroup) {
        try {
          const metadata = await sock.groupMetadata(chat);
          groupName = metadata.subject || 'Grupo';
        } catch {}
      }

      const plugin = plugins.get(command);

      if (!plugin) continue;

      console.log(
        chalk.cyan('[COMMAND]'),
        chalk.white(`Bot: ${botInfo.id || 'principal'}`),
        chalk.gray('|'),
        chalk.yellow(`Grupo: ${groupName}`),
        chalk.gray('|'),
        chalk.green(`Usuario: ${userName}`),
        chalk.gray('|'),
        chalk.magenta(`Comando: ${PREFIX}${command}`)
      );

      await plugin(sock, msg, {
        command,
        args,
        text: commandText,
        prefix: PREFIX,
        chat,
        sender,
        userName,
        groupName,
        isGroup,
        plugins,
        subBots,

        // Consultar subbots desde otros plugins
        getSubBots: () => [...subBots.values()],

        getSubBot: phone =>
          subBots.get(String(phone).replace(/\D/g, '')) || null,

        botInfo
      });
    }
  } catch (error) {
    console.log(
      chalk.red('[MESSAGE ERROR]'),
      error.stack || error.message
    );
  }
}

function registerSocket(sock, botInfo = {}) {
  sock.ev.on('messages.upsert', async update => {
    await handleMessages(sock, update, botInfo);
  });

  sock.ev.on('connection.update', ({ connection, lastDisconnect }) => {
    if (connection === 'open') {
      console.log(
        chalk.green('[CONNECTED]'),
        chalk.white(botInfo.id || 'VIP BOT')
      );
    }

    if (connection === 'close') {
      const statusCode =
        lastDisconnect?.error?.output?.statusCode;

      console.log(
        chalk.red('[DISCONNECTED]'),
        chalk.white(botInfo.id || 'VIP BOT'),
        chalk.gray(`Código: ${statusCode || 'desconocido'}`)
      );
    }
  });

  return sock;
}

// Permite que plugins/code.js registre sus subbots
globalThis.registerSocket = registerSocket;

async function startBot() {
  console.log(chalk.green('╔══════════════════════════════╗'));
  console.log(chalk.green('║          VIP BOT             ║'));
  console.log(chalk.green('║       Iniciando...           ║'));
  console.log(chalk.green('╚══════════════════════════════╝'));

  await loadPlugins();

  await connect(sock => {
    registerSocket(sock, {
      id: 'principal',
      isPrincipal: true,
      isSubBot: false
    });
  });
}

startBot().catch(error => {
  console.error(chalk.red('[START ERROR]'), error);
});
