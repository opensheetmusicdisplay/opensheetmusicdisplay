// [VexFlow](http://vexflow.com) - Copyright (c) Mohit Muthanna 2010.
// Author Larry Kuhns 2011

import { StaveModifier } from './stavemodifier';

export class StaveSection extends StaveModifier {
  static get CATEGORY() { return 'stavesection'; }

  constructor(section, x, shift_y) {
    super();
    this.setAttribute('type', 'StaveSection');

    this.setWidth(16);
    this.section = section;
    this.x = x;
    this.shift_x = 0;
    this.shift_y = shift_y;
    this.minBottomY = undefined; // VexFlowPatch: if set, shift the box up so its bottom doesn't exceed this y (px), to clear chord symbols
    this.font = {
      family: 'sans-serif',
      size: 12,
      weight: 'bold',
    };
  }

  getCategory() { return StaveSection.CATEGORY; }
  setStaveSection(section) { this.section = section; return this; }
  setShiftX(x) { this.shift_x = x; return this; }
  setShiftY(y) { this.shift_y = y; return this; }
  draw(stave, shift_x) {
    const ctx = stave.checkContext();
    this.setRendered();

    ctx.save();
    ctx.lineWidth = 2;
    ctx.setFont(this.font.family, this.font.size, this.font.weight);
    const text_width = ctx.measureText('' + this.section).width;
    // VexFlowPatch: the box follows the font size, not the measured height of the text: that is the font's line height
    //   (ascent + descent), which differs per platform, so the box's top line touched the capitals on macOS and was higher
    //   on Linux. 1.5 * size (pt) = 1.125 em keeps the box measured on Windows (Arial: 1.117 em), in the browser and in
    //   node canvas (generateImages), where the height was estimated.
    const text_height = this.font.size * 1.5;
    let width = text_width + 6;  // add left & right padding
    if (width < 18) width = 18;
    const height = text_height + this.font.size / 10; // font.size / 10: padding
    //  Seems to be a good default y
    // VexFlowPatch: system-level mark, see Stave.getYForTopTextUnscaled()
    let y = stave.getYForTopTextUnscaled(3) + 19 - (height * 1.15) + this.shift_y;
    // VexFlowPatch: shift the section up so its box bottom doesn't exceed the clearance line (e.g. to sit above a chord
    //   symbol). minBottomY is given relative to the top stave line (getYForLine(0)), since the caller (OSMD) doesn't
    //   know the final absolute stave y when it computes the clearance.
    if (this.minBottomY !== undefined && this.minBottomY !== null) {
      const minBottomYAbsolute = stave.getYForLine(0) + this.minBottomY;
      const boxBottom = y + text_height / 4 + height;
      if (boxBottom > minBottomYAbsolute) {
        y -= boxBottom - minBottomYAbsolute;
      }
    }
    let x = this.x + shift_x;
    // VexFlowPatch: the box and the text in a group (class vf-stavesection)
    ctx.openGroup('stavesection');
    ctx.beginPath();
    ctx.lineWidth = 2;
    ctx.rect(x, y + text_height/4, width, height);
    ctx.stroke();
    x += (width - text_width) / 2;
    ctx.fillText('' + this.section, x, y + height );
    ctx.closeGroup();
    ctx.restore();
    return this;
  }
}
