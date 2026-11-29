import { feature } from 'topojson-client';
import type { Topology } from 'topojson-specification';

type Position = [number, number, ...number[]];
type DepartmentGeometry = { type: 'Polygon'; coordinates: Position[][] } | { type: 'MultiPolygon'; coordinates: Position[][][] };
type DepartmentFeature = { properties: { NAME_1?: string }; geometry: DepartmentGeometry };

export type DepartmentMapShape = { name: string; code: string; path: string; labelX: number; labelY: number };

export function createUruguayMapShapes(raw: unknown): DepartmentMapShape[] {
  const topology = raw as Topology;
  const object = topology.objects['uruguay'];
  if (!object) throw new Error('Missing Uruguay department geometry');
  const collection = feature(topology, object);
  if (!('features' in collection)) throw new Error('Expected department feature collection');
  const features = collection.features as unknown as DepartmentFeature[];
  const ringsFor = (geometry: DepartmentGeometry): Position[][] => geometry.type === 'Polygon' ? geometry.coordinates : geometry.coordinates.flat();
  const allPoints = features.flatMap((item) => ringsFor(item.geometry).flat());
  const averageLatitude = allPoints.reduce((sum, point) => sum + point[1], 0) / allPoints.length;
  const longitudeScale = Math.cos((averageLatitude * Math.PI) / 180);
  const projected = allPoints.map(([longitude, latitude]) => [longitude * longitudeScale, latitude] as const);
  const minX = Math.min(...projected.map(([x]) => x));
  const maxX = Math.max(...projected.map(([x]) => x));
  const minY = Math.min(...projected.map(([, y]) => y));
  const maxY = Math.max(...projected.map(([, y]) => y));
  const width = 500;
  const height = 650;
  const padding = 18;
  const scale = Math.min((width - padding * 2) / (maxX - minX), (height - padding * 2) / (maxY - minY));
  const offsetX = (width - (maxX - minX) * scale) / 2;
  const offsetY = (height - (maxY - minY) * scale) / 2;
  const pointAt = ([longitude, latitude]: Position): [number, number] => [offsetX + (longitude * longitudeScale - minX) * scale, offsetY + (maxY - latitude) * scale];
  const departmentCodes: Record<string, string> = { Artigas: 'ART', Canelones: 'CAN', 'Cerro Largo': 'CL', Colonia: 'COL', Durazno: 'DUR', Flores: 'FLO', Florida: 'FLA', Lavalleja: 'LAV', Maldonado: 'MAL', Montevideo: 'MVD', 'Paysandú': 'PAY', 'Río Negro': 'RN', Rivera: 'RIV', Rocha: 'ROC', Salto: 'SAL', 'San José': 'SJ', Soriano: 'SOR', Tacuarembó: 'TAC', 'Treinta y Tres': '33' };
  return features.map((item) => {
    const name = item.properties.NAME_1 ?? '';
    const rings = ringsFor(item.geometry);
    const path = rings.map((ring) => ring.map((point, index) => { const [x, y] = pointAt(point); return `${index === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`; }).join(' ') + ' Z').join(' ');
    const exterior = rings[0] ?? [];
    const center = exterior.reduce((sum, point) => { const [x, y] = pointAt(point); return [sum[0] + x, sum[1] + y] as [number, number]; }, [0, 0] as [number, number]);
    return { name, code: departmentCodes[name] ?? name.slice(0, 3).toUpperCase(), path, labelX: center[0] / Math.max(exterior.length, 1), labelY: center[1] / Math.max(exterior.length, 1) };
  });
}
