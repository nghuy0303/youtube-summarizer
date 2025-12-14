import React, { useEffect, useMemo, useRef, useState } from "react";

const API_BASE = import.meta.env.VITE_API_BASE;

/* helper: extract id from YouTube url */
function extractIdFromUrl(url) {
  if (!url) return "";
  try {
    const m = url.match(/[?&]v=([A-Za-z0-9_-]{11})/);
    if (m) return m[1];
    const m2 = url.match(/youtu\.be\/([A-Za-z0-9_-]{11})/);
    if (m2) return m2[1];
    const m3 = url.match(/\/embed\/([A-Za-z0-9_-]{11})/);
    if (m3) return m3[1];
  } catch {}
  return "";
}

function formatTimestamp(ts) {
  if (ts === undefined || ts === null) return "";
  if (typeof ts === "number" && !Number.isNaN(ts)) {
    const total = Math.floor(ts);
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    const hours = Math.floor(mins / 60);
    const mm = (mins % 60).toString().padStart(2, "0");
    const ss = secs.toString().padStart(2, "0");
    if (hours) return `${hours.toString().padStart(2, "0")}:${mm}:${ss}`;
    return `${mm}:${ss}`;
  }
  return String(ts);
}

function parseTimestampToSeconds(ts) {
  if (!ts) return null;
  if (typeof ts === "number") return ts;
  const parts = ts.split(":").map((p) => parseInt(p, 10));
  if (parts.some((p) => Number.isNaN(p))) return null;
  let seconds = 0;
  for (let i = 0; i < parts.length; i++) {
    seconds = seconds * 60 + parts[i];
  }
  return seconds;
}

function limitWords(text, maxWords = 50) {
  if (!text) return "";
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) return words.join(" ");
  return words.slice(0, maxWords).join(" ") + "…";
}

function buildTranscriptSegments(transcriptText) {
  if (!transcriptText) return [];
  const lines = transcriptText.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return [];

  const segmentsMap = new Map();
  let hasTimestamps = false;
  const tsRe = /^\[(\d{1,2}:\d{2}(?::\d{2})?)\]\s*(.*)$/;

  lines.forEach((line) => {
    const match = tsRe.exec(line);
    if (match) {
      hasTimestamps = true;
      const ts = match[1];
      const text = match[2] || "";
      const seconds = parseTimestampToSeconds(ts) ?? 0;
      const bucket = Math.floor(seconds / 180); // group every ~3 minutes
      const key = `bucket-${bucket}`;
      const entry = segmentsMap.get(key) || { start: bucket * 180, texts: [] };
      entry.texts.push(text);
      segmentsMap.set(key, entry);
    } else {
      const free = segmentsMap.get("free") || { start: null, texts: [] };
      free.texts.push(line);
      segmentsMap.set("free", free);
    }
  });

  if (!hasTimestamps) {
    const chunked = [];
    for (let i = 0; i < lines.length; i += 4) {
      const raw = lines.slice(i, i + 4).join(" ");
      const text = limitWords(raw, 50);
      chunked.push({ start: null, label: `Section ${chunked.length + 1}`, text });
    }
    return chunked;
  }

  return Array.from(segmentsMap.values())
    .sort((a, b) => (a.start ?? 0) - (b.start ?? 0))
    .map((seg, idx) => {
      const label =
        seg.start !== null
          ? `${formatTimestamp(seg.start)} - ${formatTimestamp(seg.start + 179)}`
          : `Section ${idx + 1}`;
      const raw = seg.texts.join(" ");
      const text = limitWords(raw, 50);
      return { label, text };
    });
}

/* ---------- Icons ---------- */

function IconCopy() {
  return (
    <svg
      className="w-4 h-4 inline-block"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
    >
      <path
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9 12H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v4"
      />
      <rect
        x="9"
        y="9"
        width="11"
        height="11"
        rx="2"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconDownload() {
  return (
    <svg
      className="w-4 h-4 inline-block"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
    >
      <path
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 3v12"
      />
      <path
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M8 11l4 4 4-4"
      />
      <rect
        x="3"
        y="17"
        width="18"
        height="4"
        rx="1"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconPlay() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor">
      <path d="M7 4.5v15l12-7.5-12-7.5z" />
    </svg>
  );
}

/* ---------- Small UI helpers ---------- */

function PillTab({ active, label, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`px-3.5 py-2 rounded-full text-sm font-semibold transition border backdrop-blur-sm ${
        active
          ? "bg-[#102040]/80 border-cyan-400/80 text-cyan-100 shadow-[0_10px_30px_rgba(0,240,255,0.25)]"
          : "bg-white/5 border-white/10 text-slate-300 hover:border-cyan-300/60 hover:text-white"
      }`}
    >
      {label}
    </button>
  );
}

function TimestampBadge({ ts }) {
  if (!ts) return null;
  return (
    <span className="text-[11px] px-2 py-0.5 rounded-full bg-white/5 border border-cyan-400/30 text-cyan-100 font-mono">
      {ts}
    </span>
  );
}

function Modal({ title, open, onClose, children, panelClassName, bodyClassName }) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        className={`bg-[#0c111f] text-slate-50 rounded-2xl shadow-2xl border border-white/10 flex flex-col ${
          panelClassName ?? "max-w-2xl w-full"
        }`}
      >
        <div className="flex items-center justify-between px-5 py-3 border-b border-white/10">
          <h3 className="font-semibold text-base">{title}</h3>
          <button
            onClick={onClose}
            className="h-8 w-8 grid place-items-center rounded-full border border-slate-700 text-slate-300 hover:text-white"
          >
            X
          </button>
        </div>
        <div className={bodyClassName ?? "p-5 max-h-[65vh] overflow-y-auto"}>{children}</div>
      </div>
    </div>
  );
}

function MindmapNode({ node, depth = 0 }) {
  if (!node) return null;

  const label = node.title || node.topic || node.name || node.heading || "Untitled";
  const children = Array.isArray(node.children)
    ? node.children
    : Array.isArray(node.subtopics)
    ? node.subtopics
    : Array.isArray(node.items)
    ? node.items
    : [];

  return (
    <div className="pl-4">
      <div className="relative">
        {depth > 0 && <span className="absolute -left-4 top-0 bottom-0 w-px bg-white/10" />}

        <div className="ml-2 mb-3 rounded-xl bg-white/5 border border-white/10 p-3 shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <div className="text-sm font-semibold text-slate-50">{label}</div>
            {children.length > 0 && (
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#0d162b] text-slate-300 border border-slate-800">
                {children.length} sub
              </span>
            )}
          </div>
          {node.summary && <p className="mt-1 text-xs text-slate-300 leading-relaxed">{node.summary}</p>}
          {node.notes && <p className="mt-1 text-[11px] text-slate-400">{node.notes}</p>}
        </div>
      </div>

      {children.length > 0 && (
        <div className="ml-4">
          {children.map((child, i) => (
            <MindmapNode key={i} node={child} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------- Mindmap helpers (web-native mindmap section) ---------- */

function getMindmapLabel(node) {
  if (!node) return "Untitled";
  return node.title || node.topic || node.name || node.heading || "Untitled";
}

function getMindmapChildren(node) {
  if (!node) return [];
  if (Array.isArray(node.children)) return node.children;
  if (Array.isArray(node.subtopics)) return node.subtopics;
  if (Array.isArray(node.items)) return node.items;
  return [];
}

function normalizeMindmapNode(raw, pathParts) {
  const id = raw?.id ? String(raw.id) : `mm-${pathParts.join("-") || "0"}`;
  const title = getMindmapLabel(raw);
  const summary = typeof raw?.summary === "string" ? raw.summary : typeof raw?.notes === "string" ? raw.notes : "";
  const ts = raw?.ts ?? raw?.timestamp ?? raw?.start ?? null;
  const children = getMindmapChildren(raw).map((child, idx) => normalizeMindmapNode(child, [...pathParts, idx]));
  return { id, title, summary, ts, children };
}

function buildMindmapRoot(roots, titleHint) {
  const normalizedRoots = (roots || []).map((r, idx) => normalizeMindmapNode(r, [idx]));
  if (normalizedRoots.length === 0) return null;
  if (normalizedRoots.length === 1) return normalizedRoots[0];
  return {
    id: "mm-root",
    title: titleHint || "Mind Map",
    summary: "",
    ts: null,
    children: normalizedRoots,
  };
}

function collectMindmapNodes(root) {
  const out = [];
  const visit = (node, parentId = null, depth = 0) => {
    if (!node) return;
    out.push({ node, parentId, depth });
    node.children?.forEach((c) => visit(c, node.id, depth + 1));
  };
  visit(root);
  return out;
}

function findMindmapNodeById(root, id) {
  if (!root || !id) return null;
  if (root.id === id) return root;
  for (const child of root.children || []) {
    const found = findMindmapNodeById(child, id);
    if (found) return found;
  }
  return null;
}

function mindmapNodeMatches(node, query) {
  const q = (query || "").trim().toLowerCase();
  if (!q) return false;
  const hay = `${node?.title || ""} ${node?.summary || ""}`.toLowerCase();
  return hay.includes(q);
}

function collectSearchVisibleIds(root, query) {
  const visible = new Set();
  const visit = (node, ancestors) => {
    if (!node) return;
    const nextAncestors = [...ancestors, node.id];
    if (mindmapNodeMatches(node, query)) nextAncestors.forEach((id) => visible.add(id));
    for (const child of node.children || []) visit(child, nextAncestors);
  };
  visit(root, []);
  return visible;
}

function escapeXml(text) {
  return String(text || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function mindmapToMarkdown(node, depth = 0) {
  if (!node) return "";
  const indent = "  ".repeat(depth);
  const title = node.title || "Untitled";
  const summary = (node.summary || "").trim();
  const line = `${indent}- ${title}${summary ? ` — ${summary}` : ""}\n`;
  return line + (node.children || []).map((c) => mindmapToMarkdown(c, depth + 1)).join("");
}

function MindmapOutlineNode({
  node,
  depth = 0,
  collapsedById,
  onToggleCollapse,
  onSelect,
  selectedId,
  onFocus,
  highlightIds,
}) {
  if (!node) return null;
  const collapsed = !!collapsedById?.[node.id];
  const selected = selectedId === node.id;
  const highlighted = highlightIds?.has(node.id);
  const hasChildren = (node.children || []).length > 0;

  return (
    <div className="pl-4">
      <div className="relative">
        {depth > 0 && <span className="absolute -left-4 top-0 bottom-0 w-px bg-white/10" />}

        <div
          className={`ml-2 mb-3 rounded-xl border p-3 shadow-sm transition ${
            selected
              ? "bg-cyan-400/10 border-cyan-300/40"
              : highlighted
              ? "bg-white/5 border-cyan-300/25"
              : "bg-white/5 border-white/10"
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <button onClick={() => onSelect?.(node.id)} className="text-left flex-1">
              <div className="text-sm font-semibold text-slate-50">{node.title || "Untitled"}</div>
              {node.summary ? (
                <p className="mt-1 text-xs text-slate-300 leading-relaxed line-clamp-2">{node.summary}</p>
              ) : (
                <p className="mt-1 text-[11px] text-slate-500 italic">No summary.</p>
              )}
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={() => onFocus?.(node.id)}
                className="text-[11px] px-2 py-1 rounded-full bg-black/30 border border-white/10 text-slate-200 hover:border-cyan-300/50"
                title="Focus this node"
              >
                Focus
              </button>
              {hasChildren && (
                <button
                  onClick={() => onToggleCollapse?.(node.id)}
                  className="text-[11px] px-2 py-1 rounded-full bg-black/30 border border-white/10 text-slate-200 hover:border-cyan-300/50"
                  title={collapsed ? "Expand" : "Collapse"}
                >
                  {collapsed ? "Expand" : "Collapse"}
                </button>
              )}
              {hasChildren && (
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#0d162b] text-slate-300 border border-slate-800">
                  {node.children.length} sub
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {!collapsed && hasChildren && (
        <div className="ml-4">
          {node.children.map((child) => (
            <MindmapOutlineNode
              key={child.id}
              node={child}
              depth={depth + 1}
              collapsedById={collapsedById}
              onToggleCollapse={onToggleCollapse}
              onSelect={onSelect}
              selectedId={selectedId}
              onFocus={onFocus}
              highlightIds={highlightIds}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function MindmapCanvas({
  root,
  collapsedById,
  expanded = false,
  heightClassName,
}) {
  const containerRef = useRef(null);
  const [viewport, setViewport] = useState({ x: 0, y: 0, scale: 1 });
  const dragRef = useRef({ dragging: false, startX: 0, startY: 0, baseX: 0, baseY: 0 });

  const MIN_ZOOM = 0.3;
  const MAX_ZOOM = 3.0;

  const NODE_W = 210;
  const NODE_H = 70;
  const MARGIN = 220;
  const X_GAP = NODE_W + 110;
  const Y_GAP = NODE_H + 46;

  const nodesAndEdges = useMemo(() => {
    if (!root) return { nodes: [], edges: [], bounds: null };
    const nodes = [];
    const edges = [];

    const isCollapsed = (id) => !!collapsedById?.[id];

    let nextY = 0;
    const build = (node, depth, parentId) => {
      const children = !isCollapsed(node.id) ? node.children || [] : [];

      let y;
      if (children.length === 0) {
        y = nextY;
        nextY += Y_GAP;
      } else {
        const childYs = children.map((c) => build(c, depth + 1, node.id));
        const minY = Math.min(...childYs);
        const maxY = Math.max(...childYs);
        y = (minY + maxY) / 2;
      }

      const x = depth * X_GAP;
      nodes.push({ id: node.id, node, parentId, x, y, depth });
      if (parentId) edges.push({ from: parentId, to: node.id });
      return y;
    };

    build(root, 0, null);

    const rootEntry = nodes.find((n) => n.id === root.id);
    const shiftY = rootEntry?.y ?? 0;
    nodes.forEach((n) => {
      n.y -= shiftY;
    });

    if (nodes.length === 0) return { nodes: [], edges: [], bounds: null };
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    nodes.forEach((n) => {
      minX = Math.min(minX, n.x - NODE_W / 2);
      maxX = Math.max(maxX, n.x + NODE_W / 2);
      minY = Math.min(minY, n.y - NODE_H / 2);
      maxY = Math.max(maxY, n.y + NODE_H / 2);
    });
    const bounds = { minX: minX - MARGIN, maxX: maxX + MARGIN, minY: minY - MARGIN, maxY: maxY + MARGIN };
    return { nodes, edges, bounds };
  }, [root, collapsedById]);

  const nodePosById = useMemo(() => {
    const m = new Map();
    nodesAndEdges.nodes.forEach((n) => m.set(n.id, n));
    return m;
  }, [nodesAndEdges.nodes]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setViewport((v) => {
      if (v.x !== 0 || v.y !== 0) return v;
      return { x: rect.width / 2, y: rect.height / 2, scale: 1 };
    });
  }, [root?.id]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const onWheel = (e) => {
      if (!e || e.deltaY === 0) return;

      e.preventDefault(); // stop page scroll when zooming over the canvas
      e.stopPropagation();

      const rect = el.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      const sensitivity = e.ctrlKey ? 0.004 : 0.0012; // ctrlKey typically indicates trackpad pinch
      const zoom = Math.exp(-e.deltaY * sensitivity);

      setViewport((v) => {
        const nextScale = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, v.scale * zoom));
        const scaleRatio = nextScale / v.scale;
        const nextX = mouseX - (mouseX - v.x) * scaleRatio;
        const nextY = mouseY - (mouseY - v.y) * scaleRatio;
        return { x: nextX, y: nextY, scale: nextScale };
      });
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const onPointerDown = (e) => {
    const el = containerRef.current;
    if (!el) return;
    dragRef.current.dragging = true;
    dragRef.current.startX = e.clientX;
    dragRef.current.startY = e.clientY;
    dragRef.current.baseX = viewport.x;
    dragRef.current.baseY = viewport.y;
    el.setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e) => {
    if (!dragRef.current.dragging) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setViewport((v) => ({ ...v, x: dragRef.current.baseX + dx, y: dragRef.current.baseY + dy }));
  };

  const onPointerUp = () => {
    dragRef.current.dragging = false;
  };

  const svg = (() => {
    const b = nodesAndEdges.bounds;
    if (!b) return null;
    const width = b.maxX - b.minX;
    const height = b.maxY - b.minY;
    return (
      <svg
        className="absolute"
        style={{ left: b.minX, top: b.minY }}
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
      >
        {nodesAndEdges.edges.map((e, idx) => {
          const from = nodePosById.get(e.from);
          const to = nodePosById.get(e.to);
          if (!from || !to) return null;
          const x1 = from.x - b.minX;
          const y1 = from.y - b.minY;
          const x2 = to.x - b.minX;
          const y2 = to.y - b.minY;
          return (
            <line
              key={idx}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke="rgba(255,255,255,0.12)"
              strokeWidth="1"
            />
          );
        })}
      </svg>
    );
  })();

  if (!root) return null;

  return (
    <div
      ref={containerRef}
      className={`relative ${
        heightClassName ?? (expanded ? "h-[80vh]" : "h-[520px]")
      } rounded-2xl border border-white/10 bg-[#0b1224] overflow-hidden touch-none select-none overscroll-contain`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      style={{ overscrollBehavior: "contain" }}
    >
      <div className="absolute top-3 right-3 flex items-center gap-2 text-[11px] text-slate-300 bg-black/40 border border-white/10 rounded-full px-3 py-1">
        <span className="font-mono">Pan: drag</span>
        <span className="opacity-60">|</span>
        <span className="font-mono">Zoom: wheel</span>
      </div>

      <div
        className="absolute left-0 top-0 origin-[0_0]"
        style={{ transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.scale})` }}
      >
        {svg}
        {nodesAndEdges.nodes.map((n) => {
          const node = n.node;
          return (
            <div
              key={node.id}
              className="absolute rounded-2xl border border-cyan-300/30 bg-[#0c111f] px-3 py-2 text-left shadow-sm"
              style={{ left: n.x - NODE_W / 2, top: n.y - NODE_H / 2, width: NODE_W, height: NODE_H }}
              title={node.summary || node.title}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-50 truncate">{node.title || "Untitled"}</div>
                  {node.summary ? (
                    <div className="mt-1 text-[11px] text-slate-300 line-clamp-2">{node.summary}</div>
                  ) : (
                    <div className="mt-1 text-[11px] text-slate-500 italic">No summary.</div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function LoadingPanel() {
  const bars = Array.from({ length: 32 });
  const steps = ["Analyzing audio track...", "Extracting key frames...", "Neural processing engaged...", "Composing mind map & flashcards..."];
  return (
    <div className="rounded-2xl border border-cyan-400/30 bg-[#0c111f]/90 p-6 shadow-[0_20px_80px_rgba(0,240,255,0.12)]">
      <div className="h-24 bg-black/30 rounded-xl border border-white/5 overflow-hidden relative">
        <div className="absolute inset-0 flex items-end gap-[3px] px-3">
          {bars.map((_, idx) => (
            <span
              key={idx}
              className="flex-1 bg-gradient-to-t from-[#00f0ff]/10 via-[#00f0ff]/60 to-[#bd00ff]/70 loading-bar"
              style={{ animationDelay: `${idx * 0.03}s` }}
            />
          ))}
        </div>
      </div>
      <div className="mt-4 text-left text-xs text-slate-300 font-mono space-y-1">
        {steps.map((s, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-cyan-300 animate-pulse" />
            <span>{s}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function KeyMomentChip({ label, ts, onClick }) {
  return (
    <button
      onClick={onClick}
      className="px-3 py-1 rounded-full text-xs font-mono border border-cyan-400/40 text-cyan-100 bg-white/5 hover:bg-cyan-400/10 transition"
    >
      [{ts}] {label}
    </button>
  );
}

function TranscriptBlock({ transcriptText, onCopy }) {
  const segments = buildTranscriptSegments(transcriptText);
  return (
    <div className="mt-3">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-semibold text-white">Transcript</h4>
        <button
          onClick={onCopy}
          className="text-[11px] px-2 py-1 rounded-full bg-white/10 text-slate-200 border border-white/10 hover:border-cyan-300/60"
        >
          <IconCopy /> <span className="ml-1">Copy</span>
        </button>
      </div>
      {segments.length === 0 ? (
        <div className="mt-2 h-48 overflow-y-auto rounded-xl border border-white/10 bg-black/30 p-3 text-xs text-slate-200 font-mono whitespace-pre-wrap">
          {transcriptText || "Transcript is not available yet for this content."}
        </div>
      ) : (
        <div className="mt-2 space-y-3">
          {segments.map((seg, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-cyan-300/30 bg-gradient-to-br from-white/5 via-[#0f1b2f]/80 to-[#0b1224] p-3 shadow-[0_10px_35px_rgba(0,240,255,0.14)]"
            >
              <div className="text-[11px] uppercase tracking-wide text-cyan-100 font-semibold">
                {seg.label}
              </div>
              <p className="mt-1 text-xs text-slate-200 font-mono leading-relaxed">{seg.text}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------- Main App ---------- */

export default function App() {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState("quick");
  const [flashOpen, setFlashOpen] = useState(false);
  const [quizOpen, setQuizOpen] = useState(false);
  const [quizPickByIndex, setQuizPickByIndex] = useState({});
  const [chatHistory, setChatHistory] = useState([]);
  const [sourceTab, setSourceTab] = useState("youtube");
  const [inputFocused, setInputFocused] = useState(false);
  const chatRef = useRef();

  // defensive helpers
  const safeArray = (v) => (Array.isArray(v) ? v : v ? [v] : []);
  const safeTerms = (v) => {
    if (!v) return [];
    if (Array.isArray(v)) return v;
    if (typeof v === "object") return [v];
    return [{ term: "", definition: String(v) }];
  };
  const safePoints = (v) => {
    if (!v) return [];
    if (Array.isArray(v)) return v;
    return [v];
  };

  const mindmapRoot = useMemo(() => {
    const mapData = result?.mindmap;
    const roots = !mapData ? [] : Array.isArray(mapData) ? mapData : typeof mapData === "object" ? [mapData] : [];
    return buildMindmapRoot(roots, result?.title || "Mind Map");
  }, [result]);

  const [mindmapCollapsedById, setMindmapCollapsedById] = useState({});
  const [mindmapModalOpen, setMindmapModalOpen] = useState(false);

  useEffect(() => {
    setMindmapCollapsedById({});
    setMindmapModalOpen(false);
  }, [mindmapRoot?.id]);

  const chapters = safePoints(result?.chapters);
  const tags = safeArray(result?.tags);
  const terms = safeTerms(result?.terminologies);
  const flashcardCount = safeArray(result?.flashcards).length;
  const quizCount = safeArray(result?.quiz).length;

  useEffect(() => {
    if (quizOpen) setQuizPickByIndex({});
  }, [quizOpen, quizCount]);

  const pickQuizOption = (questionIndex, choice) => {
    setQuizPickByIndex((prev) => {
      if (prev[questionIndex] !== undefined) return prev;
      return { ...prev, [questionIndex]: choice };
    });
  };

  const transcriptText = (() => {
    const t = result?.transcript || result?.transcript_text || result?.full_transcript;
    if (Array.isArray(t)) {
      return t
        .map((item) => {
          if (typeof item === "string") return item;
          if (item && typeof item === "object") {
            const text = item.text || item.content || "";
            const ts = item.start ?? item.timestamp;
            const stamp = formatTimestamp(ts);
            return stamp ? `[${stamp}] ${text}` : text;
          }
          return String(item ?? "");
        })
        .join("\n");
    }
    if (t && typeof t === "object") {
      try {
        return Object.values(t).join("\n");
      } catch {
        return "";
      }
    }
    return typeof t === "string" ? t : "";
  })();

  const sourceNames = {
    youtube: "YouTube video",
    web: "webpage",
    text: "long text",
  };

  const hasMatchingResult = !!(result && (result.source || "youtube") === sourceTab);

  const sourceTabs = [
    { key: "youtube", label: "YouTube" },
    { key: "web", label: "Webpage" },
    { key: "text", label: "Long Text" },
  ];

  const sourceDetails = [
    {
      key: "youtube",
      title: "YouTube Video",
      desc: "Drop in a link and get an instant summary.",
      sample: "https://www.youtube.com/watch?v=example",
    },
    {
      key: "web",
      title: "Web / Article",
      desc: "Summarize any article or webpage.",
      sample: "https://example.com/article",
    },
    {
      key: "text",
      title: "Long Text / Notes",
      desc: "Paste long-form notes or docs.",
      sample: "",
    },
  ];

  const linkInputClass = `w-full min-h-[140px] border border-white/10 bg-black/40 rounded-xl px-10 py-4 text-sm md:text-base text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-transparent font-mono ${
    inputFocused ? "shadow-[0_0_30px_rgba(0,240,255,0.25)]" : ""
  }`;

  /* ---------- API calls ---------- */

  async function analyze() {
    setError(null);

    const trimmed = url.trim();
    const payload = { source: sourceTab };

    if (sourceTab === "text") {
      if (!trimmed) return setError("Please paste your long text to summarize.");
      payload.text = trimmed;
    } else if (sourceTab === "web") {
      if (!trimmed) return setError("Please paste the webpage URL to summarize.");
      payload.url = trimmed;
    } else if (sourceTab === "youtube") {
      if (!trimmed) return setError("Please paste a YouTube link to summarize.");
      payload.url = trimmed;
      const maybeId = extractIdFromUrl(trimmed);
      if (maybeId) payload.video_id = maybeId;
    } else {
      return setError("Unsupported source mode.");
    }

    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const text = await res.text();
      if (!res.ok) {
        try {
          const parsed = JSON.parse(text);
          throw new Error(parsed.detail ?? parsed.error ?? text);
        } catch {
          throw new Error(text || "Server error");
        }
      }

      const json = JSON.parse(text);
      const merged = {
        ...json,
        source: sourceTab,
        source_input: payload.text ?? payload.url ?? trimmed,
      };

      if (sourceTab === "youtube" && !merged.video_id) {
        const id = extractIdFromUrl(trimmed);
        if (id) merged.video_id = id;
      }

      setResult(merged);
      setTab("quick");
    } catch (e) {
      console.error(e);
      const msg = String(e.message ?? e);
      if (msg.toLowerCase().includes("notranscriptfound")) {
        setError(
          "Không tìm thấy transcript cho video này. Hãy kiểm tra link công khai, có phụ đề/tự động caption, hoặc thử một video khác."
        );
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  }

  async function sendChat() {
    const q = chatRef.current?.value?.trim();
    if (!q || !result) return;

    const sourceInput = url.trim() || result?.source_input || "";

    const history = [
      ...chatHistory,
      { role: "user", content: q, source: result?.source ?? sourceTab },
    ];
    setChatHistory(history);
    chatRef.current.value = "";

    const chatPayload = {
      url: sourceInput,
      history,
    };

    try {
      const res = await fetch(`${API_BASE}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(chatPayload),
      });
      const json = await res.json();
      setChatHistory((h) => [...h, { role: "assistant", content: json.answer }]);
    } catch {
      setChatHistory((h) => [...h, { role: "assistant", content: "(error contacting server)" }]);
    }
  }

  /* ---------- Small actions ---------- */

  function downloadJSON() {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], {
      type: "application/json",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${(result?.title ?? "summary").replace(/\s+/g, "_").slice(0, 50)}.json`;
    a.click();
  }

  function copySummary() {
    if (!result?.overview) return;
    navigator.clipboard.writeText(result.overview);
  }

  function copyTranscript() {
    if (!transcriptText) return;
    navigator.clipboard.writeText(transcriptText);
  }

  function downloadTextFile(filename, mimeType, text) {
    const blob = new Blob([text], { type: mimeType });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
  }

  function copyMindmapJson(node) {
    if (!node) return;
    navigator.clipboard.writeText(JSON.stringify(node, null, 2));
  }

  function copyMindmapMarkdown(node) {
    if (!node) return;
    navigator.clipboard.writeText(mindmapToMarkdown(node));
  }

  function exportMindmapMarkdown(node, titleHint) {
    if (!node) return;
    const safe = (titleHint || "mindmap").replace(/[^\w\-]+/g, "_").slice(0, 60);
    downloadTextFile(`${safe}_mindmap.md`, "text/markdown", mindmapToMarkdown(node));
  }

  function exportMindmapJson(node, titleHint) {
    if (!node) return;
    const safe = (titleHint || "mindmap").replace(/[^\w\-]+/g, "_").slice(0, 60);
    downloadTextFile(`${safe}_mindmap.json`, "application/json", JSON.stringify(node, null, 2));
  }

  function exportMindmapSvg(node, titleHint) {
    if (!node) return;

    const NODE_W = 210;
    const NODE_H = 70;
    const RADIUS = 260;
    const LEVEL_GAP = 190;
    const SIBLING_GAP = 110;
    const MARGIN = 220;

    const positions = new Map();
    const edges = [];

    const layoutSubtree = (n, parentId, x, y, dir, perp) => {
      positions.set(n.id, { x, y, n });
      if (parentId) edges.push({ from: parentId, to: n.id });
      if (mindmapCollapsedById?.[n.id]) return;
      const kids = n.children || [];
      if (kids.length === 0) return;
      const mid = (kids.length - 1) / 2;
      kids.forEach((c, idx) => {
        const cx = x + dir.x * LEVEL_GAP + perp.x * (idx - mid) * SIBLING_GAP;
        const cy = y + dir.y * LEVEL_GAP + perp.y * (idx - mid) * SIBLING_GAP;
        layoutSubtree(c, n.id, cx, cy, dir, perp);
      });
    };

    positions.set(node.id, { x: 0, y: 0, n: node });
    if (!mindmapCollapsedById?.[node.id]) {
      const branches = node.children || [];
      const count = branches.length || 1;
      const startAngle = -Math.PI / 2;
      branches.forEach((b, i) => {
        const a = startAngle + (2 * Math.PI * i) / count;
        const dir = { x: Math.cos(a), y: Math.sin(a) };
        const perp = { x: -Math.sin(a), y: Math.cos(a) };
        const bx = dir.x * RADIUS;
        const by = dir.y * RADIUS;
        layoutSubtree(b, node.id, bx, by, dir, perp);
      });
    }

    const all = Array.from(positions.values());
    if (all.length === 0) return;

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    all.forEach(({ x, y }) => {
      minX = Math.min(minX, x - NODE_W / 2);
      maxX = Math.max(maxX, x + NODE_W / 2);
      minY = Math.min(minY, y - NODE_H / 2);
      maxY = Math.max(maxY, y + NODE_H / 2);
    });
    minX -= MARGIN;
    minY -= MARGIN;
    maxX += MARGIN;
    maxY += MARGIN;
    const width = maxX - minX;
    const height = maxY - minY;

    const svgLines = edges
      .map((e) => {
        const from = positions.get(e.from);
        const to = positions.get(e.to);
        if (!from || !to) return "";
        const x1 = from.x - minX;
        const y1 = from.y - minY;
        const x2 = to.x - minX;
        const y2 = to.y - minY;
        return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="rgba(255,255,255,0.18)" stroke-width="1" />`;
      })
      .join("");

    const svgNodes = all
      .map(({ x, y, n }) => {
        const left = x - NODE_W / 2 - minX;
        const top = y - NODE_H / 2 - minY;
        const title = escapeXml(n.title || "Untitled");
        return [
          `<g>`,
          `<rect x="${left}" y="${top}" width="${NODE_W}" height="${NODE_H}" rx="16" ry="16" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.14)" />`,
          `<text x="${left + 14}" y="${top + 28}" fill="rgba(255,255,255,0.92)" font-family="ui-sans-serif, system-ui" font-size="12" font-weight="600">${title}</text>`,
          `</g>`,
        ].join("");
      })
      .join("");

    const svgText = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
      `<rect width="100%" height="100%" fill="#0b1224" />`,
      svgLines,
      svgNodes,
      `</svg>`,
    ].join("");

    const safe = (titleHint || "mindmap").replace(/[^\w\-]+/g, "_").slice(0, 60);
    downloadTextFile(`${safe}_mindmap.svg`, "image/svg+xml", svgText);
  }

  function exportMindmapPng(node, titleHint) {
    if (!node) return;

    const NODE_W = 210;
    const NODE_H = 70;
    const RADIUS = 260;
    const LEVEL_GAP = 190;
    const SIBLING_GAP = 110;
    const MARGIN = 220;

    const positions = new Map();
    const edges = [];

    const layoutSubtree = (n, parentId, x, y, dir, perp) => {
      positions.set(n.id, { x, y, n });
      if (parentId) edges.push({ from: parentId, to: n.id });
      if (mindmapCollapsedById?.[n.id]) return;
      const kids = n.children || [];
      if (kids.length === 0) return;
      const mid = (kids.length - 1) / 2;
      kids.forEach((c, idx) => {
        const cx = x + dir.x * LEVEL_GAP + perp.x * (idx - mid) * SIBLING_GAP;
        const cy = y + dir.y * LEVEL_GAP + perp.y * (idx - mid) * SIBLING_GAP;
        layoutSubtree(c, n.id, cx, cy, dir, perp);
      });
    };

    positions.set(node.id, { x: 0, y: 0, n: node });
    if (!mindmapCollapsedById?.[node.id]) {
      const branches = node.children || [];
      const count = branches.length || 1;
      const startAngle = -Math.PI / 2;
      branches.forEach((b, i) => {
        const a = startAngle + (2 * Math.PI * i) / count;
        const dir = { x: Math.cos(a), y: Math.sin(a) };
        const perp = { x: -Math.sin(a), y: Math.cos(a) };
        const bx = dir.x * RADIUS;
        const by = dir.y * RADIUS;
        layoutSubtree(b, node.id, bx, by, dir, perp);
      });
    }

    const all = Array.from(positions.values());
    if (all.length === 0) return;

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    all.forEach(({ x, y }) => {
      minX = Math.min(minX, x - NODE_W / 2);
      maxX = Math.max(maxX, x + NODE_W / 2);
      minY = Math.min(minY, y - NODE_H / 2);
      maxY = Math.max(maxY, y + NODE_H / 2);
    });
    minX -= MARGIN;
    minY -= MARGIN;
    maxX += MARGIN;
    maxY += MARGIN;
    const width = maxX - minX;
    const height = maxY - minY;

    const scale = 2;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.floor(width * scale));
    canvas.height = Math.max(1, Math.floor(height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(scale, scale);

    const truncate = (s, max = 30) => {
      const str = String(s || "");
      if (str.length <= max) return str;
      return str.slice(0, max - 1) + "…";
    };

    const roundRect = (x, y, w, h, r) => {
      const rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.arcTo(x + w, y, x + w, y + h, rr);
      ctx.arcTo(x + w, y + h, x, y + h, rr);
      ctx.arcTo(x, y + h, x, y, rr);
      ctx.arcTo(x, y, x + w, y, rr);
      ctx.closePath();
    };

    ctx.fillStyle = "#0b1224";
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = "rgba(255,255,255,0.18)";
    ctx.lineWidth = 1;
    edges.forEach((e) => {
      const from = positions.get(e.from);
      const to = positions.get(e.to);
      if (!from || !to) return;
      ctx.beginPath();
      ctx.moveTo(from.x - minX, from.y - minY);
      ctx.lineTo(to.x - minX, to.y - minY);
      ctx.stroke();
    });

    all.forEach(({ x, y, n }) => {
      const left = x - NODE_W / 2 - minX;
      const top = y - NODE_H / 2 - minY;

      ctx.fillStyle = "rgba(255,255,255,0.06)";
      ctx.strokeStyle = "rgba(255,255,255,0.14)";
      roundRect(left, top, NODE_W, NODE_H, 16);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.font = "600 12px ui-sans-serif, system-ui";
      ctx.fillText(truncate(n.title || "Untitled"), left + 14, top + 28);
    });

    canvas.toBlob((blob) => {
      if (!blob) return;
      const safe = (titleHint || "mindmap").replace(/[^\w\-]+/g, "_").slice(0, 60);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${safe}_mindmap.png`;
      a.click();
    }, "image/png");
  }

  function handleMomentClick(ts) {
    if (sourceTab !== "youtube" || !result?.video_id) return;
    const seconds = parseTimestampToSeconds(ts);
    if (seconds === null) return;
    const watch = `https://www.youtube.com/watch?v=${result.video_id}&t=${seconds}s`;
    window.open(watch, "_blank");
  }

  function renderPreview() {
    const label = sourceNames[sourceTab] || "content";
    const placeholder = (
      <div className="h-full w-full grid place-items-center text-slate-500 text-sm px-4 text-center">
        {`Add a ${label} and click Summarize to preview it here.`}
      </div>
    );

    if (!hasMatchingResult) return placeholder;

    if (sourceTab === "youtube") {
      if (!result?.video_id) return placeholder;
      return (
        <div className="relative h-full">
          <iframe
            title={result.title || "video"}
            src={`https://www.youtube.com/embed/${result.video_id}`}
            className="w-full h-full rounded-xl border border-cyan-400/20 shadow-[0_15px_50px_rgba(0,240,255,0.18)]"
            allowFullScreen
          />
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="h-12 w-12 rounded-full border border-cyan-300/80 bg-black/30 backdrop-blur-md shadow-[0_0_45px_rgba(0,240,255,0.35)] flex items-center justify-center text-cyan-100">
              <IconPlay />
            </div>
          </div>
        </div>
      );
    }

    if (sourceTab === "web") {
      return (
        <div className="h-full w-full bg-gradient-to-br from-[#0d1b2b] to-[#111827] p-5 text-left text-slate-100">
          <p className="text-xs text-slate-400 mb-2">Webpage Preview</p>
          <div className="text-sm break-words font-semibold line-clamp-2">{result?.title || "Unknown URL"}</div>
          <p className="mt-2 text-xs text-slate-300 line-clamp-5">{result?.overview || "Summary available in the panel on the right."}</p>
        </div>
      );
    }

    if (sourceTab === "text") {
      const snippet = result?.source_input || result?.overview || "Long text preview";
      return (
        <div className="h-full w-full bg-gradient-to-br from-[#0d1b2b] to-[#111827] p-5 text-left text-slate-100 overflow-y-auto">
          <p className="text-xs text-slate-400 mb-2">Text Input Snippet</p>
          <p className="text-sm leading-relaxed whitespace-pre-wrap">{snippet.slice(0, 500)}...</p>
        </div>
      );
    }

    return placeholder;
  }

  /* ---------- UI ---------- */

  const keyMoments = chapters.slice(0, 6).map((c, i) => ({
    label: c.title || c.summary || `Moment ${i + 1}`,
    ts: c.timestamp || c.start || "",
  }));

  return (
    <div className="min-h-screen bg-[#050A14] text-slate-100 relative overflow-hidden font-['Inter',_sans-serif]">
      <div className="absolute inset-0 bg-mesh pointer-events-none" />
      <div className="absolute inset-0 opacity-40 mix-blend-screen pointer-events-none" aria-hidden>
        <div className="absolute -left-16 top-10 h-64 w-64 bg-gradient-to-br from-[#00f0ff]/20 via-[#00f0ff]/15 to-[#bd00ff]/10 blur-3xl" />
        <div className="absolute right-0 bottom-10 h-72 w-72 bg-gradient-to-br from-[#bd00ff]/15 via-[#00f0ff]/10 to-transparent blur-[90px]" />
      </div>

      <div className="relative max-w-6xl mx-auto px-4 pb-16">
        {/* Header */}
        <header className="flex items-center justify-between pt-8">
          <div className="flex items-center gap-3 text-xl font-black tracking-tight text-white">
            <span className="relative inline-flex items-center gap-1">
              <span className="relative">G
                <span className="relative inline-block">
                  i
                  <span className="absolute -top-2 left-1 h-2 w-2 rounded-full bg-cyan-300 shadow-[0_0_12px_rgba(0,240,255,0.9)] pulse-dot" />
                </span>
                st
              </span>
              <span className="text-cyan-300">.AI</span>
            </span>
            <span className="text-[11px] px-2 py-1 rounded-full border border-white/10 bg-white/5 uppercase tracking-widest text-slate-300">Neon Stack</span>
          </div>
          <div />
        </header>

        {/* Hero */}
        <section className="mt-12 text-center">
          <h1 className="text-4xl md:text-5xl font-extrabold text-white leading-tight">
            Summarize any YouTube video in an instant.
          </h1>
          <p className="mt-3 text-lg text-slate-300 max-w-3xl mx-auto">
            Let AI condense hours of content into minutes of reading.
          </p>

          <div className="mt-8 relative overflow-hidden rounded-3xl border border-white/10 bg-[#0c111f]/80 shadow-[0_25px_80px_rgba(0,0,0,0.45)]">
            <div className="absolute inset-0 opacity-40 bg-[radial-gradient(circle_at_20%_20%,rgba(0,240,255,0.18),transparent_28%),radial-gradient(circle_at_80%_0%,rgba(189,0,255,0.18),transparent_25%),linear-gradient(120deg,rgba(255,255,255,0.04)_0,rgba(255,255,255,0)_35%,rgba(255,255,255,0.04)_70%)]" />
            <div className="absolute inset-0 bg-grid pointer-events-none" />
            <div className="relative p-6 md:p-8 space-y-4">
              {!loading ? (
                <>
                  <div className="flex flex-wrap justify-center gap-2">
                    {sourceTabs.map((s) => (
                      <PillTab key={s.key} active={sourceTab === s.key} label={s.label} onClick={() => setSourceTab(s.key)} />
                    ))}
                  </div>

                  <div className="flex flex-col md:flex-row gap-3 items-stretch">
                    <div
                      className={`flex-1 relative rounded-2xl border ${
                        inputFocused
                          ? "border-cyan-400/70 shadow-[0_0_40px_rgba(0,240,255,0.25)]"
                          : "border-white/10"
                      } bg-black/40 backdrop-blur-sm transition-all duration-200`}
                    >
                      <span className="absolute left-4 top-4 text-cyan-300 font-mono text-sm flex items-center gap-1">
                        &gt;<span className="cmd-caret" aria-hidden>|</span>
                      </span>
                      {sourceTab === "youtube" && (
                        <textarea
                          value={url}
                          onChange={(e) => setUrl(e.target.value)}
                          onFocus={() => setInputFocused(true)}
                          onBlur={() => setInputFocused(false)}
                          placeholder="Paste a YouTube URL to ignite the AI..."
                          className={linkInputClass}
                          aria-label="YouTube URL"
                        />
                      )}
                      {sourceTab === "web" && (
                        <textarea
                          value={url}
                          onChange={(e) => setUrl(e.target.value)}
                          onFocus={() => setInputFocused(true)}
                          onBlur={() => setInputFocused(false)}
                          placeholder="Paste an article or webpage URL to summarize"
                          className={linkInputClass}
                          aria-label="Web URL"
                        />
                      )}
                      {sourceTab === "text" && (
                        <textarea
                          value={url}
                          onChange={(e) => setUrl(e.target.value)}
                          onFocus={() => setInputFocused(true)}
                          onBlur={() => setInputFocused(false)}
                          placeholder="Paste long text or notes here"
                          className="w-full min-h-[200px] border border-white/10 bg-black/40 rounded-xl px-10 py-4 text-sm md:text-base text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-transparent font-mono"
                        />
                      )}
                    </div>

                    <button
                      onClick={analyze}
                      disabled={loading}
                      className="md:w-40 w-full h-[140px] md:h-auto rounded-2xl font-bold text-white text-base bg-gradient-to-br from-[#00f0ff] via-[#00b7ff] to-[#bd00ff] shadow-[0_20px_60px_rgba(0,240,255,0.4)] hover:translate-y-[-2px] transition active:translate-y-0"
                    >
                      SUMMARIZE
                    </button>
                  </div>

                  <div className="grid gap-3 md:grid-cols-3 text-left text-sm">
                    {sourceDetails.map((item) => (
                      <div
                        key={item.key}
                        className={`rounded-xl border ${sourceTab === item.key ? "border-cyan-400/50 bg-white/5" : "border-white/5 bg-white/5"} p-3 backdrop-blur-sm`}
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-xs uppercase tracking-wide text-slate-400">{item.title}</p>
                            <p className="text-sm text-white font-semibold">{item.desc}</p>
                          </div>
                          {item.sample ? (
                            <button
                              onClick={() => {
                                setSourceTab(item.key);
                                setUrl(item.sample);
                              }}
                              className="text-[11px] px-2 py-1 rounded-full bg-white/10 text-cyan-100 border border-cyan-300/40"
                            >
                              Use sample
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-500">Paste text</span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate mt-1">
                          {item.sample || "Paste your own text in the box above."}
                        </div>
                      </div>
                    ))}
                  </div>

                  {error && (
                    <div className="text-sm text-red-200 bg-red-950/60 border border-red-800 rounded-lg px-3 py-2 text-left">
                      {error}
                    </div>
                  )}
                </>
              ) : (
                <LoadingPanel />
              )}
            </div>
          </div>
        </section>

        {/* Results */}
        <section className="mt-12">
          <div className="grid gap-6 xl:grid-cols-[1.05fr_1fr]">
            <div className="bg-white/5 border border-white/10 rounded-3xl p-4 shadow-[0_20px_60px_rgba(0,0,0,0.4)] backdrop-blur-sm">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.2em] text-slate-400">
                <span>Preview</span>
                <span />
              </div>
              <div className="mt-3 rounded-2xl overflow-hidden border border-white/10 aspect-video bg-black/30">
                {renderPreview()}
              </div>

              {hasMatchingResult ? (
                <div className="mt-4 flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium text-slate-50 line-clamp-2">{result.title}</div>
                    <div className="text-xs text-slate-400 mt-0.5">{result.channel}</div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button onClick={copySummary} className="text-[11px] px-2.5 py-1 rounded-full bg-white/10 text-slate-100 border border-white/10 hover:border-cyan-300/60">
                        <IconCopy /> <span className="ml-1">Copy overview</span>
                      </button>
                      <button onClick={downloadJSON} className="text-[11px] px-2.5 py-1 rounded-full bg-cyan-200 text-slate-900 hover:bg-white flex items-center gap-1">
                        <IconDownload /> <span>JSON</span>
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 justify-end">
                    <div className="px-2 py-1 rounded-full text-[11px] border border-cyan-400/40 bg-white/5 text-cyan-100">
                      {result.type ?? sourceTab}
                    </div>
                    <div className="px-2 py-1 rounded-full text-[11px] border border-white/10 text-slate-200 bg-white/5">Tags: {tags.length}</div>
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-sm text-slate-400">
                  Select {sourceNames[sourceTab]} and generate a summary to see a preview here.
                </p>
              )}

              <TranscriptBlock transcriptText={transcriptText} onCopy={copyTranscript} />
            </div>

            <div className="bg-white/5 border border-white/10 rounded-3xl p-5 shadow-[0_20px_70px_rgba(0,0,0,0.45)] backdrop-blur-xl">
              {result ? (
                <>
                  <div className="mt-1 flex flex-wrap gap-2 bg-white/5 border border-white/10 rounded-full p-1">
                    {[{ key: "quick", label: "Quick Summary" }, { key: "timeline", label: "Timeline" }, { key: "transcript", label: "Transcript" }, { key: "mindmap", label: "Mind Map" }, { key: "chat", label: "AI Chat" }].map((t) => (
                      <button
                        key={t.key}
                        className={`px-3 py-1.5 text-[12px] rounded-full transition font-semibold ${
                          tab === t.key
                            ? "bg-gradient-to-r from-[#00f0ff]/40 to-[#bd00ff]/50 text-white shadow-[0_10px_30px_rgba(0,240,255,0.2)]"
                            : "text-slate-300 hover:text-white"
                        }`}
                        onClick={() => setTab(t.key)}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-3 flex-wrap">
                    <div className="px-3 py-1.5 rounded-full text-[11px] border border-cyan-400/50 bg-white/5 text-cyan-100 shadow-[0_10px_30px_rgba(0,240,255,0.15)]">
                      {result.type ?? sourceTab}
                    </div>
                    <div className="flex items-center gap-2 text-[12px]">
                      <button
                        onClick={() => setFlashOpen(true)}
                        className="px-2.5 py-1 rounded-full bg-gradient-to-r from-[#00f0ff]/30 to-[#bd00ff]/40 text-white border border-cyan-300/50 hover:shadow-[0_10px_35px_rgba(0,240,255,0.25)]"
                        disabled={flashcardCount === 0}
                      >
                        Flashcards ({flashcardCount})
                      </button>
                      <button
                        onClick={() => setQuizOpen(true)}
                        className="px-2.5 py-1 rounded-full bg-emerald-500 text-white hover:bg-emerald-600"
                        disabled={quizCount === 0}
                      >
                        Quiz ({quizCount})
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 space-y-4">
                    {/* QUICK SUMMARY */}
                    {tab === "quick" && (
                      <div className="space-y-4">
                        <div className="rounded-2xl border border-white/10 bg-black/30 p-4">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="text-sm font-semibold">Core Message</h3>
                            <button
                              onClick={copySummary}
                              className="text-[11px] px-2.5 py-1 rounded-full bg-white/10 text-slate-200 border border-white/10 hover:border-cyan-300/60"
                            >
                              <IconCopy /> <span className="ml-1">Copy</span>
                            </button>
                          </div>
                          <p className="mt-2 text-sm leading-relaxed text-slate-100 whitespace-pre-wrap font-mono">
                            {result.overview || "No overview provided."}
                          </p>
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {tags.length === 0 ? (
                              <span className="text-[11px] text-slate-500 italic">No tags provided.</span>
                            ) : (
                              tags.map((tag, i) => (
                                <span key={i} className="text-[11px] px-2 py-0.5 rounded-full bg-white/5 text-slate-100 border border-white/10">
                                  {tag}
                                </span>
                              ))
                            )}
                          </div>
                        </div>

                        <div className="rounded-2xl border border-white/10 bg-black/30 p-4">
                          <div className="flex items-center justify-between">
                            <h3 className="text-sm font-semibold">Key Moments</h3>
                            <span className="text-[11px] text-slate-400">{keyMoments.length} chips</span>
                          </div>
                          {keyMoments.length === 0 ? (
                            <p className="mt-2 text-sm text-slate-400 italic">No timeline available.</p>
                          ) : (
                            <div className="mt-2 flex flex-wrap gap-2">
                              {keyMoments.map((m, idx) => (
                                <KeyMomentChip key={idx} label={m.label} ts={m.ts || "--:--"} onClick={() => handleMomentClick(m.ts)} />
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="rounded-2xl border border-white/10 bg-black/30 p-4">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="text-sm font-semibold">Key Terms & Concepts</h3>
                            <span className="text-[11px] text-slate-400">{terms.length} items</span>
                          </div>
                          {terms.length === 0 ? (
                            <p className="mt-2 text-sm text-slate-400 italic">No terms extracted.</p>
                          ) : (
                            <div className="mt-2 flex flex-wrap gap-2">
                              {terms.map((t, i) => (
                                <div key={i} className="px-2.5 py-1 rounded-full bg-white/5 text-[12px] text-slate-100 border border-white/10">
                                  <span className="font-semibold">{t.term ?? t.name ?? `Term ${i + 1}`}:</span> {t.definition ?? t.desc ?? ""}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* TIMELINE */}
                    {tab === "timeline" && (
                      <div className="rounded-2xl border border-white/10 bg-black/30 p-4">
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-semibold">Timeline</h3>
                          <span className="text-[11px] text-slate-400">{chapters.length} items</span>
                        </div>
                        {chapters.length === 0 ? (
                          <p className="mt-2 text-sm text-slate-400 italic">No chapters generated.</p>
                        ) : (
                          <ul className="mt-3 space-y-3">
                            {chapters.map((c, i) => {
                              const title = c.title || c.summary || `Chapter ${i + 1}`;
                              const ts = c.timestamp ?? c.start ?? "";
                              return (
                                <li key={i} className="flex gap-3 items-start">
                                  <div className="h-10 w-10 rounded-xl bg-white/5 border border-white/10 text-cyan-200 grid place-items-center font-mono text-xs">
                                    {ts || i + 1}
                                  </div>
                                  <div className="flex-1">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="font-semibold text-white">{title}</span>
                                      {sourceTab === "youtube" && <TimestampBadge ts={ts} />}
                                    </div>
                                    {c.summary && <p className="text-xs text-slate-300 mt-1 leading-relaxed">{c.summary}</p>}
                                    {ts && sourceTab === "youtube" && (
                                      <button
                                        onClick={() => handleMomentClick(ts)}
                                        className="mt-1 text-[11px] text-cyan-200 underline decoration-dotted"
                                      >
                                        Jump to video
                                      </button>
                                    )}
                                  </div>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    )}

                    {/* TRANSCRIPT TAB */}
                    {tab === "transcript" && (
                      <div className="rounded-2xl border border-white/10 bg-black/30 p-4">
                        <TranscriptBlock transcriptText={transcriptText} onCopy={copyTranscript} />
                      </div>
                    )}

                    {/* MINDMAP TAB */}
                    {tab === "mindmap" && (
                      <>
                        <div className="rounded-2xl border border-white/10 bg-black/30 p-4">
                          <div className="flex items-center justify-between gap-3 flex-wrap">
                            <h3 className="text-sm font-semibold">Mind Map</h3>
                            <button
                              onClick={() => {
                                setMindmapCollapsedById({});
                                setMindmapModalOpen(true);
                              }}
                              disabled={!mindmapRoot}
                              className={`text-[11px] px-3 py-1.5 rounded-full bg-black border border-white/10 text-slate-200 ${
                                mindmapRoot ? "hover:border-cyan-300/60" : "opacity-50 cursor-not-allowed"
                              }`}
                            >
                              Expand
                            </button>
                          </div>

                          {!mindmapRoot ? (
                            <div className="mt-3 rounded-xl border border-dashed border-white/10 bg-white/5 p-4 text-sm text-slate-400 italic">
                              No mindmap was generated for this content.
                            </div>
                          ) : (
                            <div className="mt-3">
                              <MindmapCanvas
                                root={mindmapRoot}
                                collapsedById={mindmapCollapsedById}
                              />
                            </div>
                          )}
                        </div>

                        {false && (
                          <div className="rounded-2xl border border-white/10 bg-black/30 p-4">
                            <div className="flex flex-col gap-2">
                          <div className="flex items-center justify-between gap-3 flex-wrap">
                            <h3 className="text-sm font-semibold">Mind Map</h3>
                            <div className="flex items-center gap-2 flex-wrap">
                              <div className="text-[11px] text-slate-400">
                                {focusedMindmapRoot ? `${collectMindmapNodes(focusedMindmapRoot).length} nodes` : "0 nodes"}
                              </div>
                              {mindmapFocusId && (
                                <button
                                  onClick={() => setMindmapFocusId(null)}
                                  className="text-[11px] px-2 py-1 rounded-full bg-black/30 border border-white/10 text-slate-200 hover:border-cyan-300/60"
                                >
                                  Back
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-col md:flex-row md:items-center gap-2">
                            <div className="flex-1 flex items-center gap-2">
                              <input
                                value={mindmapQuery}
                                onChange={(e) => setMindmapQuery(e.target.value)}
                                placeholder="Search nodes..."
                                className="flex-1 px-3 py-2 text-sm rounded-lg border border-white/10 bg-black/40 text-slate-100 placeholder:text-slate-500 focus:outline-none"
                              />
                              <button
                                onClick={() => setMindmapView((v) => (v === "canvas" ? "outline" : "canvas"))}
                                className="px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-slate-200 text-sm hover:border-cyan-300/50"
                              >
                                View: {mindmapView === "canvas" ? "Canvas" : "Outline"}
                              </button>
                            </div>

                            <div className="flex items-center gap-2 flex-wrap">
                              <button
                                onClick={() => setMindmapCollapsedById({})}
                                className="text-[11px] px-2 py-1 rounded-full bg-black/30 border border-white/10 text-slate-200 hover:border-cyan-300/60"
                              >
                                Expand all
                              </button>
                              <button
                                onClick={() => {
                                  if (!focusedMindmapRoot) return;
                                  const ids = collectMindmapNodes(focusedMindmapRoot).map((x) => x.node.id);
                                  const next = {};
                                  ids.forEach((id) => (next[id] = true));
                                  next[focusedMindmapRoot.id] = false;
                                  setMindmapCollapsedById(next);
                                }}
                                className="text-[11px] px-2 py-1 rounded-full bg-black/30 border border-white/10 text-slate-200 hover:border-cyan-300/60"
                              >
                                Collapse all
                              </button>
                              <button
                                onClick={() => copyMindmapJson(focusedMindmapRoot)}
                                className="text-[11px] px-2 py-1 rounded-full bg-black/30 border border-white/10 text-slate-200 hover:border-cyan-300/60"
                              >
                                Copy JSON
                              </button>
                              <button
                                onClick={() => copyMindmapMarkdown(focusedMindmapRoot)}
                                className="text-[11px] px-2 py-1 rounded-full bg-black/30 border border-white/10 text-slate-200 hover:border-cyan-300/60"
                              >
                                Copy MD
                              </button>
                              <button
                                onClick={() => exportMindmapJson(focusedMindmapRoot, result?.title)}
                                className="text-[11px] px-2 py-1 rounded-full bg-black/30 border border-white/10 text-slate-200 hover:border-cyan-300/60"
                              >
                                Export JSON
                              </button>
                              <button
                                onClick={() => exportMindmapMarkdown(focusedMindmapRoot, result?.title)}
                                className="text-[11px] px-2 py-1 rounded-full bg-black/30 border border-white/10 text-slate-200 hover:border-cyan-300/60"
                              >
                                Export MD
                              </button>
                              <button
                                onClick={() => exportMindmapSvg(focusedMindmapRoot, result?.title)}
                                className="text-[11px] px-2 py-1 rounded-full bg-black/30 border border-white/10 text-slate-200 hover:border-cyan-300/60"
                              >
                                Export SVG
                              </button>
                              <button
                                onClick={() => exportMindmapPng(focusedMindmapRoot, result?.title)}
                                className="text-[11px] px-2 py-1 rounded-full bg-black/30 border border-white/10 text-slate-200 hover:border-cyan-300/60"
                              >
                                Export PNG
                              </button>
                            </div>
                          </div>

                          <p className="text-xs text-slate-400">
                            {mindmapView === "canvas"
                              ? "Pan/zoom canvas, focus nodes, and export the current subtree."
                              : "Outline view with collapse + focus for quick reading."}
                          </p>
                        </div>

                        {!focusedMindmapRoot ? (
                          <div className="mt-3 rounded-xl border border-dashed border-white/10 bg-white/5 p-4 text-sm text-slate-400 italic">
                            No mindmap was generated for this content.
                          </div>
                        ) : (
                          <div className="mt-4 grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-4 items-start">
                            <div>
                              {mindmapView === "canvas" ? (
                                <MindmapCanvas
                                  root={focusedMindmapRoot}
                                  collapsedById={mindmapCollapsedById}
                                  onToggleCollapse={(id) =>
                                    setMindmapCollapsedById((m) => ({ ...m, [id]: !m?.[id] }))
                                  }
                                  onSelect={(id) => setMindmapSelectedId(id)}
                                  selectedId={mindmapSelectedId}
                                  onFocus={(id) => setMindmapFocusId(id)}
                                  highlightIds={mindmapHighlightIds}
                                />
                              ) : (
                                <div className="rounded-2xl border border-white/10 bg-black/20 p-3">
                                  <MindmapOutlineNode
                                    node={focusedMindmapRoot}
                                    collapsedById={mindmapCollapsedById}
                                    onToggleCollapse={(id) =>
                                      setMindmapCollapsedById((m) => ({ ...m, [id]: !m?.[id] }))
                                    }
                                    onSelect={(id) => setMindmapSelectedId(id)}
                                    selectedId={mindmapSelectedId}
                                    onFocus={(id) => setMindmapFocusId(id)}
                                    highlightIds={mindmapHighlightIds}
                                  />
                                </div>
                              )}
                            </div>

                            <div className="rounded-2xl border border-white/10 bg-black/20 p-4 lg:sticky lg:top-4">
                              <div className="flex items-center justify-between gap-2">
                                <div className="text-sm font-semibold text-white">Details</div>
                                {mindmapSelectedNode && (
                                  <button
                                    onClick={() => setMindmapSelectedId(null)}
                                    className="text-[11px] px-2 py-1 rounded-full bg-black/30 border border-white/10 text-slate-200 hover:border-cyan-300/60"
                                  >
                                    Clear
                                  </button>
                                )}
                              </div>

                              {!mindmapSelectedNode ? (
                                <p className="mt-2 text-sm text-slate-400 italic">
                                  Click a node in the mindmap to see its full summary and actions.
                                </p>
                              ) : (
                                <div className="mt-3">
                                  <div className="text-base font-semibold text-slate-50">{mindmapSelectedNode.title}</div>
                                  {mindmapSelectedNode.summary ? (
                                    <p className="mt-2 text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">
                                      {mindmapSelectedNode.summary}
                                    </p>
                                  ) : (
                                    <p className="mt-2 text-sm text-slate-400 italic">No summary.</p>
                                  )}

                                  <div className="mt-3 flex flex-wrap gap-2">
                                    <button
                                      onClick={() => copyMindmapJson(mindmapSelectedNode)}
                                      className="text-[11px] px-2 py-1 rounded-full bg-white/5 border border-white/10 text-slate-200 hover:border-cyan-300/60"
                                    >
                                      Copy subtree JSON
                                    </button>
                                    <button
                                      onClick={() => copyMindmapMarkdown(mindmapSelectedNode)}
                                      className="text-[11px] px-2 py-1 rounded-full bg-white/5 border border-white/10 text-slate-200 hover:border-cyan-300/60"
                                    >
                                      Copy subtree MD
                                    </button>
                                    <button
                                      onClick={() => {
                                        setUserFlashcards((f) => [
                                          ...f,
                                          { q: mindmapSelectedNode.title, a: mindmapSelectedNode.summary || "" },
                                        ]);
                                        setFlashOpen(true);
                                      }}
                                      className="text-[11px] px-2 py-1 rounded-full bg-white/5 border border-white/10 text-slate-200 hover:border-cyan-300/60"
                                    >
                                      Add as flashcard
                                    </button>
                                    <button
                                      onClick={() => {
                                        setTab("chat");
                                        setTimeout(() => {
                                          if (!chatRef.current) return;
                                          chatRef.current.value = `Explain “${mindmapSelectedNode.title}” from the mindmap with concrete examples.`;
                                          chatRef.current.focus();
                                        }, 0);
                                      }}
                                      className="text-[11px] px-2 py-1 rounded-full bg-white/5 border border-white/10 text-slate-200 hover:border-cyan-300/60"
                                    >
                                      Ask chat about this
                                    </button>
                                    {mindmapSelectedNode.ts && sourceTab === "youtube" && (
                                      <button
                                        onClick={() => handleMomentClick(mindmapSelectedNode.ts)}
                                        className="text-[11px] px-2 py-1 rounded-full bg-white/5 border border-white/10 text-slate-200 hover:border-cyan-300/60"
                                      >
                                        Jump to moment
                                      </button>
                                    )}
                                    <button
                                      onClick={() => setMindmapFocusId(mindmapSelectedNode.id)}
                                      className="text-[11px] px-2 py-1 rounded-full bg-white/5 border border-white/10 text-slate-200 hover:border-cyan-300/60"
                                    >
                                      Focus view
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                      </>
                    )}

                    {/* CHAT TAB */}
                    {tab === "chat" && (
                      <div className="rounded-2xl border border-white/10 bg-black/30 p-4 flex flex-col h-full">
                        <div className="flex-1 overflow-y-auto p-1.5 space-y-3">
                          {chatHistory.length === 0 ? (
                            <div className="text-sm text-slate-400 italic">Ask follow-up questions about this content here.</div>
                          ) : (
                            chatHistory.map((m, i) => (
                              <div key={i} className={`max-w-[85%] ${m.role === "user" ? "ml-auto text-right" : ""}`}>
                                <div
                                  className={`inline-block px-3 py-2 rounded-lg text-sm ${
                                    m.role === "user"
                                      ? "bg-gradient-to-r from-[#00f0ff]/50 to-[#bd00ff]/50 text-white"
                                      : "bg-white/5 text-slate-50 border border-white/10"
                                  }`}
                                >
                                  {m.content}
                                </div>
                              </div>
                            ))
                          )}
                        </div>

                        <div className="mt-3 flex gap-2">
                          <input
                            ref={chatRef}
                            placeholder="Ask about the content..."
                            className="flex-1 px-3 py-2 text-sm rounded-lg border border-white/10 bg-black/40 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-transparent"
                          />
                          <button
                            onClick={sendChat}
                            className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#00f0ff] to-[#bd00ff] text-white text-sm hover:shadow-[0_10px_30px_rgba(0,240,255,0.3)]"
                          >
                            Send
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="flex-1 min-h-[22rem] bg-black/30 border border-dashed border-white/10 rounded-2xl grid place-items-center text-center px-8">
                  <div>
                    <p className="text-lg font-semibold text-slate-100">Ready when you are</p>
                    <p className="text-sm text-slate-400 mt-1">Paste a link above and click Summarize to view the full features here.</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Flashcards modal */}
      <Modal title="Flashcards" open={flashOpen} onClose={() => setFlashOpen(false)}>
        {safeArray(result?.flashcards).length === 0 ? (
          <div className="text-sm text-slate-300 italic">No flashcards provided.</div>
        ) : (
          safeArray(result.flashcards).map((f, i) => (
            <div
              key={i}
              className="relative overflow-hidden p-4 mb-3 last:mb-0 rounded-xl border border-cyan-300/30 bg-[#0b1224]/70 shadow-[0_10px_35px_rgba(0,240,255,0.12)] transition transform hover:-translate-y-[3px]"
            >
              <div className="absolute inset-0 bg-gradient-to-r from-[#00f0ff]/15 via-transparent to-[#bd00ff]/20 opacity-80 blur-xl" aria-hidden />
              <div className="absolute -inset-px bg-[conic-gradient(from_90deg_at_50%_50%,rgba(0,240,255,0.35),rgba(189,0,255,0.35),rgba(0,240,255,0.35))] opacity-0 group-hover:opacity-40 transition duration-500" aria-hidden />
              <div className="relative">
                <div className="flex items-center justify-between text-[11px] uppercase tracking-wide text-cyan-100 font-semibold">
                  <span>Card {i + 1}</span>
                  <span className="h-2 w-2 rounded-full bg-cyan-300 animate-pulse" />
                </div>
                <div className="mt-2 font-semibold text-sm text-white">{f.q ?? f.question ?? `Q${i + 1}`}</div>
                <div className="mt-3 text-sm text-cyan-50 font-mono bg-white/5 border border-cyan-300/30 rounded-lg px-3 py-2 shadow-inner">
                  {f.a ?? f.answer ?? ""}
                </div>
              </div>
            </div>
          ))
        )}
      </Modal>

      {/* Quiz modal */}
      <Modal title="Quiz (MCQs)" open={quizOpen} onClose={() => setQuizOpen(false)}>
        {safeArray(result?.quiz).length === 0 ? (
          <div className="text-sm text-slate-300 italic">No quiz provided.</div>
        ) : (
          safeArray(result.quiz).map((q, i) => (
            <div
              key={i}
              className="relative overflow-hidden p-4 mb-3 last:mb-0 rounded-xl border border-purple-300/40 bg-[#0f1b2f]/80 shadow-[0_12px_38px_rgba(189,0,255,0.18)] transition transform hover:-translate-y-[3px]"
            >
              <div className="absolute inset-0 bg-gradient-to-r from-[#bd00ff]/20 via-transparent to-[#00f0ff]/18 opacity-80 blur-xl" aria-hidden />
              <div className="relative">
                <div className="flex items-center justify-between text-[11px] uppercase tracking-wide text-purple-100 font-semibold">
                  <span>Question {i + 1}</span>
                  <span className="h-2 w-2 rounded-full bg-purple-300 animate-pulse" />
                </div>
                <div className="mt-2 font-semibold text-sm text-white">{q.q ?? q.question ?? `Question ${i + 1}`}</div>
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {safeArray(q.choices)
                    .filter((c) => c !== undefined && c !== null)
                    .slice(0, 4)
                    .map((c, j) => {
                    const picked = quizPickByIndex[i];
                    const revealed = picked !== undefined && picked !== null;
                    const isAnswer = c === q.answer;
                    const isPicked = c === picked;
                    return (
                      <button
                        key={j}
                        type="button"
                        disabled={revealed}
                        onClick={() => pickQuizOption(i, c)}
                        className={`px-3 py-2 rounded-lg text-xs font-semibold border backdrop-blur-sm transition ${
                          !revealed
                            ? "border-white/10 bg-white/5 text-slate-200 hover:border-purple-300/50 hover:bg-purple-500/10"
                            : isAnswer
                              ? "border-emerald-300/80 bg-emerald-400/15 text-emerald-50 shadow-[0_6px_25px_rgba(16,185,129,0.20)]"
                              : isPicked
                                ? "border-rose-300/80 bg-rose-500/15 text-rose-50 shadow-[0_6px_25px_rgba(244,63,94,0.18)]"
                                : "border-white/10 bg-white/5 text-slate-300 opacity-70"
                        }`}
                      >
                        {c}
                      </button>
                    );
                  })}
                </div>
                {quizPickByIndex[i] === undefined ? (
                  <div className="text-xs text-slate-300 mt-3">Pick an option to reveal the answer.</div>
                ) : (
                  <div className="text-xs text-slate-300 mt-3">
                    Correct answer is highlighted in green{quizPickByIndex[i] === q.answer ? "." : "; your pick is red."}
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </Modal>

      {/* Mindmap modal */}
      <Modal
        title="Mind Map"
        open={mindmapModalOpen}
        onClose={() => setMindmapModalOpen(false)}
        panelClassName="w-[92vw] max-w-none h-[90vh]"
        bodyClassName="p-4 flex-1 overflow-hidden"
      >
        {!mindmapRoot ? (
          <div className="text-sm text-slate-300 italic">No mindmap was generated for this content.</div>
        ) : (
          <MindmapCanvas root={mindmapRoot} collapsedById={mindmapCollapsedById} heightClassName="h-full" />
        )}
      </Modal>
    </div>
  );
}
