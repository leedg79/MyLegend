"""Browser bridge: replaces server.py's HTTP layer when the engine runs inside Pyodide.

The game state lives in memory as a dict. JavaScript keeps the JSON text in IndexedDB.
On any error the in-memory state is rebuilt from the last saved text so a half-finished
action never leaks into the save.
"""
import json
import server

_state = None
_text = None


def _dump(obj):
    return json.dumps(obj, ensure_ascii=False, allow_nan=False)


def boot(save_text):
    """Load the save passed in from IndexedDB, or start a new career. Returns the save text if a new one was made."""
    global _state, _text
    if save_text:
        _state = json.loads(save_text)
        _text = save_text
        return None
    _state = server.fresh()
    _text = _dump(_state)
    return _text


def _restore():
    global _state
    _state = json.loads(_text) if _text else server.fresh()


def get(path):
    """Returns (status, json_text)."""
    try:
        if path == 'state':
            return 200, _dump(server.view(_state))
        if path == 'roster':
            return 200, _dump(server.roster_view(server.DB, _state['career']['social_club_id']))
        if path == 'save':
            return 200, _text
        return 404, _dump({'error': 'Not found'})
    except Exception as e:
        return 400, _dump({'error': str(e)})


def post(path, body_text):
    """Returns (status, json_text, new_save_text_or_None)."""
    global _state, _text
    try:
        if len(body_text) >= 100000:
            raise ValueError('요청 크기 오류')
        body = json.loads(body_text or '{}')
        d = server.mutate(_state, path, body)
        v = server.view(d)
        text = _dump(d)
        _state, _text = d, text
        return 200, _dump(v), text
    except Exception as e:
        _restore()
        return 400, _dump({'error': str(e)}), None


def import_save(save_text):
    """Validate an exported save and make it current. Returns (status, json_text, new_save_text_or_None)."""
    global _state, _text
    try:
        d = json.loads(save_text)
        if not isinstance(d, dict) or 'career' not in d:
            raise ValueError('LEGEND 저장 파일이 아닙니다')
        v = server.view(d)
        text = _dump(d)
        _state, _text = d, text
        return 200, _dump(v), text
    except Exception as e:
        return 400, _dump({'error': '불러오기 실패: ' + str(e)}), None
