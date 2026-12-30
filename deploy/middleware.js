export const config = { matcher: '/' };

export default function middleware(request) {
  const cookie = request.headers.get('cookie') || '';
  const m = cookie.match(/(?:^|;\s*)usf_ab=([AB])/);
  let bucket = m ? m[1] : null;
  const fresh = !bucket;
  if (!bucket) bucket = Math.random() < 0.5 ? 'A' : 'B';

  const headers = new Headers();
  if (bucket === 'B') {
    const url = new URL(request.url);
    url.pathname = '/b';
    headers.set('x-middleware-rewrite', url.toString());
  } else {
    headers.set('x-middleware-next', '1');
  }
  if (fresh) {
    headers.append('set-cookie', 'usf_ab=' + bucket + '; Path=/; Max-Age=2592000; SameSite=Lax');
  }
  return new Response(null, { headers });
}
