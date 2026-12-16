"""ISTAT 2026 converter, adapted from pulse-business/decode-official.py ZIP/XML parsing.
Uses the already-installed GDAL CLI for projection, dissolve and documented merger unions.
Reads cached official files only; never publishes or requests external providers.
"""
import sys, json, zipfile, csv, io, re, datetime
import xml.etree.ElementTree as ET
path = sys.argv[1]
# Reuse this decoder's ZIP/XML machinery; GDAL is an existing local tool.
import pathlib, hashlib, subprocess, collections
root = pathlib.Path(path).resolve()
def verified(key):
    raw = root / 'cache' / (key + '.bin')
    evidence = json.loads((root / 'cache' / (key + '.evidence.json')).read_text())
    if hashlib.sha256(raw.read_bytes()).hexdigest() != evidence['hash']:
        raise ValueError('Official geography evidence changed')
    return raw, evidence
directory, directory_evidence = verified('istat-directory-2026')
archive_path, boundary_evidence = verified('istat-boundaries-2026')
crosswalk_path, crosswalk_evidence = verified('istat-sardinia-crosswalk-2026')
ns = {'s': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
with zipfile.ZipFile(directory) as archive:
    shared = [''.join(item.itertext()) for item in ET.fromstring(archive.read('xl/sharedStrings.xml'))]
    rows = []
    for row in ET.fromstring(archive.read('xl/worksheets/sheet1.xml')).findall('s:sheetData/s:row', ns)[1:]:
        cells = {}
        for cell in row:
            value = cell.find('s:v', ns)
            text = '' if value is None else value.text or ''
            cells[re.sub(r'\d+', '', cell.attrib['r'])] = shared[int(text)] if cell.attrib.get('t') == 's' else text
        if not re.fullmatch(r'\d{6}', cells.get('E','')):
            raise ValueError('Invalid official municipality code')
        rows.append(cells)
if len(rows) != 7894 or len({r['E'] for r in rows}) != len(rows):
    raise ValueError('Unexpected official directory inventory')
with zipfile.ZipFile(crosswalk_path) as archive:
    text = archive.read(next(n for n in archive.namelist() if n.endswith('.csv'))).decode('cp1252')
    table = list(csv.reader(io.StringIO(text), delimiter=';'))[2:]
    crosswalks = [{'code':r[2], 'previousCode':r[4], 'province':r[1], 'previousProvince':r[5], 'name':r[3], 'validFrom':'2026-01-01', 'previousValidTo':'2025-12-31', 'sourceUrl':crosswalk_evidence['sourceUrl']} for r in table if len(r)>=7 and re.fullmatch(r'\d{6}',r[2])]
source = directory_evidence['sourceUrl']
changes_source = 'https://www.istat.it/wp-content/uploads/2026/02/Novita-2026-2017-26febbraio2026.pdf'
def save(name, obj):
    destination=root/name; destination.parent.mkdir(parents=True,exist_ok=True)
    destination.write_text(json.dumps(obj,ensure_ascii=False,separators=(',',':'))+'\n')
def node(id,parent,level,name,local_type,code,start=None,end=None,historical=False):
    return {'id':id,'parentId':parent,'level':level,'name':name,'localType':local_type,'code':code,'geoid':code,'countryCode':'IT','sourceUrl':source,'historical':historical,
      'validity':{'validFrom':start,'validTo':end,'asOf':'2026-02-21','verifiedAt':directory_evidence['retrievedAt'][:10],'sourceUrl':source}}
nodes=[]; regions={}; provinces={}; municipalities={}
labels={'1':'Provincia','2':'Provincia autonoma','3':'Città metropolitana','4':'Libero consorzio di Comuni','5':'Unità territoriale statistica (ex provincia)'}
for r in rows:
    region=r['A']; province=r['B']; code=r['E']
    if region not in regions:
        regions[region]=node('IT-REG-'+region,'IT','admin1',r['K'],'Regione',region);nodes.append(regions[region])
    if province not in provinces:
        typ=labels[r['M']];name=(typ+' di '+r['L']) if r['M']!='5' else r['L']+' (unità statistica)'
        provinces[province]=node('IT-PROV-'+province,'IT-REG-'+region,'admin2',name,typ,province,'2026-01-01' if region=='20' else None)
        provinces[province]['historicalProvinceCode']=r['C'];provinces[province]['administrativeStatus']='statistical' if r['M']=='5' else 'administrative';nodes.append(provinces[province])
    start='2026-01-01' if region=='20' else '2026-02-21' if code=='024129' else None
    municipalities[code]=node('IT-COM-'+code,'IT-PROV-'+province,'admin3',r['F'],'Comune',code,start)
    municipalities[code]['codeHistory']=[{'code':r[column].zfill(6),'fromYear':first,'toYear':last,'sourceUrl':source,'basis':'Historical coding period in ISTAT directory, not legal incorporation date'} for column,first,last in [('Q',2017,2025),('R',2010,2016),('S',2006,2009),('T',1995,2005)] if r.get(column) and r[column].zfill(6)!=code]
    nodes.append(municipalities[code])
# Exact membership correspondence; never allocate GDP across a split NUTS area.
mappings={}; by_reg=collections.defaultdict(set);by_prov=collections.defaultdict(set)
for r in rows:by_reg[r['A']].add(r['E']);by_prov[r['B']].add(r['E'])
for column in ['Z','AA']:
    for nuts in sorted({r[column] for r in rows}):
        members={r['E'] for r in rows if r[column]==nuts}
        candidates=regions if column=='Z' else provinces
        memberships=by_reg if column=='Z' else by_prov
        match=next((candidates[c] for c,m in memberships.items() if m==members),None)
        if match is None and column=='Z':match=next((provinces[c] for c,m in by_prov.items() if m==members),None)
        if match is None:
            region=next(r['A'] for r in rows if r[column]==nuts)
            match=node('IT-NUTS2024-'+nuts,'IT-REG-'+region,'statistical','NUTS 2024 '+nuts,'Area statistica NUTS 2024',nuts)
            match['sourceDefined']=True;nodes.append(match)
        mappings[nuts]={'geographyId':match['id'],'geoid':match['geoid'],'level':match['level'],'nuts':nuts,'correspondenceUrl':source}
        match.setdefault('statisticalCodes',[]).append({'scheme':'NUTS','code':nuts,'vintage':'2024','sourceUrl':source})
# Validate archive members and source CRS before invoking the installed converter.
with zipfile.ZipFile(archive_path) as archive:
    if sum(i.file_size for i in archive.infolist())>60000000:raise ValueError('Expanded boundary archive exceeds bound')
    if any('..' in pathlib.PurePosixPath(n).parts or n.startswith('/') for n in archive.namelist()):raise ValueError('Unsafe archive path')
    shapes={kind:next(n for n in archive.namelist() if n.startswith(prefix) and n.endswith('.shp')) for kind,prefix in [('regions','Reg'),('provinces','ProvCM'),('municipalities','Com')]}
    for name in shapes.values():
        if 'WGS_1984_UTM_Zone_32N' not in archive.read(name[:-4]+'.prj').decode():raise ValueError('Unexpected source CRS')
converted={}
for kind,member in shapes.items():
    output=root/('boundary-source-'+kind+'.json')
    command=['ogr2ogr','-f','GeoJSON',str(output),'/vsizip/{'+str(archive_path)+'}/'+member,'-t_srs','EPSG:4326','-lco','RFC7946=YES','-lco','COORDINATE_PRECISION=6','-overwrite']
    subprocess.run(command,check=True,capture_output=True,timeout=25)
    converted[kind]=json.loads(output.read_text())['features']
old_features={f['properties']['PRO_COM_T']:f for f in converted['municipalities']}
# Reconcile documented 2026 mergers with exact unions of published predecessor polygons.
merged={'024129':['024027','024071'],'018098':['018098','018082']}
for code,predecessors in merged.items():
    output=root/('boundary-merged-'+code+'.json');member=shapes['municipalities'];layer=pathlib.PurePosixPath(member).stem
    quoted=','.join("'"+c+"'" for c in predecessors)
    sql='SELECT ST_Union(geometry) AS geometry FROM "'+layer+'" WHERE PRO_COM_T IN ('+quoted+')'
    subprocess.run(['ogr2ogr','-f','GeoJSON',str(output),'/vsizip/{'+str(archive_path)+'}/'+member,'-dialect','SQLite','-sql',sql,'-t_srs','EPSG:4326','-lco','RFC7946=YES','-lco','COORDINATE_PRECISION=6','-overwrite'],check=True,capture_output=True,timeout=25)
    feature=json.loads(output.read_text())['features'][0]
    feature['properties']={'PRO_COM_T':code,'transformation':'Union of official predecessor boundaries; '+changes_source,'sourceCodes':predecessors}
    old_features[code]=feature
def feature(f,n):
    return {'type':'Feature','geometry':f['geometry'],'properties':{'geographyId':n['id'],'GEOID':n['geoid'],'NAME':n['name'],'transformation':f['properties'].get('transformation'),'sourceCodes':f['properties'].get('sourceCodes')}}
def collection(name,features):
    save('boundaries/'+name+'.json',{'type':'FeatureCollection','boundaryVintage':'2026-01-01 (documented 2026 mergers reconciled)','sourceUrl':boundary_evidence['sourceUrl'],'sourceHash':boundary_evidence['hash'],'features':features})
def bind(n,name):n['boundary']={'path':'/pulse/api/v1/boundaries/IT/'+name+'.json','vintage':'2026-01-01','sourceUrl':boundary_evidence['sourceUrl']}
collection('regions',[feature(f,regions[str(f['properties']['COD_REG']).zfill(2)]) for f in converted['regions']])
for region,n in regions.items():
    bind(n,'regions');fs=[feature(f,provinces[str(f['properties']['COD_UTS']).zfill(3)]) for f in converted['provinces'] if str(f['properties']['COD_REG']).zfill(2)==region]
    collection('provinces-'+region,fs)
for province,n in provinces.items():
    region=n['parentId'].split('-')[-1];bind(n,'provinces-'+region)
    members=[m for m in municipalities.values() if m['parentId']==n['id']]
    collection('municipalities-'+province,[feature(old_features[m['code']],m) for m in members])
    for m in members:bind(m,'municipalities-'+province)
# Country polygon is an exact dissolve of the official region layer.
output=root/'boundary-country.json';member=shapes['regions'];layer=pathlib.PurePosixPath(member).stem
subprocess.run(['ogr2ogr','-f','GeoJSON',str(output),'/vsizip/{'+str(archive_path)+'}/'+member,'-dialect','SQLite','-sql','SELECT ST_Union(geometry) AS geometry FROM "'+layer+'"','-t_srs','EPSG:4326','-lco','RFC7946=YES','-lco','COORDINATE_PRECISION=6','-overwrite'],check=True,capture_output=True,timeout=25)
country=node('IT','world','country','Italy','Paese','IT');bind(country,'country');collection('country',[feature(json.loads(output.read_text())['features'][0],country)])
for old_province in sorted({item['previousProvince'] for item in crosswalks}):
    name=next(item['name'] for item in crosswalks if item['previousProvince']==old_province)
    # Names as printed for these codes in ISTAT Incidenti stradali 2025, table 1.5 (cached); suffix keeps them apart from 2026 units.
    label={'090':'Provincia di Sassari','091':'Provincia di Nuoro','095':'Provincia di Oristano','111':'Provincia del Sud Sardegna','292':'Città metropolitana di Cagliari'}[old_province]
    old=node('IT-PROV-'+old_province,'IT-REG-20','admin2',label+' (until 2025)','Provincia storica',old_province,None,'2025-12-31',True)
    old['validity']['sourceUrl']=crosswalk_evidence['sourceUrl'];nodes.append(old)
for item in crosswalks:
    old=node('IT-COM-'+item['previousCode'],'IT-PROV-'+item['previousProvince'],'admin3',item['name']+' (codice precedente)','Comune storico',item['previousCode'],None,item['previousValidTo'],True)
    old['successorId']='IT-COM-'+item['code'];nodes.append(old)
for code,name,end in [('018082','Lirio','2026-01-30'),('024027','Castegnero','2026-02-20'),('024071','Nanto','2026-02-20')]:
    parent='IT-PROV-'+code[:3];old=node('IT-COM-'+code,parent,'admin3',name,'Comune storico',code,None,end,True);old['validity']['sourceUrl']=changes_source;nodes.append(old)
save('geographies.json',{'country':country,'nodes':nodes,'gdpMappings':mappings,'crosswalks':crosswalks,'counts':{'regions':len(regions),'provinceLevelUnits':len(provinces),'municipalities':len(municipalities),'historicalMunicipalCodes':len(crosswalks)+3},'source':directory_evidence,'boundarySource':boundary_evidence,'note':'Official directory as of 2026-02-21. Legal start dates remain null unless verified. Four Friuli units are statistical ex-provinces, not current provincial administrations. Historical coding periods do not assert legal creation dates.'})
save('boundary-manifest.json',{'sourceHash':boundary_evidence['hash'],'files':[{'name':f.name,'hash':hashlib.sha256(f.read_bytes()).hexdigest(),'features':len(json.loads(f.read_text())['features'])} for f in sorted((root/'boundaries').glob('*.json'))]})
print(json.dumps({'regions':len(regions),'provinceLevelUnits':len(provinces),'municipalities':len(municipalities),'historicalMunicipalCodes':len(crosswalks)+3,'statisticalGDPareas':len([n for n in nodes if n['level']=='statistical'])}))
