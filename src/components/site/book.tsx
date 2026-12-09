/**
 * Book that opens on the desk and whose pages turn by the corner.
 * Adapted from the Bookshelf component of useLayouts (https://uselayouts.com, MIT license): only the reader
 * is kept, pages can be given one by one (`pages`, e.g. scans of the guestbook) instead of a text flowed
 * into columns, labels are translatable and a click outside the book can be left without effect.
 */
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type Ref,
} from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";

/* ───────────── Paper: a sheet turned by one corner ───────────── */

// Geometry of a sheet of paper being turned by one corner.
//
// Page space: the turning page spans x ∈ [0, W] measured from the spine, y ∈ [0, H] downward.
// Its free corner C = (W, cy) (cy = 0 for the top corner, H for the bottom) is pulled to M.
//
// 1. Paper doesn't stretch. The corner stays within W of the spine corner on its own edge, and within
//    the page diagonal √(W²+H²) of the spine corner on the opposite edge.
// 2. A flat sheet folded so C lands on M creases along the perpendicular bisector of CM:
//    midpoint m = (C+M)/2, unit normal n = (M−C)/|M−C|, crease = { p : (p−m)·n = 0 }.
// 3. Points with (p−m)·n < 0 (C's side) are lifted; they lie reflected across the crease,
//    R(p) = p − 2((p−m)·n)n, showing the back of the leaf. The rest of the page stays flat.

export type Pt = { x: number; y: number };

/** Keep p within distance r of c (projects onto the circle when it would stretch the paper). */
function tether(p: Pt, c: Pt, r: number): Pt {
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  const d = Math.hypot(dx, dy);
  return d > r ? { x: c.x + (dx / d) * r, y: c.y + (dy / d) * r } : p;
}

/** Sutherland–Hodgman against one half-plane: keep the part of `poly` where f(p) ≥ 0. */
function cut(poly: Pt[], f: (p: Pt) => number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const fa = f(a);
    const fb = f(b);
    if (fa >= 0) out.push(a);
    if (fa >= 0 !== fb >= 0) {
      const t = fa / (fa - fb);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  return out;
}

export function fold(W: number, H: number, cy: number, pull: Pt) {
  const C = { x: W, y: cy };
  const M = tether(tether(pull, { x: 0, y: cy }, W), { x: 0, y: H - cy }, Math.hypot(W, H));

  const len = Math.hypot(M.x - C.x, M.y - C.y);
  const n = len < 1e-6 ? { x: -1, y: 0 } : { x: (M.x - C.x) / len, y: (M.y - C.y) / len };
  const m = { x: (M.x + C.x) / 2, y: (M.y + C.y) / 2 };
  const side = (p: Pt) => (p.x - m.x) * n.x + (p.y - m.y) * n.y;

  const page = [
    { x: 0, y: 0 },
    { x: W, y: 0 },
    { x: W, y: H },
    { x: 0, y: H },
  ];

  return {
    /** Where the corner actually is after the no-stretch constraint. */
    M,
    /** Unit normal of the crease, pointing away from the lifted corner. */
    n,
    /** A point on the crease. */
    m,
    /** Part of the page still lying flat. */
    flat: cut(page, side),
    /** Part of the page lifted off (in its original, unfolded position). */
    flap: cut(page, (p) => -side(p)),
    reflect: (p: Pt): Pt => {
      const s = 2 * side(p);
      return { x: p.x - s * n.x, y: p.y - s * n.y };
    },
    /** 0 = lying flat on the right, 1 = landed on the other side. */
    progress: Math.min(1, Math.max(0, (W - M.x) / (2 * W))),
  };
}

/** A CSS clip-path for a polygon in px (an empty triangle when there's nothing to show). */
export const polygon = (pts: Pt[]) =>
  pts.length < 3 ? "polygon(0 0, 0 0, 0 0)" : `polygon(${pts.map((p) => `${p.x}px ${p.y}px`).join(", ")})`;

/** A CSS gradient running along unit direction `g`, with stops placed in px from point `p0`, in a W×H box. */
export function ramp(g: Pt, p0: Pt, W: number, H: number, stops: [string, number][]) {
  const angle = (Math.atan2(g.x, -g.y) * 180) / Math.PI;
  const length = Math.abs(W * g.x) + Math.abs(H * g.y);
  const t0 = (p0.x - W / 2) * g.x + (p0.y - H / 2) * g.y + length / 2;
  return `linear-gradient(${angle}deg, ${stops.map(([c, s]) => `${c} ${t0 + s}px`).join(", ")})`;
}

/** Area of a polygon (shoelace), used by the self-check. */
export function area(poly: Pt[]) {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s) / 2;
}

/* ───────────── Book: covers on a hinge, leaves that fold ───────────── */

const GAP = 96; // px between CSS columns; each column is one printed page of the essay
const WIDE = "(min-width: 768px)";

// A paper leaf follows the hand on a critically damped spring (ζ = 1): quick, no overshoot.
const LEAF_K = 170;
// Each cover is a rigid board hinged at the spine. Gravity's torque on a uniform board of width L gives
// θ'' = −(3g / 2L)·cos θ, with θ measured from lying flat on the right. For L ≈ 0.15 m that is
// ≈ 98 rad/s²: weakest upright, strongest near the desk. A hand lifts a board just past upright and lets
// go, hinge friction bleeds a little speed, and the desk stops it with a small bounce.
const GRAVITY = (3 * 9.81) / (2 * 0.15);
const HINGE_FRICTION = 1.5; // 1/s
const RESTITUTION = 0.2; // share of speed a board keeps when it hits the desk
const HAND_K = 190; // how firmly the hand steers a board toward just past upright
const SHIFT_K = 60; // the book sliding to stay centred on the desk
const damp = (k: number) => 2 * Math.sqrt(k);
// Boards are seen in perspective. A point lifted toward the reader by z scales by d / (d − z); with
// d = 3600px a ~500px board standing upright grows ≤ 1.16×: enough depth to read as a solid board.
const EYE = 3600;
const THICKNESS = 8; // px ≈ 2.5mm of board

/** Cloth with the light that falls near a spine: a dark edge and a thin highlight just inside it. */
const spineLight = (dir: "90deg" | "270deg", cloth: string) =>
  `linear-gradient(${dir}, rgb(0 0 0/.35), rgb(255 255 255/.1) 3%, rgb(0 0 0/0) 7%), ${cloth}`;

/** Physical page index for the plain back of a paper leaf. */
const BLANK = -3;

const paper = "bg-[#f3ecdd] text-[#3a342c]";
const faint = "text-[#8a8072]";

const subscribe = (onChange: () => void) => {
  const query = matchMedia(WIDE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};

type Side = "left" | "right";
type Board = "front" | "back";
/** A leaf in motion. `geo` is which half it starts on; indexes are physical pages. */
type Turn = {
  geo: Side;
  to: number;
  front: number;
  back: number;
  under: [number, number];
  cy: number;
  W: number;
  H: number;
  /** Narrow screens turning back: the leaf starts fully turned and comes back over. */
  reverse: boolean;
};
type Grab =
  | { kind: "cover"; board: Board; spine: number; reach: number; x: number; t: number; moved: boolean }
  | { kind: "page"; x: number; y: number; t: number; dir: "next" | "prev"; cy: number; dragging: boolean };

/** One sheet of paper: running head, the page's content, and its number. */
function Frame({
  side,
  head,
  folio,
  contentRef,
  children,
}: {
  side: Side;
  head?: string;
  folio?: number;
  contentRef?: Ref<HTMLDivElement>;
  children?: ReactNode;
}) {
  return (
    <div
      className={`${paper} flex h-full flex-col px-8 pt-7 pb-4 md:px-10 ${
        side === "left"
          ? "rounded-l-[3px] shadow-[inset_-28px_0_28px_-24px_rgb(0_0_0/.28)]"
          : "rounded-r-[3px] shadow-[inset_28px_0_28px_-24px_rgb(0_0_0/.28)]"
      }`}
    >
      <p
        className={`h-4 truncate font-mono text-[10px] tracking-[0.1em] uppercase ${faint} ${side === "left" ? "text-left" : "text-right"}`}
      >
        {head}
      </p>
      <div ref={contentRef} className="relative mt-5 min-h-0 flex-1 overflow-hidden">
        {children}
      </div>
      <p className={`mt-3 h-4 text-center font-mono text-[10px] tabular-nums ${faint}`}>{folio}</p>
    </div>
  );
}

// A real book. It arrives closed; the front cover swings open on its spine (drag it, click it, or wait).
// Physical pages: title page, the text flowed into as many pages as it needs, then a closing page.
// Wide screens show spreads; phones show one page. Pages never scroll: they turn, following the paper
// geometry above (drag a page by its outer half, click it, or use the arrow keys). Shut the book
// by clicking outside it or pressing Esc: from the front cover mid-book, or with the back cover once
// you've reached the last spread (also: drag the last right page, or press → there).
export function Book({
  cloth,
  foil,
  title,
  author,
  series,
  blurb,
  runningHead,
  front,
  back,
  onClose,
  children,
  pages,
  closeOnOutside = true,
  labels = { next: "Next page", prev: "Previous page" },
  buttons = false,
}: {
  cloth: string;
  foil: string;
  title: string;
  /** Foil-stamped at the foot of the front cover. */
  author: string;
  /** Running head on left pages and the foot of the back cover. */
  series: string;
  /** Printed on the back cover. */
  blurb: string;
  /** Running head on right pages. */
  runningHead: string;
  front: ReactNode;
  back: ReactNode;
  /** Called once the book is shut, with the rect it occupies and which way up, so the shelf can carry it
      back from exactly where it lies. */
  onClose?: (from: DOMRect, backUp: boolean) => void;
  /** Text flowed into as many pages as it needs (ignored when `pages` is given). */
  children?: ReactNode;
  /** One node per page, between the title page and the closing page. */
  pages?: ReactNode[];
  /** Whether a click off the book shuts it (off on long pages, where taps also scroll). */
  closeOnOutside?: boolean;
  labels?: { next: string; prev: string };
  /** Large "previous / next page" buttons under the book, for readers who won't find the corners. */
  buttons?: boolean;
}) {
  const wide = useSyncExternalStore(
    subscribe,
    () => matchMedia(WIDE).matches,
    () => true,
  );
  const measure = useRef<HTMLDivElement>(null);
  const boardEl = useRef<HTMLDivElement>(null);
  const leftHalf = useRef<HTMLDivElement>(null);
  const rightHalf = useRef<HTMLDivElement>(null);
  const rightPage = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ width: 0, pages: 1 });
  const [at, setAt] = useState(0);
  const [turn, setTurn] = useState<Turn | null>(null);
  const [open, setOpen] = useState(false);

  // Boards and their light, styled directly every frame (no React render per frame).
  const frontBoard = useRef<HTMLDivElement>(null);
  const frontOuterShade = useRef<HTMLSpanElement>(null);
  const frontInnerShade = useRef<HTMLSpanElement>(null);
  const frontEdgeShade = useRef<HTMLSpanElement>(null);
  const frontCast = useRef<HTMLSpanElement>(null);
  const backBoard = useRef<HTMLDivElement>(null);
  const backOuterShade = useRef<HTMLSpanElement>(null);
  const backInnerShade = useRef<HTMLSpanElement>(null);
  const backEdgeShade = useRef<HTMLSpanElement>(null);
  const backCast = useRef<HTMLSpanElement>(null);

  // The turning leaf's layers.
  const frontEl = useRef<HTMLDivElement>(null);
  const frontShade = useRef<HTMLSpanElement>(null);
  const castEl = useRef<HTMLSpanElement>(null);
  const backEl = useRef<HTMLDivElement>(null);
  const backShade = useRef<HTMLSpanElement>(null);

  // Physical state. Leaf: corner position and velocity in page space (px, px/s). Boards: hinge angle
  // θ ∈ [0, π] from lying on the right, and angular velocity ω. The front board starts shut (θ = 0), the
  // back board lies open (θ = 0). `shift`: where the book sits on the desk, in % of its width.
  const leaf = useRef({ M: { x: 0, y: 0 }, v: { x: 0, y: 0 } });
  const boards = useRef({ front: { θ: 0, ω: 0 }, back: { θ: 0, ω: 0 } });
  const desk = useRef({ shift: -25, v: 0 });
  const leafFrame = useRef(0);
  const boardFrame = useRef(0);
  const moveFrame = useRef(0);
  const pending = useRef<{ x: number; y: number } | null>(null);
  const afterLayout = useRef<(() => void) | null>(null);
  const grab = useRef<Grab | null>(null);
  /** Runs once the moving board comes to rest (used to put the book away after it shuts). */
  const afterRest = useRef<(() => void) | null>(null);
  const cursor = useRef("");

  // Count essay pages from a hidden page with the same frame as the real ones.
  useEffect(() => {
    if (pages) return;
    const el = measure.current!;
    const observer = new ResizeObserver(() => {
      const flow = el.firstElementChild as HTMLElement;
      const width = el.clientWidth;
      const pages = Math.max(1, Math.round((flow.scrollWidth + GAP) / (width + GAP)));
      setBox((b) => (b.width === width && b.pages === pages ? b : { width, pages }));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Endpaper pasted inside both covers: paper dyed a pale tint of the cloth.
  const endpaper = `linear-gradient(rgb(243 236 221/.8), rgb(243 236 221/.8)), ${cloth}`;

  const total = (pages ? pages.length : box.pages) + 2; // title page + essay pages + closing page
  const last = wide ? Math.floor(total / 2) : total - 1;
  const pos = Math.min(at, last);
  const leftOf = (s: number) => (s === 0 ? -1 : 2 * s - 1);
  const rightOf = (s: number) => 2 * s;

  /* ───────────── Boards: rigid covers hinged at the spine ───────────── */

  // Last opacity/visibility written, so a frame only touches styles that actually change.
  const shown = useRef({ front: "", back: "", left: "", right: "" });
  const setOnce = (key: keyof typeof shown.current, el: HTMLElement | null, prop: "opacity" | "visibility", v: string) => {
    if (!el || shown.current[key] === v) return;
    shown.current[key] = v;
    el.style[prop] = v;
  };

  /** Where the book sits: shut front-up it slides right to centre, shut back-up it slides left, open it's centred. */
  const deskTarget = () => {
    const { front, back } = boards.current;
    if (!wide) return 0;
    return front.θ < Math.PI / 2 ? -25 : back.θ > Math.PI / 2 ? 25 : 0;
  };

  const paintBoards = () => {
    const board = boardEl.current;
    if (!board) return; // the book has left the page (navigation or hot reload mid-motion)
    const { front, back } = boards.current;
    board.style.translate = `${wide ? desk.current.shift : 0}% 0`;

    // Lambert shading, light from the reader's side: brightness ∝ how directly a face's normal points at
    // the viewer. For a board at θ: the face up when flat on the right has normal·view = cos θ, the other
    // face −cos θ, the outer edge sin θ. A lifting board also shades the page it is leaving.
    const fc = Math.cos(front.θ);
    frontBoard.current!.style.transform = `rotateY(${-front.θ}rad)`;
    frontOuterShade.current!.style.opacity = `${0.32 * (1 - Math.max(0, fc))}`;
    frontInnerShade.current!.style.opacity = `${0.32 * (1 - Math.max(0, -fc))}`;
    frontEdgeShade.current!.style.opacity = `${0.45 * (1 - Math.sin(front.θ))}`;
    frontCast.current!.style.opacity = `${Math.max(0, fc)}`;
    frontCast.current!.style.width = `${Math.max(0, fc) * 100}%`;

    if (backBoard.current) {
      const bc = Math.cos(back.θ);
      backBoard.current.style.transform = `rotateY(${-back.θ}rad)`;
      backInnerShade.current!.style.opacity = `${0.32 * (1 - Math.max(0, bc))}`;
      backOuterShade.current!.style.opacity = `${0.32 * (1 - Math.max(0, -bc))}`;
      backEdgeShade.current!.style.opacity = `${0.45 * (1 - Math.sin(back.θ))}`;
      backCast.current!.style.opacity = `${Math.max(0, -bc)}`;
      backCast.current!.style.width = `${Math.max(0, -bc) * 100}%`;
    }

    // A board lying flat is exactly what the half beneath it draws, so they hand over only when flat;
    // while a board (and the pages on it) is lifted, the desk shows beneath it, never a second copy.
    // Opacity, not visibility: a face setting `visibility: visible` would show through a hidden parent.
    const frontFlat = front.θ > Math.PI - 1e-3;
    const backFlat = back.θ < 1e-3;
    setOnce("front", frontBoard.current, "opacity", frontFlat ? "0" : "1");
    setOnce("left", leftHalf.current, "visibility", frontFlat ? "visible" : "hidden");
    setOnce("back", backBoard.current, "opacity", backFlat ? "0" : "1");
    setOnce("right", rightHalf.current, "visibility", backFlat ? "visible" : "hidden");
  };

  /**
   * Run one board under gravity until it rests on the desk (θ = 0 or π). `hand` first lifts it past
   * upright toward "over" (θ → π) or "home" (θ → 0); without one (a released drag) it simply falls
   * from where it is, at its own speed.
   */
  const swing = (which: Board, hand: "over" | "home" | null) => {
    cancelAnimationFrame(boardFrame.current);
    const b0 = boards.current[which];
    const lift = hand === "over" ? Math.PI / 2 + 0.4 : Math.PI / 2 - 0.4;
    let holding = hand === "over" ? b0.θ < Math.PI / 2 : hand === "home" ? b0.θ > Math.PI / 2 : false;
    // Exactly upright and still is a balance point; the slightest tilt decides which way it falls.
    if (!holding && Math.abs(b0.ω) < 0.05 && Math.abs(b0.θ - Math.PI / 2) < 0.02) b0.ω = b0.θ >= Math.PI / 2 ? 0.1 : -0.1;
    let prev = performance.now();
    const step = (now: number) => {
      if (!boardEl.current) return; // unmounted: let the loop end
      const dt = Math.min(0.032, (now - prev) / 1000);
      prev = now;
      const b = boards.current[which];
      // Gravity is strongest near the desk, so integrate in substeps (semi-implicit Euler).
      const h = dt / 8;
      for (let i = 0; i < 8; i++) {
        let α = -GRAVITY * Math.cos(b.θ) - HINGE_FRICTION * b.ω;
        if (holding) {
          α += HAND_K * (lift - b.θ) - damp(HAND_K) * b.ω;
          if (hand === "over" ? b.θ >= Math.PI / 2 : b.θ <= Math.PI / 2) holding = false; // lets go past upright
        }
        b.ω += α * h;
        b.θ += b.ω * h;
        // The desk: the board stops dead and rebounds with a fraction of its speed.
        if (b.θ >= Math.PI) {
          b.θ = Math.PI;
          b.ω = Math.abs(b.ω) * RESTITUTION < 0.4 ? 0 : -Math.abs(b.ω) * RESTITUTION;
        } else if (b.θ <= 0) {
          b.θ = 0;
          b.ω = Math.abs(b.ω) * RESTITUTION < 0.4 ? 0 : Math.abs(b.ω) * RESTITUTION;
        }
      }
      const d = desk.current;
      const target = deskTarget();
      d.v += (-SHIFT_K * (d.shift - target) - damp(SHIFT_K) * d.v) * dt;
      d.shift += d.v * dt;
      // The board is down well before the book has finished sliding to its place on the desk, and
      // whoever is waiting on the board (the shelving flight) should not sit through that slide.
      const down = b.ω === 0 && (b.θ === 0 || b.θ === Math.PI);
      const resting = down && Math.abs(d.shift - target) < 0.05;
      if (resting) Object.assign(d, { shift: target, v: 0 });
      paintBoards();
      if (down) {
        const then = afterRest.current;
        afterRest.current = null;
        then?.();
      }
      if (resting) {
        const { front, back } = boards.current;
        setOpen(front.θ === Math.PI && back.θ === 0);
      } else boardFrame.current = requestAnimationFrame(step);
    };
    boardFrame.current = requestAnimationFrame(step);
  };

  // Arrive shut, then open by itself once the book has come up (animation frames only run while the
  // page is visible, so nobody misses it).
  useLayoutEffect(() => {
    paintBoards();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wide]);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      boards.current.front.θ = Math.PI;
      desk.current.shift = 0;
      paintBoards();
      setOpen(true);
      return;
    }
    const id = setTimeout(() => swing("front", "over"), 650);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Stop every animation loop when the book leaves the page, whichever path mounted it.
  useEffect(
    () => () => {
      cancelAnimationFrame(boardFrame.current);
      cancelAnimationFrame(leafFrame.current);
      cancelAnimationFrame(moveFrame.current);
    },
    [],
  );

  /* ───────────── Leaves: flexible paper, see lib/paper ───────────── */

  const plan = (dir: "next" | "prev", cy: number): Turn | null => {
    const to = pos + (dir === "next" ? 1 : -1);
    const rect = rightPage.current?.getBoundingClientRect();
    if (to < 0 || to > last || !rect) return null;
    const base = { to, cy: cy * rect.height, W: rect.width, H: rect.height, reverse: false };
    if (wide)
      return dir === "next"
        ? { ...base, geo: "right", front: rightOf(pos), back: leftOf(to), under: [leftOf(pos), rightOf(to)] }
        : { ...base, geo: "left", front: leftOf(pos), back: rightOf(to), under: [leftOf(to), rightOf(pos)] };
    return dir === "next"
      ? { ...base, geo: "right", front: pos, back: BLANK, under: [-2, to] }
      : { ...base, geo: "right", front: to, back: BLANK, under: [-2, pos], reverse: true };
  };

  /** Lay the leaf out for a corner pulled to `pull` (page space). Returns the constrained corner. */
  const draw = (t: Turn, pull: Pt) => {
    if (!frontEl.current || !backEl.current) return pull; // the leaf layers are gone (unmounted or turn ended)
    const { W, H } = t;
    const f = fold(W, H, t.cy, pull);
    const mirror = t.geo === "left";
    // Page space → the front page's own box, and the back of the leaf's own box.
    const frontLocal = (p: Pt) => (mirror ? { x: W - p.x, y: p.y } : p);
    const frontVec = (p: Pt) => (mirror ? { x: -p.x, y: p.y } : p);
    const backLocal = (p: Pt) => (mirror ? p : { x: W - p.x, y: p.y }); // its own inverse
    const backVec = (p: Pt) => (mirror ? p : { x: -p.x, y: p.y });
    const world = (p: Pt) => (mirror ? { x: -p.x, y: p.y } : p);

    // The back of the leaf is an affine image of its own box: flip onto page space, reflect in the crease.
    const image = (u: number, v: number) => world(f.reflect(backLocal({ x: u, y: v })));
    const o = image(0, 0);
    const ex = image(1, 0);
    const ey = image(0, 1);

    // Light: the curl darkens at the crease and catches a highlight just past it; the lifted leaf
    // throws a shadow on the page it uncovers, strongest mid-turn (sin πp) and gone when it lands.
    const lift = Math.sin(Math.PI * f.progress);
    const away = { x: -f.n.x, y: -f.n.y }; // from the crease toward the lifted corner

    frontEl.current!.style.clipPath = polygon(f.flat.map(frontLocal));
    frontShade.current!.style.background = ramp(frontVec(f.n), frontLocal(f.m), W, H, [
      [`rgb(0 0 0/${0.16 * lift})`, 0],
      ["rgb(0 0 0/0)", 36],
    ]);
    castEl.current!.style.clipPath = polygon(f.flap.map(frontLocal));
    castEl.current!.style.background = ramp(frontVec(away), frontLocal(f.m), W, H, [
      [`rgb(0 0 0/${0.1 + 0.3 * lift})`, 0],
      ["rgb(0 0 0/0)", 24 + 90 * lift],
    ]);
    backEl.current!.style.transform = `matrix(${ex.x - o.x}, ${ex.y - o.y}, ${ey.x - o.x}, ${ey.y - o.y}, ${o.x}, ${o.y})`;
    backEl.current!.style.clipPath = polygon(f.flap.map(backLocal));
    backShade.current!.style.background = ramp(backVec(away), backLocal(f.m), W, H, [
      [`rgb(0 0 0/${0.22 * lift})`, 0],
      [`rgb(255 255 255/${0.28 * lift})`, 10 + 10 * lift],
      ["rgb(255 255 255/0)", 30 + 40 * lift],
    ]);
    return f.M;
  };

  /** Let the corner fly to `target` on the spring, then land (or fall back). */
  const release = (t: Turn, target: Pt, turned: boolean) => {
    cancelAnimationFrame(leafFrame.current);
    let prev = performance.now();
    const step = (now: number) => {
      if (!backEl.current) return; // unmounted: let the loop end
      const dt = Math.min(0.032, (now - prev) / 1000);
      prev = now;
      const { M, v } = leaf.current;
      // Semi-implicit Euler on a = −k(x − target) − c·v
      v.x += (-LEAF_K * (M.x - target.x) - damp(LEAF_K) * v.x) * dt;
      v.y += (-LEAF_K * (M.y - target.y) - damp(LEAF_K) * v.y) * dt;
      leaf.current.M = draw(t, { x: M.x + v.x * dt, y: M.y + v.y * dt });
      if (Math.hypot(M.x - target.x, M.y - target.y) < 0.75 && Math.hypot(v.x, v.y) < 20) {
        if (turned) setAt(t.to);
        setTurn(null);
        return;
      }
      leafFrame.current = requestAnimationFrame(step);
    };
    leafFrame.current = requestAnimationFrame(step);
  };

  const start = (t: Turn, then: () => void) => {
    afterLayout.current = then;
    setTurn(t);
  };

  useLayoutEffect(() => {
    if (!turn) return;
    leaf.current.M = draw(turn, leaf.current.M);
    afterLayout.current?.();
    afterLayout.current = null;
  }, [turn]);

  /** Hand the shut book's place on the desk over to the shelf, which carries it back into its slot. */
  const putAway = () => {
    // A shut book is only one half of its box: the right half front-up, the left half once it has been
    // read to the end and the back cover came over onto the pages — and then it is lying blurb upward,
    // with its spine on the right, which is where the shelf has to pick it up from.
    const backUp = boards.current.back.θ > Math.PI / 2;
    const half = (backUp ? leftHalf.current : rightHalf.current) ?? boardEl.current;
    if (half) onClose?.(half.getBoundingClientRect(), backUp);
  };

  /** Click, key or outside-click intents. Pages get a flick across and slightly up; boards get a hand. */
  const flip = (dir: "next" | "prev" | "close" | "shelve") => {
    if (turn || grab.current) return;
    const { front, back } = boards.current;
    if (dir === "shelve") {
      const shut = (front.θ === 0 && front.ω === 0) || (back.θ === Math.PI && back.ω === 0);
      if (shut) return putAway();
      if (!open) return;
      // Shut it first (the physics decides when it's down), then put it away.
      afterRest.current = putAway;
      return flip("close");
    }
    if (front.θ < Math.PI / 2) return dir === "next" && swing("front", "over"); // shut front-up: only opens
    if (back.θ > Math.PI / 2) return dir === "prev" && swing("back", "home"); // shut back-up: only reopens
    if (!open) return;
    // Shut the book: with the back cover once the last spread is reached (or turning past it), otherwise
    // with the front cover, taking every page read so far with it.
    const backShut = wide && pos === last && (dir === "close" || dir === "next");
    if (backShut || dir === "close" || (dir === "prev" && pos === 0)) {
      setOpen(false);
      return swing(backShut ? "back" : "front", backShut ? "over" : "home");
    }
    const t = plan(dir, 1);
    if (!t) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return setAt(t.to);
    const home = { x: t.W, y: t.cy };
    const away = { x: -t.W, y: t.cy };
    const from = t.reverse ? away : home;
    const to = t.reverse ? home : away;
    leaf.current = { M: from, v: { x: (to.x - from.x) * 2.4, y: -t.H * 0.35 } };
    start(t, () => release(t, to, true));
  };

  const flipRef = useRef(flip);
  const overBookRef = useRef<(clientX: number) => boolean>(() => true);
  useEffect(() => {
    flipRef.current = flip;
    overBookRef.current = overBook;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Arrow keys move the caret while typing an address; only turn pages otherwise.
      if (e.target instanceof Element && e.target.closest("input, textarea")) return;
      // A dialog (photo viewer) has the keyboard.
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === "ArrowRight") flipRef.current("next");
      if (e.key === "ArrowLeft") flipRef.current("prev");
      if (e.key === "Escape") flipRef.current("close");
    };
    // Setting the book down: a click anywhere off the book shuts it (links and controls keep their jobs).
    const onDown = (e: PointerEvent) => {
      if (!closeOnOutside || !(e.target instanceof Element)) return;
      // Inside the book's box but on the empty half beside a shut book is still the desk.
      if (boardEl.current?.contains(e.target) && overBookRef.current(e.clientX)) return;
      if (e.target.closest("a, button, input, textarea, nav")) return;
      flipRef.current("shelve");
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, []);

  /* ───────────── Pointer: one grab at a time ───────────── */

  /** The spine's screen x and a page's width, from the right half (no padding on its spine side when wide). */
  const spineAt = () => {
    const half = rightHalf.current!.getBoundingClientRect();
    const spine = wide ? half.left : half.left + 10;
    return { half, spine, W: half.right - spine };
  };

  /**
   * Whether `clientX` is over the book itself rather than the empty desk inside its box. The box is always a
   * full spread wide, but a book shut front-up is only its right half and one shut back-up only its left.
   */
  const overBook = (clientX: number) => {
    const { spine, W } = spineAt();
    const x = clientX - spine;
    const reach = W + 12; // a page plus its board's edge
    if (!wide) return x >= -12 && x <= reach;
    const { front, back } = boards.current;
    if (front.θ < Math.PI / 2) return x >= 0 && x <= reach;
    if (back.θ > Math.PI / 2) return x <= 0 && x >= -reach;
    return x >= -reach && x <= reach;
  };

  /**
   * What a hand at `clientX` takes hold of. A board that isn't lying in place; otherwise the inside of the
   * front cover (first spread, outer half), the left board's outer edge (later spreads: the pages read shut
   * with it), the last right page's outer half (the back cover, at the last spread), or a page's outer half.
   */
  const hit = (clientX: number): { board: Board } | { dir: "next" | "prev" } | null => {
    if (!overBook(clientX)) return null; // the desk beside a shut book: nothing to take hold of
    const { spine, W } = spineAt();
    const x = clientX - spine;
    const { front, back } = boards.current;
    if (front.θ !== Math.PI) return { board: "front" };
    if (back.θ !== 0) return { board: "back" };
    if (pos === 0 && (wide ? x < -W / 2 : x < W * 0.3)) return { board: "front" };
    if (pos > 0 && wide && x < -(W - 24)) return { board: "front" };
    if (wide && pos === last && x > W / 2) return { board: "back" };
    if (!open) return null;
    if (x >= 0) {
      if (x > W / 2) return pos < last ? { dir: "next" } : null;
      return !wide && pos > 0 ? { dir: "prev" } : null;
    }
    return wide && -x > W / 2 && pos > 0 ? { dir: "prev" } : null;
  };

  const setCursor = (c: string) => {
    if (cursor.current === c || !boardEl.current) return;
    cursor.current = c;
    boardEl.current.style.cursor = c;
  };

  const onPointerDown = (e: ReactPointerEvent) => {
    if (turn || e.button !== 0 || (e.target as Element).closest("a, button, input, label, form")) return;
    const h = hit(e.clientX);
    if (!h) return;
    afterRest.current = null;
    setCursor("grabbing");
    const { half, spine } = spineAt();

    if ("board" in h) {
      cancelAnimationFrame(boardFrame.current);
      const θ = boards.current[h.board].θ;
      // A point `reach` from the spine on a board at angle θ projects to reach·cos θ.
      const reach = Math.max(40, Math.abs(e.clientX - spine) / Math.max(0.25, Math.abs(Math.cos(θ))));
      grab.current = { kind: "cover", board: h.board, spine, reach, x: e.clientX, t: performance.now(), moved: false };
      setOpen(false);
    } else {
      const top = half.top + 10;
      grab.current = {
        kind: "page",
        x: e.clientX,
        y: e.clientY,
        t: performance.now(),
        dir: h.dir,
        cy: e.clientY - top < (half.height - 20) / 2 ? 0 : 1,
        dragging: false,
      };
    }
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: ReactPointerEvent) => {
    const g = grab.current;
    // Not holding anything: show an open hand wherever there is something to take hold of.
    if (!g) {
      const onControl = (e.target as Element).closest("a, button, input, label, form");
      return setCursor(!turn && !onControl && hit(e.clientX) ? "grab" : "");
    }
    pending.current = { x: e.clientX, y: e.clientY };
    if (moveFrame.current) return;
    // Coalesce pointer events: one layout per frame.
    moveFrame.current = requestAnimationFrame(() => {
      moveFrame.current = 0;
      if (!boardEl.current) return; // unmounted between the pointer event and this frame
      const p = pending.current!;
      const now = performance.now();

      if (g.kind === "cover") {
        if (!g.moved && Math.abs(p.x - g.x) < 5) return;
        g.moved = true;
        const b = boards.current[g.board];
        const θ = Math.acos(Math.min(1, Math.max(-1, (p.x - g.spine) / g.reach)));
        const dt = Math.max(0.001, (now - g.t) / 1000);
        b.ω = 0.7 * ((θ - b.θ) / dt) + 0.3 * b.ω;
        b.θ = θ;
        g.t = now;
        paintBoards();
        return;
      }

      if (!g.dragging) {
        if (Math.hypot(p.x - g.x, p.y - g.y) < 6 || (!wide && g.dir === "prev")) return;
        const t = plan(g.dir, g.cy);
        if (!t) return;
        g.dragging = true;
        g.t = now;
        leaf.current = { M: { x: t.W, y: t.cy }, v: { x: 0, y: 0 } };
        start(t, () => {});
        return;
      }
      if (!turn) return;
      const sign = turn.geo === "left" ? -1 : 1;
      const pull = { x: turn.W + sign * (p.x - g.x), y: turn.cy + (p.y - g.y) };
      const prevM = leaf.current.M;
      const M = draw(turn, pull);
      const dt = Math.max(0.001, (now - g.t) / 1000);
      // Exponentially smoothed finger velocity, for the flick on release.
      leaf.current = {
        M,
        v: {
          x: 0.7 * ((M.x - prevM.x) / dt) + 0.3 * leaf.current.v.x,
          y: 0.7 * ((M.y - prevM.y) / dt) + 0.3 * leaf.current.v.y,
        },
      };
      g.t = now;
    });
  };

  const onPointerUp = () => {
    const g = grab.current;
    grab.current = null;
    setCursor("");
    cancelAnimationFrame(moveFrame.current);
    moveFrame.current = 0;
    if (!g) return;

    if (g.kind === "cover") {
      // A click is a hand turning the board over; a drag lets go and gravity takes it from there.
      if (g.moved) return swing(g.board, null);
      return swing(g.board, boards.current[g.board].θ < Math.PI / 2 ? "over" : "home");
    }
    if (!g.dragging) return flip(g.dir);
    if (!turn) return;
    // Past the spine, or flicked toward it hard enough, the page goes over; otherwise it falls back.
    const { M, v } = leaf.current;
    const over = turn.reverse ? M.x < 0 : M.x < 0 || v.x < -900;
    release(turn, { x: over ? -turn.W : turn.W, y: turn.cy }, over);
  };

  /** Physical page `i` (0-based). -1 is the inside of the front cover and anything past the last page
      the inside of the back cover; BLANK is the plain back of a leaf. */
  const page = (i: number, side: Side) => {
    if (i === BLANK) return <Frame side={side} />;
    if (i < 0 || i >= total)
      return (
        <div
          className={`h-full ${
            side === "left"
              ? "rounded-l-[3px] shadow-[inset_-28px_0_28px_-24px_rgb(0_0_0/.35)]"
              : "rounded-r-[3px] shadow-[inset_28px_0_28px_-24px_rgb(0_0_0/.35)]"
          }`}
          style={{ background: endpaper }}
        />
      );
    if (i === 0) return <Frame side={side}>{front}</Frame>;
    if (i === total - 1)
      return (
        <Frame side={side} folio={i + 1}>
          {back}
        </Frame>
      );
    if (pages)
      return (
        <Frame side={side} folio={i + 1} head={side === "left" ? series : runningHead}>
          {pages[i - 1]}
        </Frame>
      );
    return (
      <Frame side={side} folio={i + 1} head={side === "left" ? series : runningHead}>
        <div
          className="h-full font-serif text-base leading-7 [column-count:1] [column-fill:auto]"
          style={{ columnGap: GAP, translate: `${-(i - 1) * (box.width + GAP)}px 0` }}
        >
          {children}
        </div>
      </Frame>
    );
  };

  const under = turn?.under ?? (wide ? [leftOf(pos), rightOf(pos)] : [-2, pos]);
  const ear = "absolute bottom-2.5 size-16 cursor-pointer";
  const earFold =
    "absolute bottom-0 size-6 bg-[#e3d9c5] shadow-[0_0_4px_rgb(0_0_0/.2)] transition-[width,height] duration-300 ease-[cubic-bezier(0.2,0,0,1)] group-hover/ear:size-10";

  // The buttons only turn pages, they never shut the book (that is what Escape and the corners are for):
  // "next" opens a book shut front-up, "previous" reopens one shut back-up at the end.
  const canPrev = pos > 0;
  const canNext = pos < last || (!open && pos === 0);
  const navButton =
    "inline-flex min-h-12 items-center justify-center gap-2 rounded-full border-2 border-[#6b4a2f]/25 bg-cream px-3 py-2.5 text-[15px] font-semibold leading-tight sm:gap-2.5 sm:px-6 sm:py-3 sm:text-[16px] text-ink shadow-[0_4px_12px_rgba(43,42,37,0.08)] transition-[background-color,border-color,opacity] hover:border-clay hover:bg-[#fbf3e6] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-sage/50 disabled:pointer-events-none disabled:opacity-35";

  const book = (
    <div
      ref={boardEl}
      style={{ perspective: EYE }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      className="bookshelf-rise relative mx-auto flex h-[min(640px,calc(100svh_-_160px))] w-full touch-pan-y select-none [will-change:translate] md:h-[calc(min(720px,100svh_-_200px)+20px)] md:w-[calc(min(720px,100svh_-_200px)*1.4+20px)] md:max-w-full md:-translate-x-1/4"
    >
      {/* Each half has its own board, so a shut book is only one half. */}
      {wide && (
        <div ref={leftHalf} className="invisible h-full min-w-0 flex-1 rounded-l-md p-2.5 pr-0" style={{ background: cloth }}>
          <div className="relative h-full">
            {page(under[0], "left")}
            {/* Shadow of the back cover coming over onto this page. */}
            <span
              ref={backCast}
              aria-hidden
              className="pointer-events-none absolute inset-y-0 right-0 bg-[linear-gradient(270deg,rgb(0_0_0/.28),rgb(0_0_0/.12)_60%,rgb(0_0_0/0))] opacity-0"
            />
          </div>
        </div>
      )}
      <div
        ref={rightHalf}
        className={`h-full min-w-0 flex-1 p-2.5 ${wide ? "rounded-r-md pl-0" : "rounded-md"}`}
        style={{ background: cloth }}
      >
        <div ref={rightPage} className="relative h-full">
          {page(under[1], "right")}
          {/* Shadow of the lifting front cover on the page beneath it. */}
          <span
            ref={frontCast}
            aria-hidden
            className="pointer-events-none absolute inset-y-0 left-0 bg-[linear-gradient(90deg,rgb(0_0_0/.28),rgb(0_0_0/.12)_60%,rgb(0_0_0/0))] opacity-0"
          />
        </div>
      </div>

      {/* Invisible copy of a page, used only to count how many pages the essay fills. */}
      {!pages && (
        <div
          aria-hidden
          className="pointer-events-none invisible absolute top-2.5 right-2.5 bottom-2.5 w-[calc(100%-20px)] md:w-[calc(50%-10px)]"
        >
          <Frame side="right" contentRef={measure}>
            <div className="h-full font-serif text-base leading-7 [column-count:1] [column-fill:auto]" style={{ columnGap: GAP }}>
              {children}
            </div>
          </Frame>
        </div>
      )}

      {/* The turning leaf, anchored at the spine. */}
      {turn && (
        <div aria-hidden className="pointer-events-none absolute top-2.5" style={{ left: wide ? "50%" : 10 }}>
          <div
            ref={frontEl}
            className="absolute top-0 will-change-[clip-path]"
            style={{ left: turn.geo === "left" ? -turn.W : 0, width: turn.W, height: turn.H }}
          >
            {page(turn.front, turn.geo)}
            <span ref={frontShade} className="absolute inset-0" />
          </div>
          <span
            ref={castEl}
            className="absolute top-0"
            style={{ left: turn.geo === "left" ? -turn.W : 0, width: turn.W, height: turn.H }}
          />
          <div
            ref={backEl}
            className="absolute top-0 left-0 origin-top-left will-change-transform"
            style={{ width: turn.W, height: turn.H }}
          >
            {page(turn.back, turn.geo === "left" ? "right" : "left")}
            <span ref={backShade} className="absolute inset-0" />
          </div>
        </div>
      )}

      {/* Dog-eared outer corners hint that the pages turn. */}
      {open && pos < last && (
        <button type="button" aria-label={labels.next} onClick={() => flip("next")} className={`group/ear right-2.5 ${ear}`}>
          <span className={`right-0 ${earFold} [clip-path:polygon(0_100%,100%_0,100%_100%)]`} />
        </button>
      )}
      {open && pos > 0 && (
        <button type="button" aria-label={labels.prev} onClick={() => flip("prev")} className={`group/ear left-2.5 ${ear}`}>
          <span className={`left-0 ${earFold} [clip-path:polygon(0_0,100%_100%,0_100%)]`} />
        </button>
      )}

      {/* Back cover (wide only): lies open under the right half; closes over onto the pages at the end. */}
      {wide && (
        <div
          ref={backBoard}
          aria-hidden
          className="pointer-events-none absolute inset-y-0 right-0 w-1/2 opacity-0 [transform-style:preserve-3d] will-change-transform"
          style={{ transformOrigin: "left center" }}
        >
          {/* Inside of the back board with the page lying on it: the right half itself. */}
          <div className="absolute inset-0 [backface-visibility:hidden]">
            <div className="absolute inset-0 rounded-r-md p-2.5 pl-0" style={{ background: cloth }}>
              {page(rightOf(pos), "right")}
            </div>
            <span ref={backInnerShade} className="absolute inset-0 rounded-r-md bg-black opacity-0" />
          </div>
          {/* Outside of the back cover, a board's thickness below the pages; face up once shut. */}
          <div
            className="absolute inset-0 flex flex-col items-center justify-center gap-5 rounded-l-md px-14 text-center [backface-visibility:hidden]"
            style={{
              background: spineLight("270deg", cloth),
              color: foil,
              transform: `rotateY(180deg) translateZ(${THICKNESS}px)`,
            }}
          >
            <p className="max-w-[28ch] font-serif text-xl leading-8 text-balance">{blurb}</p>
            <span className="h-px w-16 bg-current opacity-60" />
            <p className="font-mono text-[10px] tracking-[0.2em] uppercase opacity-80">{series}</p>
            <span ref={backOuterShade} className="absolute inset-0 rounded-l-md bg-black opacity-0" />
          </div>
          {/* Outer edge of the back board, THICKNESS deep below the pages. */}
          <div
            className="absolute top-0 left-full h-full origin-left rounded-[1px]"
            style={{
              width: THICKNESS,
              transform: "rotateY(90deg)",
              background: `linear-gradient(90deg, rgb(0 0 0/.3), rgb(0 0 0/.12)), ${cloth}`,
            }}
          >
            <span ref={backEdgeShade} className="absolute inset-0 bg-black opacity-0" />
          </div>
        </div>
      )}

      {/* Front cover: shut over the right half (θ = 0), lying open on the left (θ = π). */}
      <div
        ref={frontBoard}
        aria-hidden
        className="pointer-events-none absolute inset-y-0 right-0 w-full [transform-style:preserve-3d] will-change-transform md:w-1/2"
        style={{ transformOrigin: "left center" }}
      >
        {/* Outside of the board, raised by its thickness above the pages. */}
        <div
          className="absolute inset-0 flex flex-col items-center justify-center gap-6 rounded-r-md px-12 text-center [backface-visibility:hidden]"
          style={{ background: spineLight("90deg", cloth), color: foil, transform: `translateZ(${THICKNESS}px)` }}
        >
          <span className="h-px w-24 bg-current opacity-60" />
          <p className="font-serif text-4xl leading-[1.15] text-balance">{title}</p>
          <span className="h-px w-24 bg-current opacity-60" />
          <p className="font-mono text-[10px] tracking-[0.2em] uppercase opacity-80">{author}</p>
          <span ref={frontOuterShade} className="absolute inset-0 rounded-r-md bg-black opacity-0" />
        </div>
        {/* Inside of the board with whatever lies on it: the endpaper at the first spread, later the block
            of pages already read. It is the left half itself, turned 180° so that once open (another 180°)
            it reads the right way round. */}
        <div className="absolute inset-0 [backface-visibility:hidden]" style={{ transform: "rotateY(180deg)" }}>
          <div className="absolute inset-0 rounded-l-md p-2.5 pr-0" style={{ background: cloth }}>
            {page(wide ? leftOf(pos) : -1, "left")}
          </div>
          <span ref={frontInnerShade} className="absolute inset-0 rounded-l-md bg-black opacity-0" />
        </div>
        {/* Outer edge of the board: THICKNESS deep, standing from the pages up to the outside face. */}
        <div
          className="absolute top-0 left-full h-full origin-left rounded-[1px]"
          style={{
            width: THICKNESS,
            transform: "rotateY(-90deg)",
            background: `linear-gradient(90deg, rgb(0 0 0/.3), rgb(0 0 0/.12)), ${cloth}`,
          }}
        >
          <span ref={frontEdgeShade} className="absolute inset-0 bg-black opacity-0" />
        </div>
      </div>
    </div>
  );

  if (!buttons) return book;
  return (
    <>
      {book}
      <div className="relative z-10 mx-auto mt-8 grid max-w-[440px] grid-cols-2 gap-2.5 sm:gap-5">
        <button type="button" onClick={() => flip("prev")} disabled={!canPrev} className={navButton}>
          <ArrowLeft className="size-5 shrink-0" aria-hidden="true" />
          {labels.prev}
        </button>
        <button type="button" onClick={() => flip("next")} disabled={!canNext} className={navButton}>
          {labels.next}
          <ArrowRight className="size-5 shrink-0" aria-hidden="true" />
        </button>
      </div>
    </>
  );
}
