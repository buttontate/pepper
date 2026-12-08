// The deal of a new hand, drawn over the table (6.3 step 1): the pack riffled once at the dealer, then the 24 cards
// flying to their seats one at a time. Decoration only: hidden from speech, and the style sheet lets it take no tap
// and scroll nothing. Every movement is in table.css, inside the media query for people who allow it (6.5).
import { useLayoutEffect, useRef, useState } from 'react';
import type { Seat } from '../engine/index.ts';
import { cssVars, dealTimeline } from './dealTimeline.ts';

/** A card in the pack and in the air, in pixels; it ends the size of the back or the card it lands on. */
const CARD_W = 28;
const CARD_H = 40;
/** The room between the pack and the seat it sits beside, and between the pack and the score strip. */
const GAP = 4;

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const clamp = (n: number, low: number, high: number): number => Math.max(low, Math.min(n, high));

/**
 * The pack beside the dealer's seat, on the side that faces the centre of the table, kept on the table and below the
 * score strip so that no card ever covers the strip or the menu button.
 */
function packAt(seat: DOMRect, centre: DOMRect, table: DOMRect, stripBottom: number): Box {
  let x = seat.left + seat.width / 2 - CARD_W / 2;
  let y = seat.top + seat.height / 2 - CARD_H / 2;
  if (seat.right <= centre.left) x = seat.right + GAP;
  else if (seat.left >= centre.right) x = seat.left - GAP - CARD_W;
  else if (seat.bottom <= centre.top) y = seat.bottom + GAP;
  else if (seat.top >= centre.bottom) y = seat.top - GAP - CARD_H;
  x = clamp(x, table.left, table.right - CARD_W);
  y = clamp(y, stripBottom + GAP, table.bottom - CARD_H);
  return { x: x - table.left, y: y - table.top, w: CARD_W, h: CARD_H };
}

/**
 * Where the pack sits and where each card lands, measured once when the deal starts. The k-th card dealt to a seat
 * lands on its k-th back, or, for the human, on the k-th card of the hand from the left. A card flies from the pack
 * in a straight line and grows or shrinks to its place, so it stays within the two and never rises over the strip.
 */
function measure(layer: HTMLElement, dealer: Seat, seats: Seat[]): { pack: Box; to: Box[] } {
  const table = layer.parentElement ?? layer;
  const origin = layer.getBoundingClientRect();
  const rectOf = (selector: string): DOMRect => table.querySelector(selector)?.getBoundingClientRect() ?? origin;
  const box = (r: DOMRect): Box => ({ x: r.left - origin.left, y: r.top - origin.top, w: r.width, h: r.height });
  const places = ([0, 1, 2, 3] as Seat[]).map((seat) => [
    ...table.querySelectorAll(seat === 0 ? '[data-testid="hand"] .card' : `[data-testid="seat-${seat}"] .back`),
  ]);
  // The deal goes round one card at a time, so card i is its seat's (i / 4)-th.
  const to = seats.map((seat, i) => {
    const place = places[seat]?.[Math.floor(i / 4)];
    return box(place?.getBoundingClientRect() ?? rectOf(`[data-testid="seat-${seat}"]`));
  });
  const stripBottom = table.querySelector('.strip')?.getBoundingClientRect().bottom ?? origin.top;
  const pack = packAt(rectOf(`[data-testid="seat-${dealer}"]`), rectOf('[data-testid="centre"]'), origin, stripBottom);
  return { pack, to };
}

/** The pack and the 24 flying cards, drawn once their places are known: the deal's dealer and length never change. */
export function DealShow({ dealer, ms }: { dealer: Seat; ms: number }) {
  const layer = useRef<HTMLDivElement>(null);
  const [places, setPlaces] = useState<{ pack: Box; to: Box[] } | null>(null);
  // Before the first paint, while the backs and the hand are in place but still hidden.
  useLayoutEffect(() => {
    if (layer.current === null) return;
    const seats = dealTimeline(dealer, ms).flights.map((f) => f.seat);
    setPlaces(measure(layer.current, dealer, seats));
  }, [dealer, ms]);
  if (places === null) return <div ref={layer} className="deal-layer" data-testid="deal-layer" aria-hidden="true" />;
  const { shuffleFor, flights } = dealTimeline(dealer, ms);
  const lastLeaves = flights[flights.length - 1]?.leaves ?? 0;
  const layerVars = {
    ...cssVars({ 'card-w': CARD_W, 'card-h': CARD_H, 'pack-x': places.pack.x, 'pack-y': places.pack.y }, 'px'),
    ...cssVars({ 'shuffle-for': shuffleFor, 'pack-for': lastLeaves }, 'ms'),
  };
  return (
    <div ref={layer} className="deal-layer" data-testid="deal-layer" aria-hidden="true" style={layerVars}>
      <span className="deal-pack">
        <span className="deal-half" />
        <span className="deal-half" />
      </span>
      {flights.map((flight, i) => {
        const to = places.to[i] ?? places.pack;
        const vars = {
          ...cssVars({ 'to-x': to.x, 'to-y': to.y }, 'px'),
          ...cssVars({ 'to-sx': to.w / CARD_W, 'to-sy': to.h / CARD_H }, ''),
          ...cssVars({ leaves: flight.leaves, flies: flight.lands - flight.leaves }, 'ms'),
        };
        return <span key={i} className="deal-card" data-flight={i} style={vars} />;
      })}
    </div>
  );
}
