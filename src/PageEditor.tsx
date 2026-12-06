import React, { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, closestCenter, pointerWithin, useSensor, useSensors,
  type CollisionDetection, type DragEndEvent, type DragOverEvent, type DragStartEvent,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { fromEditDoc, parseResume, toEditDoc, toText, uid, type EditDoc, type EditSection, type Item } from './lib/resumeModel';
import { parseLinks } from './lib/links';
import { pieces, type Highlight } from './lib/autoTailor';
import { FONT_NAMES, GAP_FACTOR, LINE_FACTOR, clampMargin, toInches, type Margins, type ResumeStyle } from './lib/style';

const PX_PER_PT = 96 / 72;

// Words to mark in yellow, e.g. what Auto-tailor just added.
const HighlightContext = createContext<Highlight[]>([]);
function highlightRe(words: string[]): RegExp | null {
  const clean = [...new Set(words.map(w => w.trim()).filter(Boolean))].sort((a, b) => b.length - a.length);
  if (!clean.length) return null;
  const esc = clean.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(`(?<![A-Za-z0-9#+])(${esc.join('|')})(?![A-Za-z0-9#+])`, 'gi');
}

// The words to mark in one piece of text.
function wordsFor(value: string, list: Highlight[]): string[] {
  if (!list.length) return [];
  const have = new Set(pieces(value));
  return list.filter(h => !h.spots || h.spots.some(spot => spot.length > 0 && spot.every(p => have.has(p)))).map(h => h.word);
}

// Text with the highlighted words wrapped in <mark>.
function markedNodes(text: string, re: RegExp | null): Node[] {
  if (!re) return [document.createTextNode(text)];
  const out: Node[] = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index! > last) out.push(document.createTextNode(text.slice(last, m.index)));
    const mark = document.createElement('mark');
    mark.className = 'p-hl';
    mark.textContent = m[0];
    out.push(mark);
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push(document.createTextNode(text.slice(last)));
  return out;
}
const PAGE_H_PX = 1056; // 11 inches at 96 dpi
const PAGE_GAP_PX = 32; // grey space between pages
const PAGE_STRIDE = PAGE_H_PX + PAGE_GAP_PX;

// The on-page editor: click any text to change it, drag ⋮⋮ handles to reorder sections and lines.
// Layout stays one column, so ATS systems still read it top to bottom.

interface Props {
  resume: string;
  onChange: (text: string) => void;
  style: ResumeStyle;
  onMargins: (m: Margins) => void;
  highlights?: Highlight[];
}

const NO_HIGHLIGHTS: Highlight[] = [];

export default function PageEditor({ resume, onChange, style, onMargins, highlights = NO_HIGHLIGHTS }: Props) {
  const hl = highlights;
  const [doc, setDoc] = useState<EditDoc>(() => toEditDoc(parseResume(resume)));
  const lastText = useRef(resume);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);

  // Rebuild only when the text changed somewhere else (added keyword, undo, Text tab).
  useEffect(() => {
    if (resume !== lastText.current) {
      lastText.current = resume;
      setDoc(toEditDoc(parseResume(resume)));
    }
  }, [resume]);

  const update = (next: EditDoc) => {
    setDoc(next);
    const text = toText(fromEditDoc(next));
    lastText.current = text;
    onChange(text);
  };

  const setSection = (id: string, fn: (s: EditSection) => EditSection) =>
    update({ ...doc, sections: doc.sections.map(s => (s.id === id ? fn(s) : s)) });

  const setItem = (sid: string, iid: string, patch: Partial<Item>) =>
    setSection(sid, s => ({ ...s, items: s.items.map(i => (i.id === iid ? ({ ...i, ...patch } as Item) : i)) }));

  const addItem = (sid: string, afterId: string | null, kind: 'bullet' | 'entry' | 'para') => {
    const item: Item = kind === 'entry' ? { id: uid('i'), kind, left: 'Company | Role', right: 'Jan 2025 – Present' } : { id: uid('i'), kind, text: '' };
    setSection(sid, s => {
      const idx = afterId ? s.items.findIndex(i => i.id === afterId) + 1 : s.items.length;
      const items = [...s.items];
      items.splice(idx, 0, item);
      return { ...s, items };
    });
    setFocusId(item.id);
  };

  const removeItem = (sid: string, iid: string, focusPrev = false) => {
    const s = doc.sections.find(x => x.id === sid);
    const idx = s?.items.findIndex(i => i.id === iid) ?? -1;
    setSection(sid, x => ({ ...x, items: x.items.filter(i => i.id !== iid) }));
    if (focusPrev && s && idx > 0) setFocusId(s.items[idx - 1].id);
  };

  const addSection = () => {
    const s: EditSection = { id: uid('s'), heading: 'New Section', items: [{ id: uid('i'), kind: 'bullet', text: '' }] };
    update({ ...doc, sections: [...doc.sections, s] });
    setFocusId(s.id);
  };

  const removeSection = (sid: string) => {
    const s = doc.sections.find(x => x.id === sid);
    if (s && s.items.some(i => ('text' in i ? i.text : i.left).trim()) && !window.confirm(`Delete the "${s.heading ?? 'top'}" section and everything in it?`)) return;
    update({ ...doc, sections: doc.sections.filter(x => x.id !== sid) });
  };

  // ---------- Drag and drop ----------
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const sectionOf = (itemId: string) => doc.sections.find(s => s.items.some(i => i.id === itemId));
  const isSection = (id: string) => doc.sections.some(s => s.id === id);

  const collision: CollisionDetection = args => {
    const type = args.active.data.current?.type;
    const pick = (t: string) => args.droppableContainers.filter(c => c.data.current?.type === t);
    if (type === 'section') return closestCenter({ ...args, droppableContainers: pick('section') });
    const overItem = pointerWithin({ ...args, droppableContainers: pick('item') });
    if (overItem.length) return overItem;
    const overSection = pointerWithin({ ...args, droppableContainers: pick('section') });
    if (overSection.length) return overSection;
    return closestCenter({ ...args, droppableContainers: pick('item') });
  };

  const onDragStart = (e: DragStartEvent) => setActiveId(String(e.active.id));

  // Moving a line into another section happens while dragging, so the gap opens where it will land.
  const onDragOver = (e: DragOverEvent) => {
    const a = String(e.active.id);
    const o = e.over ? String(e.over.id) : null;
    if (!o || isSection(a)) return;
    const from = sectionOf(a);
    const to = isSection(o) ? doc.sections.find(s => s.id === o) : sectionOf(o);
    if (!from || !to || from.id === to.id) return;
    const item = from.items.find(i => i.id === a)!;
    const overIdx = isSection(o) ? to.items.length : to.items.findIndex(i => i.id === o);
    setDoc(d => ({
      ...d,
      sections: d.sections.map(s => {
        if (s.id === from.id) return { ...s, items: s.items.filter(i => i.id !== a) };
        if (s.id === to.id) {
          const items = [...s.items];
          items.splice(overIdx < 0 ? items.length : overIdx, 0, item);
          return { ...s, items };
        }
        return s;
      }),
    }));
  };

  const onDragEnd = (e: DragEndEvent) => {
    setActiveId(null);
    const a = String(e.active.id);
    const o = e.over ? String(e.over.id) : null;
    let next = doc;
    if (o && a !== o) {
      if (isSection(a) && isSection(o)) {
        const from = doc.sections.findIndex(s => s.id === a);
        const to = doc.sections.findIndex(s => s.id === o);
        next = { ...doc, sections: arrayMove(doc.sections, from, to) };
      } else if (!isSection(a)) {
        const s = sectionOf(a);
        if (s && s.items.some(i => i.id === o)) {
          const from = s.items.findIndex(i => i.id === a);
          const to = s.items.findIndex(i => i.id === o);
          next = { ...doc, sections: doc.sections.map(x => (x.id === s.id ? { ...x, items: arrayMove(x.items, from, to) } : x)) };
        }
      }
    }
    update(next); // also saves any cross-section move made in onDragOver
  };

  // ---------- Page look, from the design settings ----------
  const m = style.margins;
  const pageVars = {
    '--pf': FONT_NAMES[style.font].web,
    '--ps': `${style.size}pt`,
    '--pname': `${style.nameSize}pt`,
    '--phead': `${style.headingSize}pt`,
    '--pentry': `${style.entrySize}pt`,
    '--plh': String(LINE_FACTOR[style.spacing]),
    '--pg': String(GAP_FACTOR[style.spacing]),
    '--pmt': `${m.top}pt`,
    '--pmb': `${m.bottom}pt`,
    '--pml': `${m.left}pt`,
    '--pmr': `${m.right}pt`,
    '--palign': style.nameAlign,
  } as CSSProperties;

  // Scale the 8.5-inch page to fit the column.
  const wrap = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [pushes, setPushes] = useState<Record<string, number>>({});
  const [pageCount, setPageCount] = useState(1);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setZoom(Math.min(1.2, e.contentRect.width / 816)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Pagination: anything that would cross the bottom margin moves to the top of the next page,
  // and a section heading moves together with its first line. Measured after each render;
  // state only changes when the result changes, so this settles instead of looping.
  useLayoutEffect(() => {
    const paper = pageRef.current;
    if (!paper || !zoom) return;
    const pr = paper.getBoundingClientRect();
    const topM = m.top * PX_PER_PT;
    const botM = m.bottom * PX_PER_PT;
    const units = [...paper.querySelectorAll<HTMLElement>('[data-unit]')].map(el => {
      const r = el.getBoundingClientRect();
      return { id: el.dataset.unit!, heading: el.dataset.kind === 'heading', top: (r.top - pr.top) / zoom, h: r.height / zoom };
    });
    const next: Record<string, number> = {};
    let oldSum = 0; // pushes already applied above (and on) this unit
    let extra = 0; // pushes decided in this pass
    let lastBottom = 0;
    units.forEach((u, i) => {
      oldSum += pushes[u.id] ?? 0;
      let top = u.top - oldSum + extra;
      const h = u.heading && units[i + 1] ? u.h + units[i + 1].h : u.h; // keep heading with its first line
      const page = Math.floor(top / PAGE_STRIDE);
      const pageTop = page * PAGE_STRIDE;
      let push = 0;
      if (page > 0 && top < pageTop + topM) push = pageTop + topM - top; // landed in the gap or top margin
      else if (top + h > pageTop + PAGE_H_PX - botM && top > pageTop + topM + 1) push = (page + 1) * PAGE_STRIDE + topM - top;
      if (push > 0.5) { next[u.id] = Math.round(push); extra += Math.round(push); top += Math.round(push); }
      lastBottom = Math.max(lastBottom, top + u.h);
    });
    const count = Math.max(1, Math.floor(lastBottom / PAGE_STRIDE) + 1);
    setPushes(prev => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    setPageCount(prev => (prev === count ? prev : count));
  });

  const activeItem = activeId && !isSection(activeId) ? sectionOf(activeId)?.items.find(i => i.id === activeId) : null;
  const activeSection = activeId && isSection(activeId) ? doc.sections.find(s => s.id === activeId) : null;

  return (
    <HighlightContext.Provider value={hl}>
    <div className="page-editor" ref={wrap}>
      <div className="page-label first">Page 1 of {pageCount}</div>
      <div
        className={`paper ${style.headingRule ? '' : 'no-rule'}`}
        style={{ ...pageVars, zoom, minHeight: pageCount * PAGE_STRIDE - PAGE_GAP_PX }}
        ref={pageRef}
      >
        <div className="sheets" aria-hidden="true">
          {Array.from({ length: pageCount }, (_, k) => (
            <div key={k} className="sheet" style={{ top: k * PAGE_STRIDE }}>
              {k > 0 && <span className="page-label gap">Page {k + 1} of {pageCount}</span>}
            </div>
          ))}
        </div>
        <div className="p-head">
          <Editable className="p-name" value={doc.name} placeholder="Your Name" onChange={v => update({ ...doc, name: v })} />
          {doc.contact.map((c, i) => (
            <Editable
              key={i}
              className="p-contact"
              value={c}
              placeholder="City | phone | email | LinkedIn"
              onChange={v => update({ ...doc, contact: doc.contact.map((x, j) => (j === i ? v : x)) })}
            />
          ))}
          {doc.contact.length === 0 && (
            <button className="p-add" onClick={() => update({ ...doc, contact: ['City | phone | email'] })}>+ contact line</button>
          )}
        </div>

        <DndContext sensors={sensors} collisionDetection={collision} onDragStart={onDragStart} onDragOver={onDragOver} onDragEnd={onDragEnd} onDragCancel={() => setActiveId(null)}>
          <SortableContext items={doc.sections.map(s => s.id)} strategy={verticalListSortingStrategy}>
            {doc.sections.map(s => (
              <SortableSection
                key={s.id}
                section={s}
                push={pushes[s.id] ?? 0}
                focusId={focusId}
                onHeading={v => setSection(s.id, x => ({ ...x, heading: v }))}
                onRemove={() => removeSection(s.id)}
                onAdd={kind => addItem(s.id, null, kind)}
              >
                <SortableContext items={s.items.map(i => i.id)} strategy={verticalListSortingStrategy}>
                  {s.items.map(item => (
                    <SortableItem
                      key={item.id}
                      item={item}
                      push={pushes[item.id] ?? 0}
                      autoFocus={focusId === item.id}
                      onChange={patch => setItem(s.id, item.id, patch)}
                      onEnter={() => addItem(s.id, item.id, 'bullet')}
                      onRemove={focusPrev => removeItem(s.id, item.id, focusPrev)}
                    />
                  ))}
                </SortableContext>
              </SortableSection>
            ))}
          </SortableContext>
          <DragOverlay>
            {activeItem ? <div className="p-overlay"><ItemView item={activeItem} /></div> : null}
            {activeSection ? <div className="p-overlay section">{(activeSection.heading ?? 'Top').toUpperCase()} · {activeSection.items.length} lines</div> : null}
          </DragOverlay>
        </DndContext>

        <button className="p-add section-add" onClick={addSection}>+ Add section</button>

        <MarginGuides margins={m} zoom={zoom} pages={pageCount} onChange={onMargins} />
      </div>
    </div>
    </HighlightContext.Provider>
  );
}

// ---------- Sections and lines ----------

function SortableSection({ section, push, focusId, onHeading, onRemove, onAdd, children }: {
  section: EditSection;
  push: number;
  focusId: string | null;
  onHeading: (v: string) => void;
  onRemove: () => void;
  onAdd: (kind: 'bullet' | 'entry' | 'para') => void;
  children: ReactNode;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: section.id, data: { type: 'section' } });
  const st = { transform: CSS.Translate.toString(transform), transition, opacity: isDragging ? 0.35 : 1, '--spush': `${push}px` } as CSSProperties;
  return (
    <section ref={setNodeRef} style={st} className="p-section">
      {section.heading !== null ? (
        <div className="p-heading-row" data-unit={section.id} data-kind="heading">
          <button className="grip" ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label={`Drag to move the ${section.heading} section`} title="Drag to move this section">⋮⋮</button>
          <Editable className="p-heading" value={section.heading} placeholder="Section name" onChange={onHeading} autoFocus={focusId === section.id} />
          <span className="p-tools">
            <button onClick={() => onAdd('bullet')} title="Add a bullet at the end">+ bullet</button>
            <button onClick={() => onAdd('entry')} title="Add a job, project or school line">+ job line</button>
            <button onClick={onRemove} title="Delete this section" aria-label="Delete section">×</button>
          </span>
        </div>
      ) : (
        <div className="p-heading-row top-row">
          <button className="grip" ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label="Drag to move the top lines" title="Drag to move">⋮⋮</button>
        </div>
      )}
      <div className="p-items">{children}</div>
    </section>
  );
}

function SortableItem({ item, push, autoFocus, onChange, onEnter, onRemove }: {
  item: Item;
  push: number;
  autoFocus: boolean;
  onChange: (patch: Partial<Item>) => void;
  onEnter: () => void;
  onRemove: (focusPrev: boolean) => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: item.id, data: { type: 'item' } });
  const st = { transform: CSS.Translate.toString(transform), transition, opacity: isDragging ? 0.35 : 1, '--ipush': `${push}px` } as CSSProperties;

  // Enter adds a new bullet below; Backspace on an empty line deletes it.
  const keys = (e: KeyboardEvent<HTMLElement>, isEmpty: boolean) => {
    if (e.key === 'Enter') { e.preventDefault(); onEnter(); }
    if (e.key === 'Backspace' && isEmpty) { e.preventDefault(); onRemove(true); }
  };

  return (
    <div ref={setNodeRef} style={st} className={`p-item ${item.kind}`} data-unit={item.id}>
      <button className="grip" ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label="Drag to move this line" title="Drag to move this line">⋮⋮</button>
      {item.kind === 'entry' ? (
        <div className="p-entry">
          <Editable className="p-entry-left" value={item.left} placeholder="Company | Role" onChange={v => onChange({ left: v })} autoFocus={autoFocus} onKeyDown={e => keys(e, !item.left && !item.right)} />
          <Editable className="p-entry-right" value={item.right} placeholder="Dates" onChange={v => onChange({ right: v })} onKeyDown={e => keys(e, false)} />
        </div>
      ) : (
        <div className={item.kind === 'bullet' ? 'p-bullet' : 'p-para'}>
          {item.kind === 'bullet' && <span className="dot" aria-hidden="true">•</span>}
          <span className="p-text">
            {item.label !== undefined && (
              <><Editable className="p-label" value={item.label} placeholder="Category" onChange={v => onChange({ label: v })} />: </>
            )}
            <Editable value={item.text} placeholder={item.kind === 'bullet' ? 'Describe what you did and the result' : 'Text'} onChange={v => onChange({ text: v })} autoFocus={autoFocus} onKeyDown={e => keys(e, !item.text && !item.label)} />
          </span>
        </div>
      )}
      <button className="p-del" onClick={() => onRemove(false)} title="Delete this line" aria-label="Delete this line">×</button>
    </div>
  );
}

function ItemView({ item }: { item: Item }) {
  if (item.kind === 'entry') return <div className="p-entry"><strong>{item.left}</strong><span>{item.right}</span></div>;
  return <div className={item.kind === 'bullet' ? 'p-bullet' : 'p-para'}>{item.kind === 'bullet' && <span className="dot">•</span>}<span>{item.label ? <strong>{item.label}: </strong> : null}{item.text}</span></div>;
}

// Plain-text editable span. It only writes to the DOM when not focused, so the cursor never jumps.
function Editable({ value, onChange, className = '', placeholder, autoFocus, onKeyDown }: {
  value: string;
  onChange: (v: string) => void;
  className?: string;
  placeholder?: string;
  autoFocus?: boolean;
  onKeyDown?: (e: KeyboardEvent<HTMLElement>) => void;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const hasLinks = (v: string) => parseLinks(v).some(s => s.url);

  // Not editing: links show as blue text. Editing: the raw [text](url) form, so the address can be changed.
  const hlList = useContext(HighlightContext);
  const showFormatted = (el: HTMLElement, v: string) => {
    const hl = highlightRe(wordsFor(v, hlList));
    const marked = !!hl && v.search(hl) >= 0;
    if (!hasLinks(v) && !marked) { if (el.textContent !== v || el.children.length) el.textContent = v; return; }
    el.replaceChildren(...parseLinks(v).flatMap(s => {
      if (!s.url) return markedNodes(s.text, hl);
      const a = document.createElement('span');
      a.className = 'p-link';
      a.title = `${s.url.replace(/^mailto:/, '')} (click to edit, Ctrl/Cmd-click to open)`;
      a.dataset.url = s.url;
      a.textContent = s.text;
      return a;
    }));
  };

  useLayoutEffect(() => {
    const el = ref.current;
    if (el && document.activeElement !== el) showFormatted(el, value);
  }, [value, hlList]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (autoFocus && ref.current) {
      ref.current.focus();
      const r = document.createRange();
      r.selectNodeContents(ref.current);
      r.collapse(false);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(r);
    }
  }, [autoFocus]);
  return (
    <span
      ref={ref}
      className={`editable ${className}`}
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      role="textbox"
      aria-label={placeholder}
      data-placeholder={placeholder}
      spellCheck
      onMouseDown={e => {
        // Ctrl/Cmd-click opens a link instead of editing it.
        const url = (e.target as HTMLElement).dataset?.url;
        if (url && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          window.open(url, '_blank', 'noopener');
        }
      }}
      onFocus={e => {
        const el = e.currentTarget;
        if ((hasLinks(value) && el.textContent !== value) || el.children.length) {
          el.textContent = value; // show [text](url) while editing, and drop the yellow marks
          const r = document.createRange();
          r.selectNodeContents(el);
          r.collapse(false);
          window.getSelection()?.removeAllRanges();
          window.getSelection()?.addRange(r);
        }
      }}
      onBlur={e => showFormatted(e.currentTarget, value)}
      onInput={e => onChange((e.currentTarget.textContent ?? '').replace(/\n/g, ' '))}
      onKeyDown={e => {
        if (e.key === 'Enter' && !onKeyDown) e.preventDefault();
        onKeyDown?.(e);
      }}
      onPaste={e => {
        // Paste as plain text on one line.
        e.preventDefault();
        const text = e.clipboardData.getData('text/plain').replace(/\s*\n\s*/g, ' ');
        document.execCommand('insertText', false, text);
      }}
    />
  );
}

// ---------- Margin guides you can drag ----------

type Side = keyof Margins;

function MarginGuides({ margins, zoom, pages, onChange }: { margins: Margins; zoom: number; pages: number; onChange: (m: Margins) => void }) {
  const [drag, setDrag] = useState<Side | null>(null);
  const start = useRef<{ x: number; y: number; m: Margins } | null>(null);

  const down = (side: Side) => (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { x: e.clientX, y: e.clientY, m: margins };
    setDrag(side);
  };
  const move = (side: Side) => (e: React.PointerEvent<HTMLButtonElement>) => {
    if (drag !== side || !start.current) return;
    // Screen pixels -> page pixels (undo the zoom) -> points.
    const dx = (e.clientX - start.current.x) / zoom / PX_PER_PT;
    const dy = (e.clientY - start.current.y) / zoom / PX_PER_PT;
    const s = start.current.m;
    const next = { ...s };
    if (side === 'top') next.top = clampMargin(s.top + dy);
    if (side === 'bottom') next.bottom = clampMargin(s.bottom - dy);
    if (side === 'left') next.left = clampMargin(s.left + dx);
    if (side === 'right') next.right = clampMargin(s.right - dx);
    onChange(next);
  };
  const up = () => { setDrag(null); start.current = null; };

  // Arrow keys nudge a guide by 0.05 inch, for keyboard users and fine tuning.
  const key = (side: Side) => (e: React.KeyboardEvent) => {
    const step = 3.6;
    const sign = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key];
    if (!sign) return;
    e.preventDefault();
    const inward = side === 'top' || side === 'left' ? sign : -sign;
    onChange({ ...margins, [side]: clampMargin(margins[side] + inward * step) });
  };

  const px = (pt: number) => pt * PX_PER_PT;
  const sides: { side: Side; label: string }[] = [
    { side: 'top', label: 'Top' }, { side: 'bottom', label: 'Bottom' }, { side: 'left', label: 'Left' }, { side: 'right', label: 'Right' },
  ];

  return (
    <div className={`guides ${drag ? 'dragging' : ''}`} aria-hidden={false}>
      {Array.from({ length: pages }, (_, k) => (
        <div key={k}>
          <div className="guide h" style={{ top: k * PAGE_STRIDE + px(margins.top) }} />
          <div className="guide h" style={{ top: k * PAGE_STRIDE + PAGE_H_PX - px(margins.bottom) }} />
          <div className="guide v" style={{ left: px(margins.left), top: k * PAGE_STRIDE, height: PAGE_H_PX }} />
          <div className="guide v" style={{ right: px(margins.right), top: k * PAGE_STRIDE, height: PAGE_H_PX }} />
        </div>
      ))}
      {sides.map(({ side, label }) => {
        const pos: CSSProperties =
          side === 'top' ? { top: px(margins.top), left: '50%' } :
          side === 'bottom' ? { top: 1056 - px(margins.bottom), left: '50%' } :
          side === 'left' ? { left: px(margins.left), top: 528 } :
          { right: px(margins.right), top: 528 };
        return (
          <button
            key={side}
            className={`guide-handle ${side} ${drag === side ? 'active' : ''}`}
            style={pos}
            onPointerDown={down(side)}
            onPointerMove={move(side)}
            onPointerUp={up}
            onPointerCancel={up}
            onKeyDown={key(side)}
            aria-label={`${label} margin, ${toInches(margins[side])} inches. Drag or use arrow keys.`}
            title={`${label} margin: drag to adjust`}
          >
            <span className="guide-tip">{label} {toInches(margins[side])}″</span>
          </button>
        );
      })}
    </div>
  );
}
