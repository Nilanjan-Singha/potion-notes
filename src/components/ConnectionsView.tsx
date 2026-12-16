import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { NoteKind, NoteTab, PotionSpace, PotionTheme, VaultNode } from '../types';
import { isDarkPotionTheme } from '../types';
import type { CalendarEvent } from './CalendarView';
import {
  decodeNoteDocument,
  encodeDatabaseContent,
  encodeKanbanContent,
  encodeMoodboardContent,
  encodeNoteContent,
  encodeReaderContent,
  encodeWhiteboardContent,
} from '../utils/noteCodec';
import { extractPlainTextFromBlocks, extractWikiLinks } from '../utils/backlinks';
import { DocCardSnapshot } from './DocCardSnapshot';
import { SearchIcon } from './Icons';

type GraphNodeKind = NoteKind | 'folder' | 'tag' | 'event';

interface GraphNode {
  id: string;
  label: string;
  kind: GraphNodeKind;
  path?: string;
  rawContent?: string;
  previewLines?: string[];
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

      const addNode = (
        id: string,
        label: string,
        kind: GraphNodeKind,
        path?: string,
        extra?: { rawContent?: string; previewLines?: string[] }
      ) => {
        const existing = nodeMap.get(id);
        if (!existing) {
          const angle = nodeMap.size * 2.39996; // golden angle spiral seed
          const radius = 32 + Math.sqrt(nodeMap.size + 1) * 34;
          nodeMap.set(id, {
            id,
            label,
            kind,
            path,
            rawContent: extra?.rawContent,
            previewLines: extra?.previewLines,
            degree: 0,
            x: Math.cos(angle) * radius,
            y: Math.sin(angle) * radius,
            vx: 0,
            vy: 0,
          });
        } else if (extra) {
          if (extra.rawContent !== undefined) existing.rawContent = extra.rawContent;
          if (extra.previewLines !== undefined) existing.previewLines = extra.previewLines;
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
            const childNames = n.children.slice(0, 4).map((c) => c.name);
            addNode(folderId, n.name, 'folder', n.path, {
              previewLines:
                childNames.length > 0
                  ? childNames
                  : ['Empty folder'],
            });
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

      // Decode every file in parallel to classify canvas kind + extract tags, [[wikilinks]], and live raw snapshot
      await Promise.all(
        fileEntries.map(async (f) => {
          const fileId = `file:${f.path}`;
          let kind: NoteKind = 'note';
          let tags: string[] = [];
          let plain = '';
          let rawContent = '';

          const openTab = openMap.get(f.path);
          if (openTab && openTab.loaded) {
            kind = openTab.kind;
            tags = openTab.tags || [];
            if (openTab.kind === 'note') {
              plain = extractPlainTextFromBlocks(openTab.data);
              rawContent = encodeNoteContent(openTab.data, tags);
            } else if (openTab.kind === 'whiteboard' && openTab.whiteboardData) {
              rawContent = encodeWhiteboardContent(openTab.whiteboardData, tags);
            } else if (openTab.kind === 'database' && openTab.databaseData) {
              rawContent = encodeDatabaseContent(openTab.databaseData, tags);
            } else if (openTab.kind === 'moodboard' && openTab.moodboardData) {
              rawContent = encodeMoodboardContent(openTab.moodboardData, tags);
            } else if (openTab.kind === 'reader' && openTab.readerData) {
              rawContent = encodeReaderContent(openTab.readerData, tags);
            } else if (openTab.kind === 'kanban' && openTab.kanbanData) {
              rawContent = encodeKanbanContent(openTab.kanbanData, tags);
            }
          } else {
            try {
              const res = await readNote(f.path);
              rawContent = res.content;
              const decoded = decodeNoteDocument(res.content);
              kind = decoded.kind;
              tags = decoded.tags || [];
              if (decoded.kind === 'note') plain = extractPlainTextFromBlocks(decoded.data);
            } catch {
              // default to note
            }
          }

          addNode(fileId, f.name, kind, f.path, { rawContent });

          if (f.parentFolderId) {
            addEdge(f.parentFolderId, fileId, 'folder');
          }

          for (const rawTag of tags) {
            const cleanTag = rawTag.trim();
            if (!cleanTag) continue;
            const tagId = `tag:${cleanTag.toLowerCase()}`;
            const existingTag = nodeMap.get(tagId);
            const nextPreview = existingTag?.previewLines
              ? existingTag.previewLines.length < 4
                ? [...existingTag.previewLines, f.name]
                : existingTag.previewLines
              : [f.name];
            addNode(tagId, `#${cleanTag}`, 'tag', undefined, { previewLines: nextPreview });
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
        const previewLines = [
          `${ev.date} · ${ev.startHour}:00 (${ev.durationHours}h)`,
          ...(ev.location ? [ev.location] : []),
          ...(ev.notes ? [ev.notes] : []),
        ];
        addNode(evId, ev.title, 'event', undefined, { previewLines });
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

      // 1. Physics forces (spacious Obsidian-like constellation)
      const repulsion = 3800;
      const springLen = 148;
      const springK = 0.014;
      const gravity = 0.0045;
      const damping = 0.85;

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

      // 2. Render (Minimal Obsidian-style Hollow Ring Constellation)
      ctx.clearRect(0, 0, w, h);

      const cam = camRef.current;
      const cx = w / 2 + cam.x;
      const cy = h / 2 + cam.y;

      const accentHex =
        getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() ||
        (isDark ? '#8b7cf6' : '#7c6cf6');
      const canvasBg = isDark ? '#111216' : '#ffffff';
      const baseEdge = accentHex;
      const dimEdge = isDark ? 'rgba(226, 232, 240, 0.04)' : 'rgba(15, 23, 42, 0.04)';

      const hovId = hoveredIdRef.current;
      const neighborSet = new Set<string>();
      if (hovId) {
        neighborSet.add(hovId);
        for (const e of edges) {
          if (e.source === hovId) neighborSet.add(e.target);
          if (e.target === hovId) neighborSet.add(e.source);
        }
      }

      // Draw crisp hairline edges matching app accent color
      for (const e of edges) {
        const a = nodeById.get(e.source);
        const b = nodeById.get(e.target);
        if (!a || !b) continue;
        const ax = cx + a.x * cam.zoom;
        const ay = cy + a.y * cam.zoom;
        const bx = cx + b.x * cam.zoom;
        const by = cy + b.y * cam.zoom;

        const isHighlighted = Boolean(hovId && (e.source === hovId || e.target === hovId));
        const isDimmed = Boolean(hovId && !isHighlighted);

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        if (isHighlighted) {
          ctx.strokeStyle = accentHex;
          ctx.globalAlpha = 0.95;
          ctx.lineWidth = 1.45;
        } else if (isDimmed) {
          ctx.strokeStyle = dimEdge;
          ctx.lineWidth = 0.85;
        } else {
          ctx.strokeStyle = baseEdge;
          ctx.globalAlpha = isDark ? 0.32 : 0.28;
          ctx.lineWidth = 1.05;
        }
        ctx.stroke();
        ctx.restore();
      }

      // Draw hollow ring nodes + solid accent hovered hub + right-aligned side labels
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';

      for (const n of nodes) {
        const sx = cx + n.x * cam.zoom;
        const sy = cy + n.y * cam.zoom;
        if (sx < -120 || sx > w + 120 || sy < -60 || sy > h + 60) continue;

        const baseR =
          n.kind === 'folder'
            ? 5.8
            : n.kind === 'tag'
            ? 3.8
            : Math.min(11.5, 4.4 + Math.sqrt(n.degree) * 1.95);
        const r = Math.max(3.2, baseR * Math.min(1.35, Math.max(0.65, cam.zoom)));

        const matchesSearch = queryNorm ? n.label.toLowerCase().includes(queryNorm) : true;
        const isHov = hovId === n.id;
        const isNeighbor = Boolean(hovId && neighborSet.has(n.id) && !isHov);
        const isDimmed = Boolean((hovId && !isHov && !isNeighbor) || (queryNorm && !matchesSearch));
        const kindColor = NODE_COLORS[n.kind].hex;

        ctx.save();
        ctx.globalAlpha = isDimmed ? 0.16 : 1;

        ctx.beginPath();
        ctx.arc(sx, sy, isHov ? r + 2.2 : r, 0, Math.PI * 2);

        if (isHov || (queryNorm && matchesSearch)) {
          // Solid semantic-colored focus orb with soft halo
          ctx.fillStyle = kindColor;
          ctx.fill();
          ctx.beginPath();
          ctx.arc(sx, sy, (isHov ? r + 2.2 : r) + 4.5, 0, Math.PI * 2);
          ctx.fillStyle = `${kindColor}2e`;
          ctx.fill();
        } else {
          // Crisp hollow ring tinted with the folder/canvas type color
          ctx.fillStyle = canvasBg;
          ctx.fill();
          ctx.fillStyle = n.kind === 'folder' ? `${kindColor}33` : `${kindColor}1f`;
          ctx.fill();
          ctx.lineWidth = isNeighbor ? 1.85 : n.kind === 'folder' ? 1.7 : 1.35;
          ctx.strokeStyle = kindColor;
          ctx.stroke();
        }

        // Right-aligned clean label next to node
        if (cam.zoom >= 0.55 || isHov || isNeighbor || (queryNorm && matchesSearch)) {
          const fontSize = isHov
            ? Math.max(12.5, Math.min(15, 13.5 * Math.sqrt(cam.zoom)))
            : Math.max(10.5, Math.min(12.5, 11.5 * Math.sqrt(cam.zoom)));
          ctx.font = `${isHov ? '600' : n.kind === 'folder' ? '550' : '450'} ${fontSize}px Inter, -apple-system, sans-serif`;
          ctx.fillStyle = isHov
            ? kindColor
            : isNeighbor
            ? isDark
              ? 'rgba(241, 245, 249, 0.94)'
              : 'rgba(30, 41, 59, 0.9)'
            : isDark
            ? 'rgba(203, 213, 225, 0.66)'
            : 'rgba(71, 85, 105, 0.68)';
          const shortLabel = n.label.length > 26 ? `${n.label.slice(0, 25)}…` : n.label;
          ctx.fillText(shortLabel, sx + (isHov ? r + 9 : r + 7), sy);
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

        {/* Hover Live Snapshot Preview Card */}
        {hoveredNode && (
          <div
            className="potion-graph-preview-card"
            style={{
              left: Math.max(
                14,
                Math.min(
                  (containerRef.current?.clientWidth || 720) - 282,
                  hoveredNode.screenX + 18
                )
              ),
              top: Math.max(
                14,
                Math.min(
                  (containerRef.current?.clientHeight || 520) - 220,
                  hoveredNode.screenY + 14
                )
              ),
            }}
          >
            <div className="potion-graph-prev-head">
              <span className="potion-graph-tt-kind">
                {NODE_COLORS[hoveredNode.node.kind].label}
              </span>
              <span className="potion-graph-prev-deg">
                {hoveredNode.node.degree}{' '}
                {hoveredNode.node.degree === 1 ? 'link' : 'links'}
              </span>
            </div>

            <div className="potion-graph-prev-title">{hoveredNode.node.label}</div>

            {hoveredNode.node.rawContent !== undefined ? (
              <div className="potion-graph-prev-snap">
                <DocCardSnapshot raw={hoveredNode.node.rawContent} />
              </div>
            ) : hoveredNode.node.previewLines && hoveredNode.node.previewLines.length > 0 ? (
              <div className="potion-graph-prev-lines">
                {hoveredNode.node.previewLines.map((line, idx) => (
                  <div key={`${line}-${idx}`} className="potion-graph-prev-line">
                    {line}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        )}

        {/* Minimal Color Legend (only shows active types in graph) */}
        {filtered.nodes.length > 0 && (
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
        )}

        {/* Top-Right Zoom Controls */}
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
