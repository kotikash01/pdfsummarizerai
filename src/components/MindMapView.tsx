import { useMemo } from 'react';
import { buildMindMap } from '../lib/mindmap/mindmap';
import type { MindMapNode } from '../lib/mindmap/mindmap';
import type { DocumentSummary } from '../lib/providers/provider';

interface MindMapViewProps {
  readonly summary: DocumentSummary;
  readonly documentName: string;
}

const NODE_WIDTH = 150;
const NODE_HEIGHT = 34;
const H_GAP = 24;
const V_GAP = 12;

interface PositionedNode {
  readonly node: MindMapNode;
  readonly x: number;
  readonly y: number;
  readonly depth: number;
}

/** Simple tidy layout: depth sets the column, subtrees stack vertically. */
function layout(node: MindMapNode, depth: number, yOffset: { value: number }, out: PositionedNode[]): number {
  const x = depth * (NODE_WIDTH + H_GAP);
  if (node.children.length === 0) {
    const y = yOffset.value;
    out.push({ node, x, y, depth });
    yOffset.value += NODE_HEIGHT + V_GAP;
    return y + NODE_HEIGHT / 2;
  }
  const childCenters = node.children.map((child) => layout(child, depth + 1, yOffset, out));
  const y = (childCenters[0] + childCenters[childCenters.length - 1]) / 2 - NODE_HEIGHT / 2;
  out.push({ node, x, y, depth });
  return y + NODE_HEIGHT / 2;
}

/** Mind-map tab: an SVG tree of the document's sections and key points. */
export function MindMapView({ summary, documentName }: MindMapViewProps) {
  const root = useMemo(() => buildMindMap(summary, documentName), [summary, documentName]);

  const nodes: PositionedNode[] = [];
  layout(root, 0, { value: 0 }, nodes);
  const width = Math.max(...nodes.map((n) => n.x)) + NODE_WIDTH;
  const height = Math.max(...nodes.map((n) => n.y)) + NODE_HEIGHT;

  return (
    <div className="mindmap" aria-label="Mind map of this document">
      {root.children.length === 0 ? (
        <p className="mindmap__empty" role="status">
          The document has no sections to map yet. Re-summarize with a more detailed length, then
          check back here.
        </p>
      ) : (
        <svg
          className="mindmap__svg"
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`Mind map of ${root.label}`}
        >
          {nodes.map((entry, index) =>
            entry.node.children.map((child, childIndex) => {
              const childEntry = nodes.find(
                (candidate) => candidate.node === child,
              );
              if (!childEntry) return null;
              return (
                <line
                  key={`${index}-${childIndex}`}
                  x1={entry.x + NODE_WIDTH}
                  y1={entry.y + NODE_HEIGHT / 2}
                  x2={childEntry.x}
                  y2={childEntry.y + NODE_HEIGHT / 2}
                  className="mindmap__edge"
                />
              );
            }),
          )}
          {nodes.map((entry, index) => (
            <g key={index} transform={`translate(${entry.x}, ${entry.y})`}>
              <rect
                width={NODE_WIDTH}
                height={NODE_HEIGHT}
                rx={8}
                className={`mindmap__node mindmap__node--${entry.node.kind}`}
              />
              <title>
                {entry.node.label}
                {entry.node.pageStart !== undefined
                  ? ` [pages ${entry.node.pageStart}–${entry.node.pageEnd}]`
                  : ''}
              </title>
              <text x={8} y={NODE_HEIGHT / 2 + 4} className="mindmap__label">
                {truncate(entry.node.label)}
              </text>
            </g>
          ))}
        </svg>
      )}
    </div>
  );
}

function truncate(label: string): string {
  return label.length > 26 ? `${label.slice(0, 25)}…` : label;
}
