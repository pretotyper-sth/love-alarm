// Only fixed creative codes leave the parser. Never store URLs or click IDs.
export function paidEntry(url) {
  try {
    const params = new URL(url).searchParams;
    const codes = params.getAll('ptc');
    if (codes.length !== 1 || params.has('ref')) return;
    if (codes[0] === 'm_l01') return 'meta_l01_open';
    if (codes[0] === 'm_l02') return 'meta_l02_open';
  } catch { /* Organic launch or unavailable scheme. */ }
}
