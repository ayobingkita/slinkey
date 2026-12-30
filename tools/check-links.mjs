// Checks every lesson and play-along video through YouTube's oEmbed endpoint and every library site. Run: node tools/check-links.mjs
import { COURSE, SITES } from '../js/course.js';
import { PRACTICE } from '../js/practice.js';

const jobs = [
  ...Object.entries(COURSE).flatMap(([instrument, list]) => list.map((s) => ({ kind: 'video', label: `${instrument} ${s.n}`, id: s.video.id, channel: s.video.channel }))),
  ...Object.entries(PRACTICE).flatMap(([instrument, list]) => list.flatMap((p, i) => (p.track ? [{ kind: 'video', label: `${instrument} +${i + 1}`, id: p.track.id, channel: p.track.channel }] : []))),
  ...SITES.map((s) => ({ kind: 'site', label: s.title, url: s.url })),
];

async function check(job) {
  const url = job.kind === 'video'
    ? `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${job.id}`)}`
    : job.url;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { 'user-agent': 'Mozilla/5.0 link-check' } });
      if (job.kind === 'site') return { ...job, ok: res.ok, status: res.status };
      if (!res.ok) return { ...job, ok: false, status: res.status };
      const data = await res.json();
      return { ...job, ok: true, status: 200, title: data.title, author: data.author_name };
    } catch (error) {
      if (attempt === 2) return { ...job, ok: false, status: error.message };
    }
  }
}

const results = [];
let next = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
  while (next < jobs.length) {
    const i = next++;
    results[i] = await check(jobs[i]);
  }
}));

for (const r of results) {
  console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.label.padEnd(12)} ${r.status}${r.title ? ` | ${r.author} | ${r.title}` : ''}${r.ok && r.author !== r.channel && r.kind === 'video' ? '  <-- channel differs' : ''}`);
}
console.log(`${results.filter((r) => r.ok).length}/${results.length} reachable`);
process.exitCode = results.some((r) => !r.ok) ? 1 : 0;
