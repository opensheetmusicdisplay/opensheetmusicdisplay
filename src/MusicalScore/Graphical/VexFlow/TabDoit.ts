import Vex from "vexflow";
import VF = Vex.Flow;

/** A straight, unpitched upward tail on a TAB note or the uppermost marked string of a chord. */
export class TabDoit extends VF.Modifier {
    public static get CATEGORY(): string { return "tabdoits"; }
    // Modifier extends VexFlow's Element at runtime, but its 1.x typings omit this method.
    declare public setRendered: () => void;
    private formattedXShift: number = 0;

    private get scale(): number {
        return (this.getNote() as VF.TabNote & {render_options: {scale: number}})?.render_options.scale ?? 1;
    }

    public static format(doits: TabDoit[], state: {right_shift: number}): boolean {
        if (!doits?.length) { return false; }
        for (const doit of doits) {
            doit.setWidth(22 * doit.scale);
            doit.formattedXShift = state.right_shift;
        }
        state.right_shift += Math.max(...doits.map(doit => doit.getWidth()));
        return true;
    }

    constructor() {
        super();
        this.setWidth(22);
        this.setPosition(VF.Modifier.Position.RIGHT);
    }

    public getCategory(): string { return TabDoit.CATEGORY; }

    public setModifierContext(context: VF.ModifierContext): this {
        super.setModifierContext(context);
        // VexFlow's instance formatter list is its extension point for new modifier categories (omitted from the typings).
        const formatter: VF.ModifierContext & {PREFORMAT: unknown[]} = context as VF.ModifierContext & {PREFORMAT: unknown[]};
        if (!formatter.PREFORMAT.includes(TabDoit)) { formatter.PREFORMAT.push(TabDoit); }
        return this;
    }

    public draw(): void {
        const context: Vex.IRenderContext = this.getContext();
        const note: VF.TabNote & {render_options: {scale: number}} = this.getNote() as VF.TabNote & {render_options: {scale: number}};
        const start: {x: number, y: number} = note.getModifierStartXY(VF.Modifier.Position.RIGHT, this.getIndex());
        const scale: number = note.render_options.scale ?? 1;
        context.save();
        try {
            // Inline shapes use the owning TAB note's normal SVG coloring and visibility, like native bends/slides.
            context.setLineWidth(1.5 * scale);
            context.beginPath();
            context.moveTo(start.x + this.formattedXShift + 2 * scale, start.y - 2 * scale);
            context.lineTo(start.x + this.formattedXShift + 18 * scale, start.y - 17 * scale);
            context.stroke();
            this.setRendered();
        } finally {
            context.restore();
        }
    }
}
