// [VexFlow](http://vexflow.com) - Copyright (c) Mohit Muthanna 2010.
//
// Author Larry Kuhns 2011

import { Flow } from './tables';
import { StaveModifier } from './stavemodifier';

export class Barline extends StaveModifier {
  static get CATEGORY() { return 'barlines'; }
  static get type() {
    return {
      SINGLE: 1,
      DOUBLE: 2,
      END: 3,
      REPEAT_BEGIN: 4,
      REPEAT_END: 5,
      REPEAT_BOTH: 6,
      NONE: 7,
      DOUBLE_HEAVY: 8, // VexFlowPatch: support double heavy barline
    };
  }

  static get typeString() {
    return {
      single: Barline.type.SINGLE,
      double: Barline.type.DOUBLE,
      doubleheavy: Barline.type.DOUBLE_HEAVY,
      end: Barline.type.END,
      repeatBegin: Barline.type.REPEAT_BEGIN,
      repeatEnd: Barline.type.REPEAT_END,
      repeatBoth: Barline.type.REPEAT_BOTH,
      none: Barline.type.NONE,
    };
  }

  /**
   * @constructor
   */
  constructor(type) {
    super();
    this.setAttribute('type', 'Barline');
    this.thickness = Flow.STAVE_LINE_THICKNESS;

    const TYPE = Barline.type;
    this.widths = {};
    this.widths[TYPE.SINGLE] = 5;
    this.widths[TYPE.DOUBLE] = 5;
    this.widths[TYPE.DOUBLE_HEAVY] = 5;
    this.widths[TYPE.END] = 5;
    this.widths[TYPE.REPEAT_BEGIN] = 5;
    this.widths[TYPE.REPEAT_END] = 5;
    this.widths[TYPE.REPEAT_BOTH] = 5;
    this.widths[TYPE.NONE] = 5;

    this.paddings = {};
    this.paddings[TYPE.SINGLE] = 0;
    this.paddings[TYPE.DOUBLE] = 0;
    this.paddings[TYPE.DOUBLE_HEAVY] = 0;
    this.paddings[TYPE.END] = 5; // for multimeasurerest (#1329)
    this.paddings[TYPE.REPEAT_BEGIN] = 10; // for multimeasurerest
    this.paddings[TYPE.REPEAT_END] = 10; // for multimeasurerest
    this.paddings[TYPE.REPEAT_BOTH] = 15;
    this.paddings[TYPE.NONE] = 0;

    this.layoutMetricsMap = {};
    this.layoutMetricsMap[TYPE.SINGLE] = {
      xMin: 0,
      xMax: 1,
      paddingLeft: 5,
      paddingRight: 5,
    };
    this.layoutMetricsMap[TYPE.DOUBLE] = {
      xMin: -3,
      xMax: 1,
      paddingLeft: 5,
      paddingRight: 5,
    };
    this.layoutMetricsMap[TYPE.DOUBLE_HEAVY] = {
      xMin: -5,
      xMax: 4,
      paddingLeft: 5,
      paddingRight: 5,
    };
    this.layoutMetricsMap[TYPE.END] = {
      xMin: -5,
      xMax: 1,
      paddingLeft: 5,
      paddingRight: 5,
    };
    this.layoutMetricsMap[TYPE.REPEAT_END] = {
      xMin: -10,
      xMax: 1,
      paddingLeft: 5,
      paddingRight: 5,
    };
    this.layoutMetricsMap[TYPE.REPEAT_BEGIN] = {
      xMin: -2,
      xMax: 10,
      paddingLeft: 5,
      paddingRight: 5,
    };
    this.layoutMetricsMap[TYPE.REPEAT_BOTH] = {
      xMin: -10,
      xMax: 10,
      paddingLeft: 5,
      paddingRight: 5,
    };
    this.layoutMetricsMap[TYPE.NONE] = {
      xMin: 0,
      xMax: 0,
      paddingLeft: 5,
      paddingRight: 5,
    };
    this.setPosition(StaveModifier.Position.BEGIN);
    this.setType(type);
  }
  // VexFlowPatch: px the repeat dots reach further per unit of staff scale above 1 (see drawRepeatBar()). Forward dots
  //   end at x + 4 + 6 * scale, backward dots begin at x - 5 - 5 * scale: the layoutMetricsMap values at scale 1.
  static get REPEAT_DOTS_FORWARD_GROWTH() { return 6; }
  static get REPEAT_DOTS_BACKWARD_GROWTH() { return 5; }

  // VexFlowPatch: px the forward dots reach further right and the backward dots further left than at scale 1.
  //   Used by getRepeatDotsGrowth() and by OSMD's measure widths.
  static getRepeatDotsGrowthForScale(scale) {
    return {
      forward: Barline.REPEAT_DOTS_FORWARD_GROWTH * (scale - 1),
      backward: Barline.REPEAT_DOTS_BACKWARD_GROWTH * (scale - 1),
    };
  }

  getCategory() { return Barline.CATEGORY; }
  getType() { return this.type; }
  setType(type) {
    this.type = typeof(type) === 'string'
      ? Barline.typeString[type]
      : type;

    this.setWidth(this.widths[this.type]);
    this.setPadding(this.paddings[this.type]);
    this.setLayoutMetrics(this.layoutMetricsMap[this.type]);
    // VexFlowPatch: widen the metrics by the grown dots (setRepeatLayoutScale()). The table keeps the scale 1 values.
    if (this.repeatLayoutScale > 1) {
      const growth = this.getRepeatDotsGrowth();
      const metrics = this.layoutMetricsMap[this.type];
      this.setLayoutMetrics(Object.assign({}, metrics, { xMin: metrics.xMin - growth.backward, xMax: metrics.xMax + growth.forward }));
    }
    return this;
  }

  // VexFlowPatch: lays out a repeat for dots of this staff scale. OSMD passes the largest scale in the score, since all
  //   staves share the barline x. The width leaves out grown forward dots: OSMD moves every staff's note start past them.
  setRepeatLayoutScale(scale) {
    this.repeatLayoutScale = scale;
    return this.setType(this.type);
  }

  // VexFlowPatch: getRepeatDotsGrowthForScale() for this barline's type and repeat layout scale. 0 on sides without dots.
  getRepeatDotsGrowth() {
    const growth = { forward: 0, backward: 0 };
    if (!(this.repeatLayoutScale > 1)) {
      return growth;
    }
    const scaleGrowth = Barline.getRepeatDotsGrowthForScale(this.repeatLayoutScale);
    const TYPE = Barline.type;
    if (this.type === TYPE.REPEAT_END || this.type === TYPE.REPEAT_BOTH) {
      growth.backward = scaleGrowth.backward;
    }
    if (this.type === TYPE.REPEAT_BEGIN || this.type === TYPE.REPEAT_BOTH) {
      growth.forward = scaleGrowth.forward;
    }
    return growth;
  }

  // Draw barlines
  draw(stave) {
    stave.checkContext();
    this.setRendered();

    // VexFlowPatch: in a group (class vf-stavebarline, like VexFlow 4 and 5 draw them). A barline of one shape, e.g. a single
    //   barline's rect, gets the group's class instead (<rect class="vf-stavebarline">), and a barline without shapes (NONE)
    //   gets no group (see SVGContext.openGroup() with attrs.mergeIntoChild and omitIfEmpty).
    stave.context.openGroup('stavebarline', undefined, { mergeIntoChild: true, omitIfEmpty: true });
    switch (this.type) {
      case Barline.type.SINGLE:
        this.drawVerticalBar(stave, this.x, false);
        break;
      case Barline.type.DOUBLE:
        this.drawVerticalBar(stave, this.x, true);
        break;
      case Barline.type.DOUBLE_HEAVY:
        this.drawVerticalBar(stave, this.x, true, true);
        break;
      case Barline.type.END:
        this.drawVerticalEndBar(stave, this.x);
        break;
      case Barline.type.REPEAT_BEGIN:
        // If the barline is shifted over (in front of clef/time/key)
        // Draw vertical bar at the beginning.
        this.drawRepeatBar(stave, this.x, true);
        // VexFlowPatch: not with renderInitialLine false (OSMD: a repeat at the start of a one-staff system, #834)
        if (stave.getX() !== this.x && this.renderInitialLine !== false) {
          this.drawVerticalBar(stave, stave.getX());
        }

        break;
      case Barline.type.REPEAT_END:
        this.drawRepeatBar(stave, this.x, false);
        break;
      case Barline.type.REPEAT_BOTH:
        this.drawRepeatBar(stave, this.x, false);
        this.drawRepeatBar(stave, this.x, true);
        break;
      default:
        // Default is NONE, so nothing to draw
        break;
    }
    stave.context.closeGroup();
  }

  drawVerticalBar(stave, x, double_bar, double_heavy) {
    stave.checkContext();
    const topY = stave.getTopLineTopY();
    const botY = stave.getBottomLineBottomY();
    let widthBar1 = 1;
    let widthBar2 = 1;
    let startXBar1 = x - 3;
    let startXBar2 = x;
    if (double_heavy) { // VexFlowPatch: support double heavy barline
      widthBar1 = 3;
      widthBar2 = 3;
      startXBar1 = x - 5;
      startXBar2 = x;
    }
    if (double_bar) {
      stave.context.fillRect(startXBar1, topY, widthBar1, botY - topY);
    }
    stave.context.fillRect(startXBar2, topY, widthBar2, botY - topY);
  }

  drawVerticalEndBar(stave, x) {
    stave.checkContext();
    const topY = stave.getTopLineTopY();
    const botY = stave.getBottomLineBottomY();
    stave.context.fillRect(x - 5, topY, 1, botY - topY);
    stave.context.fillRect(x - 2, topY, 3, botY - topY);
  }

  drawRepeatBar(stave, x, begin) {
    stave.checkContext();

    const topY = stave.getTopLineTopY();
    const botY = stave.getBottomLineBottomY();
    let x_shift = 3;

    if (!begin) {
      x_shift = -5;
    }

    stave.context.fillRect(x + x_shift, topY, 1, botY - topY);
    stave.context.fillRect(x - 2, topY, 3, botY - topY);

    // VexFlowPatch: scale the dots and their gap to the bars with the staff, not the bar thickness
    const staffScale = stave.getStaffScale();
    const dot_radius = 2 * staffScale;

    // Shift dots left or right
    if (begin) {
      // VexFlowPatch: 1 is the thin bar's width, then the scaled gap
      x_shift += 1 + 3 * staffScale;
    } else {
      x_shift -= 4 * staffScale;
    }

    const dot_x = (x + x_shift) + (dot_radius / 2);

    // calculate the y offset based on number of stave lines
    let y_offset = (stave.getNumLines() - 1) * stave.getSpacingBetweenLines();
    y_offset = (y_offset / 2) - (stave.getSpacingBetweenLines() / 2);
    let dot_y = topY + y_offset + (dot_radius / 2);

    // draw the top repeat dot
    stave.context.beginPath();
    stave.context.arc(dot_x, dot_y, dot_radius, 0, Math.PI * 2, false);
    stave.context.fill();

    // draw the bottom repeat dot
    dot_y += stave.getSpacingBetweenLines();
    stave.context.beginPath();
    stave.context.arc(dot_x, dot_y, dot_radius, 0, Math.PI * 2, false);
    stave.context.fill();
  }
}
