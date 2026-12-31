"""Read-only projection of Ticket Watch's local development and shipping records."""
import json, os, re
from functools import lru_cache
from pathlib import Path

PHASES = {'planning': 0, 'plan-ready': 0, 'developing': 1, 'integrating': 2,
          'testing': 3, 'reviewing': 4, 'ready': 5, 'applied': 5}
ROLES = {'planner': 0, 'developer': 1, 'coordinator': 2, 'tester': 3, 'checks': 3, 'reviewer': 4}
STOPPED = ('failed', 'cancelled', 'interrupted')

def record(path):
    if path.is_symlink() or not path.is_file() or path.stat().st_size > 16 * 1024 * 1024:
        return {}
    data = json.loads(path.read_bytes())
    return data if isinstance(data, dict) else {}

@lru_cache(maxsize=128)
def run_summary(path, modified):
    run = record(path)
    request = run.get('request')
    if run.get('id') != path.parent.name or not isinstance(request, dict) or request.get('pr'):
        return None
    key, status = request.get('ticketKey'), run.get('status')
    if not isinstance(key, str) or not re.fullmatch(r'[A-Za-z][A-Za-z0-9_]{0,100}-[0-9]{1,20}', key):
        return None
    if status not in PHASES and status not in STOPPED:
        return None
    agents = run.get('agents')
    if not isinstance(agents, list) or not all(isinstance(a, dict) for a in agents):
        return None
    phase = PHASES.get(status)
    if phase is None:
        phase = PHASES.get(run.get('interruptedPhase'))
        if phase is None:
            phase = max((ROLES.get(a.get('role'), 0) for a in agents if a.get('status') != 'pending'), default=0)
    workers = {a.get('id'): a.get('status') for a in agents if a.get('role') == 'developer'}
    tasks = []
    for task in (run.get('plan') or {}).get('tasks', [])[:4]:
        state = workers.get(task['id'], 'pending')
        if isinstance(task.get('title'), str) and state in ('pending', 'running', 'done', *STOPPED):
            tasks.append(dict(title=task['title'][:160], state=state))
    runner = (run.get('config') or {}).get('runner')
    code = run.get('testExitCode')
    return dict(id=run['id'], key=key, status=status, phase=phase, tasks=tasks,
                runner=runner if runner in ('claude', 'codex', 'devin') else None,
                exitCode=code if type(code) is int else None)

def shipping(path, started):
    # Shipping files are keyed by ticket, not run. Never carry an old PR into a new run.
    if not path.is_file() or path.stat().st_mtime_ns < started * 1_000_000:
        return None
    report = record(path)
    outcome = report.get('outcome')
    if outcome not in ('shipped', 'ship ✗', 'Outcome unknown'):
        return None
    attempt = report.get('attempt') or {}
    url = attempt.get('prUrl') or (report.get('prUrl') if outcome == 'shipped' else None)
    match = re.fullmatch(r'https?://[^\s?#]+/(?:pull|pulls|pull-requests|merge_requests)/([0-9]+)', url or '')
    return dict(outcome=outcome, pr=match[1] if match else None)

def snapshot():
    home = Path.home()
    base = home / '.claude/ticket-watch'
    data = Path(os.environ.get('XDG_DATA_HOME') or home / '.local/share') / 'ticket-watch'
    if os.name == 'nt':
        data = Path(os.environ.get('LOCALAPPDATA') or home / 'AppData/Local') / 'ticket-watch'
    paths = {}
    for folder in (data / 'development', base / 'development'):
        if folder.is_dir():
            for child in folder.iterdir():
                if re.fullmatch(r'[0-9]{1,15}-[a-f0-9]{8}', child.name) and not child.is_symlink():
                    paths.setdefault(child.name, child / 'run.json')
    runs, seen = [], set()
    for name in sorted(paths, key=lambda n: int(n.split('-')[0]), reverse=True):
        path = paths[name]
        try:
            run = run_summary(path, path.stat().st_mtime_ns)
        except (OSError, ValueError, KeyError, TypeError, AttributeError, RecursionError):
            continue
        if not run:
            continue
        key = run['key']
        ship = None
        if key not in seen and run['phase'] == 5:
            try:
                ship = shipping(base / 'shipping' / (key + '.json'), int(name.split('-')[0]))
            except (OSError, ValueError, TypeError, AttributeError, RecursionError):
                pass
        seen.add(key)
        runs.append(dict(run, shipping=ship))
        # Keep each dashboard refresh bounded to the 50 most recent ticket runs.
        if len(runs) == 50:
            break
    return runs
