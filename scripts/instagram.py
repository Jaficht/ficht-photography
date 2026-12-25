"""Bring new Instagram posts onto the site.

  instagram.py sync   add posts newer than "since" in instagram.json, and photographs from stories newer than "stories"
  instagram.py fill   also add photographs missing from posts already on the site

Reads the access token from IG_TOKEN. Run by .github/workflows/instagram.yml.
"""
import colorsys, io, json, os, re, sys, time, urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from PIL import Image, ImageCms, ImageOps, ImageStat

ROOT = Path(os.environ.get('SITE_ROOT') or Path(__file__).resolve().parent.parent)
API = os.environ.get('IG_API', 'https://graph.facebook.com/v27.0')
ACCOUNT = '17841400996210608'  # @gusteau135, as numbered by Meta
STORE, PICS, MINI = ROOT / 'instagram.json', ROOT / 'ig', ROOT / 'mini'
FULL, THUMB = 1400, 420  # longest side, matching the sheets in full/ and thumb/
CELL, COLS, ROWS = 140, 12, 10  # sheets of small thumbnails in mini/, laid out as app.js expects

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


def picture(url):
    for wait in (2, 8, 0):
        try:
            return open_image(get(url))
        except OSError:  # network trouble, or a file cut short
            if not wait:
                raise
            time.sleep(wait)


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


def posts():
    """Every post, newest first, a page at a time."""
    after = None
    while True:
        page = api(f'{ACCOUNT}/media', limit=50, **({'after': after} if after else {}),
                   fields='shortcode,caption,media_type,media_url,timestamp,children{media_type,media_url}')
        for m in page.get('data', []):
            m['t'] = int(datetime.strptime(m['timestamp'], '%Y-%m-%dT%H:%M:%S%z').timestamp())
        yield page.get('data', [])
        paging = page.get('paging', {})
        after = paging.get('cursors', {}).get('after')
        if not after or 'next' not in paging:
            return


def new_posts(since):
    """Posts after `since`, oldest first."""
    found = {}
    for page in posts():
        fresh = [m for m in page if m['t'] > since]
        found.update((m['shortcode'], m) for m in fresh)
        if not fresh:
            break
    return sorted(found.values(), key=lambda m: m['t'])


def new_stories(since):
    """Stories after `since`, oldest first. Instagram only lists them for the 24 hours they are up."""
    page = api(f'{ACCOUNT}/stories', limit=100, fields='id,shortcode,caption,media_type,media_url,timestamp')
    found = page.get('data', [])
    for m in found:
        m['t'] = int(datetime.strptime(m['timestamp'], '%Y-%m-%dT%H:%M:%S%z').timestamp())
        m['shortcode'] = m.get('shortcode') or f'story-{m["id"]}'
    print(len(found), 'stories up,', sum(m['media_type'] == 'IMAGE' for m in found), 'of them photographs')
    return sorted((m for m in found if m['t'] > since), key=lambda m: m['t'])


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


def write(name, im):
    PICS.mkdir(exist_ok=True)
    for end, side, quality in (('', FULL, 72), ('-s', THUMB, 74)):
        c = im.copy()
        c.thumbnail((side, side), Image.LANCZOS)
        c.save(PICS / f'{name}{end}.webp', 'WEBP', quality=quality, method=6)


def shape(im):
    return {'r': round(im.width / im.height, 3), **measure(im)}


def lead(m, urls, look):
    """The line for a post's first photograph, with what the whole post shares."""
    caption = m.get('caption') or ''
    place = next((p for p, words in PLACES.items() if mentions(caption, words)), '')
    subjects = {s for s, words in SUBJECTS.items() if mentions(caption, words)} | set(PLACE_SUBJECTS.get(place, []))
    if look['h'] == 9:
        subjects.add('Black and white')
    day = datetime.fromtimestamp(m['t'], ZoneInfo('America/New_York')).strftime('%B %Y')
    return {'id': m['shortcode'], 'c': title(caption), 'p': '', 'd': day, 't': m['t'], 'n': len(urls), **look, 'g': place, 's': sorted(subjects)}


def sketch(im):
    """A tiny gray version of a picture, to recognize it by."""
    g = [v - 128 for v in im.convert('L').resize((24, 24), Image.LANCZOS).tobytes()]
    mean = sum(g) / len(g)
    size = sum((v - mean) ** 2 for v in g) ** .5 or 1
    return [(v - mean) / size for v in g]


def same(a, b, least=.97):
    """The same picture scores .99 or more, even from another copy; others in a post stay under .94."""
    return sum(x * y for x, y in zip(a, b)) > least


def shown(p, n):
    """The sketch of a photograph already on the site: number n of the originals, or one with its own file."""
    if n is None:
        with Image.open(PICS / f'{p["id"]}-s.webp') as im:
            return sketch(im)
    with Image.open(ROOT / 'thumb' / f'{n // 30:02}.webp') as im:
        side, k = im.width // 6, n % 30
        x, y = k % 6 * side, k // 6 * side
        return sketch(im.crop((x, y, x + int(side * min(1, p['r'])), y + int(side * min(1, 1 / p['r'])))))


def add(m, urls, first, pool):
    """Save a post's photographs. Returns their lines: the first, then the rest. `first` is the sketch of the one already on the site, which is left out.

    The rest are named after the post, as in "DhVSLsmEflz.2", and take their caption, date, place and subjects from it.
    """
    code = m['shortcode']
    if not re.fullmatch(r'[\w-]+', code, re.ASCII):
        raise ValueError(f'unexpected post id {code!r}')

    def one(job):
        n, url = job
        im = picture(url)
        look = shape(im)
        name = code if n == 1 and not first else f'{code}.{n}'
        write(name, im)
        return {'id': name, **look}, sketch(im)
    lines, seen = [], [first] if first else []
    for line, mark in pool.map(one, enumerate(urls, 1)):
        if any(same(mark, x) for x in seen):  # on the site already, or twice in one post
            continue
        seen.append(mark)
        lines.append(line)
    if first:
        if len(lines) == len(urls):
            print(f'::warning::{code}: the photograph on the site is not in the post any more')
        return lines
    return [lead(m, urls, shape_of(lines[0]))] + lines[1:]


def shape_of(line):
    return {k: v for k, v in line.items() if k != 'id'}


def pack(store):
    """Give each photograph a place on a sheet of small thumbnails, and redraw the sheets that changed."""
    photos, per = store['photos'], COLS * ROWS
    free, changed = max((p.get('i', -1) for p in photos), default=-1) + 1, set()
    for p in photos:
        if 'i' not in p:
            p['i'] = free
            changed.add(free // per)
            free += 1
    MINI.mkdir(exist_ok=True)
    for n in sorted(changed):
        sheet = Image.new('RGB', (COLS * CELL, ROWS * CELL), (11, 13, 12))
        for p in photos:
            if p['i'] // per == n:
                with Image.open(PICS / f'{p["id"]}-s.webp') as im:
                    c = im.convert('RGB')
                c.thumbnail((CELL, CELL), Image.LANCZOS)
                k = p['i'] % per
                sheet.paste(c, (k % COLS * CELL, k // COLS * CELL))
        sheet.save(MINI / f'{n:02}.webp', 'WEBP', quality=78, method=6)


def add_story(m, known, pool):
    """Save a story's photograph, unless the site has that picture already. Returns its line, or nothing."""
    lines = add(m, pictures(m), None, pool)
    with Image.open(PICS / f'{m["shortcode"]}-s.webp') as im:
        mark = sketch(im)
    if any(same(mark, x) for x in known):
        return []  # its files are cleared away at the end of the run
    known.append(mark)
    lines[0]['w'] = 'story'  # so the search bar can find them
    return lines


def save(store):
    """One photograph per line, so captions are easy to edit by hand."""
    lines = ',\n'.join(json.dumps(p, ensure_ascii=False, separators=(',', ':')) for p in store['photos'])
    STORE.write_text(f'{{"since":{store["since"]},"stories":{store.get("stories", 0)},"photos":[\n{lines}{chr(10) if lines else ""}]}}\n', encoding='utf-8')


def sync(fill=False):
    store = json.loads(STORE.read_text(encoding='utf-8'))
    first = json.loads((ROOT / 'photos.json').read_text(encoding='utf-8'))
    leads = {p['id']: p for p in first + store['photos'] if '.' not in p['id']}
    number = {p['id']: n for n, p in enumerate(first)}
    # a line deleted by hand takes the rest of its post with it
    store['photos'] = [p for p in store['photos'] if p['id'].split('.')[0] in leads]
    failed = []
    with ThreadPoolExecutor(4) as pool:
        for m in new_posts(store['since']):
            urls = pictures(m)
            if urls and m['shortcode'] not in leads:
                try:
                    store['photos'] += add(m, urls, None, pool)
                except Exception as e:  # keep what worked; this post is tried again next time
                    failed.append(f'{m["shortcode"]}: {type(e).__name__}: {e}')
                    break
                print('added', m['shortcode'], len(urls))
            store['since'] = m['t']
        try:
            stories, known = new_stories(store.get('stories', 0)), None
        except (SystemExit, Exception) as e:  # posts are still saved
            failed.append(f'stories: {e}')
            stories = []
        for m in stories:
            if pictures(m) and m['shortcode'] not in leads:
                try:
                    if known is None:
                        known = [shown(p, number.get(p['id'])) for p in first + store['photos']]
                    new = add_story(m, known, pool)
                except Exception as e:
                    failed.append(f'story {m["shortcode"]}: {type(e).__name__}: {e}')
                    break
                store['photos'] += new
                print('added story' if new else 'already on the site: story', m['shortcode'])
            store['stories'] = m['t']
        if fill:
            full = {p['id'].split('.')[0] for p in store['photos'] if '.' in p['id']}
            want, found = {c for c, p in leads.items() if c not in full and p['n'] > 1}, {}
            for page in posts():
                found.update((m['shortcode'], m) for m in page if m['shortcode'] in want)
                if len(found) == len(want):
                    break
            for code in [c for c in leads if c in want]:
                urls = pictures(found[code]) if code in found else []
                if len(urls) < 2:
                    print('nothing to add for', code, '' if code in found else '(not on Instagram any more)')
                    continue
                try:
                    new = add(found[code], urls, shown(leads[code], number.get(code)), pool)
                except Exception as e:
                    failed.append(f'{code}: {type(e).__name__}: {e}')
                    continue
                store['photos'] += new
                print('filled', code, len(new), flush=True)
    pack(store)
    save(store)
    keep = {f'{p["id"]}{end}.webp' for p in store['photos'] for end in ('', '-s')}
    for f in PICS.glob('*.webp'):
        if f.name not in keep:
            f.unlink()
    if failed:
        sys.exit('::error::Could not add ' + '; '.join(failed))


if __name__ == '__main__':
    {'sync': sync, 'fill': lambda: sync(fill=True)}[sys.argv[1]]()
