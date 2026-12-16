import type {GeoNode} from '../../pulse/data-platform/schemas/hierarchy';

// Census state FIPS: the 50 states and DC, excluding territories and source areas.
const US_STATE_GEOIDS = new Set('01 02 04 05 06 08 09 10 11 12 13 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29 30 31 32 33 34 35 36 37 38 39 40 41 42 44 45 46 47 48 49 50 51 53 54 55 56'.split(' '));
const sorted = (nodes: readonly GeoNode[]) => nodes.slice().sort((a,b)=>a.name.localeCompare(b.name));

/** Dropdown roles are narrower than the API hierarchy's unrestricted children. */
export function regionOptions(nodes: readonly GeoNode[], countryId: string): GeoNode[] {
  return sorted(nodes.filter(node => !node.historical && node.parentId===countryId && node.level==='admin1' &&
    (countryId!=='US' || (node.countryCode==='US' && US_STATE_GEOIDS.has(node.geoid??'')))));
}

export function countyOptions(nodes: readonly GeoNode[], regionId: string): GeoNode[] {
  const region=nodes.find(node=>node.id===regionId && node.level==='admin1');
  if(!region)return [];
  if(region.countryCode==='US' && !US_STATE_GEOIDS.has(region.geoid??''))return [];
  // Official independent cities that are county equivalents remain admin2 nodes.
  return sorted(nodes.filter(node => !node.historical && node.parentId===region.id && node.level==='admin2' &&
    node.countryCode===region.countryCode && (region.countryCode!=='US' ||
      (/^\d{5}$/.test(node.geoid??'') && node.geoid!.slice(0,2)===region.geoid))));
}

export function sourceAreaOptions(nodes: readonly GeoNode[], parentId: string): GeoNode[] {
  const parent=nodes.find(n=>n.id===parentId);
  const countryId=parent?.countryCode??parentId;
  const within=(node:GeoNode):boolean=>{
    const seen=new Set<string>();let id=node.parentId;
    while(id&&!seen.has(id)){if(id===parentId)return true;seen.add(id);id=nodes.find(n=>n.id===id)?.parentId??null;}
    return false;
  };
  return sorted(nodes.filter(node => node.level==='statistical' && !node.historical && within(node) && node.countryCode===countryId));
}

/** Municipalities are administrative children, never metro/source-defined areas. */
export function municipalityOptions(nodes:readonly GeoNode[],provinceId:string):GeoNode[]{
 const parent=nodes.find(n=>n.id===provinceId&&n.level==='admin2');
 return parent?sorted(nodes.filter(n=>!n.historical&&n.parentId===provinceId&&n.level==='admin3'&&n.countryCode===parent.countryCode)):[];
}
