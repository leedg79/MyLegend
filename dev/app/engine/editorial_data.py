"""Runtime projection of reviewed stage4e dialogue data (not the archival pack)."""
import json
from pathlib import Path
DATA = json.loads(Path(__file__).with_suffix(".json").read_text(encoding="utf-8"))
