export function feedVideos(content: string) {
  const videos = new Map<string, {url: string; embed: string | null}>();
  for (const match of (content || '').matchAll(/\bhttps?:\/\/[^\s<>"']+/gi)) {
    try {
      const url = new URL(match[0].replace(/[.,!;:)\]]+$/, ''));
      if (url.username || url.password) continue;
      const path = url.pathname.split('/');
      const youtube = ['youtube.com','www.youtube.com','m.youtube.com'].includes(url.hostname);
      const id = url.hostname === 'youtu.be' ? path[1] : youtube
        ? (url.pathname === '/watch' ? url.searchParams.get('v') : ['shorts','live','embed'].includes(path[1]) ? path[2] : null) : null;
      const embed = id && /^[\w-]{11}$/.test(id) ? 'https://www.youtube-nocookie.com/embed/' + id : null;
      if (embed || /\.mp4$/i.test(url.pathname)) videos.set(embed || url.href, {url: url.href, embed});
    } catch { /* Ignore malformed URLs in post text. */ }
  }
  return [...videos.values()];
}

export function FeedVideos({content}: {content: string}) {
  return <>{feedVideos(content).map(({url, embed}) => <div key={url} className="space-y-1">
    {embed ? <iframe src={embed} title="YouTube video" loading="lazy" allowFullScreen
      allow="encrypted-media; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin"
      className="aspect-video w-full rounded-xl" /> :
      <video src={url} controls playsInline preload="none" aria-label="Feed video" className="max-h-[32rem] w-full rounded-xl" />}
    <a href={url} target="_blank" rel="noopener noreferrer" className="text-sm underline">Open video in a new tab</a>
  </div>)}</>;
}
