import { env } from 'cloudflare:workers'
import { and, eq } from 'drizzle-orm'
import { getDb } from '../../../db/index'
import { oralAudio } from '../../../db/schema'
import { principal, sameOrigin, AccessError, fail, privateHeaders } from '../../../lib/user-access'
import { storeStudyUpload } from '../../../lib/study-upload'
import { adminDb } from '../../../lib/admin-access'
import { AUDIO_MAX_BYTES, wavMetrics } from '../../../lib/oral-audio-contracts'
export const dynamic = 'force-dynamic'
const MAX = 20 * 1024 * 1024
const audioId = (request: Request) => new URL(request.url).searchParams.get('id') || ''
const validId = (id: string) => /^oral-audio-[a-f0-9-]{36}$/.test(id)
async function ownedAudio(request: Request, owner: string) {
  const id = audioId(request)
  if (!validId(id)) throw new AccessError('录音不存在。', 404)
  const row = await getDb()
    .select()
    .from(oralAudio)
    .where(and(eq(oralAudio.id, id), eq(oralAudio.ownerId, owner)))
    .get()
  const bucket = env.BUCKET
  if (!row || !bucket) throw new AccessError('录音不存在。', 404)
  return { row, bucket }
}
export async function GET(request: Request) {
  try {
    const user = principal(request),
      { row, bucket } = await ownedAudio(request, user.id)
    if (!row.size) throw new AccessError('录音已删除或正在删除。', 404)
    const object = await bucket.get(row.objectKey)
    if (!object) throw new AccessError('录音不存在。', 404)
    return new Response(object.body, {
      headers: {
        ...privateHeaders,
        'Content-Type': row.mime,
        'Content-Length': String(row.size),
        'Content-Security-Policy': "sandbox; default-src 'none'",
        'Content-Disposition': 'inline',
      },
    })
  } catch (e) {
    return fail(e, '录音读取失败。')
  }
}
async function readAudio(request: Request, limit: number) {
  if (Number(request.headers.get('Content-Length')) > limit) throw new AccessError('录音超过允许大小。', 413)
  const reader = request.body?.getReader()
  if (!reader) throw new AccessError('请先选择录音。', 400)
  const chunks: Uint8Array[] = []
  let length = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    length += value.length
    if (length > limit) {
      await reader.cancel()
      throw new AccessError('录音超过允许大小。', 413)
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(length)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.length
  }
  return bytes
}
export async function POST(request: Request) {
  try {
    const user = principal(request)
    sameOrigin(request)
    if (!env.BUCKET) throw Error('storage unavailable')
    const bytes = await readAudio(request, MAX),
      length = bytes.byteLength
    const ascii = (start: number, n: number) => String.fromCharCode(...bytes.slice(start, start + n))
    const mime =
      bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3
        ? 'audio/webm'
        : ascii(0, 4) === 'OggS'
          ? 'audio/ogg'
          : ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WAVE'
            ? 'audio/wav'
            : ascii(4, 4) === 'ftyp'
              ? 'audio/mp4'
              : ascii(0, 3) === 'ID3' || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)
                ? 'audio/mpeg'
                : null
    if (!mime) throw new AccessError('请上传 WebM、M4A、MP3、WAV 或 Ogg 录音。', 415)
    let analysisCompatible = false
    if (mime === 'audio/wav') {
      try {
        wavMetrics(bytes)
        analysisCompatible = true
      } catch {
        /* Keep the original file available for playback. */
      }
    }
    const { id, createdAt, replayed } = await storeStudyUpload(request, user.id, bytes, mime, {
      kind: 'audio',
    })
    return Response.json(
      { id, mime, size: length, createdAt, analysisCompatible, ...(replayed ? { replayed: true } : {}) },
      { status: replayed ? 200 : 201, headers: privateHeaders },
    )
  } catch (e) {
    return fail(e, '录音上传失败，请保留原文件后重试。')
  }
}

export async function PUT(request: Request) {
  try {
    const user = principal(request)
    sameOrigin(request)
    const { row, bucket } = await ownedAudio(request, user.id)
    if (!row.size) throw new AccessError('录音已删除或正在删除。', 404)
    const bytes = await readAudio(request, AUDIO_MAX_BYTES)
    wavMetrics(bytes)
    const key = row.objectKey + '/analysis.wav'
    await bucket.put(key, bytes, {
      onlyIf: { etagDoesNotMatch: '*' },
      httpMetadata: { contentType: 'audio/wav' },
    })
    const { row: current } = await ownedAudio(request, user.id)
    if (!current.size) {
      await bucket.delete(key)
      throw new AccessError('录音已删除。', 404)
    }
    return Response.json({ analysisCompatible: true }, { headers: privateHeaders })
  } catch (e) {
    return fail(e, 'WAV 分析副本未保存，原件仍可回放。')
  }
}

export async function DELETE(request: Request) {
  try {
    const user = principal(request)
    sameOrigin(request)
    const { row, bucket } = await ownedAudio(request, user.id),
      db = adminDb(),
      now = new Date().toISOString()
    // A zero-size record blocks reads and new analyses and allows cleanup to be retried.
    await db.batch([
      db.prepare('UPDATE oral_audio SET size=0 WHERE id=? AND owner_id=?').bind(row.id, user.id),
      db
        .prepare(
          `UPDATE ai_grading_jobs SET status='failed',result=NULL,error='录音及声音评语已删除。',updated_at=?
   WHERE kind='oral-audio' AND owner_id=? AND (question_id=? OR json_extract(result,'$.audioId')=?
    OR id IN (SELECT request_id FROM ai_usage_events WHERE user_id=? AND task='oral-audio' AND json_extract(execution_trace,'$.sources[0].id')=?))`,
        )
        .bind(now, user.id, row.id, row.id, user.id, row.id),
    ])
    await bucket.delete([row.objectKey, row.objectKey + '/analysis.wav'])
    return Response.json({ ok: true }, { headers: privateHeaders })
  } catch (e) {
    return fail(e, '录音暂未清理完成，请重试删除。')
  }
}
