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
    custom=_target(ident,base)
    if custom.is_file():return custom
    for ext in ('.webp','.png','.jpg','.jpeg'):
        p=(base/'portraits'/f'{ident}{ext}').resolve()
        if p.is_relative_to(base) and p.is_file():return p
    return None

def read(ident,pack=None):
    p=resolve(ident,pack)
    if p:return p.read_bytes(),mimetypes.guess_type(p.name)[0]
    return FALLBACK,'image/svg+xml'

# User overrides are a separate layer: original photographs are never overwritten.
import io, shutil, tempfile, zipfile, time
MAX_IMAGE=12*1024*1024
MAX_ARCHIVE=64*1024*1024

def _target(ident,pack=None):
    if not isinstance(ident,str) or not ID.fullmatch(ident):raise ValueError('잘못된 인물 ID')
    base=(Path(pack) if pack is not None else PACK).resolve()
    p=base/'custom'/f'{ident}.webp'
    if not p.resolve().is_relative_to(base):raise ValueError('잘못된 경로')
    return p

def normalize(raw):
    from PIL import Image, ImageOps
    if not 0<len(raw)<=MAX_IMAGE:raise ValueError('이미지 크기 제한: 12MB')
    with Image.open(io.BytesIO(raw)) as im:
        if im.width*im.height>40_000_000:raise ValueError('이미지 해상도 제한')
        im=ImageOps.exif_transpose(im).convert('RGB')
        im.thumbnail((768,768),Image.Resampling.LANCZOS)
        out=io.BytesIO();im.save(out,'WEBP',quality=88);return out.getvalue()

def _backup(p):
    if p.is_file():
        dest=p.parent.parent/'backups'/p.stem
        dest.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(p,dest/f'{time.time_ns()}.webp')

def _write(p,raw):
    p.parent.mkdir(parents=True,exist_ok=True)
    _backup(p)
    with tempfile.NamedTemporaryFile(dir=p.parent,delete=False) as f:
        f.write(raw);tmp=Path(f.name)
    tmp.replace(p)

def register(ident,raw,pack=None):
    p=_target(ident,pack);_write(p,normalize(raw));return p

def reset(ident,pack=None):
    p=_target(ident,pack);_backup(p);p.unlink(missing_ok=True)

def export_custom(pack=None):
    base=(Path(pack) if pack is not None else PACK).resolve()
    out=io.BytesIO()
    with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
        for p in sorted((base/'custom').glob('*.webp')):
            if ID.fullmatch(p.stem) and p.resolve().is_relative_to(base):z.write(p,'custom/'+p.name)
    return out.getvalue()

def import_custom(raw,pack=None):
    if len(raw)>MAX_ARCHIVE:raise ValueError('ZIP 크기 제한')
    pending={}
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        if sum(x.file_size for x in z.infolist())>MAX_ARCHIVE:raise ValueError('압축 해제 크기 제한')
        for x in z.infolist():
            m=re.fullmatch(r'custom/([A-Za-z0-9_-]{1,80})\.webp',x.filename)
            if not m or m[1] in pending:raise ValueError('지원하지 않는 얼굴 ZIP')
            pending[m[1]]=normalize(z.read(x))
    for ident,raw in pending.items():_write(_target(ident,pack),raw)
    return len(pending)
