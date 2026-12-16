import json
import unittest
from unittest.mock import patch
import web_bridge as wb


class EmptyCareerRegression(unittest.TestCase):
    def setUp(self):
        self.previous = wb._text
        wb.boot(None)

    def tearDown(self):
        wb.boot(self.previous)

    def test_empty_boot(self):
        self.assertIsNone(wb._state)
        self.assertEqual(wb._story_rows, {})
        self.assertEqual(wb.get('state')[0], 400)

    def test_invalid_story_position(self):
        status, text, save = wb.post('new', json.dumps({'story_mode': 'las_palmas', 'pos1': 'ST'}))
        self.assertEqual(status, 400)
        self.assertIn('ST', json.loads(text)['error'])
        self.assertIsNone(save)
        self.assertIsNone(wb._state)

    def test_invalid_import(self):
        status, text, save = wb.import_save('{}')
        self.assertEqual(status, 400)
        self.assertIn('불러오기 실패', json.loads(text)['error'])
        self.assertIsNone(save)

    def test_failed_creation_preserves_previous_save(self):
        previous = {'career': {}, 'npc_market': {'rev': 3}}
        with patch.object(wb, '_state', previous), patch.object(wb, '_text', json.dumps(previous)):
            status, text, save = wb.post('new', '{}')
            self.assertEqual(status, 400)
            self.assertIsNone(save)
            self.assertEqual(wb._state, previous)
