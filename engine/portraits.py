"""Independent local face pack; no remote image requests."""
import os,re,mimetypes
from pathlib import Path
ROOT=Path(__file__).resolve().parent
PACK=Path(os.environ.get('LEGEND_FACEPACK',str(ROOT.parent/'LEGEND-facepack'))).expanduser().resolve()
ID=re.compile(r'[A-Za-z0-9_-]{1,80}\Z')
FALLBACK=b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#293747"/><circle cx="60" cy="42" r="23" fill="#8494a5"/><path d="M14 120v-12a46 46 0 0 1 92 0v12" fill="#8494a5"/></svg>'
def resolve(ident,pack=None):
    if not ID.fullmatch(ident):return None
    base=(Path(pack) if pack is not None else PACK).resolve()
    for ext in ('.webp','.png','.jpg','.jpeg'):
        p=(base/'portraits'/f'{ident}{ext}').resolve()
        if p.is_relative_to(base) and p.is_file():return p
    return None

def read(ident,pack=None):
    p=resolve(ident,pack)
    if p:return p.read_bytes(),mimetypes.guess_type(p.name)[0]
    return FALLBACK,'image/svg+xml'
