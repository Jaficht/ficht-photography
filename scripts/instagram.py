"""Bring new Instagram posts onto the site.

  instagram.py sync      add posts newer than "since" in instagram.json
  instagram.py refresh   extend the access token for another 60 days

Reads the access token from IG_TOKEN. Run by .github/workflows/instagram.yml.
"""
import colorsys, io, json, os, re, subprocess, sys, urllib.error, urllib.parse, urllib.request
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from PIL import Image, ImageCms, ImageOps, ImageStat

ROOT = Path(os.environ.get('SITE_ROOT') or Path(__file__).resolve().parent.parent)
API = os.environ.get('IG_API', 'https://graph.instagram.com')
STORE, PICS = ROOT / 'instagram.json', ROOT / 'ig'
FULL, THUMB = 1400, 420  # longest side, matching the sheets in full/ and thumb/

# Instagram does not share a post's location, so places and subjects are read from the caption and hashtags.
PLACES = {
    'Austria': ['austria', 'innsbruck', 'salzburg', 'vienna'],
    'Boston': ['boston'],
    'Chicago': ['chicago'],
    'Germany': ['germany', 'heidelberg', 'karlsruhe', 'munich', 'berlin', 'bavaria', 'tegernsee'],
    'Japan': ['japan', 'tokyo', 'kyoto', 'osaka', '🇯🇵'],
    'Maudslay': ['maudslay'],
    'New York': ['new york', 'new york city', 'nyc', 'manhattan', 'brooklyn'],
    'Plum Island': ['plum island'],
    'Newburyport': ['newburyport'],
    'Portsmouth': ['portsmouth'],
    'Sardinia': ['sardinia', 'cagliari'],
    'Texas': ['texas'],
    'Maine': ['maine'],
}
SUBJECTS = {
    'After dark': ['after dark', 'nighttime', 'at night', 'by night'],
    'Birds and animals': ['bird', 'birds', 'owl', 'heron', 'egret', 'hawk', 'eagle', 'deer', 'swan', 'seal', 'seals'],
    'Flowers': ['flower', 'flowers', 'sunflower', 'sunflowers', 'tulips', 'roses', 'blossoms', 'flores'],
    'Harbors and rivers': ['harbor', 'river', 'merrimack'],
    'Low sun': ['low sun', 'sunset', 'sunsets', 'sunrise', 'rising sun', 'setting sun', 'golden hour'],
    'Mountains': ['mountain', 'mountains', 'alps'],
    'Paths': ['path', 'paths', 'trail', 'trails'],
    'Sea': ['sea', 'ocean', 'beach', 'waves', 'seaside'],
    'Snow': ['snow', 'snowy', 'snowfall', 'snowstorm'],
    'Trees': ['tree', 'trees', 'forest', 'woods'],
}
PLACE_SUBJECTS = {'Boston': ['Cities'], 'Chicago': ['Cities'], 'New York': ['Cities'], 'Austria': ['Far away'],
                  'Germany': ['Far away'], 'Japan': ['Far away'], 'Sardinia': ['Far away'], 'Maudslay': ['Trees']}


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'photo-sync'}), timeout=60) as r:
        return r.read()


def api(path, **params):
    params['access_token'] = os.environ['IG_TOKEN'].strip()
    try:
        return json.loads(get(f'{API}/{path}?{urllib.parse.urlencode(params)}'))
    except urllib.error.HTTPError as e:
        try:
            why = json.loads(e.read())['error']['message']
        except Exception:
            why = e.reason
        sys.exit(f'::error::Instagram refused the request ({e.code}): {why}')


def new_posts(since):
    """Posts after `since`, oldest first."""
    found, after = {}, None
    while True:
        page = api('me/media', limit=50, **({'after': after} if after else {}),
                   fields='shortcode,caption,media_type,media_url,timestamp,children{media_type,media_url}')
        fresh = 0
        for m in page.get('data', []):
            m['t'] = int(datetime.strptime(m['timestamp'], '%Y-%m-%dT%H:%M:%S%z').timestamp())
            if m['t'] > since:
                found[m['shortcode']] = m
                fresh += 1
        paging = page.get('paging', {})
        after = paging.get('cursors', {}).get('after')
        if not fresh or not after or 'next' not in paging:
            return sorted(found.values(), key=lambda m: m['t'])


def pictures(m):
    """The still photographs in a post. Videos and Reels have none."""
    items = m.get('children', {}).get('data', []) if m['media_type'] == 'CAROUSEL_ALBUM' else [m]
    return [i['media_url'] for i in items if i['media_type'] == 'IMAGE' and i.get('media_url')]


def mentions(text, words):
    tags = [t.lower() for t in re.findall(r'#(\w+)', text)]
    plain = re.sub(r'#\w+', ' ', text).lower()
    return any(re.search(rf'(?<!\w){re.escape(w)}(?!\w)', plain) or
               any(w.replace(' ', '') == t or ' ' not in w and len(w) > 6 and t.startswith(w) for t in tags) for w in words)


def title(caption):
    """The first line of the caption, without hashtags."""
    for line in re.sub(r'#\w+', '', caption).splitlines():
        line = ' '.join(line.split())
        if re.search(r'\w', line):
            return line if len(line) <= 90 else line[:90].rsplit(' ', 1)[0].rstrip(' ,.;:') + '…'
    return ''


def open_image(data):
    im = ImageOps.exif_transpose(Image.open(io.BytesIO(data)))
    if im.info.get('icc_profile'):
        try:
            im = ImageCms.profileToProfile(im, ImageCms.ImageCmsProfile(io.BytesIO(im.info['icc_profile'])), ImageCms.createProfile('sRGB'), outputMode='RGB')
        except ImageCms.PyCMSError:
            pass
    return im.convert('RGB')


def measure(im):
    """The brightness and color values the site sorts and matches by."""
    s = im.copy()
    s.thumbnail((400, 400))
    rgb = [v / 255 for v in ImageStat.Stat(s).mean]
    gray = s.convert('L')
    hist, total, seen, cut = gray.histogram(), s.width * s.height, 0, {}
    for v, n in enumerate(hist):
        seen += n
        for q in (.05, .95):
            if seen >= q * total:
                cut.setdefault(q, v / 255)
    r, g, b = s.split()
    spread = sum(max(p) - min(p) for p in zip(r.tobytes(), g.tobytes(), b.tobytes())) / total / 255
    mono = spread < .0345  # splits all 226 original photographs the way they were tagged
    return {'l': round(ImageStat.Stat(gray).mean[0] / 255, 3), 'h': 9 if mono else round(colorsys.rgb_to_hsv(*rgb)[0], 3),
            'lo': round(cut[.05], 3), 'hi': round(cut[.95], 3), 'k': '#%02x%02x%02x' % tuple(round(v * 255) for v in rgb)}


def entry(m, urls):
    code, caption = m['shortcode'], m.get('caption') or ''
    if not re.fullmatch(r'[\w-]+', code, re.ASCII):
        raise ValueError(f'unexpected post id {code!r}')
    im = open_image(get(urls[0]))
    ratio = round(im.width / im.height, 3)
    PICS.mkdir(exist_ok=True)
    for name, side, quality in ((f'{code}.webp', FULL, 84), (f'{code}-s.webp', THUMB, 80)):
        c = im.copy()
        c.thumbnail((side, side), Image.LANCZOS)
        c.save(PICS / name, 'WEBP', quality=quality, method=6)
    look = measure(im)
    place = next((p for p, words in PLACES.items() if mentions(caption, words)), '')
    subjects = {s for s, words in SUBJECTS.items() if mentions(caption, words)} | set(PLACE_SUBJECTS.get(place, []))
    if look['h'] == 9:
        subjects.add('Black and white')
    day = datetime.fromtimestamp(m['t'], ZoneInfo('America/New_York')).strftime('%B %Y')
    return {'id': code, 'c': title(caption), 'p': '', 'd': day, 't': m['t'], 'n': len(urls), 'r': ratio, **look, 'g': place, 's': sorted(subjects)}


def save(store):
    """One photograph per line, so captions are easy to edit by hand."""
    lines = ',\n'.join(json.dumps(p, ensure_ascii=False, separators=(',', ':')) for p in store['photos'])
    STORE.write_text(f'{{"since":{store["since"]},"photos":[\n{lines}{chr(10) if lines else ""}]}}\n', encoding='utf-8')


def sync():
    store = json.loads(STORE.read_text(encoding='utf-8'))
    have = {p['id'] for p in store['photos']} | {p['id'] for p in json.loads((ROOT / 'photos.json').read_text(encoding='utf-8'))}
    failed = None
    for m in new_posts(store['since']):
        urls = pictures(m)
        if urls and m['shortcode'] not in have:
            try:
                store['photos'].append(entry(m, urls))
            except Exception as e:  # keep what worked; this post is tried again next time
                failed = f'{m["shortcode"]}: {type(e).__name__}: {e}'
                break
            print('added', m['shortcode'])
        store['since'] = m['t']
    save(store)
    keep = {f'{p["id"]}{end}.webp' for p in store['photos'] for end in ('', '-s')}
    for f in PICS.glob('*.webp'):
        if f.name not in keep:
            f.unlink()
    if failed:
        sys.exit(f'::error::Could not add {failed}')


def refresh():
    old = os.environ['IG_TOKEN'].strip()
    got = api('refresh_access_token', grant_type='ig_refresh_token')
    new = got['access_token']
    print(f'::add-mask::{new}')
    print(f'Token good for another {got.get("expires_in", 0) // 86400} days.')
    if new == old:
        return
    if not os.environ.get('GH_TOKEN'):
        sys.exit('::error::Instagram issued a different token and there is no SECRETS_TOKEN to save it with. See "Instagram" in the README.')
    subprocess.run(['gh', 'secret', 'set', 'IG_TOKEN'], input=new, text=True, check=True)
    print('Saved the new token.')


if __name__ == '__main__':
    {'sync': sync, 'refresh': refresh}[sys.argv[1]]()
