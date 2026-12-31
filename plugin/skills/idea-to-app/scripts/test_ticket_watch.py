import json, os, tempfile
from pathlib import Path
from unittest.mock import patch
from ticket_watch import snapshot

def test():
    with tempfile.TemporaryDirectory() as folder, patch.dict(os.environ, {'HOME': folder, 'XDG_DATA_HOME': folder, 'LOCALAPPDATA': folder}):
        home = Path(folder)
        base = home / '.claude/ticket-watch'
        def save(root, number, **updates):
            name = f'{number}-abcdef12'
            path = root / 'development' / name / 'run.json'
            path.parent.mkdir(parents=True, exist_ok=True)
            run = dict(id=name, status='ready', request=dict(ticketKey='FIX-42', goal='private'),
                       config=dict(runner='codex', token='private'), diff='private', testExitCode=0,
                       plan=dict(tasks=[dict(id='page', title='Page the query', instructions='private')]),
                       agents=[dict(id='page', role='developer', status='done', logs=['private'])])
            path.write_text(json.dumps(run | updates))
            return path
        assert snapshot() == []
        data = home / 'ticket-watch'
        save(base, 1000, status='interrupted')
        save(data, 1000)
        save(base, 900, status='failed', testExitCode=1, agents=[dict(role='tester', status='failed')])
        save(data, 2000, request=dict(ticketKey='FIX-42', pr={'target': 'private'}))
        save(data, 3000, request={})
        save(data, 4000).write_text('{')
        report = base / 'shipping/FIX-42.json'
        report.parent.mkdir()
        report.write_text(json.dumps(dict(outcome='shipped', prUrl='https://private/a/pull-requests/42')))
        current, older = snapshot()
        assert current['phase'] == 5 and current['shipping'] == dict(outcome='shipped', pr='42')
        assert current['tasks'] == [dict(title='Page the query', state='done')]
        assert older['phase'] == 3 and not older['shipping'] and 'private' not in json.dumps(snapshot())
        os.utime(report, (1, 1))
        save(data, 1500)
        assert not any(run['shipping'] for run in snapshot())
        report.write_text(json.dumps(dict(outcome='ship ✗', prUrl='https://private/a/pull/99')))
        assert snapshot()[0]['shipping'] == dict(outcome='ship ✗', pr=None)
    print('PASS Ticket Watch')

if __name__ == '__main__':
    test()
