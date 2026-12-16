"""Minimal XLSX reader shared by the Italy pipeline (zipfile + XML; openpyxl is not installed).
Moved here from pulse-italy-aci-parco.py so every script reads workbooks the same way."""
import io, re, zipfile
import xml.etree.ElementTree as ET

NS = {'m': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main',
      'r': 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'}


class Workbook:
    def __init__(self, data: bytes):
        self.book = zipfile.ZipFile(io.BytesIO(data))
        names = set(self.book.namelist())
        self.shared = [''.join(t.text or '' for t in si.iter('{%s}t' % NS['m']))
                       for si in ET.fromstring(self.book.read('xl/sharedStrings.xml')).findall('m:si', NS)] if 'xl/sharedStrings.xml' in names else []
        rels = {r.get('Id'): r.get('Target') for r in ET.fromstring(self.book.read('xl/_rels/workbook.xml.rels'))}
        self.targets = {}
        for s in ET.fromstring(self.book.read('xl/workbook.xml')).find('m:sheets', NS):
            t = rels[s.get('{%s}id' % NS['r'])].lstrip('/')
            self.targets[s.get('name')] = t if t.startswith('xl/') else 'xl/' + t

    def sheet(self, name):
        """Rows as {column letter: text}; empty cells are absent."""
        out = []
        for r in ET.fromstring(self.book.read(self.targets[name])).iter('{%s}row' % NS['m']):
            row = {}
            for c in r.findall('m:c', NS):
                col = re.match(r'[A-Z]+', c.get('r')).group(0)
                v = c.find('m:v', NS)
                if c.get('t') == 'inlineStr':
                    row[col] = ''.join(x.text or '' for x in c.iter('{%s}t' % NS['m']))
                elif v is not None:
                    row[col] = self.shared[int(v.text)] if c.get('t') == 's' else v.text
            out.append(row)
        return out
