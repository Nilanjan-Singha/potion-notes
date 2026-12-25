import React, { useCallback, useEffect, useRef, useState } from 'react';

export interface CoverFlowItem {
  id: string;
  title: string;
  subtitle?: string;
  imageUrl?: string;
  meta?: string;
}

export interface CoverFlowShelfProps<T extends CoverFlowItem> {
  items: T[];
  initialIndex?: number;
  aspectRatio?: 'poster' | 'square' | 'landscape';
  cardWidth?: number;
  showReflection?: boolean;
  globalKeyboard?: boolean;
  onSelect?: (item: T, index: number) => void;
  onActiveChange?: (item: T, index: number) => void;
  renderFallback?: (item: T) => React.ReactNode;
  renderOverlay?: (item: T, isActive: boolean) => React.ReactNode;
  renderFooterExtra?: (item: T) => React.ReactNode;
  className?: string;
}

const ASPECT_HEIGHT_RATIO: Record<'poster' | 'square' | 'landscape', number> = {
  poster: 1.48,
  square: 1,
  landscape: 0.64,
};

/**
 * Reusable Apple Cover Flow / 3D Shelf carousel component.
 * Supports click-to-center, pointer drag scrubbing, wheel/trackpad scrolling,
 * keyboard arrows, smooth 3D perspective fanning, and glossy floor reflections.
 */
export function CoverFlowShelf<T extends CoverFlowItem>({
  items,
  initialIndex = 0,
  aspectRatio = 'poster',
  cardWidth = 212,
  showReflection = true,
  globalKeyboard = true,
  onSelect,
  onActiveChange,
  renderFallback,
  renderOverlay,
  renderFooterExtra,
  className = '',
}: CoverFlowShelfProps<T>) {
  const clampIdx = useCallback(
    (n: number) => Math.max(0, Math.min(Math.max(0, items.length - 1), n)),
    [items.length]
  );

  const [activeIndex, setActiveIndex] = useState<number>(() =>
    clampIdx(initialIndex)
  );
  const [dragDeltaIdx, setDragDeltaIdx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragStartXRef = useRef<number | null>(null);
  const didDragRef = useRef(false);
  const wheelAccumRef = useRef(0);
  const wheelResetTimerRef = useRef<number | null>(null);

  // Keep activeIndex valid when filtered items shrink/change
  useEffect(() => {
    setActiveIndex((prev) => clampIdx(prev));
  }, [items.length, clampIdx]);

  const activeItem = items[activeIndex];

  useEffect(() => {
    if (activeItem && onActiveChange) {
      onActiveChange(activeItem, activeIndex);
    }
  }, [activeItem, activeIndex, onActiveChange]);

  const goTo = useCallback(
    (next: number) => {
      setActiveIndex(clampIdx(next));
    },
    [clampIdx]
  );

  const step = useCallback(
    (delta: number) => {
      setActiveIndex((prev) => clampIdx(prev + delta));
    },
    [clampIdx]
  );

  // Pointer drag / swipe scrubbing
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    dragStartXRef.current = e.clientX;
    didDragRef.current = false;
    setIsDragging(true);
    setDragDeltaIdx(0);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartXRef.current === null) return;
    const dx = e.clientX - dragStartXRef.current;
    if (Math.abs(dx) > 6) {
      didDragRef.current = true;
    }
    const pxPerCard = Math.max(72, cardWidth * 0.48);
    setDragDeltaIdx(-dx / pxPerCard);
  };

  const finishDrag = () => {
    if (dragStartXRef.current === null) return;
    const target = clampIdx(Math.round(activeIndex + dragDeltaIdx));
    dragStartXRef.current = null;
    setIsDragging(false);
    setDragDeltaIdx(0);
    setActiveIndex(target);
  };

  // Horizontal & vertical mouse wheel / trackpad navigation
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (items.length <= 1) return;
    const primary = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(primary) < 2) return;
    e.preventDefault();

    wheelAccumRef.current += primary;
    if (Math.abs(wheelAccumRef.current) >= 48) {
      const dir = wheelAccumRef.current > 0 ? 1 : -1;
      step(dir);
      wheelAccumRef.current = 0;
    }

    if (wheelResetTimerRef.current !== null) {
      window.clearTimeout(wheelResetTimerRef.current);
    }
    wheelResetTimerRef.current = window.setTimeout(() => {
      wheelAccumRef.current = 0;
    }, 160);
  };

  // Global ArrowLeft / ArrowRight / Enter navigation without needing to click the shelf first
  useEffect(() => {
    if (!globalKeyboard || items.length === 0) return;

    const onWindowKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (!stageRef.current || stageRef.current.offsetParent === null) return;
      if (document.querySelector('.potion-modal-backdrop')) return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        step(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        step(1);
      } else if (e.key === 'Enter' && activeItem && onSelect) {
        e.preventDefault();
        onSelect(activeItem, activeIndex);
      }
    };

    window.addEventListener('keydown', onWindowKeyDown);
    return () => window.removeEventListener('keydown', onWindowKeyDown);
  }, [globalKeyboard, items.length, step, activeItem, activeIndex, onSelect]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (globalKeyboard) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      step(-1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      step(1);
    } else if (e.key === 'Enter' && activeItem && onSelect) {
      e.preventDefault();
      onSelect(activeItem, activeIndex);
    }
  };

  if (items.length === 0) return null;

  const cardHeight = Math.round(cardWidth * ASPECT_HEIGHT_RATIO[aspectRatio]);
  const virtualPos = Math.max(
    -0.35,
    Math.min(items.length - 0.65, activeIndex + dragDeltaIdx)
  );
  const visibleRadius = 9;
  const firstShift = Math.round(cardWidth * 0.84);
  const stackStep = Math.round(cardWidth * 0.23);

  return (
    <div
      className={`potion-coverflow ${className}`.trim()}
      tabIndex={0}
      role="region"
      aria-label="Cover Flow Shelf"
      onKeyDown={handleKeyDown}
    >
      <div
        ref={stageRef}
        className={`potion-coverflow-stage${isDragging ? ' is-dragging' : ''}`}
        style={{ height: cardHeight + (showReflection ? Math.round(cardHeight * 0.42) : 48) }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onPointerLeave={finishDrag}
        onWheel={handleWheel}
      >
        {/* Subtle Left / Right Navigation Chevrons */}
        {items.length > 1 && (
          <>
            <button
              type="button"
              className="potion-coverflow-nav is-prev"
              disabled={activeIndex <= 0}
              aria-label="Previous item"
              onClick={(e) => {
                e.stopPropagation();
                step(-1);
              }}
            >
              ‹
            </button>
            <button
              type="button"
              className="potion-coverflow-nav is-next"
              disabled={activeIndex >= items.length - 1}
              aria-label="Next item"
              onClick={(e) => {
                e.stopPropagation();
                step(1);
              }}
            >
              ›
            </button>
          </>
        )}

        <div className="potion-coverflow-track">
          {items.map((item, idx) => {
            const offset = idx - virtualPos;
            const abs = Math.abs(offset);
            if (abs > visibleRadius) return null;

            const sign = offset < 0 ? -1 : 1;

            // Smooth piecewise 3D Cover Flow curve (matches Apple / cover-flow-ui geometry)
            let translateX = 0;
            let translateZ = 95;
            let rotateY = 0;
            let scale = 1.05;

            if (abs > 0.001) {
              const tFirst = Math.min(1, abs);
              const extra = Math.max(0, abs - 1);
              translateX = sign * (tFirst * firstShift + extra * stackStep);
              rotateY = -sign * (tFirst * 54 + Math.min(10, extra * 2.5));
              translateZ = 95 - tFirst * 130 - extra * 16;
              scale = 1.05 - tFirst * 0.16 - Math.min(0.08, extra * 0.012);
            }

            const zIndex = 100 - Math.round(abs * 10);
            const isActive = idx === activeIndex && !isDragging;
            const opacity = abs > visibleRadius - 1.5 ? Math.max(0, visibleRadius - abs) : 1;
            const dimOverlay = Math.min(0.45, abs * 0.065);

            return (
              <div
                key={item.id}
                className={`potion-coverflow-item${isActive ? ' is-active' : ''}`}
                style={{
                  width: cardWidth,
                  zIndex,
                  opacity,
                  transform: `translate3d(${translateX.toFixed(1)}px, 0px, ${translateZ.toFixed(1)}px) rotateY(${rotateY.toFixed(2)}deg) scale(${scale.toFixed(3)})`,
                  transition: isDragging
                    ? 'none'
                    : 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1), opacity 260ms ease',
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (didDragRef.current) return;
                  if (idx === activeIndex) {
                    onSelect?.(item, idx);
                  } else {
                    goTo(idx);
                  }
                }}
              >
                {/* Main Cover Surface */}
                <div
                  className="potion-coverflow-card"
                  style={{ width: cardWidth, height: cardHeight }}
                >
                  {item.imageUrl ? (
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      draggable={false}
                      loading="lazy"
                    />
                  ) : renderFallback ? (
                    renderFallback(item)
                  ) : (
                    <div className="potion-coverflow-fallback">
                      <span>{item.title}</span>
                    </div>
                  )}

                  {dimOverlay > 0.02 && (
                    <div
                      className="potion-coverflow-dim"
                      style={{ opacity: dimOverlay }}
                      aria-hidden="true"
                    />
                  )}

                  {renderOverlay && renderOverlay(item, isActive)}
                </div>

                {/* Glossy Mirror Reflection */}
                {showReflection && (
                  <div
                    className="potion-coverflow-reflection"
                    style={{
                      width: cardWidth,
                      height: Math.round(cardHeight * 0.44),
                    }}
                    aria-hidden="true"
                  >
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt=""
                        draggable={false}
                        style={{ height: cardHeight }}
                      />
                    ) : (
                      <div
                        className="potion-coverflow-fallback"
                        style={{ height: cardHeight }}
                      >
                        <span>{item.title}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Centered Caption + Meta + Scrubber */}
      {activeItem && (
        <div className="potion-coverflow-caption">
          <div className="potion-coverflow-title">{activeItem.title}</div>
          {(activeItem.subtitle || activeItem.meta) && (
            <div className="potion-coverflow-sub">
              {[activeItem.subtitle, activeItem.meta].filter(Boolean).join(' · ')}
            </div>
          )}
          {renderFooterExtra && (
            <div className="potion-coverflow-extra">{renderFooterExtra(activeItem)}</div>
          )}
        </div>
      )}
    </div>
  );
}
