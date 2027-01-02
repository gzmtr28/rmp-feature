import { Alert, AlertDescription, AlertIcon } from '@chakra-ui/react';
import { Coordinates, ICON_FULL_HEIGHT, ICON_FULL_WIDTH } from '@railmapgen/svg-assets/gzmtr';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { LineId, NodeAttributes } from '../../../../constants/constants';
import {
    LinePathType,
    LineStyle,
    LineStyleAttributes,
    LineStyleComponentProps,
    LineStyleType,
} from '../../../../constants/lines';
import { Path } from '../../../../constants/path';
import { StationType } from '../../../../constants/stations';
import { getLines } from '../../../../util/process-elements';
import { MultiDirectedGraph } from 'graphology';
import { EdgeAttributes, GraphAttributes } from '../../../../constants/constants';
import gzmtrInt2024 from '../../stations/gzmtr-int-2024';
import {
    BAND_WIDTH,
    CHANNEL_WIDTH,
    GZMTR_2024_SCALE,
    transferJunction,
    transferRibbon,
    transferVisiblePath,
} from './gzmtr-transfer-geometry';

type Props = LineStyleComponentProps<LineStyleAttributes>;
type RenderGraph = MultiDirectedGraph<NodeAttributes, EdgeAttributes, GraphAttributes>;

/** Restore the full band when a timeline keeps the station in its graph but omits its symbol from the SVG. */
function absentStationRules(id: string) {
    const value = id.replace(/[^\w-]/gu, c => `\\${c.codePointAt(0)!.toString(16)} `);
    const svg = `svg:not(:has(g[id="${value}"]))`;
    return `${svg} [data-transfer-clip="${value}"] { clip-path: none }
            ${svg} [data-transfer-mouth="${value}"] { display: none }
            ${svg} [data-transfer-full~="${value}"] { display: inline }
            ${svg} [data-transfer-baked~="${value}"] { display: none }`;
}

/** Locate the badges and out-of-station interchange marker relative to the station anchor for the contour calculation. */
function stationJunction(path: Path, node: NodeAttributes) {
    const defaults = gzmtrInt2024.defaultAttrs;
    const {
        transfer = defaults.transfer,
        columns = defaults.columns,
        topHeavy = defaults.topHeavy,
        anchorAt = defaults.anchorAt,
        osiPosition = defaults.osiPosition,
    } = node[StationType.GzmtrInt2024] ?? defaults;
    const entries = transfer.flat();
    if (!entries.length) return;

    // svg-assets centres each row independently, then translates the selected badge to the node.
    const cols = Math.max(1, Math.min(columns, entries.length));
    const rows = Math.ceil(entries.length / cols);
    const shortRow = topHeavy ? rows - 1 : 0;
    const centres: Coordinates[] = [];
    for (let row = 0; row < rows; row++) {
        const count = row === shortRow ? entries.length % cols || cols : cols;
        for (let col = 0; col < count; col++) {
            centres.push([(col - (count - 1) / 2) * ICON_FULL_WIDTH, (row - (rows - 1) / 2) * ICON_FULL_HEIGHT]);
        }
    }
    const [anchorX, anchorY] = centres[anchorAt] ?? [0, 0];
    const badges = centres.map(([x, y], i) => ({
        x: (x - anchorX) * GZMTR_2024_SCALE,
        y: (y - anchorY) * GZMTR_2024_SCALE,
        foshan: entries[i][6] === 'fs',
    }));
    const osi =
        entries.length === 2 && columns === 1 && osiPosition !== 'none'
            ? {
                  x: ((osiPosition === 'left' ? -1 : 1) * ICON_FULL_WIDTH * 0.4 - anchorX) * GZMTR_2024_SCALE,
                  y: -anchorY * GZMTR_2024_SCALE,
              }
            : undefined;
    return transferJunction(path, badges, node, osi);
}

/** Collect junctions at visible Guangzhou 2024 stations attached to this edge. A drawing preview has no edge yet. */
function resolveTransfer(graph: RenderGraph | undefined, id: LineId, path: Path) {
    const junctions: (ReturnType<typeof transferJunction> & { id: string; x: number; y: number })[] = [];
    if (!graph?.hasEdge(id)) return { path, junctions };
    for (const end of new Set(graph.extremities(id))) {
        const node = graph.getNodeAttributes(end);
        if (node.type !== StationType.GzmtrInt2024 || node.visible === false) continue;
        const junction = stationJunction(path, node);
        if (junction) junctions.push({ id: end, x: node.x, y: node.y, ...junction });
    }
    return { path, junctions };
}

/** Resolve the transfer contours from the live graph and path passed by the classic RMP renderer. */
function useTransfer(id: LineId, input: Path, preview: boolean) {
    const graph = preview ? undefined : (window as unknown as { graph?: RenderGraph }).graph;
    return resolveTransfer(graph, id, input);
}

/** Draw the band as an explicit visible span so export does not depend on cross-browser clip-path evaluation. */
function TransferBand({ id, path: input, newLine, handlePointerDown }: Props) {
    const scope = React.useId().replace(/[^a-zA-Z0-9_-]/g, '_');
    const { path, junctions } = useTransfer(id, input, newLine);
    const band = transferRibbon(path);
    if (!band) return null;
    const clipped = junctions.length > 0;
    const ids = junctions.map(end => end.id).join(' ');
    // Bake the centreline span that survives every junction clip. WebKit used to
    // evaluate the long composite clip-path differently and leave a grey stub.
    const keep = band.points.map((_, i) => junctions.every(end => !end.visible.length || end.visible[i]));
    // Without a junction nothing is cut away, so keep the authored path as-is.
    const visible = clipped ? transferVisiblePath(band.points, keep) : path.d;
    // Keep the original clipped band as a fallback for timeline exports that omit a
    // station, where the full band must be restored instead of the baked span.
    let full = (
        <g fill="none" strokeLinecap="butt" strokeLinejoin="round" data-transfer-full={ids || undefined}>
            <path d={path.d} stroke="#aaa" strokeWidth={BAND_WIDTH} />
            <path d={path.d} stroke="white" strokeWidth={CHANNEL_WIDTH} />
        </g>
    );
    for (const end of junctions)
        full = (
            <g data-transfer-clip={end.id} clipPath={`url(#${scope}-${end.id})`}>
                {full}
            </g>
        );
    return (
        <g
            onPointerDown={newLine ? undefined : e => handlePointerDown(id, e)}
            pointerEvents={newLine ? 'none' : undefined}
            cursor="pointer"
        >
            {clipped && full}
            <g fill="none" strokeLinecap="butt" strokeLinejoin="round" data-transfer-baked={ids || undefined}>
                <path d={visible} stroke="#aaa" strokeWidth={BAND_WIDTH} />
                <path d={visible} stroke="white" strokeWidth={CHANNEL_WIDTH} />
            </g>
            {clipped && (
                <defs>
                    <style>{`[data-transfer-full] { display: none }\n${junctions.map(end => absentStationRules(end.id)).join('\n')}`}</style>
                    {junctions.map(end => (
                        <clipPath id={`${scope}-${end.id}`} key={end.id}>
                            <path d={end.clip} clipRule="evenodd" />
                        </clipPath>
                    ))}
                </defs>
            )}
        </g>
    );
}

/** Paint the grey and white junction contours over stations at the line's z-index while keeping stations clickable. */
function TransferMouths({ id, path, newLine }: Props) {
    const { junctions } = useTransfer(id, path, newLine);
    // The svg layer already paints this post group after the main groups of the same zIndex,
    // so the mouths cover stations at or below the line without reordering the React tree.
    return (
        <g pointerEvents="none">
            {junctions
                .filter(end => end.outer)
                .map(end => (
                    <g key={`outer-${end.id}`} data-transfer-mouth={end.id} transform={`translate(${end.x} ${end.y})`}>
                        <path d={end.outer} fill="#aaa" />
                        {end.channel && (
                            <path
                                d={end.channel}
                                fill="none"
                                stroke="#aaa"
                                strokeWidth={BAND_WIDTH}
                                strokeLinecap="butt"
                            />
                        )}
                    </g>
                ))}
            {junctions
                .filter(end => end.inner)
                .map(end => (
                    <g key={`inner-${end.id}`} data-transfer-mouth={end.id} transform={`translate(${end.x} ${end.y})`}>
                        <path d={end.inner} fill="white" />
                        {end.channel && (
                            <path
                                d={end.channel}
                                fill="none"
                                stroke="white"
                                strokeWidth={CHANNEL_WIDTH}
                                strokeLinecap="butt"
                            />
                        )}
                    </g>
                ))}
        </g>
    );
}

function TransferAttrs() {
    const { t } = useTranslation();
    return (
        <Alert status="info" fontSize="xs" borderRadius="md" py={1.5} px={2} mt={1}>
            <AlertIcon boxSize={4} />
            <AlertDescription whiteSpace="normal" lineHeight="short">
                {t('panel.details.lines.gzmtrDifferentNameTransfer.officialLayoutHint')}
            </AlertDescription>
        </Alert>
    );
}

const gzmtrDifferentNameTransfer: LineStyle<LineStyleAttributes> = {
    component: TransferBand,
    postComponent: TransferMouths,
    // The contours repaint the station rim they join, so they must sit above stations of any z-index.
    postAboveAll: true,
    // The style refreshes the ribbon and both contours together during node drags.
    pathGenerator: () => ({}),
    defaultAttrs: {},
    attrsComponent: TransferAttrs,
    metadata: {
        displayName: 'panel.details.lines.gzmtrDifferentNameTransfer.displayName',
        supportLinePathType: [
            LinePathType.Diagonal,
            LinePathType.Perpendicular,
            LinePathType.RotatePerpendicular,
            LinePathType.RayGuided,
            LinePathType.Simple,
            LinePathType.Bezier,
            LinePathType.Freeform,
        ],
        supportsReconcile: false,
    },
};
export default gzmtrDifferentNameTransfer;
