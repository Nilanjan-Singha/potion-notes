import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { NoteKind, NoteTab, PotionSpace, PotionTheme, VaultNode } from '../types';
import { isDarkPotionTheme } from '../types';
import type { CalendarEvent } from './CalendarView';
import { decodeNoteDocument } from '../utils/noteCodec';
import { extractPlainTextFromBlocks, extractWikiLinks } from '../utils/backlinks';
import { SearchIcon } from './Icons';

type GraphNodeKind = NoteKind | 'folder' | 'tag' | 'event';

interface GraphNode {
  id: string;
  label: string;
  kind: GraphNodeKind;
  path?: string;
  degree: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface GraphEdge {
  source: string;
  target: string;
  kind: 'wikilink' | 'tag' | 'folder' | 'event';
}

interface ConnectionsViewProps {
  space: PotionSpace;
  theme: PotionTheme;
  tree: VaultNode[];
  openTabs: NoteTab[];
  events: CalendarEvent[];
  readNote: (path: string) => Promise<{ content: string }>;
  onOpenNote: (path: string, inSplit?: boolean) => void;
  onNavigateView: (view: 'calendar' | 'tasks' | 'all-docs') => void;
}

const NODE_COLORS: Record<GraphNodeKind, { hex: string; label: string }> = {
  note: { hex: '#60a5fa', label: 'Notes' },
  whiteboard: { hex: '#34d399', label: 'Whiteboards' },
  database: { hex: '#f59e0b', label: 'Databases' },
  moodboard: { hex: '#fb7185', label: 'Moodboards' },
  reader: { hex: '#22d3ee', label: 'Readers' },
  kanban: { hex: '#a78bfa', label: 'Kanbans' },
  folder: { hex: '#818cf8', label: 'Folders' },
  tag: { hex: '#2dd4bf', label: 'Tags' },
  event: { hex: '#fb923c', label: 'Events' },
};

function normName(s: string): string {
  return s.replace(/\.(md|markdown|txt)$/i, '').trim().toLowerCase();
}

export const ConnectionsView: React.FC<ConnectionsViewProps> = ({
  space,
  theme,
  tree,
  openTabs,
  events,
  readNote,
  onOpenNote,
  onNavigateView,
}) => {
  const [showFolders, setShowFolders] = useState(true);
  const [showTags, setShowTags] = useState(true);
  const [showEvents, setShowEvents] = useState(true);
  const [showOrphans, setShowOrphans] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [rawGraph, setRawGraph] = useState<{ nodes: GraphNode[]; edges: GraphEdge[] }>({
    nodes: [],
    edges: [],
  });
  const [hoveredNode, setHoveredNode] = useState<{
    node: GraphNode;
    screenX: number;
    screenY: number;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Live simulation & camera refs (kept in refs for 60fps zero-re-render animation)
  const simNodesRef = useRef<GraphNode[]>([]);
  const simEdgesRef = useRef<GraphEdge[]>([]);
  const camRef = useRef({ x: 0, y: 0, zoom: 1 });
  const hoveredIdRef = useRef<string | null>(null);
  const draggedNodeRef = useRef<GraphNode | null>(null);
  const isPanningRef = useRef(false);
  const pointerDownPosRef = useRef({ x: 0, y: 0 });
  const lastPointerRef = useRef({ x: 0, y: 0 });
  const didMoveRef = useRef(false);

  const isDark = isDarkPotionTheme(theme);

  // Scan all files, folders, wikilinks, tags, and calendar events in the active Space
  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    const build = async () => {
      const nodeMap = new Map<string, GraphNode>();
      const edges: GraphEdge[] = [];
      const edgeSeen = new Set<string>();
      const fileByNorm = new Map<string, string>();
      const openMap = new Map<string, NoteTab>();
      for (const t of openTabs) openMap.set(t.path, t);

      const addNode = (id: string, label: string, kind: GraphNodeKind, path?: string) => {
        if (!nodeMap.has(id)) {
          const angle = nodeMap.size * 2.39996; // golden angle spiral seed
          const radius = 32 + Math.sqrt(nodeMap.size + 1) * 34;
          nodeMap.set(id, {
            id,
            label,
            kind,
            path,
            degree: 0,
            x: Math.cos(angle) * radius,
            y: Math.sin(angle) * radius,
            vx: 0,
            vy: 0,
          });
        }
      };

      const addEdge = (source: string, target: string, kind: GraphEdge['kind']) => {
        if (source === target) return;
        const key = source < target ? `${source}::${target}::${kind}` : `${target}::${source}::${kind}`;
        if (edgeSeen.has(key)) return;
        edgeSeen.add(key);
        edges.push({ source, target, kind });
      };

      const fileEntries: { path: string; name: string; relPath: string; parentFolderId?: string }[] = [];

      const walk = (nodes: VaultNode[], parentFolderId?: string) => {
        for (const n of nodes) {
          if (n.type === 'folder') {
            const folderId = `folder:${n.path}`;
            addNode(folderId, n.name, 'folder', n.path);
            if (parentFolderId) addEdge(parentFolderId, folderId, 'folder');
            walk(n.children, folderId);
          } else {
            fileEntries.push({
              path: n.path,
              name: n.name,
              relPath: n.relPath,
              parentFolderId,
            });
            const fileId = `file:${n.path}`;
            fileByNorm.set(normName(n.name), fileId);
            fileByNorm.set(normName(n.relPath), fileId);
          }
        }
      };
      walk(tree);

      // Decode every file in parallel to classify canvas kind + extract tags & [[wikilinks]]
      await Promise.all(
        fileEntries.map(async (f) => {
          const fileId = `file:${f.path}`;
          let kind: NoteKind = 'note';
          let tags: string[] = [];
          let plain = '';

          const openTab = openMap.get(f.path);
          if (openTab && openTab.loaded) {
            kind = openTab.kind;
            tags = openTab.tags || [];
            if (openTab.kind === 'note') plain = extractPlainTextFromBlocks(openTab.data);
          } else {
            try {
              const res = await readNote(f.path);
              const decoded = decodeNoteDocument(res.content);
              kind = decoded.kind;
              tags = decoded.tags || [];
              if (decoded.kind === 'note') plain = extractPlainTextFromBlocks(decoded.data);
            } catch {
              // default to note
            }
          }

          addNode(fileId, f.name, kind, f.path);

          if (f.parentFolderId) {
            addEdge(f.parentFolderId, fileId, 'folder');
          }

          for (const rawTag of tags) {
            const cleanTag = rawTag.trim();
            if (!cleanTag) continue;
            const tagId = `tag:${cleanTag.toLowerCase()}`;
            addNode(tagId, `#${cleanTag}`, 'tag');
            addEdge(fileId, tagId, 'tag');
          }

          if (plain) {
            const links = extractWikiLinks(plain);
            for (const lk of links) {
              const targetId = fileByNorm.get(normName(lk.target));
              if (targetId) {
                addEdge(fileId, targetId, 'wikilink');
              }
            }
          }
        })
      );

      // Add Calendar Events in this space (and link to their meeting notes!)
      const spaceEvents = events.filter((ev) => ev.spaceId === space.id);
      for (const ev of spaceEvents) {
        const evId = `event:${ev.id}`;
        addNode(evId, ev.title, 'event');
        if (ev.linkedNotePath) {
          const linkedFileId = `file:${ev.linkedNotePath}`;
          if (nodeMap.has(linkedFileId)) {
            addEdge(evId, linkedFileId, 'event');
          }
        }
      }

      if (cancelled) return;
      setRawGraph({
        nodes: Array.from(nodeMap.values()),
        edges,
      });
      setLoading(false);
    };

    void build();
    return () => {
      cancelled = true;
    };
  }, [tree, openTabs, events, space.id, readNote]);

  // Filter graph based on toggles
  const filtered = useMemo(() => {
    const allowedNodes = rawGraph.nodes.filter((n) => {
      if (n.kind === 'folder' && !showFolders) return false;
      if (n.kind === 'tag' && !showTags) return false;
      if (n.kind === 'event' && !showEvents) return false;
      return true;
    });
    const allowedSet = new Set(allowedNodes.map((n) => n.id));
    const allowedEdges = rawGraph.edges.filter(
      (e) => allowedSet.has(e.source) && allowedSet.has(e.target)
    );

    const deg = new Map<string, number>();
    for (const e of allowedEdges) {
      deg.set(e.source, (deg.get(e.source) || 0) + 1);
      deg.set(e.target, (deg.get(e.target) || 0) + 1);
    }

    const finalNodes = allowedNodes
      .filter((n) => showOrphans || (deg.get(n.id) || 0) > 0)
      .map((n) => ({
        ...n,
        degree: deg.get(n.id) || 0,
      }));
    const finalSet = new Set(finalNodes.map((n) => n.id));
    const finalEdges = allowedEdges.filter(
      (e) => finalSet.has(e.source) && finalSet.has(e.target)
    );

    return { nodes: finalNodes, edges: finalEdges };
  }, [rawGraph, showFolders, showTags, showEvents, showOrphans]);

  // Keep existing coordinates when filters toggle so layout feels continuous
  useEffect(() => {
    const prevPos = new Map<string, { x: number; y: number }>();
    for (const n of simNodesRef.current) prevPos.set(n.id, { x: n.x, y: n.y });
    simNodesRef.current = filtered.nodes.map((n) => {
      const old = prevPos.get(n.id);
      return old ? { ...n, x: old.x, y: old.y, vx: 0, vy: 0 } : { ...n };
    });
    simEdgesRef.current = filtered.edges;
  }, [filtered]);

  // Main 60fps Force-Directed Physics + Canvas Renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const queryNorm = searchQuery.trim().toLowerCase();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = container.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const step = () => {
      const nodes = simNodesRef.current;
      const edges = simEdgesRef.current;
      const rect = container.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;

      const nodeById = new Map<string, GraphNode>();
      for (const n of nodes) nodeById.set(n.id, n);

      // 1. Physics forces
      const repulsion = 2200;
      const springLen = 108;
      const springK = 0.018;
      const gravity = 0.008;
      const damping = 0.84;

      for (let i = 0; i < nodes.length; i += 1) {
        const a = nodes[i];
        // Center pull
        a.vx += -a.x * gravity;
        a.vy += -a.y * gravity;

        for (let j = i + 1; j < nodes.length; j += 1) {
          const b = nodes[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const distSq = dx * dx + dy * dy + 24;
          const dist = Math.sqrt(distSq);
          const force = repulsion / distSq;
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;
          a.vx -= fx;
          a.vy -= fy;
          b.vx += fx;
          b.vy += fy;
        }
      }

      for (const e of edges) {
        const a = nodeById.get(e.source);
        const b = nodeById.get(e.target);
        if (!a || !b) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const targetLen = e.kind === 'wikilink' ? springLen * 0.9 : springLen;
        const f = (dist - targetLen) * springK;
        const fx = (dx / dist) * f;
        const fy = (dy / dist) * f;
        a.vx += fx;
        a.vy += fy;
        b.vx -= fx;
        b.vy -= fy;
      }

      for (const n of nodes) {
        if (draggedNodeRef.current && draggedNodeRef.current.id === n.id) {
          n.vx = 0;
          n.vy = 0;
          continue;
        }
        n.vx *= damping;
        n.vy *= damping;
        n.x += Math.max(-14, Math.min(14, n.vx));
        n.y += Math.max(-14, Math.min(14, n.vy));
      }

      // 2. Render
      ctx.clearRect(0, 0, w, h);

      const cam = camRef.current;
      const cx = w / 2 + cam.x;
      const cy = h / 2 + cam.y;

      // Subtle dot-grid backdrop
      const gridStep = 28 * cam.zoom;
      if (gridStep > 10) {
        const offX = ((cx % gridStep) + gridStep) % gridStep;
        const offY = ((cy % gridStep) + gridStep) % gridStep;
        ctx.fillStyle = isDark ? 'rgba(255, 255, 255, 0.055)' : 'rgba(15, 23, 42, 0.065)';
        for (let gx = offX; gx < w; gx += gridStep) {
          for (let gy = offY; gy < h; gy += gridStep) {
            ctx.fillRect(gx, gy, 1.3, 1.3);
          }
        }
      }

      const hovId = hoveredIdRef.current;
      const neighborSet = new Set<string>();
      if (hovId) {
        neighborSet.add(hovId);
        for (const e of edges) {
          if (e.source === hovId) neighborSet.add(e.target);
          if (e.target === hovId) neighborSet.add(e.source);
        }
      }

      // Draw edges
      for (const e of edges) {
        const a = nodeById.get(e.source);
        const b = nodeById.get(e.target);
        if (!a || !b) continue;
        const ax = cx + a.x * cam.zoom;
        const ay = cy + a.y * cam.zoom;
        const bx = cx + b.x * cam.zoom;
        const by = cy + b.y * cam.zoom;

        const isHighlighted = hovId && (e.source === hovId || e.target === hovId);
        const isDimmed = Boolean(hovId && !isHighlighted);

        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        if (e.kind === 'wikilink') {
          ctx.strokeStyle = isHighlighted
            ? '#60a5fa'
            : isDimmed
            ? isDark
              ? 'rgba(255,255,255,0.04)'
              : 'rgba(15,23,42,0.05)'
            : isDark
            ? 'rgba(96, 165, 250, 0.45)'
            : 'rgba(37, 99, 235, 0.35)';
          ctx.lineWidth = isHighlighted ? 2 : 1.4;
        } else {
          ctx.strokeStyle = isHighlighted
            ? isDark
              ? 'rgba(255, 255, 255, 0.55)'
              : 'rgba(15, 23, 42, 0.45)'
            : isDimmed
            ? isDark
              ? 'rgba(255,255,255,0.03)'
              : 'rgba(15,23,42,0.04)'
            : isDark
            ? 'rgba(255, 255, 255, 0.12)'
            : 'rgba(15, 23, 42, 0.13)';
          ctx.lineWidth = isHighlighted ? 1.5 : 1;
        }
        ctx.stroke();
      }

      // Draw nodes + labels
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';

      for (const n of nodes) {
        const sx = cx + n.x * cam.zoom;
        const sy = cy + n.y * cam.zoom;
        if (sx < -60 || sx > w + 60 || sy < -60 || sy > h + 60) continue;

        const baseR =
          n.kind === 'folder'
            ? 8.5
            : n.kind === 'tag'
            ? 5.5
            : Math.min(13, 6.2 + Math.sqrt(n.degree) * 1.9);
        const r = Math.max(4, baseR * Math.min(1.4, Math.max(0.65, cam.zoom)));

        const matchesSearch = queryNorm ? n.label.toLowerCase().includes(queryNorm) : true;
        const isHov = hovId === n.id;
        const isNeighbor = !hovId || neighborSet.has(n.id);
        const alpha = !matchesSearch ? 0.15 : isNeighbor ? 1 : 0.2;

        const col = NODE_COLORS[n.kind].hex;

        // Soft glow for hovered or search-matched nodes
        if (isHov || (queryNorm && matchesSearch)) {
          ctx.beginPath();
          ctx.arc(sx, sy, r + 6, 0, Math.PI * 2);
          ctx.fillStyle = `${col}33`;
          ctx.fill();
        }

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();

        if (isHov) {
          ctx.lineWidth = 2;
          ctx.strokeStyle = isDark ? '#ffffff' : '#0f172a';
          ctx.stroke();
        }

        // Labels (always visible when zoomed enough, hovered, or matched)
        if (cam.zoom >= 0.65 || isHov || (queryNorm && matchesSearch)) {
          ctx.font = `${isHov ? '600' : '500'} ${Math.max(10, Math.min(12.5, 11.5 * Math.sqrt(cam.zoom)))}px Inter, -apple-system, sans-serif`;
          ctx.fillStyle = isDark ? 'rgba(241, 245, 249, 0.88)' : 'rgba(15, 23, 42, 0.86)';
          const shortLabel = n.label.length > 24 ? `${n.label.slice(0, 23)}…` : n.label;
          ctx.fillText(shortLabel, sx, sy + r + 5);
        }
        ctx.restore();
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [isDark, searchQuery]);

  const hitTest = (clientX: number, clientY: number): GraphNode | null => {
    const container = containerRef.current;
    if (!container) return null;
    const rect = container.getBoundingClientRect();
    const mx = clientX - rect.left;
    const my = clientY - rect.top;
    const cam = camRef.current;
    const cx = rect.width / 2 + cam.x;
    const cy = rect.height / 2 + cam.y;

    for (let i = simNodesRef.current.length - 1; i >= 0; i -= 1) {
      const n = simNodesRef.current[i];
      const sx = cx + n.x * cam.zoom;
      const sy = cy + n.y * cam.zoom;
      const hitR = Math.max(12, (7 + Math.sqrt(n.degree) * 2) * cam.zoom + 4);
      if (Math.hypot(mx - sx, my - sy) <= hitR) return n;
    }
    return null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
    lastPointerRef.current = { x: e.clientX, y: e.clientY };
    didMoveRef.current = false;
    const hit = hitTest(e.clientX, e.clientY);
    if (hit) {
      draggedNodeRef.current = hit;
      e.currentTarget.setPointerCapture(e.pointerId);
    } else {
      isPanningRef.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const dx = e.clientX - lastPointerRef.current.x;
    const dy = e.clientY - lastPointerRef.current.y;
    lastPointerRef.current = { x: e.clientX, y: e.clientY };

    if (
      Math.hypot(
        e.clientX - pointerDownPosRef.current.x,
        e.clientY - pointerDownPosRef.current.y
      ) > 4
    ) {
      didMoveRef.current = true;
    }

    if (draggedNodeRef.current) {
      const cam = camRef.current;
      draggedNodeRef.current.x += dx / cam.zoom;
      draggedNodeRef.current.y += dy / cam.zoom;
      return;
    }

    if (isPanningRef.current) {
      camRef.current.x += dx;
      camRef.current.y += dy;
      return;
    }

    const hit = hitTest(e.clientX, e.clientY);
    hoveredIdRef.current = hit ? hit.id : null;
    if (hit && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      setHoveredNode({
        node: hit,
        screenX: e.clientX - rect.left,
        screenY: e.clientY - rect.top,
      });
    } else {
      setHoveredNode(null);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const dragged = draggedNodeRef.current;
    draggedNodeRef.current = null;
    isPanningRef.current = false;

    if (!didMoveRef.current && dragged) {
      if (dragged.path && dragged.kind !== 'folder') {
        onOpenNote(dragged.path, e.altKey);
      } else if (dragged.kind === 'event') {
        onNavigateView('calendar');
      } else if (dragged.kind === 'folder') {
        onNavigateView('all-docs');
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    camRef.current.zoom = Math.max(0.32, Math.min(2.8, camRef.current.zoom * factor));
  };

  const resetCamera = () => {
    camRef.current = { x: 0, y: 0, zoom: 1 };
  };

  return (
    <main className="potion-workspace potion-graph-shell">
      {/* Top Minimal Connections Header */}
      <header className="potion-graph-topbar">
        <div className="potion-tasks-title-group">
          <h1 className="potion-tasks-heading">Connections</h1>
          <span className="potion-tasks-open-count">
            {loading
              ? 'Scanning…'
              : `${filtered.nodes.length} nodes · ${filtered.edges.length} links`}
          </span>
        </div>

        <div className="potion-graph-controls">
          <div className="potion-graph-search">
            <SearchIcon size={13} />
            <input
              type="text"
              placeholder="Find node…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="potion-graph-toggles">
            <button
              type="button"
              className={`potion-graph-pill${showFolders ? ' is-active' : ''}`}
              onClick={() => setShowFolders((v) => !v)}
            >
              Folders
            </button>
            <button
              type="button"
              className={`potion-graph-pill${showTags ? ' is-active' : ''}`}
              onClick={() => setShowTags((v) => !v)}
            >
              Tags
            </button>
            <button
              type="button"
              className={`potion-graph-pill${showEvents ? ' is-active' : ''}`}
              onClick={() => setShowEvents((v) => !v)}
            >
              Events
            </button>
            <button
              type="button"
              className={`potion-graph-pill${showOrphans ? ' is-active' : ''}`}
              onClick={() => setShowOrphans((v) => !v)}
            >
              Orphans
            </button>
          </div>
        </div>
      </header>

      {/* Interactive Force-Directed Graph Canvas */}
      <div ref={containerRef} className="potion-graph-stage">
        <canvas
          ref={canvasRef}
          className="potion-graph-canvas"
          style={{ cursor: hoveredNode ? 'pointer' : 'grab' }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={() => {
            hoveredIdRef.current = null;
            setHoveredNode(null);
            draggedNodeRef.current = null;
            isPanningRef.current = false;
          }}
          onWheel={handleWheel}
        />

        {!loading && filtered.nodes.length === 0 && (
          <div className="potion-graph-empty">
            <p className="potion-tasks-empty-title">No connections yet</p>
            <p className="potion-tasks-empty-sub">
              Create notes, whiteboards, databases, or connect them with <code>[[Note Title]]</code> to see your workspace graph.
            </p>
          </div>
        )}

        {/* Hover Tooltip */}
        {hoveredNode && (
          <div
            className="potion-graph-tooltip"
            style={{
              left: Math.min(
                (containerRef.current?.clientWidth || 600) - 220,
                hoveredNode.screenX + 14
              ),
              top: Math.max(12, hoveredNode.screenY - 12),
            }}
          >
            <div className="potion-graph-tt-kind">
              <span
                className="potion-graph-legend-dot"
                style={{ background: NODE_COLORS[hoveredNode.node.kind].hex }}
              />
              <span>{NODE_COLORS[hoveredNode.node.kind].label}</span>
            </div>
            <div className="potion-graph-tt-title">{hoveredNode.node.label}</div>
            <div className="potion-graph-tt-meta">
              {hoveredNode.node.degree}{' '}
              {hoveredNode.node.degree === 1 ? 'connection' : 'connections'}
              {hoveredNode.node.path && hoveredNode.node.kind !== 'folder'
                ? ' · Click to open'
                : ''}
            </div>
          </div>
        )}

        {/* Bottom-Left Legend */}
        <div className="potion-graph-legend">
          {(Object.keys(NODE_COLORS) as GraphNodeKind[]).map((k) => {
            const count = filtered.nodes.filter((n) => n.kind === k).length;
            if (count === 0) return null;
            return (
              <span key={k} className="potion-graph-legend-item">
                <span
                  className="potion-graph-legend-dot"
                  style={{ background: NODE_COLORS[k].hex }}
                />
                <span>{NODE_COLORS[k].label}</span>
              </span>
            );
          })}
        </div>

        {/* Bottom-Right Zoom Controls */}
        <div className="potion-graph-zoom">
          <button
            type="button"
            title="Zoom in"
            onClick={() => {
              camRef.current.zoom = Math.min(2.8, camRef.current.zoom * 1.2);
            }}
          >
            +
          </button>
          <button
            type="button"
            title="Zoom out"
            onClick={() => {
              camRef.current.zoom = Math.max(0.32, camRef.current.zoom * 0.82);
            }}
          >
            −
          </button>
          <button type="button" title="Reset view" onClick={resetCamera}>
            Fit
          </button>
        </div>
      </div>
    </main>
  );
};
