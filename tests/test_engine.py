import io
import tempfile
import unittest
from pathlib import Path
import zipfile
import engine as e

def word(text,link):
    buf=io.BytesIO()
    with zipfile.ZipFile(buf,'w') as archive:
        archive.writestr('word/document.xml',f'<doc xmlns:w="x"><w:p><w:r><w:t>{text}</w:t></w:r></w:p></doc>')
        archive.writestr('word/_rels/document.xml.rels',f'<rels><r TargetMode="External" Type="x/hyperlink" Target="{link}"/></rels>')
    return buf.getvalue()

class Checks(unittest.TestCase):
    def setUp(self):
        temp=tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root=Path(temp.name)
        self.folder=self.root/'working'
        self.folder.mkdir()
        self.local=self.folder/'readme.md'
        self.local.write_text('revision 0123456')
        self.archive=self.root/'submission.zip'
        with zipfile.ZipFile(self.archive,'w') as z:
            z.writestr('Demo/','')
            z.writestr('Demo/readme.md','revision 7654321')
            z.writestr('Demo/data.txt','kept')
            z.writestr('Demo/nested/x.txt','same')
        (self.folder/'nested').mkdir()
        (self.folder/'nested/x.txt').write_text('same')
        self.item=dict(kind='pack',path=str(self.archive),sources=[str(self.folder)])
        self.scan=e.scan(self.item)
        self.target=self.root/'new.zip'
        self.req=dict(zip=self.archive,hash=self.scan['hash'],target=self.target,
                      changes={'Demo/readme.md':self.scan['rows'][0]['candidates'][0]})
    def test_inventory(self):
        self.assertEqual([r['status'] for r in self.scan['rows']],['diff','only','same'])
        self.assertEqual(self.scan['rows'][0]['refs'],['7654321'])
        self.assertEqual(self.scan['rows'][0]['candidates'][0]['refs'],['0123456'])
    def test_export(self):
        result=e.export(self.req)
        self.assertEqual(e.digest(self.archive),self.scan['hash'])
        self.assertEqual(result['hash'],e.digest(self.target))
        with zipfile.ZipFile(self.target) as z:
            self.assertEqual(z.read('Demo/readme.md'),self.local.read_bytes())
            self.assertEqual(z.read('Demo/data.txt'),b'kept')
            self.assertEqual(len(z.namelist()),4)
    def test_no_overwrite(self):
        self.target.write_text('stay')
        with self.assertRaises(ValueError):e.export(self.req)
        self.assertEqual(self.target.read_text(),'stay')
    def test_stale_local(self):
        self.local.write_text('new content')
        with self.assertRaises(ValueError):e.export(self.req)
        self.assertFalse(self.target.exists())
    def test_stale_zip(self):
        self.archive.write_text('newer')
        with self.assertRaises(ValueError):e.export(self.req)
        self.assertFalse(self.target.exists())
    def test_priority(self):
        (self.root/'readme.md').write_text('revision 7654321')
        self.item['sources'].insert(0,str(self.root))
        self.assertEqual(e.scan(self.item)['rows'][0]['status'],'same')
    def test_untrusted_names(self):
        for name in ('../escape','/root','demo/README.md','Demo/data.txt/child'):
            with zipfile.ZipFile(self.archive,'a') as z:z.writestr(name,'unsafe')
            with self.assertRaises(ValueError):e.scan(self.item)
            self.archive.unlink()
            with zipfile.ZipFile(self.archive,'w') as z:
                z.writestr('Demo/readme.md','')
                z.writestr('Demo/data.txt','')
    def test_docx(self):
        result=e.compare(word('25%','x'),word('26%','y'),'docx')
        self.assertEqual(result['added'],2)
        self.assertEqual([x['numeric'] for x in result['changes']],[True,False])
    def test_versions(self):
        for name in ['Report_DRAFT_v0.1.docx','Report_v0.2.docx','Unrelated_v0.1.docx']:
            (self.root/name).touch()
        res=e.scan(dict(kind='draft',paths=[str(self.root/'Report_v0.2.docx')]))
        self.assertEqual(len(res['drafts']),2)
    def test_many_changes(self):
        res=e.compare(b'',b'new line\n'*900,'md')
        self.assertEqual(len(res['changes']),900)
    def test_symlink(self):
        self.local.unlink()
        self.local.symlink_to(self.archive)
        self.assertEqual(e.scan(self.item)['rows'][0]['status'],'only')

class TableTests(unittest.TestCase):
    def test_compare_cells_as_a_row(self):
        def table(n):
            buf=io.BytesIO()
            with zipfile.ZipFile(buf,'w') as archive:
                archive.writestr('word/document.xml',f'''<doc xmlns:w="x"><w:tbl><w:tr>
                    <w:tc><w:p><w:t>Recall</w:t></w:p></w:tc>
                    <w:tc><w:p><w:t>{n}%</w:t></w:p></w:tc>
                </w:tr></w:tbl></doc>''')
            return buf.getvalue()
        self.assertEqual(e.docx(table(81)),['Recall  |  81%'])
        change=e.compare(table(81),table(82),'docx')['changes'][0]
        self.assertTrue(change['numeric'])
        self.assertIn(['82',True],change['new'])
