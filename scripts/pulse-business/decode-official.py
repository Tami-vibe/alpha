"""Decode verified public Census XLSX and BEA ZIP sources with standard-library parsers."""
import sys, json, zipfile, csv, io, re, datetime
import xml.etree.ElementTree as ET

mode, path = sys.argv[1:3]
if mode == 'xlsx':
    ns = {'s': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
    with zipfile.ZipFile(path) as archive:
        shared = [''.join(item.itertext()) for item in ET.fromstring(archive.read('xl/sharedStrings.xml'))]
        sheet = ET.fromstring(archive.read('xl/worksheets/sheet1.xml'))
        rows = []
        for row in sheet.findall('s:sheetData/s:row', ns):
            cells = {}
            for cell in row:
                value = cell.find('s:v', ns)
                text = '' if value is None else value.text or ''
                if cell.attrib.get('t') == 's':
                    text = shared[int(text)]
                cells[re.sub(r'\d+', '', cell.attrib['r'])] = text
            rows.append(cells)
        header_index = next(i for i, row in enumerate(rows) if row.get('C') == 'County Code' and row.get('F') == 'BA2005')
        header = rows[header_index]
        result = [{key: row.get(col, '') for col, key in header.items()} for row in rows[header_index + 1:] if row.get('C')]
        print(json.dumps(result, separators=(',', ':')))
elif mode == 'bea':
    table, start = sys.argv[3], int(sys.argv[4])
    lines = {'CAINC1': {'1','2','3'}, 'CAGDP1': {'1','3'}, 'CAEMP25N': {'10','700'}}[table]
    with zipfile.ZipFile(path) as archive:
        name = next(n for n in archive.namelist() if table + '__ALL_AREAS_' in n and n.endswith('.csv'))
        text = archive.read(name).decode('latin1')
        release = re.search(r'Last updated: ([A-Za-z]+ \d{1,2}, \d{4})', text)
        if not release:
            raise ValueError('BEA release date absent')
        release_date = datetime.datetime.strptime(release.group(1), '%B %d, %Y').strftime('%Y-%m-%d')
        source = csv.DictReader(io.StringIO(text), skipinitialspace=True)
        periods = [k for k in source.fieldnames if re.fullmatch(r'\d{4}', k)]
        rows = []
        for row in source:
            if row.get('LineCode') not in lines or not re.fullmatch(r'\d{5}', row.get('GeoFIPS','').strip()):
                continue
            rows.append({key: row[key].strip() for key in ['GeoFIPS','GeoName','LineCode','IndustryClassification','Description','Unit']} | {'values': {year: row[year].strip() for year in periods if int(year) >= start}})
        print(json.dumps({'file': name, 'releaseDate': release_date, 'availablePeriods': periods, 'rows': rows}, separators=(',', ':')))
else:
    raise ValueError('Unsupported public source format')
