#!/usr/bin/env node
/**
 * Patch idempotente para @whiskeysockets/baileys (executado em postinstall):
 * 1) process-message.js: evita SyntaxError quando messageStubParameters contem JID/LID bruto em vez de JSON.
 * 2) messages-recv.js: isola excecoes por no offline e garante isProcessing = false em finally.
 */
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const BAILEYS_LIB = path.join(ROOT, 'node_modules', '@whiskeysockets', 'baileys', 'lib')

const PROCESS_MESSAGE_MARKER = '/* CLINIGO_SAFE_STUB_PARAM_PATCH */'
const OFFLINE_PROCESSOR_MARKER = '/* CLINIGO_SAFE_OFFLINE_PROCESSOR_PATCH */'

export function patchProcessMessageSource(source) {
  if (source.includes(PROCESS_MESSAGE_MARKER)) {
    return { content: source, changed: false }
  }

  let updated = source

  const helperSnippet = [
    PROCESS_MESSAGE_MARKER,
    '        const safeParseStubParam = (value) => {',
    "            if (value && typeof value === 'object') return value;",
    "            if (typeof value !== 'string') {",
    "                const fallback = String(value ?? '');",
    '                return { id: fallback, phoneNumber: fallback, lid: fallback, pn: fallback };',
    '            }',
    '            try {',
    '                const parsed = JSON.parse(value);',
    "                if (parsed && typeof parsed === 'object') return parsed;",
    '            } catch {',
    '                // Fallback intencional quando WhatsApp envia JID/LID bruto nao-JSON em messageStubParameters',
    '            }',
    '            return { id: value, phoneNumber: value, lid: value, pn: value };',
    '        };',
    '        const participantsIncludesMe = () => participants.find(jid => areJidsSameUser(meId, jid?.phoneNumber || jid?.id || jid));',
  ].join('\n')

  const targetParticipantsIncludes =
    /const participantsIncludesMe = \(\) => participants\.find\(jid => areJidsSameUser\(meId, jid\.phoneNumber\)\);[^\r\n]*/

  if (!targetParticipantsIncludes.test(updated)) {
    return { content: source, changed: false, warning: 'Padrao participantsIncludesMe nao encontrado em process-message.js' }
  }

  updated = updated.replace(targetParticipantsIncludes, helperSnippet)
  updated = updated.replace(
    /participants = message\.messageStubParameters\.map\(\(a\) => JSON\.parse\(a\)\) \|\| \[\];/g,
    'participants = (message.messageStubParameters || []).map((a) => safeParseStubParam(a));'
  )
  updated = updated.replace(
    /const participant = JSON\.parse\(message\.messageStubParameters\?\.\[0\]\);/g,
    'const participant = safeParseStubParam(message.messageStubParameters?.[0]);'
  )
  updated = updated.replace(/participant: participant\.lid,/g, 'participant: participant?.lid,')
  updated = updated.replace(/participantPn: participant\.pn,/g, 'participantPn: participant?.pn,')

  return { content: updated, changed: updated !== source }
}

export function patchMessagesRecvSource(source) {
  if (source.includes(OFFLINE_PROCESSOR_MARKER)) {
    return { content: source, changed: false }
  }

  const targetRegex =
    /const promise = async \(\) => \{\s*while \(nodes\.length && ws\.isOpen\) \{\s*const \{ type, node \} = nodes\.shift\(\);\s*const nodeProcessor = nodeProcessorMap\.get\(type\);\s*if \(!nodeProcessor\) \{\s*onUnexpectedError\(new Error\(`unknown offline node type: \$\{type\}`\), 'processing offline node'\);\s*continue;\s*\}\s*await nodeProcessor\(node\);\s*\}\s*isProcessing = false;\s*\};/

  if (!targetRegex.test(source)) {
    return { content: source, changed: false, warning: 'Padrao makeOfflineNodeProcessor nao encontrado em messages-recv.js' }
  }

  const replacement = [
    `const promise = async () => { ${OFFLINE_PROCESSOR_MARKER}`,
    '                try {',
    '                    while (nodes.length && ws.isOpen) {',
    '                        const { type, node } = nodes.shift();',
    '                        const nodeProcessor = nodeProcessorMap.get(type);',
    '                        if (!nodeProcessor) {',
    "                            onUnexpectedError(new Error(`unknown offline node type: ${type}`), 'processing offline node');",
    '                            continue;',
    '                        }',
    '                        try {',
    '                            await nodeProcessor(node);',
    '                        } catch (nodeError) {',
    '                            onUnexpectedError(nodeError, `processing offline ${type} node`);',
    '                        }',
    '                    }',
    '                } finally {',
    '                    isProcessing = false;',
    '                }',
    '            };',
  ].join('\n')

  const updated = source.replace(targetRegex, replacement)
  return { content: updated, changed: updated !== source }
}

function applyFilePatch(filePath, patchFn) {
  if (!fs.existsSync(filePath)) {
    return { status: 'missing' }
  }
  const original = fs.readFileSync(filePath, 'utf8')
  const result = patchFn(original)
  if (result.warning) {
    process.stderr.write(`[patch-baileys] Aviso: ${result.warning}\n`)
    return { status: 'skipped' }
  }
  if (result.changed) {
    fs.writeFileSync(filePath, result.content, 'utf8')
    return { status: 'patched' }
  }
  return { status: 'already-patched' }
}

export function runPatchBaileys(baseLibDir = BAILEYS_LIB) {
  if (!fs.existsSync(baseLibDir)) {
    return { ok: true, skipped: true }
  }
  const pmResult = applyFilePatch(path.join(baseLibDir, 'Utils', 'process-message.js'), patchProcessMessageSource)
  const mrResult = applyFilePatch(path.join(baseLibDir, 'Socket', 'messages-recv.js'), patchMessagesRecvSource)
  return { ok: true, skipped: false, processMessage: pmResult.status, messagesRecv: mrResult.status }
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))
if (isDirectRun) {
  const outcome = runPatchBaileys()
  if (!outcome.skipped) {
    process.stdout.write(
      `[patch-baileys] process-message=${outcome.processMessage} messages-recv=${outcome.messagesRecv}\n`
    )
  }
}
