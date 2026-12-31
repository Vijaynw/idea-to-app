"""Small on-disk transcripts for the Swarm tab. No agent processes."""
import json, os, sqlite3, tempfile, time
from datetime import datetime, timezone
from pathlib import Path
from swarm import snapshot, message, remote_record, graph as combine, DAY


def fixtures(home, with_mcp=False):
    claude = home/'.claude/projects/p'
    codex = home/'.codex/sessions/2026/01/01'
    devin = home/'.local/share/devin/cli/transcripts'
    for folder in (claude/'alpha/subagents', codex, devin): folder.mkdir(parents=True)
    def ago(s): return datetime.fromtimestamp(time.time()-s, timezone.utc).isoformat()
    def write(file, *records):
        file.write_text(''.join(json.dumps(r)+'\n' for r in records))
    def tool(name, seconds, **args):
        return dict(timestamp=ago(seconds), cwd='/work/storefront', type='assistant',
                    message=dict(content=[dict(type='tool_use', name=name, input=args)]))
    write(claude/'alpha.jsonl', tool('Agent', 150), tool('SendMessage', 15, to='review', message='private'),
          tool('Bash', 10, command='codex exec resume beta private'))
    for name, role in [('review','Reviewer'),('research','Researcher'),('test','Tester')]:
        record = claude/f'alpha/subagents/agent-{name}.jsonl'
        record.with_suffix('.meta.json').write_text(json.dumps(dict(agentType=role, description='Check the storefront on mobile.')))
        write(record, tool('Read', 100), tool('SendMessage', 8, recipient='Tester') if name == 'review' else tool('Edit', 40))
    def entry(kind, seconds, **p): return dict(timestamp=ago(seconds), type=kind, payload=p)
    write(codex/'rollout-beta.jsonl', entry('session_meta', 120, id='beta', cwd='/work/api', timestamp=ago(120)),
          entry('event_msg', 18, type='item_completed', item=dict(type='CollabAgentToolCall', sender_thread_id='beta',
                receiver_thread_ids=['gamma'], tool='send_input', message='Please verify the new API.', status='completed')), entry('event_msg', 5, type='task_started'))
    write(codex/'rollout-gamma.jsonl', entry('session_meta', 80, id='gamma', cwd='/work/api',
          source=dict(subagent=dict(thread_spawn=dict(parent_thread_id='beta', agent_nickname='Builder'))), timestamp=ago(80)),
          entry('event_msg', 7, type='task_complete'))
    (devin/'delta.json').write_text(json.dumps(dict(session_id='delta', steps=[
        dict(source='system', message='Current workspace directories:\n  /work/storefront\n'),
        dict(source='agent', timestamp=ago(88), tool_calls=[dict(function_name='run_subagent', tool_call_id='t1',
             arguments=dict(profile='Planner', title='Plan the checkout flow.', task='private'))], observation=dict(results=[dict(source_call_id='t1', content='Background subagent started with agent_id=writer.')])),
        dict(source='agent', timestamp=ago(4), tool_calls=[dict(function_name='read_subagent', tool_call_id='t2',
             arguments=dict(agent_id='writer'))], observation=dict(results=[dict(source_call_id='t2', content='Completed')]))])))
    if with_mcp:
        args = dict(query='private')
        write(claude/'alpha/subagents/agent-review.jsonl',
              dict(timestamp=ago(16), type='assistant', message=dict(content=[
                  dict(type='tool_use', id=i, name='mcp__GitHub__search_issues', input=args) for i in ('one','two')])),
              dict(timestamp=ago(14), type='user', message=dict(content=[
                  dict(type='tool_result', tool_use_id='two', is_error=True, content='private')])))
        def completed(uid, server, tool, seconds=3):
            return entry('event_msg', seconds, type='item_completed', item=dict(type='McpToolCall', id=uid,
                server=server, tool=tool, arguments=args, status='completed', result=dict(content=['private']),
                duration=dict(secs=0, nanos=125000000)))
        write(codex/'rollout-gamma.jsonl', entry('session_meta', 80, id='gamma', cwd='/work/api',
              parent_thread_id='beta', agent_nickname='Builder'),
              entry('response_item', 11, type='function_call', namespace='mcp__github', name='list_pulls',
                    call_id='one', arguments=json.dumps(args)),
              completed('one','github','list_pulls'), entry('response_item', 3, type='function_call_output',
                    call_id='one', output='private'), completed('two','browser','navigate'),
              completed('bad','https://private','invalid'))
        # Resumed sessions can have more than one rollout with the same caller.
        write(codex/'rollout-resumed.jsonl', entry('session_meta', 2, id='gamma', cwd='/work/api',
              parent_thread_id='beta', agent_nickname='Builder'), completed('private-id','github','list_issues',1))
        (devin/'child.json').write_text(json.dumps(dict(session_id='helper', extra=dict(parent_session_id='delta'),
            steps=[dict(source='agent', timestamp=ago(9), tool_calls=[dict(function_name='mcp_call_tool', tool_call_id='one',
                  arguments=dict(server_name='github', tool_name='get_issue', arguments=args))],
                  observation=dict(results=[dict(source_call_id='one', content='private')]))])))
    return claude.parent, codex.parents[2], devin


def test_database(dirs):
    # One tool appears in both the export and a child branch. A copied turn
    # outside that branch must not move the call back onto the root.
    db = sqlite3.connect(dirs[2].parent/'sessions.db')
    db.executescript("""
      CREATE TABLE sessions(id,working_directory,last_activity_at,main_chain_id,hidden);
      CREATE TABLE message_nodes(row_id INTEGER PRIMARY KEY, session_id,node_id,parent_node_id,created_at,chat_message);
      CREATE TABLE subagent_heads(session_id,agent_id,chain_node_id);
      CREATE TABLE tool_call_state(session_id,tool_call_id,tool_call_update_json);
      INSERT INTO tool_call_state VALUES('delta','shared','{"status":"failed"}');
      INSERT INTO subagent_heads VALUES('delta','writer',2);
    """)
    now = time.time()
    db.execute("INSERT INTO sessions VALUES('delta','/work/storefront',?,1,0)",(now,))
    def add(index,parent,when,**message):
        message['metadata'] = dict(created_at=datetime.fromtimestamp(when,timezone.utc).isoformat())
        db.execute("INSERT INTO message_nodes VALUES(?,'delta',?,?,?,?)",(index,index,parent,int(when),json.dumps(message)))
    tool = dict(id='shared',name='mcp_call_tool',arguments=dict(server_name='github',tool_name='lookup',arguments={'q':'private'}))
    add(1,None,now-4)
    add(2,1,now-2,tool_calls=[tool,dict(id='other',name='read')])
    add(4,1,now-2,tool_calls=[tool])
    db.commit()
    export = dirs[2]/'delta.json'
    data = json.loads(export.read_bytes())
    data['steps'].append(dict(timestamp=datetime.now(timezone.utc).isoformat(),
        tool_calls=[dict(function_name=tool['name'],tool_call_id='shared',arguments=tool['arguments'])]))
    export.write_text(json.dumps(data))
    def events():
        return [e for e in snapshot(*dirs)['events'] if e.get('method')=='lookup']
    pending, = events()
    assert pending['source']=='Devin:writer' and pending['pending']
    add(3,2,now-1.75,tool_call_id='shared',content='private')
    db.execute('UPDATE subagent_heads SET chain_node_id=3')
    db.commit()
    db.close()
    reply, request = events()
    assert reply['ms']==250 and reply['batch'] and reply['error'] and reply['target']=='Devin:writer'
    assert pending['call']==request['call']==reply['call'] and not request.get('pending')
    assert 'private' not in json.dumps([reply,request])


def test():
    with tempfile.TemporaryDirectory() as folder:
        dirs = fixtures(Path(folder))
        def read(): return snapshot(*dirs)
        graph = read()
        assert 'private' not in json.dumps(graph) and '/work/' not in json.dumps(graph)
        nodes = {n['id']:n for n in graph['nodes']}
        assert len(nodes) == 8 and nodes['Devin:delta']['repo'] == 'storefront'
        assert nodes['Codex:gamma']['parent'] == 'Codex:beta' and nodes['Codex:gamma']['done']
        assert nodes['Devin:writer']['done']
        pairs = [(e['source'], e['kind'], e['target']) for e in graph['events'] if e['kind'] != 'spawn']
        assert set(pairs) == {('Claude Code:alpha','message','Claude Code:review'), ('Claude Code:review','message','Claude Code:test'),
                              ('Claude Code:alpha','call','Codex:beta'), ('Codex:beta','message','Codex:gamma'), ('Devin:writer','result','Devin:delta')}
        assert len(graph['events']) == 10
        def body(e): return message(e['source'], e['target'], e['at'], e['kind'])
        assert {body(e) for e in graph['events'] if e.get('readable')} == {
            'private', 'Check the storefront on mobile.', 'Please verify the new API.', 'Plan the checkout flow.'}
        assert all('body' not in e for e in graph['events'])
        sent = next(e for e in graph['events'] if e['kind']=='message' and e['target']=='Claude Code:review')
        assert message(sent['source'], sent['target'], sent['at']) == 'private'
        assert message(sent['source'], sent['target'], sent['at'], 'spawn') is None
        assert message(sent['source'], 'Codex:beta', sent['at']) is None
        root = dirs[0]/'p'
        (root/'empty.jsonl').write_text('{"half')
        (root/'older.jsonl').write_text('{}')
        os.utime(root/'older.jsonl', (time.time()-DAY-1,)*2)
        assert len(read()['nodes']) == 8
        (root/'alpha/subagents/agent-review.jsonl').unlink()
        assert not any('review' in str(e) for e in read()['events'])
        assert message(sent['source'], sent['target'], sent['at']) is None
        journal = root/'alpha/subagents/workflows/wf_test/journal.jsonl'
        journal.parent.mkdir(parents=True)
        journal.write_text('{"type":"started","agentId":"test","label":"Review"}\n{"type":"result","agentId":"test","result":{"notes":["Ready"],"files":["private"]}}')
        child = next(n for n in read()['nodes'] if n['id']=='Claude Code:test')
        assert child['name']=='Review' and child['done']
        assert body(next(e for e in read()['events'] if e['source']==child['id'] and e['kind']=='result'))=='Ready'
        (root/'other.jsonl').write_text((root/'alpha.jsonl').read_text().replace('review', 'Review'))
        assert not any(e['source']=='Claude Code:other' and e['kind']=='message' for e in read()['events'])
        path = dirs[1]/'2026/01/01/rollout-gamma.jsonl'
        with path.open('a') as f:
            f.write(json.dumps(dict(type='response_item',timestamp=datetime.now(timezone.utc).isoformat(),
                                    payload=dict(type='function_call',name='send_message',call_id='call',arguments=json.dumps(dict(target='/root',message='ping')))))+'\n')
        ping = next(e for e in read()['events'] if e['source']=='Codex:gamma')
        assert ping['kind']=='message' and message('Codex:gamma','Codex:beta',ping['at'])=='ping'
        assert not snapshot(*dirs, now=time.time()+DAY+1)['nodes']
    with tempfile.TemporaryDirectory() as folder:
        dirs = fixtures(Path(folder), with_mcp=True)
        graph = snapshot(*dirs)
        assert 'private' not in json.dumps(graph)
        assert {n['id'] for n in graph['nodes'] if n['tool']=='MCP'} == {'MCP:github','MCP:browser'}
        requests = [e for e in graph['events'] if e['kind']=='request']
        replies = [e for e in graph['events'] if e['kind']=='response']
        assert len(requests)==6 and len(replies)==5 and all(e['arguments']==1 for e in requests)
        assert {e['source'] for e in requests if e['target']=='MCP:github'} == {'Claude Code:review','Codex:gamma','Devin:helper'}
        assert all(body(e) is None for e in requests+replies)
        by_call = {(e['source'],e['call']):e for e in requests}
        assert len(by_call)==len(requests)
        for reply in replies:
            request = by_call[reply['target'],reply['call']]
            assert request['method']==reply['method'] and request['target']==reply['source'] and not request.get('pending')
        assert [e['method'] for e in requests if e.get('pending')] == ['search_issues']
        assert [e['target'] for e in replies if e.get('error')] == ['Claude Code:review']
        assert [e['ms'] for e in replies if e['target']=='Codex:gamma'] == [125,125,125]
        assert next(n for n in graph['nodes'] if n['id']=='Codex:gamma')['action']=='Received list_issues'
        assert 'ms' not in next(e for e in replies if e['target']=='Devin:helper')
        now = time.time()
        remote = remote_record(graph,'worker',now)
        joined = combine([(graph['nodes'], graph['events']),remote],now)
        assert len([n for n in joined['nodes'] if n['id']=='MCP:github'])==1
        assert next(n for n in joined['nodes'] if n['id']=='Codex:worker/gamma')['parent']=='Codex:worker/beta'
        assert any(e['source']=='MCP:github' and e['target']=='Devin:worker/helper' for e in joined['events'])
        test_database(dirs)
    print('PASS swarm')
