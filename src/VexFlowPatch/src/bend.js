// [VexFlow](http://vexflow.com) - Copyright (c) Mohit Muthanna 2010.
//
// ## Description
//
// This file implements tablature bends.

import { Vex } from './vex';
import { Flow } from './tables';
import { Modifier } from './modifier';
/**
   @param text Text for bend ("Full", "Half", etc.) (DEPRECATED)
   @param release If true, render a release. (DEPRECATED)
   @param phrase If set, ignore "text" and "release", and use the more
                 sophisticated phrase specified.

   Example of a phrase:

     [{
       type: UP,
       text: "whole"
       width: 8;
     },
     {
       type: DOWN,
       text: "whole"
       width: 8;
     },
     {
       type: UP,
       text: "half"
       width: 8;
     },
     {
       type: UP,
       text: "whole"
       width: 8;
     },
     {
       type: DOWN,
       text: "1 1/2"
       width: 8;
     }]
 */
export class Bend extends Modifier {
  static get CATEGORY() { return 'bends'; }

  static get UP() {
    return 0;
  }
  static get DOWN() {
    return 1;
  }

  // ## Static Methods
  // Arrange bends in `ModifierContext`
  static format(bends, state) {
    if (!bends || bends.length === 0) return false;

    let last_width = 0;
    let last_label_right = -Infinity;
    // Bends are always on top.
    // VexFlowPatch: leave room above a top-string fret for a vertical pre-bend attack.
    const has_pre_bend = bends.some(bend => bend.phrase[0].preBend);
    const text_line = state.top_text_line + (has_pre_bend ? 1 : 0);

    // Format Bends
    for (let i = 0; i < bends.length; ++i) {
      const bend = bends[i];
      const first = bend.phrase[0];
      const shift = first.preBend ? Math.max(last_width, last_label_right + first.width / 2 + 3) : last_width;
      bend.setXShift(shift);
      if (first.preBend) {
        // VexFlowPatch: the initial label is centered above the fret, so reserve its left overhang too.
        state.left_shift = Math.max(state.left_shift, first.width / 2 - shift);
      }
      if (has_pre_bend) {
        // A normal phrase starts right of the fret; a pre-bend omits the first curve's horizontal run.
        // Reserve through the entire phrase so a later chord pre-bend cannot overlap its last label.
        const label_offset = first.preBend ? -first.draw_width : bend.note.width - bend.note.glyph.getWidth() / 2 + 5;
        last_label_right = bend.getWidth() + label_offset;
      }
      last_width = bend.getWidth();
      bend.setTextLine(text_line);
    }

    state.right_shift += last_width;
    state.top_text_line += has_pre_bend ? 2 : 1;
    return true;
  }

  // ## Prototype Methods
  constructor(text, release, phrase) {
    super();
    this.setAttribute('type', 'Bend');

    this.text = text;
    this.x_shift = 0;
    this.release = release || false;
    this.font = '10pt Arial';
    this.render_options = {
      line_width: 1.5,
      line_style: '#777777',
      bend_width: 8,
      release_width: 8,
    };

    if (phrase) {
      this.phrase = phrase;
    } else {
      // Backward compatibility
      this.phrase = [{ type: Bend.UP, text: this.text }];
      if (this.release) this.phrase.push({ type: Bend.DOWN, text: '' });
    }

    this.updateWidth();
  }

  getCategory() { return Bend.CATEGORY; }

  setXShift(value) {
    this.x_shift = value;
    this.updateWidth();
  }
  setFont(font) { this.font = font; return this; }
  getText() { return this.text; }
  updateWidth() {
    const that = this;

    function measure_text(text) {
      let text_width;
      if (that.context) {
        text_width = that.context.measureText(text).width;
      } else {
        text_width = Flow.textWidth(text);
      }

      return text_width;
    }

    let total_width = 0;
    for (let i = 0; i < this.phrase.length; ++i) {
      const bend = this.phrase[i];
      if ('width' in bend) {
        total_width += bend.width;
      } else {
        const additional_width = (bend.type === Bend.UP) ?
          this.render_options.bend_width : this.render_options.release_width;

        bend.width = Vex.Max(additional_width, measure_text(bend.text)) + 3;
        bend.draw_width = bend.width / 2;
        total_width += bend.width;
      }
    }

    this.setWidth(total_width + this.x_shift);
    return this;
  }
  // VexflowPatch: optional endpoints supplied after OSMD has created all notes in a TAB measure.
  // The hidden note's release stays a separate modifier unless this bend actually draws both curves.
  setSpanTargets(targets, release) {
    this.spanTargets = targets;
    this.spanRelease = release;
    this.spanSource = undefined;
    this.spanDrawn = false;
    if (release) release.spanSource = this;
    return this;
  }

  // VexFlowPatch: OSMD supplies tied-gesture geometry lazily, after the current stave is positioned.
  setContinuationTarget(target) {
    this.continuationTarget = target;
    return this;
  }

  draw() {
    this.checkContext();
    if (!(this.note && (this.index != null))) {
      throw new Vex.RERR('NoNoteForBend', "Can't draw bend without a note or index.");
    }

    this.setRendered();
    if (this.spanSource && this.spanSource.spanDrawn) return;
    this.spanDrawn = false;

    const start = this.note.getModifierStartXY(Modifier.Position.RIGHT,
      this.index);
    start.x += 3;
    start.y += 0.5;
    const x_shift = this.x_shift;

    const ctx = this.context;
    let continuation = this.continuationTarget && this.continuationTarget();
    const continuation_x = this.note.getModifierStartXY(Modifier.Position.ABOVE, this.index).x;
    if (continuation && (![continuation.endX, continuation.textLine].every(Number.isFinite) ||
        continuation.endX <= Math.max(start.x, continuation_x))) continuation = undefined;
    const text_line = continuation ? continuation.textLine : this.text_line;
    const bend_height = this.note.getStave().getYForTopText(text_line) + 3;
    const annotation_y = this.note.getStave().getYForTopText(text_line) - 1;
    const that = this;

    // VexflowPatch: use laid-out note positions, recomputed for every draw (including skyline and resize passes).
    const spanXs = (this.spanTargets || []).map((target, index) => index === 0
      ? target.getModifierStartXY(Modifier.Position.ABOVE, 0).x
      : target.getModifierStartXY(Modifier.Position.LEFT, 0).x - 1);
    this.spanDrawn = spanXs.length > 0 && spanXs.every((x, index) =>
      Number.isFinite(x) && x > (index === 0 ? start.x : spanXs[index - 1]));
    const phrase = this.spanDrawn && this.spanRelease ? this.phrase.concat(this.spanRelease.phrase) : this.phrase;

    function renderBend(x, y, width, height) {
      const cp_x = x + width;
      const cp_y = y;

      ctx.save();
      ctx.beginPath();
      ctx.setLineWidth(that.render_options.line_width);
      ctx.setStrokeStyle(that.render_options.line_style);
      ctx.setFillStyle(that.render_options.line_style);
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(cp_x, cp_y, x + width, height);
      ctx.stroke();
      ctx.restore();
    }

    function renderRelease(x, y, width, height) {
      ctx.save();
      ctx.beginPath();
      ctx.setLineWidth(that.render_options.line_width);
      ctx.setStrokeStyle(that.render_options.line_style);
      ctx.setFillStyle(that.render_options.line_style);
      ctx.moveTo(x, height);
      ctx.quadraticCurveTo(
        x + width, height,
        x + width, y);
      ctx.stroke();
      ctx.restore();
    }

    function renderArrowHead(x, y, direction) {
      const width = 4;
      const dir = direction || 1;

      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - width, y + width * dir);
      ctx.lineTo(x + width, y + width * dir);
      ctx.closePath();
      ctx.fill();
    }

    function renderText(x, text) {
      ctx.save();
      ctx.setRawFont(that.font);
      const render_x = x - (ctx.measureText(text).width / 2);
      ctx.fillText(text, render_x, annotation_y);
      ctx.restore();
    }

    function renderPreBend(x) {
      ctx.save();
      ctx.beginPath();
      ctx.setLineWidth(that.render_options.line_width);
      ctx.setStrokeStyle(that.render_options.line_style);
      // TAB fret fonts are in points; their baseline is 5 * scale below the string.
      const fret_font_height = parseFloat(that.note.render_options.font) * 4 / 3;
      ctx.moveTo(x, start.y + 5 * that.note.render_options.scale - fret_font_height - 2);
      ctx.lineTo(x, bend_height);
      ctx.stroke();
      ctx.restore();
    }

    // VexFlowPatch: reuse the native paths, arrowheads, font and owning note's SVG styling for tied gestures.
    if (continuation) {
      const x = continuation.type === 'rise' ? start.x : continuation_x;
      const end = continuation.endX;
      if (continuation.type === 'rise') {
        renderBend(x, start.y, end - x, bend_height);
        renderArrowHead(end, bend_height);
        renderText(end, phrase[0].text);
      } else if (continuation.type === 'release') {
        renderRelease(x, start.y, end - x, bend_height);
        renderArrowHead(end, start.y, -1);
      } else {
        if (continuation.type === 'prebend') {
          renderPreBend(x);
          renderArrowHead(x, bend_height);
          renderText(x, phrase[0].text);
        }
        ctx.save();
        ctx.setLineWidth(this.render_options.line_width);
        ctx.setStrokeStyle(this.render_options.line_style);
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(x + (continuation.type === 'prebend' ? 4 : 0), bend_height);
        ctx.lineTo(end, bend_height);
        ctx.stroke();
        ctx.restore();
      }
      return;
    }

    let last_bend = null;
    let last_drawn_width = 0;
    for (let i = 0; i < phrase.length; ++i) {
      const bend = phrase[i];
      if (i === 0) {
        //VexflowPatch: Save unmodified width so that we don't increase x on every render
        bend.draw_width_unmodified = bend.draw_width;
        bend.draw_width += x_shift;
      }

      last_drawn_width = bend.draw_width +
        (last_bend ? last_bend.draw_width : 0) -
        (i === 1 ? x_shift : 0);
      if (this.spanDrawn) last_drawn_width = spanXs[i] - start.x;
      if (bend.type === Bend.UP) {
        if (last_bend && last_bend.type === Bend.UP) {
          renderArrowHead(start.x, bend_height);
        }

        if (i === 0 && bend.preBend) {
          // VexFlowPatch: a fresh pre-bend is already bent at the attack. Keep chord modifiers staggered,
          // but start a single note's vertical arrow above its fret rather than drawing through the number.
          start.x = this.note.getModifierStartXY(Modifier.Position.ABOVE, this.index).x + x_shift;
          last_drawn_width = 0;
          renderPreBend(start.x);
          if (phrase[i + 1]?.type === Bend.DOWN) renderArrowHead(start.x, bend_height);
        } else {
          renderBend(start.x, start.y, last_drawn_width, bend_height);
        }
      }

      if (bend.type === Bend.DOWN) {
        if (last_bend && last_bend.type === Bend.UP) {
          renderRelease(start.x, start.y, last_drawn_width, bend_height);
        }

        if (last_bend && last_bend.type === Bend.DOWN) {
          renderArrowHead(start.x, start.y, -1);
          renderRelease(start.x, start.y, last_drawn_width, bend_height);
        }

        if (last_bend === null) {
          last_drawn_width = bend.draw_width;
          renderRelease(start.x, start.y, last_drawn_width, bend_height);
        }
      }

      renderText(start.x + last_drawn_width, bend.text);
      last_bend = bend;
      last_bend.x = start.x;

      start.x += last_drawn_width;
    }

    // Final arrowhead and text
    if (last_bend.type === Bend.UP) {
      renderArrowHead(last_bend.x + last_drawn_width, bend_height);
    } else if (last_bend.type === Bend.DOWN) {
      renderArrowHead(last_bend.x + last_drawn_width, start.y, -1);
    }
    // VexflowPatch: reset draw_width, so that bend doesn't get longer every re-render
    for (let i = 0; i < phrase.length; ++i) {
        const bend = phrase[i];
        if (bend.draw_width_unmodified) {
            bend.draw_width = bend.draw_width_unmodified;
        }
    }
  }
}
