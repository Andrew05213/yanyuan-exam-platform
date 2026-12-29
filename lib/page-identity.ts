// Match a page's expected identity before dispatch, including API routes that
// admit anonymous reads. Never derive a principal from this optional header.
export function checkPageIdentity(request: Request): Response | undefined {
  const marker = request.headers.get('X-Hezhi-Session')
  if (marker === null || !new URL(request.url).pathname.startsWith('/api/')) return
  const user = request.headers.get('oai-authenticated-user-id')
  const actual = user ? 'user:' + encodeURIComponent(user) : 'guest'
  if (marker === actual) return
  return Response.json(
    { error: '账户已变化，本次请求未执行，请重新打开工作区。' },
    { status: 409, headers: {
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Hezhi-Session': 'changed',
    } },
  )
}
