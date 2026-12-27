// VexFlowPatch: new file, parentheses around noteheads (<notehead parentheses="yes">), which vexflow 1.2.93 doesn't have
//   (VexFlow 4 has a Parenthesis modifier).

import { Flow } from './tables';
import { Modifier } from './modifier';
import { Stem } from './stem';
import { Glyph } from './glyph';
import { BoundingBox } from './boundingbox';

const DEPTH = 4; // horizontal extent of a parenthesis around a single notehead
const THICKNESS = 1.5; // at its belly
const OVERHANG = 0.65; // past the middle of its outer noteheads, in staff lines

export class NoteheadParentheses extends Modifier {
  static get CATEGORY() { return 'noteheadparentheses'; }

  // Reserves room for the parentheses: after StaveNote.format(), before the dots and accidentals, which go outside them.
  static format(parentheses, state) {
    // Also for hidden notes, which keep their space: their heads are only made transparent after the first layout.
    if (!parentheses || parentheses.length === 0) return false;

    const width = Math.max(...parentheses.map(parenthesis => parenthesis.getGap() + parenthesis.getDepth(parenthesis.indices)));
    // a custom head can be drawn left of where the note's heads start, or right of the space the note has for them
    const customHeads = parentheses.flatMap(parenthesis => parenthesis.getNote().note_heads.filter(head => head.custom_glyph)
      .map(head => ({ edges: parenthesis.getHeadEdges(head, 0), glyphWidth: parenthesis.getNote().getGlyphWidth() })));
    const left = width + Math.max(0, ...customHeads.map(({ edges }) => -edges.left));
    // a slash head, and the ledger lines of a grace note, are wider than the space the note has for its heads
    const right = width + Math.max(0, ...customHeads.map(({ edges, glyphWidth }) => edges.right - glyphWidth),
      ...parentheses.map(parenthesis => {
      const note = parenthesis.getNote();
      const slash = note.note_heads.some(head => head.note_type === 's') ? Flow.SLASH_NOTEHEAD_WIDTH - note.getGlyphWidth() : 0;
      // two columns of ledger lines next to a second
      const columns = note.note_heads.some(head => head.isDisplaced()) ? 2 : 1;
      const ledger = parenthesis.hasLedgerLines() ? (note.glyph.getWidth() - note.getGlyphWidth()) * columns : 0;
      return Math.max(slash, ledger);
    }));
    state.left_shift += left;
    // also enough next to a displaced head: StaveNote.preFormat() and Dot.draw() make room for it or for a flag
    state.right_shift += right;
    state.parentheses_left_width = left; // see Accidental.format(), FretHandFinger.format() and StringNumber.format()
    state.parentheses_right_width = right; // see Dot.format(), FretHandFinger.format() and StringNumber.format()
    return true;
  }

  // For getModifierStartXY() of numbers right of a note: its parentheses go around a displaced head, which is where a flag
  //   is, so the numbers start right of the flag, like dots (see Dot.draw()).
  static startOptions(note) {
    return {
      forceFlagRight: note.modifiers.some(modifier => modifier.getCategory() === NoteheadParentheses.CATEGORY) &&
        note.note_heads.some(head => head.isDisplaced()),
    };
  }

  // One pair of parentheses for the marked keys at the given indices, ascending; setIndex() to the first of them.
  constructor(indices) {
    super();
    this.setAttribute('type', 'NoteheadParentheses');
    this.indices = indices;
  }

  getCategory() { return NoteheadParentheses.CATEGORY; }

  getScale() {
    return this.note.render_options.glyph_font_scale / Flow.DEFAULT_NOTATION_FONT_SCALE;
  }

  // Space between a notehead and the tips of a parenthesis: wider next to ledger lines, which stick out of the notehead.
  getGap() {
    return this.hasLedgerLines() ? this.note.render_options.stroke_px + 0.5 : 1.5 * this.getScale();
  }

  hasLedgerLines() { return this.note.getKeyProps().some(props => props.line >= 6 || props.line <= 0); }

  // The marked keys of the pair whose heads are drawn: OSMD makes the heads of hidden notes (print-object="no") transparent,
  //   which can change from one render to the next.
  getShownIndices() {
    return this.indices.filter(i => NoteheadParentheses.isShown(this.note.note_heads[i]));
  }

  static isShown(head) { return head.getStyle()?.fillStyle !== '#00000000'; }

  // A tall parenthesis around several noteheads bulges a bit more.
  getDepth(shown = this.getShownIndices()) {
    const keyProps = this.note.getKeyProps();
    return DEPTH * this.getScale() + Math.min(3, keyProps[shown[shown.length - 1]].line - keyProps[shown[0]].line);
  }

  // Where draw() puts a head, which is only set on the head when drawn.
  getHeadX(head) {
    return this.note.getNoteHeadBeginX() +
      (head.isDisplaced() ? (head.getWidth() - Stem.WIDTH / 2) * this.note.getStemDirection() : 0);
  }

  // The sides of a head drawn at x. A custom head (e.g. a whole note's x) is another glyph than the one getWidth() measures,
  //   which NoteHead.draw() moves by its stem offset.
  getHeadEdges(head, x) {
    if (head.note_type === 's') return { left: x, right: x + Flow.SLASH_NOTEHEAD_WIDTH };
    if (!head.custom_glyph) return { left: x, right: x + head.getWidth() };

    const glyph = new Glyph(head.glyph_code, head.render_options.glyph_font_scale).getMetrics();
    const drawnX = x + (this.note.getStemDirection() === Stem.UP ? head.stem_up_x_offset : head.stem_down_x_offset);
    return { left: drawnX + glyph.x_min, right: drawnX + glyph.x_max };
  }

  // The ends of the note's ledger line on this line, without the part sticking out of the heads (see getGap()), or undefined.
  //   As in StaveNote.drawLedgerLines(), which gives a grace note's ledger lines the width of a full size note's.
  getLedgerLine(line) {
    if (line > 0 && line < 6) return undefined;
    const heads = this.note.note_heads.filter(head => line > 0 ? head.getLine() >= line : head.getLine() <= line);
    if (heads.length === 0) return undefined;

    const normal = heads.some(head => !head.isDisplaced());
    const displaced = heads.find(head => head.isDisplaced());
    const width = this.note.glyph.getWidth();
    const normalX = this.note.getNoteHeadBeginX();
    const displacedX = displaced && this.getHeadX(displaced);
    let left = normal ? normalX : displacedX;
    if (normal && displaced) left = Math.min(normalX, displacedX);
    return { left, right: left + (normal && displaced ? 2 * width - Stem.WIDTH / 2 : width) };
  }

  // The inner side of the left and right parenthesis (the x of their tips) and the y of their tips. Needs a formatted note.
  //   Undefined if none of the pair's heads is drawn.
  getExtents() {
    const note = this.note;
    const shown = this.getShownIndices();
    if (shown.length === 0) return undefined;

    const low = shown[0];
    const high = shown[shown.length - 1];
    const lowLine = note.getKeyProps()[low].line;
    const highLine = note.getKeyProps()[high].line;

    // go outside every head of the note at these heights, also a displaced one (a second) and an unmarked one
    let left = Infinity;
    let right = -Infinity;
    note.note_heads.forEach((head, i) => {
      const line = note.getKeyProps()[i].line;
      if (!NoteheadParentheses.isShown(head) || line < lowLine - 1 || line > highLine + 1) return;
      const edges = this.getHeadEdges(head, this.getHeadX(head));
      left = Math.min(left, edges.left);
      right = Math.max(right, edges.right);
    });
    // and outside the ledger lines at these heights, which can belong to heads further out, also to hidden ones
    for (let line = Math.ceil(lowLine - OVERHANG); line <= Math.floor(highLine + OVERHANG); line++) {
      const ledger = this.getLedgerLine(line);
      if (!ledger) continue;
      left = Math.min(left, ledger.left);
      right = Math.max(right, ledger.right);
    }

    const overhang = note.getStave().getSpacingBetweenLines() * OVERHANG * this.getScale();
    const top = note.getYs()[high] - overhang;
    const bottom = note.getYs()[low] + overhang;
    return { left: left - this.getGap(), right: right + this.getGap(), top, bottom };
  }

  // See StaveNote.getBoundingBox()
  getBoundingBox() {
    const extents = this.getExtents();
    if (!extents) return undefined;
    const { left, right, top, bottom } = extents;
    const depth = this.getDepth();
    return new BoundingBox(left - depth, top, right - left + 2 * depth, bottom - top);
  }

  draw() {
    this.checkContext();
    this.setRendered();

    const context = this.context;
    const extents = this.getExtents();
    if (!extents) return;
    const { left, right, top, bottom } = extents;
    const depth = this.getDepth();
    const quarter = (bottom - top) / 4;
    // a cubic curve reaches 3/4 of the way to its control points
    const belly = depth / 0.75;
    const inner = belly - THICKNESS * this.getScale() / 0.75;

    // drawModifiers() applies the style of the pair's lowest head, which can be a hidden one
    const head = this.note.note_heads[this.getShownIndices()[0]];
    head.applyStyle(context);
    context.openGroup('notehead-parentheses');
    for (const [x, direction] of [[left, -1], [right, 1]]) {
      context.beginPath();
      context.moveTo(x, top);
      context.bezierCurveTo(x + direction * belly, top + quarter, x + direction * belly, bottom - quarter, x, bottom);
      context.bezierCurveTo(x + direction * inner, bottom - quarter, x + direction * inner, top + quarter, x, top);
      context.fill();
    }
    context.closeGroup();
    head.restoreStyle(context);
  }
}
