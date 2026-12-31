"""Read local agent activity. Keep exchange text separate from graph metadata."""
import hashlib, json, os, re, shlex, sqlite3, threading, time
from contextlib import closing
from datetime import datetime
from pathlib import Path

DAY = 86400
cache, messages, lock = {}, {}, threading.Lock()


def stamp(value):
    try: return datetime.fromisoformat(str(value).replace('Z', '+00:00')).timestamp()
    except (ValueError, OverflowError, OSError): return 0


def rows(path):
    with path.open('rb') as file:
        for line in file:
            try: entry = json.loads(line)
            except (ValueError, RecursionError): continue  # the last record may be incomplete
            if isinstance(entry, dict): yield entry


def obj(value):
    if isinstance(value, str):
        try: value = json.loads(value)
        except ValueError: return {}
    return value if isinstance(value, dict) else {}


def key(tool, uid):
    if isinstance(uid, str) and re.fullmatch(r'[\w.@/-]{1,160}', uid):
        return f'{tool}:{uid}'
    return ''


def node(tool, uid, cwd, at, parent='', name=''):
    return dict(id=key(tool, uid), tool=tool, repo=Path(cwd or '').name[:100], at=at,
                parent=parent, name=str(name or '')[:48], action='Started', done=False)


def event(source, target, kind, at, body=None):
    e = dict(source=source, target=target, kind=kind, at=at)
    if kind in ('message','spawn','result') and isinstance(body, str) and body.strip():
        e['body'] = body if len(body) <= 4000 else body[:4000] + '\n…'
    return e


def message(source, target, at, kind='message'):
    with lock:
        return messages.get((source, target, at, kind))


def summary(result):
    """Only the agent's own reply or notes, never a dump of the tool output."""
    if isinstance(result, str): return result
    if not isinstance(result, dict): return None
    for field in ('summary', 'message', 'notes', 'verdict'):
        value = result.get(field)
        if isinstance(value, list): value = '\n'.join(s for s in value if isinstance(s, str))
        if isinstance(value, str) and value.strip(): return value


def activity(n, at, action, done=False):
    if at >= n['at']:
        n.update(at=at, action=action, done=done)


class MCP:
    """Pair calls within one transcript. Only counts and protocol metadata leave here."""
    def __init__(self, caller, links):
        self.caller, self.links, self.calls = caller, links, {}

    def named(self, uid, at, name, args, namespace=None):
        if isinstance(namespace, str) and namespace.startswith('mcp__'):
            self.request(uid, at, namespace[5:], name, args)
        elif isinstance(name, str) and name.startswith('mcp__'):
            server, _, method = name[5:].partition('__')
            self.request(uid, at, server, method, args)

    def request(self, uid, at, server, method, args):
        if not all(isinstance(v, str) and re.fullmatch(r'[\w.-]{1,128}', v) for v in (server, method)): return
        if not isinstance(uid, str) or not uid: return
        if uid in self.calls: return
        e = event(self.caller['id'], key('MCP', server.lower()), 'request', at)
        # A resumed session can span files. Keep its call IDs stable and opaque.
        # Devin's export timestamps are generation starts. Its database has the actual tool turns.
        identity = uid if self.caller['tool']=='Devin' else [uid, at]
        call = hashlib.blake2s(json.dumps(identity).encode(), digest_size=12).hexdigest()
        e.update(method=method, arguments=len(obj(args)), call=call, pending=True)
        self.calls[uid] = e
        self.links.append(e)
        activity(self.caller, at, 'Requested ' + method)

    def response(self, uid, at, result, ms=None, failed=False):
        req = self.calls.get(uid) if isinstance(uid, str) else None
        if not req or not req.pop('pending', False): return
        e = event(req['target'], req['source'], 'response', at)
        e.update(method=req['method'], call=req['call'])
        if ms is None and at > req['at']:
            ms = round((at - req['at']) * 1000)
            if result.get('batch'): e['batch'] = True
        if ms is not None: e['ms'] = ms
        if failed or any(result.get(k) for k in ('isError', 'is_error', 'error', 'Err')): e['error'] = True
        if isinstance(result.get('content'), list): e['blocks'] = len(result['content'])
        self.links.append(e)
        activity(self.caller, at, 'MCP error' if e.get('error') else 'Received ' + e['method'])

    def codex_item(self, item, at, completed):
        duration = item.get('duration')
        ms = None
        if isinstance(duration, dict):
            seconds, nanos = duration.get('secs', 0), duration.get('nanos', 0)
            if isinstance(seconds, int) and 0 <= seconds <= DAY and isinstance(nanos, int) and 0 <= nanos < 10**9:
                ms = seconds * 1000 + round(nanos / 10**6)
        # Some Codex runs emit only the completion, others also log function_call.
        uid = item.get('id') or item.get('call_id')
        invocation = obj(item.get('invocation')) or item
        self.request(uid, at - (ms or 0)/1000, invocation.get('server'), invocation.get('tool'), invocation.get('arguments'))
        if completed:
            result = obj(item.get('result'))
            self.response(uid, at, obj(result.get('Ok')) or result, ms, item.get('status') in ('failed', 'cancelled'))


def command(n, links, at, cmd):
    # Only an explicit target identifies another session. Never infer one from a cwd.
    if not isinstance(cmd, str): return
    try: words = shlex.split(cmd)
    except ValueError: return
    if not words: return
    tool = {'codex': 'Codex', 'claude': 'Claude Code', 'devin': 'Devin'}.get(Path(words[0]).name)
    if not tool: return
    activity(n, at, 'Called ' + tool)
    for i in range(1, min(len(words)-1, 5)):
        if words[i] in ('resume', '--resume', '--session-id', '-r'):
            links.append(event(n['id'], key(tool, words[i+1]), 'call', at))
            return


def codex(path, modified):
    entries = rows(path)
    header = next((e for e in entries if e.get('type') == 'session_meta'), {})
    meta = header.get('payload') or {}
    sub = obj(obj(meta.get('source')).get('subagent'))
    spawn = obj(sub.get('thread_spawn'))
    parent = key('Codex', meta.get('parent_thread_id') or spawn.get('parent_thread_id'))
    start = stamp(meta.get('timestamp') or header.get('timestamp'))
    n = node('Codex', meta.get('id') or meta.get('session_id'), meta.get('cwd'), start, parent,
             meta.get('agent_nickname') or spawn.get('agent_nickname') or spawn.get('agent_role') or sub.get('other'))
    n['path'] = meta.get('agent_path') or spawn.get('agent_path')
    links, calls, handled = [], {}, set()
    mcp = MCP(n, links)
    for row in entries:
        p, at = row.get('payload') or {}, stamp(row.get('timestamp'))
        if not isinstance(p, dict) or not at or at < start: continue
        kind = p.get('type')
        if kind in ('task_complete', 'turn_aborted', 'turn_complete'):
            activity(n, at, 'Stopped' if kind == 'turn_aborted' else 'Turn finished', True)
        elif kind in ('task_started', 'user_message', 'agent_message'):
            activity(n, at, 'Working')
        elif kind == 'function_call':
            name, args = p.get('name'), obj(p.get('arguments'))
            activity(n, at, 'Using a tool')
            mcp.named(p.get('call_id'), at, name, args, p.get('namespace'))
            if name in ('send_input', 'send_message', 'followup_task', 'spawn_agent', 'close_agent'):
                calls[p.get('call_id')] = (name, args.get('id') or args.get('target'), at, args.get('message'))
            if name in ('shell_command', 'exec_command'): command(n, links, at, args.get('cmd') or args.get('command'))
        elif kind == 'function_call_output' and p.get('call_id') in calls:
            name, target, sent, body = calls[p['call_id']]
            result = obj(p.get('output'))
            if name == 'spawn_agent': calls[p['call_id']] = (name, result.get('agent_id'), sent, body)
            if result.get('error'): calls.pop(p['call_id'])
        elif kind == 'function_call_output':
            if p.get('call_id') in mcp.calls:
                mcp.response(p['call_id'], at, obj(p.get('output')))
        elif kind in ('mcp_tool_call_begin', 'mcp_tool_call_end'):
            mcp.codex_item(p, at, kind == 'mcp_tool_call_end')
        elif kind in ('item_started', 'item_completed'):
            item = p.get('item') or {}
            what = item.get('type')
            if what == 'McpToolCall':
                mcp.codex_item(item, at, kind == 'item_completed')
            elif kind == 'item_started': continue
            elif what == 'CommandExecution':
                activity(n, at, 'Ran a command')
                command(n, links, at, item.get('command'))
            elif what in ('FileChange', 'AgentMessage'):
                activity(n, at, dict(FileChange='Edited files', AgentMessage='Replied')[what])
            elif what == 'CollabAgentToolCall':
                handled.add(item.get('id'))
                if item.get('status') == 'failed': continue
                activity(n, at, 'Coordinated agents')
                body = calls.get(item.get('id'), (None,))[-1] or item.get('message')
                action = {'spawn_agent':'spawn', 'send_input':'message', 'send_message':'message',
                          'spawnAgent':'spawn', 'sendInput':'message', 'closeAgent':'close',
                          'wait':'wait', 'wait_agent':'wait', 'close_agent':'close'}.get(item.get('tool'))
                source = key('Codex', item.get('sender_thread_id')) or n['id']
                for target in item.get('receiver_thread_ids') or []:
                    if action: links.append(event(source, key('Codex', target), action, at, body))
                    status = obj(item.get('agents_states')).get(target)
                    if action == 'wait' and isinstance(status, dict) and 'completed' in status:
                        links.append(event(key('Codex', target), source, 'result', at, summary(status['completed'])))
        elif kind in ('collab_agent_spawn_end', 'collab_agent_interaction_end', 'collab_close_end'):
            handled.add(p.get('call_id'))
            activity(n, at, 'Coordinated agents')
            action = {'collab_agent_spawn_end':'spawn', 'collab_agent_interaction_end':'message', 'collab_close_end':'close'}[kind]
            links.append(event(key('Codex', p.get('sender_thread_id')) or n['id'],
                               key('Codex', p.get('new_thread_id') or p.get('receiver_thread_id')), action, at,
                               calls.get(p.get('call_id'), (None,))[-1] or p.get('message')))
    for call, (name, target, at, body) in calls.items():
        if call not in handled:
            action = {'spawn_agent':'spawn', 'close_agent':'close'}.get(name, 'message')
            links.append(event(n['id'], key('Codex', target), action, at, body))
    if not n['at']: n['at'] = modified
    if parent: links.append(event(parent, n['id'], 'spawn', start or n['at']))
    return [n], links


def claude(path, modified):
    child = path.parent.name == 'subagents' or path.parent.name.startswith('wf_')
    session = (path.parents[3] if path.parent.name.startswith('wf_') else path.parents[1]).name if child else path.stem
    uid = path.stem[6:] if child else session
    meta = path.with_suffix('.meta.json')
    details = obj(meta.read_text()) if child and meta.is_file() and not meta.is_symlink() else {}
    parent = key('Claude Code', details.get('parentAgentId') or session) if child else ''
    n = node('Claude Code', uid, '', 0, parent, details.get('agentType'))
    links, start, names = [], 0, {}
    mcp = MCP(n, links)
    for row in rows(path):
        if child and row.get('agentId', uid) != uid: continue
        if row.get('cwd') and not n['repo']: n['repo'] = Path(row['cwd']).name[:100]
        at = stamp(row.get('timestamp'))
        if not at: continue
        start = start or at
        msg = row.get('message') or {}
        if not isinstance(msg, dict): continue
        if row.get('type') in ('user', 'assistant'):
            end = msg.get('stop_reason') == 'end_turn'
            activity(n, at, 'Turn finished' if end else 'Working', end)
        result = row.get('toolUseResult')
        if isinstance(result, dict) and result.get('agentId'):
            other = key('Claude Code', result['agentId'])
            if result.get('status') == 'completed':
                links.append(event(other, n['id'], 'result', at, summary(result.get('handback'))))
            for b in msg.get('content') or []:
                if isinstance(b, dict) and b.get('tool_use_id') in names:
                    alias, description, sent = names[b['tool_use_id']]
                    links.append(event(n['id'], other, 'spawn', sent, description) | dict(alias=alias))
        if not isinstance(msg.get('content'), list): continue
        for b in msg['content']:
            if not isinstance(b, dict): continue
            if b.get('type') == 'tool_result':
                mcp.response(b.get('tool_use_id'), at, b)
            if b.get('type') != 'tool_use': continue
            tool, args = b.get('name'), b.get('input') or {}
            activity(n, at, {'Read':'Read a file','Edit':'Edited a file','Write':'Wrote a file','Bash':'Ran a command',
                             'SendMessage':'Sent a message','Agent':'Started an agent','Task':'Started an agent'}.get(tool, 'Used a tool'))
            mcp.named(b.get('id'), at, tool, args)
            if tool in ('Agent','Task'): names[b.get('id')] = args.get('name'), args.get('description'), at
            if tool == 'Bash': command(n, links, at, args.get('command'))
            if tool == 'SendMessage':
                target = args.get('to') or args.get('recipient')
                links.append(event(n['id'], key('Claude Code', target), 'message', at, args.get('message') or args.get('content')))
    if not start: return [], []
    if not n['at']: n['at'] = modified
    if child:
        links.append(event(parent, n['id'], 'spawn', start or modified, details.get('description')))
        if details.get('finished'): n.update(done=True, action='Finished')
    return [n], links


def workflow(path, modified):
    parent = key('Claude Code', path.parents[3].name)
    links = []
    for row in rows(path):
        child = key('Claude Code', row.get('agentId'))
        at = stamp(row.get('timestamp'))
        if row.get('type') == 'started':
            links.append(event(parent, child, 'spawn', at) | dict(alias=row.get('label')))
        if row.get('type') == 'result': links.append(event(child, parent, 'result', at, summary(row.get('result'))))
    return [], links


def devin(path, modified):
    return devin_steps(json.loads(path.read_bytes()), modified)


def devin_steps(record, modified):
    extra = record.get('extra') or {}
    n = node('Devin', record.get('session_id'), extra.get('cwd'), 0, key('Devin', extra.get('parent_session_id')))
    links, children, calls = [], {}, {}
    mcp = MCP(n, links)
    for step in record.get('steps') or []:
        at = stamp(step.get('timestamp')) or modified
        if step.get('source') == 'system':
            if not n['repo']:
                folder = re.search(r'Current workspace directories:\s*\n[ \t]*(/[^\n]+)', str(step.get('message')))
                if folder: n['repo'] = Path(folder[1].strip()).name[:100]
            continue
        activity(n, at, 'Working')
        for tool in step.get('tool_calls') or []:
            name, args = tool.get('function_name'), obj(tool.get('arguments'))
            activity(n, at, {'read':'Read a file','edit':'Edited a file','exec':'Ran a command','run_subagent':'Started an agent',
                             'read_subagent':'Checked an agent'}.get(name, 'Used a tool'))
            if name == 'exec': command(n, links, at, args.get('command'))
            if name in ('mcp_call_tool', 'mcp_list_tools'):
                method = args.get('tool_name') if name == 'mcp_call_tool' else 'list_tools'
                mcp.request(tool.get('tool_call_id'), at, args.get('server_name'), method, args.get('arguments'))
            else:
                mcp.named(tool.get('tool_call_id'), at, name, args)
            if name in ('run_subagent','read_subagent','send_message','message_subagent'):
                calls[tool['tool_call_id']] = (name, args, at)
        for result in (step.get('observation') or {}).get('results', []):
            ms = result.get('duration_ms')
            if not isinstance(ms,(int,float)) or not 0<=ms<=DAY*1000: ms = None
            returned = stamp(result.get('timestamp')) or at+(ms or 0)/1000
            mcp.response(result.get('source_call_id'), returned, result, ms)
            call = calls.get(result.get('source_call_id'))
            if not call: continue
            name, args, sent = call
            def connect(source, target, kind, when, body=None):
                links.append(event(source, target, kind, when, body) | {'_turn': result['source_call_id']})
            content = str(result.get('content'))
            if name == 'run_subagent':
                match = re.search(r'\bagent_id=([\w-]+)', content)
                uid = match[1] if match else result['source_call_id']
                child = node('Devin', uid, n['repo'], sent, n['id'], args.get('profile') or 'Subagent')
                children[child['id']] = child
                connect(n['id'], child['id'], 'spawn', sent, args.get('title') or args.get('task'))
                if match: continue
            else:
                child = children.get(key('Devin', args.get('agent_id')))
                if not child: continue
                if name != 'read_subagent':
                    connect(n['id'], child['id'], 'message', sent, args.get('message'))
                    continue
                if re.search(r'\b(still running|status[=: ]+running)\b', content[:120], re.I):
                    connect(n['id'], child['id'], 'wait', returned)
                    continue
            activity(child, returned, 'Returned a result', True)
            connect(child['id'], n['id'], 'result', returned, summary(result))
    if not n['at']: n['at'] = modified
    if record.get('final_metrics'): n.update(done=True, action='Turn finished')
    return [n, *children.values()], links


def devin_session(db, sid, cwd, updated, main, heads, now):
    # The same turn can occur in several snapshots of a chain. Count its call ID once.
    parents, turns, answers = {}, {}, {}
    for idx, parent, raw in db.execute("""SELECT node_id,parent_node_id,
            CASE WHEN created_at>=? AND (instr(chat_message,'"tool_call_id"') OR instr(chat_message,'"tool_calls"'))
            THEN chat_message END FROM message_nodes WHERE session_id=? ORDER BY node_id""", (now-DAY, sid)):
        parents[idx] = parent
        if not raw: continue
        msg = obj(raw)
        at = obj(msg.get('metadata')).get('created_at')
        if stamp(at)<now-DAY: continue
        if msg.get('tool_call_id'):
            answers[msg['tool_call_id']] = (at, msg.get('content'))
        calls = msg.get('tool_calls') or []
        for t in calls:
            name = t.get('name') or ''
            if name.startswith('mcp') or name in ('run_subagent','read_subagent','send_message','message_subagent'):
                turns.setdefault(t['id'],{})[idx] = (at, name, t.get('arguments'), len(calls)>1)
    # Walk the main branch first. Inherited history belongs to its original caller.
    owner = {}
    for actor, head in [(sid, main), *heads]:
        while head in parents and head not in owner:
            owner[head] = actor
            head = parents[head]
    steps = {actor:[] for actor in [sid, *(child for child,_ in heads)]}
    for uid,copies in turns.items():
        idx = next((i for i in copies if i in owner), next(iter(copies)))
        at,name,args,batch = copies[idx]
        actor = owner.get(idx, sid)
        call = dict(tool_call_id=uid, function_name=name, arguments=args)
        step = dict(timestamp=at, tool_calls=[call])
        if uid in answers:
            end, content = answers[uid]
            status = db.execute('SELECT tool_call_update_json FROM tool_call_state WHERE session_id=? AND tool_call_id=?',
                                (sid,uid)).fetchone()
            failed = status and obj(status[0]).get('status') in ('failed','cancelled')
            result = dict(source_call_id=uid, timestamp=end, batch=batch, is_error=failed)
            if name in ('run_subagent','read_subagent'): result['content'] = content
            step['observation'] = dict(results=[result])
        steps[actor].append(step)
    nodes, links = [], []
    for actor, history in steps.items():
        extra = dict(cwd=cwd, parent_session_id=sid if actor!=sid else None)
        group, events = devin_steps(dict(session_id=actor,extra=extra,steps=history),updated)
        if not history and actor==sid: group[0]['action']='Session activity'
        if actor!=sid and not history and any(n['id']==group[0]['id'] for n in nodes): continue
        nodes.extend(group)
        links.extend(events)
    return nodes, links


def devin_database(path, now, current):
    """Optional read-only local source. Older CLI installations may only have exports."""
    records = {}
    if not path.is_file() or path.is_symlink(): return records
    try:
        with closing(sqlite3.connect(path.absolute().as_uri()+'?mode=ro',uri=True,timeout=.15)) as db:
            db.execute('PRAGMA query_only=ON')
            db.execute('PRAGMA trusted_schema=OFF')
            db.execute('BEGIN')
            for sid,cwd,updated,main,version in db.execute("""SELECT id,working_directory,last_activity_at,main_chain_id,
                    (SELECT max(row_id) FROM message_nodes WHERE session_id=s.id) FROM sessions s
                    WHERE last_activity_at>=? AND hidden=0""",(now-DAY,)):
                heads = db.execute('SELECT agent_id,chain_node_id FROM subagent_heads WHERE session_id=?',(sid,)).fetchall()
                k, mark = (path,sid), (updated,main,version,heads)
                if k in cache and cache[k][0]==mark: current[k] = cache[k]
                else: current[k] = mark, devin_session(db,sid,cwd,updated,main,heads,now)
                records[key('Devin',sid)] = current[k][1]
    except (sqlite3.Error, OSError, ValueError, TypeError, KeyError, AttributeError, RecursionError):
        pass
    return records


def graph(records, now):
    nodes, links, aliases = {}, [], {}
    messages.clear()
    for group, events in records:
        for n in group:
            if not n['id']: continue
            if n['id'] in nodes:
                activity(nodes[n['id']], n['at'], n['action'], n['done'])
            else: nodes[n['id']] = n.copy()
        links.extend(e for e in events if e['source'] and e['target'] and e['source'] != e['target'])
    # Only resolve a teammate name within its own session. Names can repeat across repos.
    for e in links:
        if e['kind'] != 'spawn' or e['target'] not in nodes: continue
        child = nodes[e['target']]
        if e['source'] in nodes and not child['parent']: child['parent'] = e['source']
        alias = e.get('alias')
        if isinstance(alias, str) and alias: child['name'] = alias[:48]
    for n in list(nodes.values()):
        if n['parent'] and n['parent'] not in nodes:
            # A long-running child can outlive its parent's file in the activity window.
            parent = node(n['tool'], n['parent'].split(':', 1)[1], n['repo'], 0)
            parent.update(action='Parent session')
            nodes[n['parent']] = parent
    roots = {}
    for n in nodes.values():
        root, seen = n, set()
        while root['parent'] and root['id'] not in seen:
            seen.add(root['id'])
            root = nodes[root['parent']]
        roots[n['id']] = root['id']
        path = n.pop('path', None)
        if n['tool'] == 'Codex' and not n['parent']: path = '/root'
        for name in (path, path.rsplit('/', 1)[-1] if isinstance(path, str) else None, n['name']):
            value = key(n['tool'], name)
            if not value: continue
            pair = (root['id'], value)
            if aliases.setdefault(pair, n['id']) != n['id']: aliases[pair] = ''
    events = {}
    for link in links:
        e = link.copy()
        e.pop('alias', None)
        e.pop('_turn', None)
        kind = e['kind']
        if kind in ('request', 'response'):
            caller, server = (e['source'], e['target']) if kind == 'request' else (e['target'], e['source'])
            if caller not in nodes or e['at'] < now - DAY: continue
            if server not in nodes:
                name = server.split(':', 1)[1]
                nodes[server] = node('MCP', name, '', 0, name=name)
            activity(nodes[server], e['at'], e['method'])
        source = nodes.get(e['source'])
        if not source: continue
        if e['target'] not in nodes:
            e['target'] = aliases.get((roots[source['id']], e['target']))
        target = nodes.get(e['target'])
        if not target or source == target: continue
        if kind == 'result':
            e['at'] = e['at'] or source['at']
            activity(source, e['at'], 'Returned a result', True)
        if kind == 'close': activity(target, e['at'], 'Stopped', True)
        if kind == 'spawn': e['at'] = e['at'] or target['at']
        if e['at'] < now - DAY and kind != 'spawn': continue
        pair = (source['id'], target['id'], kind, 0 if kind == 'spawn' else e['at'])
        if 'call' in e: pair += (e['call'],)
        # A child transcript and its parent journal can describe the same launch.
        if pair in events:
            previous = events[pair]
            e['at'] = min(previous['at'], e['at'])
            if 'body' in previous: e['body'] = previous['body']
        events[pair] = e
    for e in events.values():
        if 'body' in e:
            messages[e['source'], e['target'], e['at'], e['kind']] = e.pop('body')
            e['readable'] = True
    for n in nodes.values():
        if n['parent'] in nodes:
            parent = nodes[n['parent']]
            if not n['repo']: n['repo'] = parent['repo']
            pair = (n['parent'], n['id'], 'spawn', 0)
            events.setdefault(pair, event(n['parent'], n['id'], 'spawn', n['at']))
        else: n['parent'] = ''
    # Newest first, including replies recorded in the same step as their request.
    return dict(now=now, nodes=list(nodes.values()), events=sorted(events.values(), key=lambda e: (-e['at'], e['kind']=='request')))


def inbox():
    return Path(os.environ.get('XDG_DATA_HOME', Path.home()/'.local/share'))/'idea-to-app/swarm'


def remote_record(packet, host, now):
    """Rebuild an untrusted remote snapshot with host-scoped IDs and shared MCP names."""
    nodes, links, ids = [], [], {}
    if not re.fullmatch(r'[\w.-]{1,40}',host): raise ValueError('Invalid source name')
    for item in packet['nodes']:
        tool = item['tool']
        if tool not in ('Codex','Devin','Claude Code','MCP'): continue
        original = item['id']
        uid = original.removeprefix(tool+':')
        if key(tool,uid)!=original: continue
        if tool=='MCP':
            ids[original] = original
            continue
        at = item['at']
        if not isinstance(at,(int,float)) or not 0<=at<=now+60: continue
        n = node(tool,host+'/'+uid,item['repo'],at,item.get('parent'),item.get('name'))
        if not n['id']: continue
        ids[original] = n['id']
        n.update(host=host,done=item.get('done') is True,action=str(item.get('action',''))[:150])
        nodes.append(n)
    for n in nodes:
        n['parent'] = ids.get(n['parent'],'')
        if n['parent'].startswith('MCP:'): n['parent'] = ''
    for item in packet['events']:
        kind, at = item['kind'], item['at']
        if not isinstance(at,(int,float)) or not 0<=at<=now+60: continue
        source,target = ids.get(item['source']),ids.get(item['target'])
        if not source or not target: continue
        e = event(source,target,kind,at,item.get('body'))
        if kind in ('request','response'):
            if source.startswith('MCP:')!=(kind=='response') or target.startswith('MCP:')!=(kind=='request'): continue
            if not re.fullmatch(r'[\w.-]{1,128}',item['method']) or not re.fullmatch('[0-9a-f]{24}',item['call']): continue
            e.update(method=item['method'],call=item['call'],arguments=0)
            for k in ('arguments','ms','blocks'):
                if isinstance(item.get(k),(float,int)) and 0<=item[k]<=DAY*1000: e[k] = item[k]
            for k in ('error','batch','pending'):
                if item.get(k) is True: e[k] = True
        elif (kind not in ('spawn','message','result','call','wait','close')
              or source.startswith('MCP:') or target.startswith('MCP:')): continue
        links.append(e)
    return nodes,links


def snapshot(claude_dir, codex_dir=None, devin_dir=None, now=None, *, remote=None):
    if remote is None: remote = codex_dir is None and devin_dir is None
    now = now or time.time()
    codex_dir = codex_dir or Path(os.environ.get('CODEX_HOME', Path.home()/'.codex')) / 'sessions'
    devin_dir = devin_dir or Path(os.environ.get('XDG_DATA_HOME', Path.home()/'.local/share')) / 'devin/cli/transcripts'
    sources = [(claude_dir, '*/*.jsonl', claude), (claude_dir, '*/*/subagents/agent-*.jsonl', claude),
               (claude_dir, '*/*/subagents/workflows/wf_*/agent-*.jsonl', claude),
               (claude_dir, '*/*/subagents/workflows/wf_*/journal.jsonl', workflow),
               (codex_dir, '*/*/*/rollout-*.jsonl', codex), (devin_dir, '*.json', devin)]
    with lock:
        current = {}
        for root, pattern, read in sources:
            for path in root.glob(pattern):
                try:
                    stat = path.stat()
                    if stat.st_mtime < now - DAY or path.is_symlink() or not path.is_file(): continue
                    version = stat.st_mtime_ns, stat.st_size
                    if read == claude and path.name.startswith('agent-'):
                        meta = path.with_suffix('.meta.json')
                        if meta.is_file(): version += (meta.stat().st_mtime_ns,)
                    if path in cache and cache[path][0] == version:
                        current[path] = cache[path]
                    else:
                        current[path] = version, read(path, stat.st_mtime)
                except (OSError, ValueError, TypeError, KeyError, AttributeError, RecursionError):
                    # A transcript may be replaced mid-write. Retry it next poll.
                    continue
        files = [record for _, record in current.values()]
        stored = devin_database(devin_dir.parent/'sessions.db', now, current)
        records = []
        for group, links in files:
            if group and group[0]['id'] in stored:
                # Prefer the database's paired times and branch attribution over the export.
                _, richer = stored[group[0]['id']]
                calls = {e['call'] for e in richer if 'call' in e}
                turns = {e['_turn'] for e in richer if '_turn' in e}
                links = [e for e in links if e.get('call') not in calls and e.get('_turn') not in turns]
            records.append((group,links))
        if remote:
            for path in inbox().glob('remote-*.json'):
                try:
                    stat = path.stat()
                    if path.is_symlink() or not path.is_file() or stat.st_size>16*1024**2 or now-stat.st_mtime>20: continue
                    records.append(remote_record(json.loads(path.read_bytes()),path.stem[7:],now))
                except (OSError, ValueError, KeyError, TypeError, AttributeError, RecursionError):
                    continue
        cache.clear()
        cache.update(current)
        return graph([*records,*stored.values()], now)


if __name__=='__main__':
    import argparse, sys, tempfile
    parser = argparse.ArgumentParser(description='Stream Swarm activity over an existing authenticated pipe.')
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--stream',action='store_true')
    mode.add_argument('--receive',metavar='HOST')
    parser.add_argument('--messages',action='store_true',help='Include recorded agent exchanges in the stream')
    args = parser.parse_args()
    if args.stream:
        while True:
            packet = snapshot(Path.home()/'.claude/projects', remote=False)
            if args.messages:
                for e in packet['events']:
                    if e.get('readable'): e['body'] = message(e['source'],e['target'],e['at'],e['kind'])
            print(json.dumps(packet),flush=True)
            time.sleep(2)
    else:
        if not re.fullmatch(r'[\w.-]{1,40}',args.receive): parser.error('Invalid source name')
        dest = inbox()/('remote-'+args.receive+'.json')
        dest.parent.mkdir(mode=0o700,parents=True,exist_ok=True)
        try:
            while line := sys.stdin.buffer.readline(16*1024**2+1):
                if len(line)>16*1024**2: sys.exit('Snapshot too large')
                remote_record(json.loads(line),args.receive,time.time())
                with tempfile.NamedTemporaryFile(dir=dest.parent,delete=False) as f: f.write(line)
                os.replace(f.name,dest)
        finally:
            dest.unlink(missing_ok=True)
