"use client";

import { Reorder, useDragControls } from 'framer-motion';
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react';

type Props = {
  ids: string[];
  drills: readonly { id: string; title?: string }[] | null;
  onChange: (ids: string[]) => void;
};

function DrillRow({ id, title, index, count, move }: {
  id: string; title: string; index: number; count: number; move: (offset: number) => void;
}) {
  const controls = useDragControls();
  return (
    <Reorder.Item value={id} dragListener={false} dragControls={controls}
      className="relative flex items-center gap-2 rounded-xl border bg-white px-2 py-1"
      whileDrag={{ zIndex: 2, boxShadow: '0 4px 12px #0002' }}>
      <span aria-hidden="true" onPointerDown={event => controls.start(event)}
        className="grid size-11 shrink-0 touch-none cursor-grab place-items-center active:cursor-grabbing">
        <GripVertical size={20} />
      </span>
      <span className="flex-1 text-sm font-semibold">{index + 1}. {title}</span>
      <button type="button" aria-label={`Move ${title} up`} disabled={index === 0}
        className="grid size-11 place-items-center disabled:opacity-25" onClick={() => move(-1)}><ArrowUp size={16} /></button>
      <button type="button" aria-label={`Move ${title} down`} disabled={index === count - 1}
        className="grid size-11 place-items-center disabled:opacity-25" onClick={() => move(1)}><ArrowDown size={16} /></button>
    </Reorder.Item>
  );
}

export function DrillOrder({ ids, drills, onChange }: Props) {
  if (!ids.length) return null;
  function move(index: number, offset: number) {
    const next = [...ids];
    const [id] = next.splice(index, 1);
    next.splice(index + offset, 0, id);
    onChange(next);
  }
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-bold">Drill order</h3>
      <p className="text-xs text-muted-foreground">Drag a handle or use the arrows to change the order.</p>
      <Reorder.Group as="ol" axis="y" values={ids} onReorder={onChange} layoutScroll
        aria-label="Selected drills in practice order" className="max-h-72 space-y-1 overflow-y-auto">
        {ids.map((id, index) => <DrillRow key={id} id={id} index={index} count={ids.length}
          title={drills?.find(drill => drill.id === id)?.title || id} move={offset => move(index, offset)} />)}
      </Reorder.Group>
    </div>
  );
}
