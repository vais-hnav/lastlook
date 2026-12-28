"""Lastlook's local, read-only comparison engine and copy-on-export writer."""
import datetime
import difflib
import hashlib
import io
import json
import os
from pathlib import Path, PurePosixPath
import re
import stat
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
import zipfile

MB = 1024**2
TEXT = set('txt md rst csv tsv json toml yaml yml cfg ini xml css html js jsx ts tsx py r java c cpp h sql sh rs swift ipynb tex'.split())
REV = re.compile(r'(?:\brevision\s+|/(?:tree|commit|blob)/)([0-9a-f]{7,40})\b', re.I)
VERSION = re.compile(r'(?i)^(.*?)(?:[ _-]+draft)?[ _-]+v(\d+(?:\.\d+)*)$')
def sha(data):
    return hashlib.sha256(data).hexdigest()

def digest(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(MB), b''):
            h.update(chunk)
    return h.hexdigest()

def version(p):
    match = VERSION.match(p.stem)
    return 'v'+match[2] if match else ''

def docx(data):
    with zipfile.ZipFile(io.BytesIO(data)) as book:
        def xml(name):
            if book.getinfo(name).file_size > 12*MB:
                raise ValueError('Document is too large to preview.')
            raw = book.read(name)
            if b'<!DOCTYPE' in raw.upper():
                raise ValueError('Unsupported XML.')
            return ET.fromstring(raw)
        body = xml('word/document.xml')
        lines = []
        def paragraphs(node):
            # Keep table entries together so changed measurements retain their row labels.
            tag=node.tag.rsplit('}',1)[-1]
            if tag=='tr':
                cells=[' '.join(''.join(t.text or '' for t in p.findall('.//{*}t')).strip()
                                for p in c.findall('.//{*}p')) for c in node.findall('./{*}tc')]
                if cells: lines.append('  |  '.join(cells))
            elif tag=='p':
                text=''.join(t.text or '' for t in node.findall('.//{*}t')).strip()
                if text: lines.append(text)
            else:
                for child in node: paragraphs(child)
        paragraphs(body)
        if 'word/_rels/document.xml.rels' in book.namelist():
            for n in xml('word/_rels/document.xml.rels'):
                if n.get('TargetMode') == 'External' and n.get('Type','').endswith('/hyperlink'):
                    lines.append('↗ '+n.get('Target',''))
        return lines

def extract(data,ext):
    if len(data)>32*MB: return []
    if ext=='docx': return docx(data)
    if ext=='pdf' and os.environ.get('LASTLOOK_PDF'):
        result=subprocess.run([os.environ['LASTLOOK_PDF']],input=data,stdout=subprocess.PIPE,timeout=12,check=True)
        return result.stdout.decode().splitlines()
    if ext in TEXT and len(data)<2*MB:
        return data.decode('utf-8-sig',errors='replace').splitlines()
    return []

def revisions(data,ext):
    if ext not in ('docx','md','txt','rst'): return []
    try: return sorted(set(x[:7].lower() for x in REV.findall('\n'.join(extract(data,ext)))))
    except Exception: return []

def numbers(text):
    return re.findall(r'(?<![A-Za-z])[-+]?\d+(?:[.,]\d+)*%?',text or '')

def compare(left,right,ext):
    a,b=extract(left,ext),extract(right,ext)
    if ext in ("pdf","docx") and (not a or not b): return dict(message="Text could not be extracted from both files.")
    if not (a or b): return dict(message='No text preview available for this pair.')
    if a==b: return dict(message='Extracted text matches. Formatting, images or metadata may still differ.')
    if len(a)+len(b)>18000 or sum(map(len,a+b))>950000:
        return dict(message='Too much text to preview. Compare the files in their original apps.')
    changes=[]
    added=removed=0
    for op,i,j,k,l in difflib.SequenceMatcher(None,a,b).get_opcodes():
        if op=='equal': continue
        added+=l-k
        removed+=j-i
        for n in range(max(j-i,l-k)):
            if len(changes)>=5000: break
            before=a[i+n] if i+n<j else None
            after=b[k+n] if k+n<l else None
            def span(x): return [[x[:5000],True]] if x is not None else []
            old,new=span(before),span(after)
            if before and after and len(before)+len(after)<4500:
                u,v=[re.findall(r'\w+|\s+|[^\w\s]',s) for s in [before,after]]
                old,new=[],[]
                for tag,p,q,r,s in difflib.SequenceMatcher(None,u,v).get_opcodes():
                    if p!=q: old.append([''.join(u[p:q]),tag!='equal'])
                    if r!=s: new.append([''.join(v[r:s]),tag!='equal'])
            changes.append(dict(old=old,new=new,a=i+n+1,b=k+n+1,numeric=numbers(before)!=numbers(after)))
    return dict(changes=changes,added=added,removed=removed,unit='paragraphs, rows or links' if ext=='docx' else 'lines')

def inspect(z):
    infos=z.infolist()
    if len(infos)>5000 or sum(i.file_size for i in infos)>700*MB or any(i.file_size>128*MB for i in infos):
        raise ValueError('Archive exceeds 5,000 entries, 700 MB unpacked or 128 MB per file.')
    seen=set()
    files=[]
    for i in infos:
        n=i.filename
        key=n.rstrip('/').casefold()
        if (n.startswith('/') or '\\' in n or ':' in n or any(ord(c)<32 for c in n) or
            any(t in ('','.','..') for t in n.rstrip('/').split('/')) or key in seen or
            stat.S_ISLNK(i.external_attr>>16) or i.flag_bits & 1 or i.orig_filename != n):
            raise ValueError('Unsupported ZIP. Use unique, relative paths without symlinks or encryption.')
        seen.add(key)
        if not i.is_dir(): files.append(i)
    fileNames={file.filename.casefold() for file in files}
    if any(parent.as_posix().casefold() in fileNames for i in infos for parent in PurePosixPath(i.filename).parents):
        raise ValueError('File and directory paths overlap.')
    if not files: raise ValueError('The ZIP contains no files.')
    return files

def matches(path,roots,loose,prefix):
    variants=[path]
    if prefix: variants.append(PurePosixPath(*path.parts[1:]))
    candidates=[]
    for root in roots:
        for v in variants:
            f=root/v
            if f.is_file() and not f.is_symlink() and f.resolve().is_relative_to(root.resolve()):
                candidates.append(f)
    if path.suffix.lower() in ('.pdf','.docx','.pptx','.xlsx'):
        f=loose/path.name
        if f.is_file() and not f.is_symlink(): candidates.append(f)
    return list(dict.fromkeys(candidates))

def scan(item):
    if item['kind']=='draft':
        paths=set(map(Path,item['paths']))
        for f in list(paths):
            m=VERSION.match(f.stem)
            if m:
                for p in f.parent.glob('*.docx'):
                    other=VERSION.match(p.stem)
                    if other and other[1]==m[1] and not p.is_symlink(): paths.add(p)
        drafts=[]
        for p in paths:
            if not p.is_file(): continue
            pages=p.with_suffix('.pages')
            drafts.append(dict(path=str(p),version=version(p),mtime=p.stat().st_mtime,size=p.stat().st_size,
                               pages=str(pages) if pages.exists() else None))
        if not drafts: raise ValueError('No drafts found. Add the moved files again.')
        return dict(drafts=sorted(drafts,key=lambda f:(f['mtime'],f['path']),reverse=True))
    archive=Path(item['path'])
    roots=list(map(Path,item['sources']))
    original=digest(archive)
    rows=[]
    related=set()
    with zipfile.ZipFile(archive) as z:
        files=inspect(z)
        prefix=all('/' in i.filename for i in files) and len({i.filename.split('/')[0] for i in files})==1
        for i in files:
            path=PurePosixPath(i.filename)
            ext=path.suffix.lower()[1:]
            data=z.read(i)
            row=dict(name=i.filename,size=len(data),hash=sha(data),refs=revisions(data,ext),ext=ext,
                     date=datetime.datetime(*i.date_time).timestamp(),status='only',candidates=[])
            options=matches(path,roots,archive.parent,prefix)
            for p in options:
                if p.stat().st_size>128*MB: continue
                new=p.read_bytes()
                row['candidates'].append(dict(path=str(p),mtime=p.stat().st_mtime,size=len(new),
                                              hash=sha(new),refs=revisions(new,ext)))
            if row['candidates']:
                row['status']='same' if row['hash']==row['candidates'][0]['hash'] else 'diff'
            if ext=='docx':
                for p in archive.parent.glob('*.pages'):
                    if (p.stem==path.stem or p.stem.startswith(path.stem+'-')) and p.stat().st_mtime>archive.stat().st_mtime:
                        related.add(str(p))
            rows.append(row)
    if digest(archive)!=original: raise ValueError("ZIP changed during scan. Refresh to try again.")
    return dict(rows=rows,hash=original,size=archive.stat().st_size,mtime=archive.stat().st_mtime,
                related=sorted(related,key=lambda p:Path(p).stat().st_mtime,reverse=True),
                missing=[str(p) for p in roots if not p.is_dir()])

def read_limited(p):
    if Path(p).stat().st_size>128*MB: raise ValueError('File exceeds 128 MB.')
    return Path(p).read_bytes()

def diff(req):
    if 'zip' in req:
        with zipfile.ZipFile(req['zip']) as z:
            inspect(z)
            left=z.read(req['name'])
        if sha(left)!=req['oldHash']: raise ValueError('Archive changed. Refresh first.')
    else: left=read_limited(req['name'])
    right=read_limited(req['right'])
    if req.get('newHash') and sha(right)!=req['newHash']: raise ValueError('Local file changed. Refresh first.')
    return dict(compare(left,right,Path(req['name']).suffix[1:].lower()),oldHash=sha(left),newHash=sha(right))

def export(req):
    source=Path(req['zip'])
    target=Path(req['target'])
    if target.suffix.lower()!='.zip': raise ValueError('Save as a .zip file.')
    if target.exists(): raise ValueError('Choose a new name. Lastlook never overwrites an existing file.')
    if digest(source)!=req['hash']: raise ValueError('The ZIP changed. Refresh and review it again.')
    changes=req['changes']
    expected={}
    with tempfile.TemporaryDirectory(dir=target.parent,prefix='.lastlook-') as tmp:
        output=Path(tmp)/'copy.zip'
        with zipfile.ZipFile(source) as z, zipfile.ZipFile(output,'w',zipfile.ZIP_DEFLATED) as out:
            files=inspect(z)
            if changes.keys()-{i.filename for i in files}: raise ValueError('Unknown replacement.')
            for i in z.infolist():
                n=i.filename
                if n in changes:
                    c=changes[n]
                    data=read_limited(c['path'])
                    if sha(data)!=c['hash']: raise ValueError(f'{n} changed. Refresh and review it again.')
                    info=zipfile.ZipInfo(n,datetime.datetime.now().timetuple()[:6])
                    info.external_attr=i.external_attr
                    info.compress_type=zipfile.ZIP_DEFLATED
                else:
                    data=z.read(i)
                    info=i
                if not i.is_dir(): expected[n]=sha(data)
                out.writestr(info,data)
        with zipfile.ZipFile(output) as check:
            if {i.filename:sha(check.read(i)) for i in inspect(check)}!=expected:
                raise ValueError('Verification failed. No copy was saved.')
        if digest(source)!=req['hash']: raise ValueError('Source changed during export. Please retry.')
        result=dict(path=str(target),size=output.stat().st_size,hash=digest(output),count=len(expected))
        os.link(output,target)
        return result

def run(req):
    op=req['op']
    if op=='scan': return scan(req['item'])
    if op=='diff': return diff(req)
    if op=='export': return export(req)
    if op=='candidate':
        p=Path(req['path'])
        data=read_limited(p)
        return dict(path=str(p),mtime=p.stat().st_mtime,size=len(data),hash=sha(data),refs=revisions(data,p.suffix[1:].lower()))
    raise ValueError('Unknown action.')

if __name__=='__main__':
    try: print(json.dumps(dict(value=run(json.load(sys.stdin)))))
    except Exception as e: print(json.dumps(dict(error=str(e) or 'Could not read the file.')))
