#!/usr/bin/env python3
"""Shows the idea-to-app agents at work. Each app gets its own screen, on the first free port from 8099 up. Only this Mac can open it.
Idea to app reads Claude Code runs. Swarm reads local Claude Code, Codex and Devin CLI activity across repositories.
Its buttons pass your answer to "Build it?", or Stop run and Resume run, to the Claude session that is waiting for them.
The only file it changes is the app's brand.json: the Expo project ID and the website address, when you save one on the page.
It stops by itself 30 minutes after the page is closed.
python3 live.py <app folder>   start that app's screen and print its address. It shows that app's runs only
python3 live.py        start a screen for the newest run of any app
python3 live.py wait <app folder>   wait for that app's answer and print it
python3 live.py new "the idea"   a new run is starting: leave older runs off the screen
python3 live.py review <app folder> <port>   the app's Expo Go preview runs on this port: show its QR code
python3 live.py mark <tried|installed> <app folder>   the user tried it in Expo Go and it is good, or has the TestFlight build on the iPhone
python3 live.py widgets <app folder>   widgets will be added to this app when its build is done: show that step as waiting
python3 live.py test   check it with a made-up run"""
import json, os, re, subprocess, sys, tempfile, threading, time
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

HERE, RUNS, PORT, QUIET = Path(__file__).parent, Path.home() / '.claude/projects', 8099, 600
PORTS, DIR = range(8099, 8119), None  # DIR: the one app this screen is for
TEAMS = {
    'Planning': [
        ('market', 'Research', 'Market researcher', 'Checks whether people want it'),
        ('apps', 'Research', 'App scout', 'Studies similar apps on Mobbin'),
        ('web', 'Research', 'Website scout', 'Studies sites on Awwwards, Framer and Mobbin'),
        ('plan', 'Plan', 'Planner', 'Writes the brief')],
    'Building': [
        ('foundation', 'Foundation', 'Foundation builder', 'Theme, data and routes'),
        ('art', 'Foundation', 'Artist', 'Icon and pictures, drawn by Codex'),
        ('main', 'Screens', 'Main screens builder', 'The main journey'),
        ('edges', 'Screens', 'First run builder', 'First run, settings, empty and error states'),
        ('website', 'Screens', 'Website builder', 'Landing, support and privacy pages'),
        ('widgets', 'Screens', 'Widget builder', 'Home Screen, Lock Screen and live widgets'),
        ('feel', 'Feel', 'Motion builder', 'Motion and feedback'),
        ('design review', 'Review', 'Design reviewer', 'Compares the screens with the brief'),
        ('risk review', 'Review', 'Risk reviewer', 'Crashes, lost data and false claims'),
        ('fix', 'Fix', 'Fixer', 'Repairs what the reviewers found')],
}

MOBBIN = ('search_screens', 'search_flows', 'search_sections')  # a connector's own name can be just an ID

def plain(tool, given):
    """One tool call in plain words."""
    get = lambda key: str(given.get(key) or '')
    if 'mobbin' in tool.lower() or tool.endswith(MOBBIN): return f'Searching Mobbin: {get("query")}'
    if 'awwwards' in tool.lower(): return f'Searching Awwwards {get("query")}'.strip()
    if tool == 'WebFetch': return f'Reading {urlparse(get("url")).netloc}'
    if tool == 'WebSearch': return f'Searching the web: {get("query")}'
    if tool == 'Skill': return f'Loading the skill {get("skill")}'
    if tool in ('Read', 'Write', 'Edit'): return f'{dict(Read="Reading", Write="Writing", Edit="Changing")[tool]} {os.path.basename(get("file_path"))}'
    if tool == 'Bash': return 'Codex is drawing' if 'draw.sh' in get('command') else get('description') or 'Running a command'
    if 'Browser' in tool: return 'Looking at a website'
    return {'StructuredOutput': 'Handing in the result', 'ToolSearch': 'Finding a tool', 'advisor': 'Asking for a second opinion'}.get(tool, f'Using {tool.split("__")[-1]}')

def kind(tool, given):
    """Which sort of step it is, for its picture in the list."""
    low = tool.lower()
    if 'mobbin' in low or tool.endswith(MOBBIN): return 'mobbin'
    if 'awwwards' in low or 'Browser' in tool or tool in ('WebFetch', 'WebSearch'): return 'web'
    if tool == 'Bash': return 'draw' if 'draw.sh' in str(given.get('command')) else 'run'
    return dict(Skill='skill', Read='file', Write='file', Edit='file', StructuredOutput='result').get(tool, 'tool')

def gave(result):
    """What an agent handed on, for the label on its wire."""
    if not isinstance(result, dict): return ''
    if 'verdict' in result: return '1 brief'
    for key, one, many in (('findings', 'finding', 'findings'), ('fixed', 'fix', 'fixes'), ('files', 'file', 'files')):
        if isinstance(result.get(key), list): return f'{len(result[key])} {one if len(result[key]) == 1 else many}'
    return ''

cache = {}
def lines(path):
    """A record file as a list. Read again only when it has changed."""
    stat = path.stat(); key = (stat.st_mtime_ns, stat.st_size)
    if cache.get(path, (0,))[0] != key:
        found = []
        for line in path.read_text(encoding='utf-8', errors='replace').splitlines():
            try: found.append(json.loads(line))
            except ValueError: pass  # the last line can be half written
        cache[path] = (key, found)
    return cache[path][1]

FRESH = Path(tempfile.gettempdir()) / 'idea-to-app-starting.json'  # written by "live.py new": the idea, and when it was started

def fresh():
    try: return json.loads(FRESH.read_text())
    except (OSError, ValueError): return {}

folders = {}

def folder_of(journal):
    """The app folder a run is for, read from what its agents were told. Looked up again only when the run's record changes."""
    stamp = journal.stat().st_mtime
    if folders.get(journal, (0, ''))[0] != stamp:
        found = ''
        for e in lines(journal):
            if found or e.get('type') != 'started': continue
            for entry in lines(journal.parent / f'agent-{e["agentId"]}.jsonl')[:40]:
                told = re.search(r'\[app folder: (/[^\]"\\]+)\]|Work only in (/[^"\\]+?)\. Read |The app folder is (/[^"\\]+?), a fresh copy', json.dumps(entry.get('message') or {}, ensure_ascii=False))
                if told: found = next(filter(None, told.groups())); break
        folders[journal] = (stamp, found)
    return folders[journal][1]

EXTRA = ({'widgets'}, {'fix'})  # the agents that can work alone on a finished app

def newest(labels):
    """The latest run made of these agents only. A run that only added to a finished app is not a build of its own."""
    runs = []
    for journal in RUNS.glob('*/*/subagents/workflows/wf_*/journal.jsonl'):
        started = {e.get('label') for e in lines(journal) if e.get('type') == 'started'}
        if not started or not started <= labels or (started in EXTRA and labels != started): continue
        if folder_of(journal) == DIR if DIR else journal.stat().st_mtime >= fresh().get('at', 0): runs.append((journal.stat().st_mtime, journal))
    return max(runs)[1] if runs else None

def steps(record, since):
    """Every tool call since then: when, what in plain words, the call itself, and its result once there is one."""
    calls, results = [], {}
    for entry in lines(record):
        content = (entry.get('message') or {}).get('content')
        if not isinstance(content, list) or not entry.get('timestamp'): continue
        at = datetime.fromisoformat(entry['timestamp'].replace('Z', '+00:00')).timestamp()
        for b in content:
            if not isinstance(b, dict): continue
            if b.get('type') == 'tool_result': results[b.get('tool_use_id')] = (at, b)
            # An agent's record can begin with older, shared lines.
            if b.get('type') == 'tool_use' and at >= since: calls.append(dict(at=at, text=plain(b['name'], b.get('input') or {})[:140], kind=kind(b['name'], b.get('input') or {}), call=b))
    for c in calls: c['result'] = results.get(c['call'].get('id'))
    return calls

def short(step):
    """What the screen needs about a step before it is opened."""
    result = step['result']
    return [step['at'], step['text'], 'busy' if not result else 'error' if result[1].get('is_error') else '', result[0] - step['at'] if result else 0, step['kind'], len(opened(step)['pictures']) if result else 0]

def cut(text, most=200000): return text if len(text) <= most else f'{text[:most]}\n\n[{len(text) - most} more characters not shown]'

def opened(step):
    """One step's input and output, with the pictures the agent saw."""
    content, text, pictures = (step['result'] or (0, {}))[1].get('content') or '', [], []
    for b in [dict(type='text', text=content)] if isinstance(content, str) else content:
        source = b.get('source') or {}
        if b.get('type') == 'text': text.append(re.sub(r'^\[Image: source: .*\]$', '', b.get('text') or '', flags=re.M).strip())
        elif b.get('type') == 'tool_reference': text.append(f'Found {b.get("tool_name")}')
        elif source.get('data') and re.fullmatch(r'image/(png|jpeg|webp|gif)', source.get('media_type', '')): pictures.append(f'data:{source["media_type"]};base64,{source["data"]}')
    given = {k: cut(v) if isinstance(v, str) else v for k, v in (step['call'].get('input') or {}).items()}
    return dict(tool=step['call']['name'], input=given, output=cut('\n'.join(filter(None, text))), pictures=pictures, waiting=not step['result'])

def task(record):
    """What the agent was told: the last message before it first answered."""
    told = ''
    for entry in lines(record):
        if entry.get('type') == 'assistant': break
        content = (entry.get('message') or {}).get('content')
        if entry.get('type') == 'user' and isinstance(content, str): told = content
    inside = [l[2:] for l in told.splitlines() if l.startswith('  ')]  # the workflow tool indents the task under a note of its own
    return cut('\n'.join(inside) if told.startswith('[Workflow') and inside else told)

def added(build):
    """The runs that worked on this build after it was made, by agent: widgets that were added, or a second round of fixes."""
    found = {label: newest({label}) for only in EXTRA for label in only} if build else {}
    return {k: j for k, j in found.items() if j and j.parent.stat().st_birthtime > build.parent.stat().st_birthtime}

def section(title, journal, extra={}, widgets=''):
    # widgets: 'planned' when the brief has them, 'queued' when they come after the build. Otherwise the box is left out, as for a website
    events, agents, result = (lines(journal) if journal else []) + [e for j in extra.values() for e in lines(j)], [], {}
    started = {e['label']: e['agentId'] for e in events if e.get('type') == 'started'}
    results = {e['agentId']: e.get('result') for e in events if e.get('type') == 'result'}
    for label, stage, name, job in TEAMS[title]:
        if label == 'widgets' and label not in started:
            if not widgets: continue
            if widgets == 'queued': job = 'Queued. Starts when the fixer is done'
        agent = dict(id=label, name=name, job=job, stage=stage, state='pending', steps=[])
        record = journal and label in started and extra.get(label, journal).parent / f'agent-{started[label]}.jsonl'
        if record and record.exists():
            meta = record.with_suffix('.meta.json')
            start, last = (meta if meta.exists() else record).stat().st_mtime, record.stat().st_mtime
            done = started[label] in results
            state = ('done' if results[started[label]] else 'problem') if done else 'quiet' if time.time() - last > QUIET else 'working'
            agent.update(state=state, start=start, end=last if state != 'working' else None, steps=[short(c) for c in steps(record, start)])
            if done: result = results[started[label]] or result; agent['gave'] = gave(results[started[label]])
        agents.append(agent)
    # A resumed run records only what ran again. Earlier stages must have finished for a later one to start.
    order = list(dict.fromkeys(a['stage'] for a in agents))
    reached = max((order.index(a['stage']) for a in agents if a['state'] != 'pending'), default=-1)
    for a in agents:
        if a['state'] == 'pending' and order.index(a['stage']) < reached and not (a['id'] == 'widgets' and widgets == 'queued'): a.update(state='done', earlier=True)
    return dict(title=title, agents=agents), result if isinstance(result, dict) else {}

IDEA = r'this (?:mobile app|web app|website) idea: (.+?)\\n'

def text_of(journal, label, pattern):
    """What an agent was told, such as the idea."""
    for e in lines(journal):
        if e.get('type') == 'started' and e.get('label') == label:
            for entry in lines(journal.parent / f'agent-{e["agentId"]}.jsonl')[:40]:
                found = re.search(pattern, json.dumps(entry.get('message') or {}, ensure_ascii=False))
                if found: return found[1]
    return ''

def pick():
    """The newest plan, and the build that came after it."""
    plan, build = (newest({a[0] for a in TEAMS[t]}) for t in TEAMS)
    if plan and build and build.parent.stat().st_birthtime < plan.parent.stat().st_birthtime: build = None  # an older app
    return plan, build

def agent(label, number=None):
    """One agent's input and output, or those of one of its steps."""
    for journal in filter(None, (added(pick()[1]).get(label), *pick())):
        for event in reversed(lines(journal)):
            if event.get('type') != 'started' or event.get('label') != label: continue
            record = journal.parent / f'agent-{event["agentId"]}.jsonl'; meta = record.with_suffix('.meta.json')
            taken = steps(record, (meta if meta.exists() else record).stat().st_mtime)
            if number is not None: return opened(taken[number])
            # ponytail: the first 48 pictures only, to keep the answer small; page through them if an agent ever needs more
            return dict(pictures=[p for step in taken for p in opened(step)['pictures']][:48], input=task(record), output=next((e.get('result') for e in lines(journal) if e.get('type') == 'result' and e['agentId'] == event['agentId']), None))
    raise KeyError(label)

CHECKER = HERE.parent.parent / 'fastlane-app-updates/scripts/pipeline.mjs'
FOLDER = r'The app folder is (/.+?), a fresh copy'
released = dict(at=0, folder=None, found=None, busy=None)

def checked(folder):
    """What the fastlane skill's checker says about an app. It only reads the app's files and opens its website's two pages."""
    return json.loads(subprocess.run(['node', str(CHECKER), folder, '--json'], capture_output=True, text=True, timeout=60).stdout)

def qr(text):
    """A QR code as rows of 0 and 1. Up to 78 bytes, lowest error correction, one fixed mask: enough for an address on this network."""
    data = text.encode(); v = next(n for n, room in enumerate((17, 32, 53, 78), 1) if len(data) <= room)
    size, total, extra = 17 + 4 * v, (19, 34, 55, 80)[v - 1], (7, 10, 15, 20)[v - 1]
    bits = '0100' + f'{len(data):08b}' + ''.join(f'{b:08b}' for b in data); bits += '0' * min(4, total * 8 - len(bits)); bits += '0' * (-len(bits) % 8)
    words = [int(bits[i:i + 8], 2) for i in range(0, len(bits), 8)]; words += [(0xEC, 0x11)[i % 2] for i in range(total - len(words))]
    def mul(x, y):
        z = 0
        for i in range(7, -1, -1): z = ((z << 1) ^ ((z >> 7) * 0x11D)) ^ (((y >> i) & 1) * x)
        return z
    divisor, root = [0] * (extra - 1) + [1], 1
    for _ in range(extra):
        for j in range(extra): divisor[j] = mul(divisor[j], root) ^ (divisor[j + 1] if j + 1 < extra else 0)
        root = mul(root, 2)
    rest = [0] * extra
    for b in words:
        factor = b ^ rest.pop(0); rest.append(0)
        for i, c in enumerate(divisor): rest[i] ^= mul(c, factor)
    words += rest
    dark, fixed = [[0] * size for _ in range(size)], [[0] * size for _ in range(size)]
    def put(x, y, on):
        if 0 <= x < size and 0 <= y < size: dark[y][x], fixed[y][x] = int(bool(on)), 1
    for i in range(size): put(6, i, i % 2 == 0); put(i, 6, i % 2 == 0)
    for cx, cy in ((3, 3), (size - 4, 3), (3, size - 4)):
        for dy in range(-4, 5):
            for dx in range(-4, 5): put(cx + dx, cy + dy, max(abs(dx), abs(dy)) not in (2, 4))
    if v > 1:
        for dy in range(-2, 3):
            for dx in range(-2, 3): put(size - 7 + dx, size - 7 + dy, max(abs(dx), abs(dy)) != 1)
    rem = 8  # format: lowest error correction, mask 0
    for _ in range(10): rem = (rem << 1) ^ ((rem >> 9) * 0x537)
    form = ((8 << 10) | rem) ^ 0x5412; bit = lambda i: (form >> i) & 1
    for i in range(6): put(8, i, bit(i))
    put(8, 7, bit(6)); put(8, 8, bit(7)); put(7, 8, bit(8))
    for i in range(9, 15): put(14 - i, 8, bit(i))
    for i in range(8): put(size - 1 - i, 8, bit(i))
    for i in range(8, 15): put(8, size - 15 + i, bit(i))
    put(8, size - 8, 1)
    i, right = 0, size - 1
    while right >= 1:
        if right == 6: right = 5
        for vert in range(size):
            for j in (0, 1):
                x = right - j; y = size - 1 - vert if (right + 1) & 2 == 0 else vert
                if not fixed[y][x]:
                    on = (words[i >> 3] >> (7 - (i & 7))) & 1 if i < len(words) * 8 else 0
                    dark[y][x] = on ^ ((x + y) % 2 == 0); i += 1
        right -= 2
    return [''.join(map(str, row)) for row in dark]

def review(folder):
    """The app's Expo Go preview, once "live.py review" has named its port and something answers there: its address and QR code."""
    import socket
    try: port = int(json.loads((Path(folder) / '.expo/review.json').read_text())['port'])
    except (OSError, ValueError, KeyError, TypeError): return None
    try:
        socket.create_connection(('127.0.0.1', port), timeout=.3).close()
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s: s.connect(('10.255.255.255', 1)); ip = s.getsockname()[0]  # sends nothing: it only asks which address this Mac uses
    except OSError: return None
    url = f'exp://{ip}:{port}'; return dict(url=url, qr=qr(url))

def release(folder):
    """The steps from a built app to the App Store. Looked up in the background, at most every two minutes. None for a web app or website."""
    if not folder or not CHECKER.exists() or not (Path(folder) / 'brand.json').is_file() or any(Path(folder).glob('next.config.*')): return None
    def look():
        try: found = checked(folder)
        except Exception: found = None  # no node, a timeout or no answer: the screen goes without this stage
        released.update(at=time.time(), folder=folder, found=found, busy=None)
    if not released['busy'] and (released['folder'] != folder or time.time() - released['at'] > 120):
        released['busy'] = threading.Thread(target=look, daemon=True); released['busy'].start()
    found = released['found'] if released['folder'] == folder else None
    if not found: return None
    try: brand = json.loads((Path(folder) / 'brand.json').read_text())
    except (OSError, ValueError): brand = {}
    steps, nxt = [dict(s) for s in found['steps']], found['next']  # copies, so a mark never stays on the saved answer
    if (Path(folder) / 'app.config.js').is_file() or (Path(folder) / 'app.json').is_file():  # an Expo app is tried on the phone before any release step
        said = lambda what: 'done' if (Path(folder) / '.expo' / what).exists() else 'todo'
        steps.insert(0, dict(id='review', phase='try', title='Try it in Expo Go', who='you', state=said('tried'), detail='Scan the code with the iPhone camera. It opens in Expo Go, on the same Wi-Fi as this Mac. Tell Claude what to change, or that it is good.'))
        at = next((i for i, s in enumerate(steps) if s['id'] == 'build'), len(steps) - 1) + 1
        steps.insert(at, dict(id='install', phase='install', title='Install it on your iPhone', who='you', state=said('installed'), detail='Get the TestFlight app from the App Store, sign in with your Apple account and install the build there. This is the real app: glass, haptics, widgets, purchases and sign-in all work. Expo signs it, so nothing is signed on this Mac.'))
        for s in steps:
            if s['id'] == 'groups' and said('installed') == 'done': s.update(state='done', detail='')
        state = {s['id']: s['state'] for s in steps}
        # A phone install needs these and a build, not the website or the store page
        need = [i for i in ('review', 'setup', 'key', 'expo', 'record') if state.get(i) == 'todo'] or ([] if state['install'] == 'done' else ['install' if state.get('build') == 'done' else 'build'])
        nxt = need[0] if need and (need[0] in state) else nxt
        for s in steps:
            if s['id'] == 'build': s['phase'] = 'build'
            if state['review'] != 'done' and s['id'] != 'review' and s['state'] != 'done': s['hold'] = True  # nothing is deployed before the user has said it is good
    return dict(steps=steps, next=nxt, fields={k: brand.get(k) if isinstance(brand.get(k), str) else '' for k in FIELDS})

LOOKS = ('Quiet', 'Character', 'Atmosphere', 'Data', 'Loud')  # the genres of the app-design-genre skill
gate = dict(heard={}, answer=None)  # heard: when each app's waiter last asked. answer: the newest press, kept for ten seconds

def where(plan, build):
    """The app folder a run works in."""
    return (plan and folder_of(plan)) or (build and folder_of(build)) or ''

def listening(folder): return time.time() - gate['heard'].get(folder, 0) < 6

def answer(headers, body):
    """The user's answer to "Build it?", from the page's button. Returns an HTTP status.
    Taken only from this page, only while the Claude session that made the plan on screen waits for it."""
    if headers.get('Origin') not in (f'http://localhost:{PORT}', f'http://127.0.0.1:{PORT}') or headers.get('Content-Type') != 'application/json': return 403
    try: said = json.loads(body)
    except ValueError: return 400
    if isinstance(said, dict) and said.get('action') in ('stop', 'resume'):  # Stop run and Resume run, once the build has begun
        plan, build = pick()
        if not build or not plan or said.get('run') != plan.parent.name or not listening(where(plan, build)): return 409
        gate['answer'] = dict(action=said['action'], folder=where(plan, build), at=time.time()); return 200
    if not isinstance(said, dict) or type(said.get('build')) is not bool or said.get('look') not in LOOKS: return 400
    notes = said.get('notes', {}); builders = {a[0] for a in TEAMS['Building']}  # a note is the user's own words to one build agent
    if not isinstance(notes, dict) or any(k not in builders or not isinstance(v, str) or not 0 < len(v) <= 400 for k, v in notes.items()): return 400
    plan, build = pick()
    if build or not plan or said.get('run') != plan.parent.name or not listening(where(plan, build)): return 409
    result = dict(build=said['build'], look=said['look'], notes=notes, folder=where(plan, build), at=time.time())
    if said['build']:
        options = section('Planning', plan)[1].get('palettes')
        if options is not None or 'paletteChoice' in said:
            choice = said.get('paletteChoice')
            if not isinstance(options, list) or len(options) != 5 or type(choice) is not int or not 1 <= choice <= 5: return 400
            result['paletteChoice'] = choice
    gate['answer'] = result
    return 200

def taken(folder):
    """Hands a fresh answer to the waiter of the app it was given for, once."""
    gate['heard'][folder] = time.time(); said = gate['answer']
    if said and time.time() - said['at'] > 10: said = gate['answer'] = None
    if not said or said['folder'] != folder: return None
    gate['answer'] = None; return {k: v for k, v in said.items() if k not in ('folder', 'at')}

FIELDS = dict(easProjectId=r'[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}', siteUrl=r'https://[A-Za-z0-9.-]+\.[A-Za-z]{2,}(/[\w./-]*[\w-])?')

def field(headers, body, folder):
    """Saves the Expo project ID or the website address in the app's brand.json, from the page. Returns an HTTP status.
    Neither is a secret. Keys and passwords are never taken here."""
    if headers.get('Origin') not in (f'http://localhost:{PORT}', f'http://127.0.0.1:{PORT}') or headers.get('Content-Type') != 'application/json': return 403
    try: said = json.loads(body); key, value = said['key'], said['value']
    except (ValueError, KeyError, TypeError): return 400
    if key not in FIELDS or not isinstance(value, str) or not re.fullmatch(FIELDS[key], value): return 400
    brand = Path(folder) / 'brand.json'; line = rf'("{key}"\s*:\s*)"[^"\n]*"'
    if not folder or not brand.is_file() or len(re.findall(line, brand.read_text())) != 1: return 409
    brand.write_text(re.sub(line, lambda found: f'{found[1]}"{value}"', brand.read_text())); released['at'] = 0; return 200

def ask(port, path, timeout=3):
    """What a screen on this Mac answers, or None."""
    from urllib.request import ProxyHandler, Request, build_opener
    try: return json.load(build_opener(ProxyHandler({})).open(Request(f'http://127.0.0.1:{port}{path}', headers={'X-Waiter': '1'}), timeout=timeout))
    except (OSError, ValueError): return None

def screen(folder):
    """The port of the screen that shows this app: its own, or else the one for any app."""
    shown = {port: (ask(port, '/state') or {}).get('dir') for port in PORTS}
    return next((p for p, d in shown.items() if d == folder), None) or next((p for p, d in shown.items() if d == ''), None)

def wait(folder):
    """Prints the answer once the button is pressed. Ends without one when the screen stops, or after two hours."""
    from urllib.parse import quote
    port = screen(folder)
    for _ in range(3600):
        if not port or ask(port, '/state') is None: sys.exit('The live screen has stopped, so no answer can come from it.')
        said = ask(port, f'/answer?for={quote(folder)}')
        if said: return print(json.dumps(said))
        time.sleep(2)
    sys.exit('No answer from the screen in two hours.')

def state():
    plan, build = pick()
    folder = where(plan, build)
    first, brief = section('Planning', plan)
    second, built = section('Building', build, added(build), 'planned' if brief.get('widgets') else 'queued' if folder and (Path(folder) / '.expo/widgets').exists() else '')
    return dict(now=time.time(), dir=DIR or '', run=plan.parent.name if plan else '', listening=listening(folder), idea=text_of(plan, 'market', IDEA) if plan else Path(DIR).name if DIR else fresh().get('idea', ''), sections=[first, second] if plan or build else [],
                brief={k: brief.get(k) for k in ('promise', 'verdict', 'genre', 'palette', 'palettes')} if brief.get('verdict') else None, release=release(folder), review=review(folder) if folder else None)

class Page(BaseHTTPRequestHandler):
    seen = time.time()
    def do_GET(self):
        if self.headers.get('Host', '').split(':')[0] not in ('localhost', '127.0.0.1'): return self.send_error(403)
        if self.path.startswith('/answer?for='):  # the waiting session asks here. A web page can't: its browser won't send this header to another site
            if self.headers.get('X-Waiter') != '1': return self.send_error(403)
            body, kind = json.dumps(taken(parse_qs(urlparse(self.path).query)['for'][0])).encode(), 'application/json'
            self.send_response(200); self.send_header('Content-Type', kind); self.end_headers(); return self.wfile.write(body)
        Page.seen = time.time()
        if self.path == '/': body, kind = (HERE / 'live.html').read_bytes(), 'text/html; charset=utf-8'
        elif self.path in ('/swarm.js', '/swarm.css', '/ticket-watch.js', '/ticket-watch.css', '/ticket-map.js', '/ticket-map.css'):
            body = (HERE / self.path[1:]).read_bytes()
            kind = 'text/javascript; charset=utf-8' if self.path.endswith('.js') else 'text/css; charset=utf-8'
        elif self.path == '/tickets':
            if self.headers.get('X-Ticket-Watch') != '1' or self.headers.get('Sec-Fetch-Site', 'same-origin') != 'same-origin':
                return self.send_error(403)
            import ticket_watch
            try: body, kind = json.dumps(ticket_watch.snapshot()).encode(), 'application/json'
            except OSError: return self.send_error(503)
        elif self.path == '/swarm' or self.path.startswith('/swarm/message?'):
            if self.headers.get('X-Swarm') != '1': return self.send_error(403)
            import swarm
            if self.path == '/swarm': found = swarm.snapshot(RUNS)
            else:
                asked = parse_qs(urlparse(self.path).query)
                try: found = swarm.message(asked['source'][0], asked['target'][0], float(asked['at'][0]), asked.get('kind', ['message'])[0])
                except (KeyError, ValueError): return self.send_error(400)
                if found is None: return self.send_error(404)
            body, kind = json.dumps(found).encode(), 'application/json'
        elif self.path == '/state': body, kind = json.dumps(state()).encode(), 'application/json'
        elif self.path.startswith('/agent?'):
            asked = parse_qs(urlparse(self.path).query)
            try: body, kind = json.dumps(agent(asked['id'][0], int(asked['step'][0]) if 'step' in asked else None)).encode(), 'application/json'
            except (KeyError, IndexError, ValueError): return self.send_error(404)
        else: return self.send_error(404)
        self.send_response(200); self.send_header('Content-Type', kind); self.send_header('Cache-Control', 'no-store'); self.end_headers(); self.wfile.write(body)
    def do_POST(self):
        size = int(self.headers.get('Content-Length') or 0)
        if self.headers.get('Host', '').split(':')[0] not in ('localhost', '127.0.0.1') or self.path not in ('/answer', '/field') or size > 6000: return self.send_error(403)
        body = self.rfile.read(size)
        self.send_response(answer(self.headers, body) if self.path == '/answer' else field(self.headers, body, where(*pick()))); self.send_header('Content-Length', '0'); self.end_headers()
    def log_message(self, *_): pass

def test():
    global RUNS
    import tempfile
    with tempfile.TemporaryDirectory() as folder:
        global FRESH; RUNS = Path(folder); FRESH = RUNS / 'none.json'; now = datetime.now().astimezone().isoformat()
        def run(name, agents):
            home = RUNS / f'p/s/subagents/workflows/{name}'; home.mkdir(parents=True, exist_ok=True); journal = []
            for label, result in agents:
                journal.append(dict(type='started', agentId=label, label=label))
                if result != 'busy': journal.append(dict(type='result', agentId=label, result=result))
                (home / f'agent-{label}.meta.json').write_text('{}'); os.utime(home / f'agent-{label}.meta.json', (time.time() - 60,) * 2)
                told = dict(type='user', message=dict(content='[Workflow harness] note\n\n  Check this mobile app idea: a tea timer\n  more'))
                old = dict(timestamp='2020-01-01T00:00:00Z', message=dict(content=[dict(type='tool_use', name='Bash', input={})]))
                step = dict(timestamp=now, type='assistant', message=dict(content=[dict(type='tool_use', id='t1', name='WebFetch', input=dict(url='https://apps.apple.com/x'))]))
                back = dict(timestamp=now, type='user', message=dict(content=[dict(type='tool_result', tool_use_id='t1', is_error=label == 'apps', content=[dict(type='text', text='page'), dict(type='text', text='[Image: source: /x/y.webp]'), dict(type='image', source=dict(media_type='image/png', data='QQ==')), dict(type='image', source=dict(media_type='text/html', data='QQ=='))])]))
                (home / f'agent-{label}.jsonl').write_text('\n'.join(map(json.dumps, [told, old, step, back])) + '\n{"half')
            (home / 'journal.jsonl').write_text('\n'.join(map(json.dumps, journal))); return home
        assert state()['sections'] == []
        run('wf_other', [('somebody else', {})]); assert state()['sections'] == []
        home = run('wf_1', [('market', {'a': 1}), ('apps', None), ('web', 'busy')]); now_state = state(); agents = now_state['sections'][0]['agents']
        assert [a['state'] for a in agents] == ['done', 'problem', 'working', 'pending'] and now_state['idea'] == 'a tea timer' and not now_state['brief']
        assert [s[1:3] for s in agents[0]['steps']] == [['Reading apps.apple.com', '']] and agents[1]['steps'][0][2] == 'error' and agents[0]['steps'][0][4] == 'web' and agents[0]['gave'] == ''
        assert agent('market') == dict(input='Check this mobile app idea: a tea timer\nmore', output={'a': 1}, pictures=['data:image/png;base64,QQ==']) and agents[0]['steps'][0][5] == 1
        one = agent('market', 0); assert one['input'] == dict(url='https://apps.apple.com/x') and one['output'] == 'page' and one['pictures'] == ['data:image/png;base64,QQ==']
        for wrong in (('nobody',), ('market', 9)):
            try: agent(*wrong); raise AssertionError(wrong)
            except (KeyError, IndexError): pass
        os.utime(home / 'agent-web.jsonl', (time.time() - QUIET - 5,) * 2); assert state()['sections'][0]['agents'][2]['state'] == 'quiet'
        palette = dict(light=dict(accent='#123456'), dark=dict(accent='#abcdef'))
        time.sleep(.05); run('wf_2', [('plan', dict(verdict='build', promise='p', palette=palette))]); resumed = state()
        assert resumed['brief'] == dict(promise='p', verdict='build', genre=None, palette=palette, palettes=None) and resumed['sections'][0]['agents'][3]['gave'] == '1 brief' and [a['state'] for a in resumed['sections'][0]['agents']] == ['done'] * 4
        ours = {'Origin': f'http://localhost:{PORT}', 'Content-Type': 'application/json'}; send = lambda head=ours, **said: answer(head, json.dumps(dict(dict(run='wf_2', build=True, look='Loud'), **said)))
        assert send() == 409 and not gate['answer']; gate['heard']['/another/app'] = time.time(); assert send() == 409; gate['heard'][''] = time.time(); assert send(dict(ours, Origin='https://evil.example')) == 403 and send(look='<b>') == 400 and send(notes={'market': 'x'}) == 400 and send(notes={'art': 'x' * 401}) == 400 and send(run='wf_1') == 409 and answer(ours, 'x') == 400
        assert state()['listening'] and state()['run'] == 'wf_2' and send(notes={'art': 'No cats'}) == 200 and taken('/another/app') is None and taken('') == dict(build=True, look='Loud', notes={'art': 'No cats'}) and taken('') is None; gate.update(heard={}, answer=None)
        options = [dict(palette, name=f'Tea {i}') for i in range(5)]
        run('wf_2', [('plan', dict(verdict='build', promise='p', palettes=options))])
        assert state()['brief']['palettes'] == options
        gate['heard'][''] = time.time()
        assert send() == 400 and all(send(paletteChoice=x) == 400 for x in [True, '2', 0, 6, 2.5, {}])
        assert taken('') is None and send(paletteChoice=4, notes={'art':'Ink'}) == 200
        assert taken('') == dict(build=True, look='Loud', paletteChoice=4, notes={'art':'Ink'})
        assert send(build=False) == 200 and not taken('')['build']
        gate.update(heard={}, answer=None)
        FRESH.write_text(json.dumps(dict(idea='a new idea', at=time.time() + 5))); assert state()['sections'] == [] and state()['idea'] == 'a new idea'; FRESH.unlink(); assert state()['sections']
        global DIR; DIR = '/another/app'; assert state()['sections'] == [] and state()['idea'] == 'app'; DIR = None; assert state()['sections'] and re.search(r'\[app folder: (/[^\]"\\]+)\]', 'x [app folder: /a/b-c] y')[1] == '/a/b-c'
        import hashlib; code = qr('exp://192.168.1.4:8081'); assert len(code) == 25 and hashlib.sha1(''.join(code).encode()).hexdigest()[:12] == '7017b0100812' and len(qr('x' * 78)) == 33 and review('/nowhere') is None  # this code was read back with the Mac's own QR reader
        time.sleep(.05); run('wf_3', [('foundation', {'files': ['a']}), ('art', 'busy')]); build = state()['sections'][1]['agents']; assert state()['brief'] and build[1]['state'] == 'working' and build[0]['gave'] == '1 file' and gave(dict(fixed=[1, 2])) == '2 fixes'
        assert 'widgets' not in [a['id'] for a in build]; time.sleep(.05); run('wf_4', [('foundation', {}), ('widgets', 'busy')]); assert [a['state'] for a in state()['sections'][1]['agents'] if a['id'] == 'widgets'] == ['working']
        time.sleep(.05); run('wf_5', [('foundation', {'files': ['a']}), ('fix', {'fixed': []})]); time.sleep(.05); run('wf_6', [('widgets', 'busy')]); later = {a['id']: a['state'] for a in state()['sections'][1]['agents']}
        row = lambda how: [(a['state'], a['job'][:6]) for a in section('Building', RUNS / 'p/s/subagents/workflows/wf_5/journal.jsonl', {}, how)[0]['agents'] if a['id'] == 'widgets']
        assert row('') == [] and row('queued') == [('pending', 'Queued')] and row('planned') == [('done', 'Home S')]
        assert later['widgets'] == 'working' and later['fix'] == 'done' and state()['brief'] and agent('widgets')['output'] is None
        gate['heard'][''] = time.time(); assert answer(ours, json.dumps(dict(run='wf_2', action='stop'))) == 200 and taken('') == dict(action='stop') and answer(ours, json.dumps(dict(run='wf_2', action='delete'))) == 400; gate.update(heard={}, answer=None)
    global checked, CHECKER; step = dict(id='key', title='Key', who='you', state='todo', detail=''); real = checked, CHECKER
    checked, CHECKER = (lambda folder: dict(steps=[step], next='key', app='x')), Path(__file__); import tempfile; app = Path(tempfile.mkdtemp()); (app / 'brand.json').write_text('{}')
    assert release('/nowhere') is None and state()['release'] is None; release(str(app)); waiting = released['busy']; waiting and waiting.join()
    assert release(str(app)) == dict(steps=[step], next='key', fields=dict(easProjectId='', siteUrl='')) and re.search(FOLDER, 'The app folder is /a b/c, a fresh copy of')[1] == '/a b/c'
    web = Path(tempfile.mkdtemp()); (web / 'brand.json').write_text('{}'); (web / 'next.config.ts').write_text(''); assert release(str(web)) is None and released['folder'] == str(app) and not released['busy']  # a web app has no App Store stage, and none is looked up
    (app / 'app.config.js').write_text(''); phone = release(str(app)); assert phone['next'] == 'review' and [s['id'] for s in phone['steps']] == ['review', 'key', 'install']
    def after(*marks, build='unknown', key='done'):
        for m in ('tried', 'installed'): (app / '.expo' / m).unlink(missing_ok=True)
        (app / '.expo').mkdir(exist_ok=True); [(app / '.expo' / m).touch() for m in marks]
        released['found'] = dict(steps=[dict(step, state=key), dict(step, id='website'), dict(step, id='build', phase='release', state=build), dict(step, id='text', phase='release')], next='website', app='x'); return release(str(app))
    assert [s['id'] for s in after()['steps']] == ['review', 'key', 'website', 'build', 'install', 'text']
    assert [s['id'] for s in after()['steps'] if s.get('hold')] == ['website', 'build', 'install', 'text'] and not [s for s in after('tried')['steps'] if s.get('hold')]
    assert [after(*m, **k)['next'] for m, k in (((), {}), (('tried',), dict(key='todo')), (('tried',), {}), (('tried',), dict(build='done')), (('tried', 'installed'), dict(build='done')))] == ['review', 'key', 'build', 'install', 'website']; checked, CHECKER = real
    for sort in ('mobile app', 'web app', 'website'): assert re.search(IDEA, json.dumps(f'Check this {sort} idea: a tea timer\nmore'))[1] == 'a tea timer'
    assert not re.search('iPhone|Liquid Glass|App Store', str(TEAMS))  # these words show for every kind
    brand = app / 'brand.json'; brand.write_text('{\n  "easProjectId": "",\n  "name": "x"\n}'); save = lambda head=ours, **said: field(head, json.dumps(said), str(app)); good = '0a1b2c3d-1111-2222-3333-444455556666'
    assert save(dict(ours, Origin='https://evil.example'), key='easProjectId', value=good) == 403 and save(key='name', value='y') == 400 and save(key='easProjectId', value='x"y') == 400 and save(key='siteUrl', value='https://a.example') == 409
    assert save(key='easProjectId', value=good) == 200 and json.loads(brand.read_text()) == dict(easProjectId=good, name='x') and not re.fullmatch(FIELDS['siteUrl'], 'https://a.example/') and re.fullmatch(FIELDS['siteUrl'], 'https://a-b.vercel.app')
    print('PASS live screen')
    from test_swarm import test as test_swarm
    test_swarm()
    from test_ticket_watch import test as test_ticket_watch
    test_ticket_watch()

if __name__ == '__main__':
    if sys.argv[1:] == ['test']: test(); sys.exit()
    if sys.argv[1:2] == ['new']: FRESH.write_text(json.dumps(dict(idea=' '.join(sys.argv[2:])[:300], at=time.time()))); sys.exit()
    if sys.argv[1:2] == ['review']:
        if len(sys.argv) != 4 or not sys.argv[3].isdigit(): sys.exit('Usage: python3 live.py review <app folder> <port>')
        (Path(sys.argv[2]) / '.expo').mkdir(exist_ok=True); (Path(sys.argv[2]) / '.expo/review.json').write_text(json.dumps(dict(port=int(sys.argv[3])))); sys.exit()
    if sys.argv[1:2] == ['mark']:
        if len(sys.argv) != 4 or sys.argv[2] not in ('tried', 'installed'): sys.exit('Usage: python3 live.py mark <tried|installed> <app folder>')
        (Path(sys.argv[3]) / '.expo').mkdir(exist_ok=True); (Path(sys.argv[3]) / '.expo' / sys.argv[2]).touch(); sys.exit()
    if sys.argv[1:2] == ['widgets']:
        if len(sys.argv) != 3: sys.exit('Usage: python3 live.py widgets <app folder>')
        (Path(sys.argv[2]) / '.expo').mkdir(exist_ok=True); (Path(sys.argv[2]) / '.expo/widgets').touch(); sys.exit()
    if sys.argv[1:2] == ['wait']: wait(sys.argv[2]) if len(sys.argv) == 3 else sys.exit('Usage: python3 live.py wait <app folder>'); sys.exit()
    DIR = sys.argv[1].rstrip('/') if sys.argv[1:] else None
    if DIR and not DIR.startswith('/'): sys.exit('Usage: python3 live.py </full/path/to/the/app>')
    for PORT in PORTS:  # one screen per app: take the first free port, unless this app's screen is already up
        try: server = ThreadingHTTPServer(('127.0.0.1', PORT), Page); break
        except OSError:
            if (ask(PORT, '/state') or {}).get('dir') == (DIR or ''): sys.exit(f'Already running: http://localhost:{PORT}')
    else: sys.exit(f'Ports {PORTS[0]} to {PORTS[-1]} are all taken. Close a screen you no longer need.')
    print(f'http://localhost:{PORT}', flush=True); server.timeout = 30
    while time.time() - Page.seen < 1800: server.handle_request()
