import { MetroLine, RailwayConnection, Station } from '../types/metro';

export interface JourneySegment {
  connectionId: string;
  connectionCode: string;
  fromStationId: string;
  fromStationName: string;
  toStationId: string;
  toStationName: string;
  lineId: string;
  lineCode: string;
  lineColor: string;
  distanceKm: number;
  travelTimeMin: number;
}

export interface JourneyInterchange {
  stationId: string;
  stationName: string;
  fromLineCode: string;
  toLineCode: string;
  transferPenaltyMin: number;
}

export interface JourneyPlanResult {
  valid: boolean;
  error?: string;
  originStationId: string;
  destinationStationId: string;
  pathStationIds: string[];
  pathConnectionIds: string[];
  stopCount: number;
  totalDistanceKm: number;
  estimatedTravelMin: number;
  interchanges: JourneyInterchange[];
  segments: JourneySegment[];
  avoidedClosedSegments: number;
}

interface GraphEdge {
  to: string;
  conn: RailwayConnection;
  weightMin: number;
}

const INTERCHANGE_PENALTY_MIN = 2.5;

export function planShortestMetroRoute(
  originId: string,
  destinationId: string,
  stations: Station[],
  connections: RailwayConnection[],
  lines: MetroLine[]
): JourneyPlanResult {
  const emptyBase = {
    valid: false,
    originStationId: originId,
    destinationStationId: destinationId,
    pathStationIds: [] as string[],
    pathConnectionIds: [] as string[],
    stopCount: 0,
    totalDistanceKm: 0,
    estimatedTravelMin: 0,
    interchanges: [] as JourneyInterchange[],
    segments: [] as JourneySegment[],
    avoidedClosedSegments: 0,
  };

  const stationMap = new Map(stations.map((s) => [s.id, s]));
  const lineMap = new Map(lines.map((l) => [l.id, l]));

  if (!originId || !destinationId || !stationMap.has(originId) || !stationMap.has(destinationId)) {
    return {
      ...emptyBase,
      error: 'Select valid origin and destination stations to calculate a route.',
    };
  }

  if (originId === destinationId) {
    return {
      ...emptyBase,
      error: 'Select two different stations to calculate a route.',
    };
  }

  const closedCount = connections.filter((c) => c.operationalState === 'inactive').length;

  // Build undirected adjacency list skipping closed/inactive corridors
  const adj = new Map<string, GraphEdge[]>();
  for (const conn of connections) {
    if (conn.operationalState === 'inactive') continue;
    const speedRatio =
      conn.maxSpeedKmh > 0
        ? Math.max(0.35, Math.min(1, conn.activeSpeedLimitKmh / conn.maxSpeedKmh))
        : 1;
    const weightMin = Math.max(0.8, conn.baseTravelTimeMin / speedRatio);

    const listA = adj.get(conn.fromStationId) ?? [];
    listA.push({ to: conn.toStationId, conn, weightMin });
    adj.set(conn.fromStationId, listA);

    const listB = adj.get(conn.toStationId) ?? [];
    listB.push({ to: conn.fromStationId, conn, weightMin });
    adj.set(conn.toStationId, listB);
  }

  // Dijkstra over state = (stationId, incomingLineId) so transfer penalties are modeled accurately
  interface StateNode {
    key: string;
    stationId: string;
    lineId: string;
    cost: number;
    prevKey: string | null;
    edgeConn: RailwayConnection | null;
  }

  const startKey = `${originId}::__START__`;
  const dist = new Map<string, number>([[startKey, 0]]);
  const nodes = new Map<string, StateNode>([
    [
      startKey,
      {
        key: startKey,
        stationId: originId,
        lineId: '__START__',
        cost: 0,
        prevKey: null,
        edgeConn: null,
      },
    ],
  ]);
  const visited = new Set<string>();
  const queue: string[] = [startKey];

  let bestEndKey: string | null = null;
  let bestEndCost = Infinity;

  while (queue.length > 0) {
    queue.sort((a, b) => (dist.get(a) ?? Infinity) - (dist.get(b) ?? Infinity));
    const currentKey = queue.shift()!;
    if (visited.has(currentKey)) continue;
    visited.add(currentKey);

    const current = nodes.get(currentKey)!;
    const currentCost = dist.get(currentKey) ?? Infinity;

    if (current.stationId === destinationId) {
      if (currentCost < bestEndCost) {
        bestEndCost = currentCost;
        bestEndKey = currentKey;
      }
      continue;
    }

    if (currentCost >= bestEndCost) continue;

    const edges = adj.get(current.stationId) ?? [];
    for (const edge of edges) {
      const transferCost =
        current.lineId !== '__START__' && current.lineId !== edge.conn.lineId
          ? INTERCHANGE_PENALTY_MIN
          : 0;
      const nextCost = currentCost + edge.weightMin + transferCost;
      const nextKey = `${edge.to}::${edge.conn.lineId}`;

      if (nextCost < (dist.get(nextKey) ?? Infinity)) {
        dist.set(nextKey, nextCost);
        nodes.set(nextKey, {
          key: nextKey,
          stationId: edge.to,
          lineId: edge.conn.lineId,
          cost: nextCost,
          prevKey: currentKey,
          edgeConn: edge.conn,
        });
        queue.push(nextKey);
      }
    }
  }

  if (!bestEndKey) {
    return {
      ...emptyBase,
      avoidedClosedSegments: closedCount,
      error:
        closedCount > 0
          ? 'No open rail route exists between these stations with current corridor closures.'
          : 'No rail route connects the selected stations.',
    };
  }

  // Reconstruct path
  const chain: StateNode[] = [];
  let cursor: string | null = bestEndKey;
  while (cursor) {
    const n = nodes.get(cursor);
    if (!n) break;
    chain.unshift(n);
    cursor = n.prevKey;
  }

  const pathStationIds: string[] = [];
  const pathConnectionIds: string[] = [];
  const segments: JourneySegment[] = [];
  const interchanges: JourneyInterchange[] = [];
  let totalDistanceKm = 0;

  for (let i = 0; i < chain.length; i++) {
    const step = chain[i];
    pathStationIds.push(step.stationId);

    if (step.edgeConn && i > 0) {
      const prev = chain[i - 1];
      const conn = step.edgeConn;
      const line = lineMap.get(conn.lineId);
      const fromSt = stationMap.get(prev.stationId);
      const toSt = stationMap.get(step.stationId);
      const speedRatio =
        conn.maxSpeedKmh > 0
          ? Math.max(0.35, Math.min(1, conn.activeSpeedLimitKmh / conn.maxSpeedKmh))
          : 1;
      const travelTimeMin = Math.round((conn.baseTravelTimeMin / speedRatio) * 10) / 10;

      if (prev.lineId !== '__START__' && prev.lineId !== conn.lineId) {
        const fromLine = lineMap.get(prev.lineId);
        interchanges.push({
          stationId: prev.stationId,
          stationName: fromSt?.name ?? prev.stationId,
          fromLineCode: fromLine?.code ?? prev.lineId,
          toLineCode: line?.code ?? conn.lineId,
          transferPenaltyMin: INTERCHANGE_PENALTY_MIN,
        });
      }

      pathConnectionIds.push(conn.id);
      totalDistanceKm += conn.distanceKm;
      segments.push({
        connectionId: conn.id,
        connectionCode: conn.code,
        fromStationId: prev.stationId,
        fromStationName: fromSt?.name ?? prev.stationId,
        toStationId: step.stationId,
        toStationName: toSt?.name ?? step.stationId,
        lineId: conn.lineId,
        lineCode: line?.code ?? conn.lineId,
        lineColor: line?.color ?? '#38BDF8',
        distanceKm: conn.distanceKm,
        travelTimeMin,
      });
    }
  }

  return {
    valid: true,
    originStationId: originId,
    destinationStationId: destinationId,
    pathStationIds,
    pathConnectionIds,
    stopCount: segments.length,
    totalDistanceKm: Math.round(totalDistanceKm * 10) / 10,
    estimatedTravelMin: Math.round(bestEndCost * 10) / 10,
    interchanges,
    segments,
    avoidedClosedSegments: closedCount,
  };
}
